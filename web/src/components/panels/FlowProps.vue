<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import { CONN_STYLES, FLOW_SHAPES } from '@/core/flowShapes'
import { LABEL_POS_OPTIONS, type ConnData, type LabelPos } from '@/core/flow'
import FillEditor from '../FillEditor.vue'
import { normalizeFlowMotion, type FlowMotion } from '@/core/flowMotion'

/** 流程图节点 / 连线 属性 */
const store = useEditorStore()
const sel = computed(() => store.selection!)
const SIDE_OPTS = [
  { label: '自动', value: '' },
  { label: '上', value: 'top' },
  { label: '下', value: 'bottom' },
  { label: '左', value: 'left' },
  { label: '右', value: 'right' },
]
const f = computed(() => (sel.value.flow ?? {}) as Record<string, any>)
const ed = () => getEditor()
const motion = computed(() => normalizeFlowMotion(f.value.motion))
/** 只持久化连线设置，动画逐帧位置由编辑器运行时负责。 */
function setMotion(patch: Partial<FlowMotion>) {
  conn({ motion: { ...motion.value, ...patch } })
}

const ARROWS = [
  { v: 'none', l: '无' },
  { v: 'triangle', l: '实心三角' },
  { v: 'arrow', l: '箭头' },
  { v: 'angle', l: '尖角' },
  { v: 'circle', l: '圆点' },
  { v: 'square', l: '方块' },
  { v: 'diamond', l: '菱形' },
]

const text = ref('')
watch(
  () => f.value.text,
  (t) => (text.value = String(t ?? '')),
  { immediate: true },
)

const labelText = ref('')
watch(
  () => f.value.label,
  (t) => (labelText.value = String(t ?? '')),
  { immediate: true },
)

function node(props: Record<string, any>) {
  ed().setFlowNodeProps(props)
}

function conn(patch: Partial<ConnData>) {
  const c = ed().selected[0]
  if (c) ed().flow.updateConnector(c, patch)
}

function addNext(dir: 'up' | 'right' | 'down' | 'left') {
  const n = ed().selected[0]
  if (n) ed().flow.addNext(n, dir)
}

const multipleNodes = computed(() => sel.value.count > 1)
</script>

<template>
  <!-- 多选：依次连接 -->
  <div v-if="multipleNodes" class="panel-section">
    <div class="panel-title">流程图</div>
    <el-button class="w-full" @click="ed().connectSelected()"><el-icon><Connection /></el-icon>&nbsp;按选择顺序依次连接</el-button>
  </div>

  <!-- 节点 -->
  <div v-else-if="sel.isFlowNode" class="panel-section">
    <div class="panel-title">流程节点</div>
    <el-input v-model="text" type="textarea" :autosize="{ minRows: 1, maxRows: 4 }" placeholder="节点文字（也可双击节点直接编辑）" @change="node({ text })" />
    <div class="row mt">
      <label>图形</label>
      <el-select :model-value="f.key" filterable class="w-full" @change="(k: string) => ed().flow.changeShape(ed().selected[0], k)">
        <el-option-group label="流程图">
          <el-option v-for="s in FLOW_SHAPES.filter((x) => x.group === 'flow')" :key="s.key" :label="s.label" :value="s.key" />
        </el-option-group>
        <el-option-group label="工业设备">
          <el-option v-for="s in FLOW_SHAPES.filter((x) => x.group === 'industrial')" :key="s.key" :label="s.label" :value="s.key" />
        </el-option-group>
      </el-select>
    </div>
    <div class="row">
      <label>文字</label>
      <el-input-number :model-value="f.fontSize" :min="8" :max="120" controls-position="right" style="width: 110px" @change="(v: any) => node({ fontSize: v })" />
      <el-color-picker :model-value="f.color" @change="(c: any) => node({ color: c ?? '#1f2937' })" />
    </div>
    <div class="row">
      <label>位置</label>
      <el-radio-group :model-value="f.labelPos" @change="(v: any) => ed().flow.setLabelPos(ed().selected, v as LabelPos)">
        <el-radio-button v-for="o in LABEL_POS_OPTIONS" :key="o.value" :value="o.value" :title="'文字在' + o.label">{{ o.label.slice(0, 1) }}</el-radio-button>
      </el-radio-group>
    </div>
    <div class="row">
      <label>边框</label>
      <el-color-picker :model-value="f.stroke" show-alpha @change="(c: any) => node({ stroke: c ?? '#334155' })" />
      <el-input-number :model-value="f.strokeWidth" :min="0" :max="20" controls-position="right" style="width: 110px" @change="(v: any) => node({ strokeWidth: v })" />
    </div>
    <div class="panel-title mt">填充</div>
    <FillEditor :value="f.fill" :allow-image="false" @change="(fill) => node({ fill: fill ?? undefined })" />
    <div class="panel-title mt">添加下一步（自动连线）</div>
    <div class="next">
      <el-button @click="addNext('up')">↑ 上</el-button>
      <el-button @click="addNext('left')">← 左</el-button>
      <el-button @click="addNext('right')">右 →</el-button>
      <el-button @click="addNext('down')">下 ↓</el-button>
    </div>
  </div>

  <!-- 连线 -->
  <div v-else-if="sel.isConnector" class="panel-section">
    <div class="panel-title">连线</div>
    <div class="styles">
      <div v-for="s in CONN_STYLES" :key="s.key" class="style" :class="{ active: f.style === s.key }" @click="conn({ style: s.key })">
        <svg width="56" height="14">
          <line x1="2" y1="7" x2="54" y2="7" :stroke="s.stroke" :stroke-width="s.strokeWidth" :stroke-dasharray="s.dashPattern?.join(' ')" />
        </svg>
        <span>{{ s.label }}</span>
      </div>
    </div>
    <div class="row mt">
      <label>路径</label>
      <el-radio-group :model-value="f.route" @change="(v: any) => conn({ route: v })">
        <el-radio-button value="orthogonal">折线</el-radio-button>
        <el-radio-button value="bezier">曲线</el-radio-button>
        <el-radio-button value="straight">直线</el-radio-button>
      </el-radio-group>
    </div>
    <div class="row">
      <label>出线</label>
      <el-select :model-value="f.fromSide || ''" style="flex: 1" @change="(v: any) => conn({ fromSide: v || undefined })">
        <el-option v-for="o in SIDE_OPTS" :key="o.value" :label="o.label" :value="o.value" />
      </el-select>
      <label style="width: auto">入线</label>
      <el-select :model-value="f.toSide || ''" style="flex: 1" @change="(v: any) => conn({ toSide: v || undefined })">
        <el-option v-for="o in SIDE_OPTS" :key="o.value" :label="o.label" :value="o.value" />
      </el-select>
    </div>
    <div v-if="f.route === 'orthogonal'" class="row">
      <label>拐点</label>
      <span class="muted bend-state">{{ f.bend ? '已手动调整' : '自动' }}</span>
      <el-button v-if="f.bend" size="small" @click="conn({ bend: undefined })">恢复自动</el-button>
    </div>
    <p class="tip">拖动连线中间的圆点可调整拐点（双击圆点恢复）；连线模式下点在节点边缘，会吸附到该边的连接点。</p>
    <div class="row">
      <label>颜色</label>
      <el-color-picker :model-value="f.stroke" @change="(c: any) => conn({ stroke: c ?? '#475569' })" />
      <el-input-number :model-value="f.strokeWidth" :min="1" :max="20" :step="0.5" controls-position="right" style="width: 110px" @change="(v: any) => conn({ strokeWidth: v })" />
      <el-checkbox :model-value="!!f.dashPattern?.length" @change="(v: any) => conn({ dashPattern: v ? [8, 6] : undefined })">虚线</el-checkbox>
    </div>
    <div class="panel-title mt">流动动画</div>
    <div class="row"><label>流水</label><el-switch :model-value="motion.enabled" aria-label="启用连线流动动画" @change="(v: any) => setMotion({ enabled: !!v })" /></div>
    <template v-if="motion.enabled">
      <div class="row"><label>方向</label><el-radio-group :model-value="motion.direction" @change="(v: any) => setMotion({ direction: v })"><el-radio-button value="forward">正向</el-radio-button><el-radio-button value="reverse">反向</el-radio-button></el-radio-group></div>
      <div class="row"><label>速度</label><el-select :model-value="motion.speed" aria-label="流动速度" @change="(v: any) => setMotion({ speed: v })"><el-option label="慢" value="slow" /><el-option label="中" value="normal" /><el-option label="快" value="fast" /></el-select></div>
      <div class="row"><label>流光色</label><el-color-picker :model-value="motion.color" @change="(v: any) => setMotion({ color: v || '#38bdf8' })" /></div>
      <p class="tip">正向沿起点流向终点。顶部可暂停全图动画；图片、PDF 和 draw.io 导出为静态效果，JSON 保留动画设置。</p>
    </template>
    <div class="row">
      <label>起点</label>
      <el-select :model-value="f.startArrow" @change="(v: any) => conn({ startArrow: v })">
        <el-option v-for="a in ARROWS" :key="a.v" :label="a.l" :value="a.v" />
      </el-select>
    </div>
    <div class="row">
      <label>终点</label>
      <el-select :model-value="f.endArrow" @change="(v: any) => conn({ endArrow: v })">
        <el-option v-for="a in ARROWS" :key="a.v" :label="a.l" :value="a.v" />
      </el-select>
    </div>
    <div class="row">
      <label>文字</label>
      <el-input v-model="labelText" placeholder="如：是 / 否 / 蒸汽" @change="conn({ label: labelText || undefined })" />
    </div>
    <div class="row">
      <el-button @click="ed().flow.reverseConnector(ed().selected[0])"><el-icon><Switch /></el-icon>&nbsp;反转方向</el-button>
      <el-button type="danger" plain @click="ed().deleteSelected()"><el-icon><Delete /></el-icon>&nbsp;删除连线</el-button>
    </div>
    <p class="tip">双击连线也可以直接编辑文字。连线会自动避开节点并随节点移动。</p>
  </div>
</template>

<style scoped>
.bend-state {
  flex: 1;
  font-size: 13px;
}
.mt {
  margin-top: 8px;
}
.next {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
}
.next .el-button {
  margin: 0;
  padding: 0 4px;
}
.styles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.style {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  font-size: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
}
.style.active {
  border-color: var(--primary);
  background: var(--active-bg);
}
</style>
