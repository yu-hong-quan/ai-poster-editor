<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { AI_BETA_MESSAGE, getEditor, useEditorStore } from '@/stores/editor'
import { FONT_FAMILIES } from '@/core/types'
import { buildShadow, parseShadow } from '@/core/paint'
import { aiApi } from '@/api'
import FillEditor from '../FillEditor.vue'
import FlowProps from './FlowProps.vue'
import ChartProps from './ChartProps.vue'
import SwimlaneProps from './SwimlaneProps.vue'
import { ANIM_EFFECTS } from '@/core/pptAnim'
import { DEFAULT_3D, type Text3D } from '@/core/text3d'

const store = useEditorStore()
const sel = computed(() => store.selection!)
const p = computed(() => sel.value.props)
const ed = () => getEditor()

const TAG_LABEL: Record<string, string> = {
  Text: '文字',
  Rect: '矩形',
  Ellipse: '圆形',
  Polygon: '多边形',
  Star: '星形',
  Line: '线条',
  Arrow: '箭头',
  Group: '分组',
  Box: '容器',
  Multiple: '多个元素',
}
const typeLabel = computed(() => (sel.value.isChart ? '图表' : sel.value.isSwimlane ? '泳道' : sel.value.isConnector ? '连线' : sel.value.isFlowNode ? '流程节点' : sel.value.isImage ? '图片' : (TAG_LABEL[sel.value.tag] ?? sel.value.tag)))
/** 流程图节点 / 连线使用专用面板，隐藏通用的填充、形状、描边设置 */
const special = computed(() => !!sel.value.isFlowNode || !!sel.value.isConnector || !!sel.value.isChart || !!sel.value.isSwimlane)
const isShape = computed(() => !sel.value.isText && !sel.value.isLine && !sel.value.isGroup && !sel.value.isChart && !sel.value.isSwimlane && sel.value.count === 1)
const supportsRadius = computed(() => sel.value.count === 1 && ['Rect', 'Box', 'Polygon', 'Star'].includes(sel.value.tag))

function set(props: Record<string, any>) {
  ed().setProps(props)
}

const fonts = computed(() => [...FONT_FAMILIES, ...store.fonts.map((f) => ({ label: f.family, value: `"${f.family}"` }))])

// ---- 描边
const stroke = computed(() => (typeof p.value.stroke === 'string' ? p.value.stroke : ''))
function setStroke(color: string | null) {
  if (!color) return set({ stroke: undefined, strokeWidth: 0 })
  set({ stroke: color, strokeWidth: p.value.strokeWidth || 2 })
}

// ---- 阴影
const shadow = computed(() => parseShadow(p.value.shadow))
function setShadow(patch: Partial<ReturnType<typeof parseShadow>>) {
  set({ shadow: buildShadow({ ...shadow.value, ...patch }) })
}

// ---- 3D 立体字
const t3d = computed<Text3D | null>(() => p.value.text3d ?? null)
function set3D(patch: Partial<Text3D> | null) {
  if (patch === null) return ed().setText3D(null)
  const base = t3d.value ?? { ...DEFAULT_3D, depth: Math.max(4, Math.round((p.value.fontSize ?? 100) * 0.08)) }
  ed().setText3D({ ...base, ...patch })
}
const DIRS = [
  { a: 45, l: '↘' },
  { a: 90, l: '↓' },
  { a: 135, l: '↙' },
  { a: 315, l: '↗' },
  { a: 0, l: '→' },
  { a: 225, l: '↖' },
]

// ---- 形状蒙版
const MASKS = [
  { label: '矩形', tag: 'Rect', extra: {} },
  { label: '圆角', tag: 'Rect', extra: { cornerRadius: 40 } },
  { label: '圆形', tag: 'Ellipse', extra: {} },
  { label: '六边形', tag: 'Polygon', extra: { sides: 6 } },
  { label: '三角', tag: 'Polygon', extra: { sides: 3 } },
  { label: '星形', tag: 'Star', extra: { corners: 5, innerRadius: 0.5 } },
] as const

// ---- AI 改写
/** AI 未开放：提示内测中，不打开改写面板 */
function onPolishClick(e: MouseEvent) {
  if (store.aiEnabled) return
  e.stopPropagation()
  ElMessage.info(store.aiConfig?.message || AI_BETA_MESSAGE)
}

const polish = reactive({ open: false, instruction: '更有吸引力', loading: false, options: [] as string[] })
const INSTRUCTIONS = ['更有吸引力', '更简洁', '更正式', '更活泼有趣', '加点 emoji', '改成对仗句', '翻译成英文']
async function doPolish() {
  if (!p.value.text) return
  polish.loading = true
  try {
    polish.options = (await aiApi.polish(String(p.value.text), polish.instruction)).options
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    polish.loading = false
  }
}

const textDraft = ref('')
watch(
  () => p.value.text,
  (t) => (textDraft.value = String(t ?? '')),
  { immediate: true },
)
</script>

<template>
  <div :key="sel.ids.join(',')">
    <!-- 头部 -->
    <div class="panel-section head">
      <el-tag effect="plain">{{ typeLabel }}</el-tag>
      <el-input
        v-if="sel.count === 1"
        :model-value="p.name"
        placeholder="图层名称"
        class="name"
        @change="(v: string) => set({ name: v || undefined })"
      />
      <span v-else class="muted">已选 {{ sel.count }} 个</span>
    </div>

    <FlowProps v-if="sel.isFlowNode || sel.isConnector || (sel.count > 1 && store.docType === 'flowchart')" />
    <ChartProps v-if="sel.isChart" />
    <SwimlaneProps v-if="sel.isSwimlane" />

    <!-- PPT 进入动画（放映时按顺序点击出现） -->
    <div v-if="store.docType === 'ppt' && p.anim !== null && !sel.isConnector" class="panel-section">
      <div class="panel-title">
        动画
        <span v-if="p.anim && sel.count === 1" class="muted small">第 {{ p.animOrder }} 个出现</span>
      </div>
      <el-select :model-value="p.anim || ''" class="w-full" placeholder="无动画" @change="(v: any) => ed().setAnimation(v || null)">
        <el-option label="无动画" value="" />
        <el-option v-for="a in ANIM_EFFECTS" :key="a.value" :label="a.label" :value="a.value" />
      </el-select>
      <p class="tip">放映时点击鼠标或按 → 依次出现；顺序可在左侧「版式」面板的「本页动画」中调整。</p>
    </div>

    <!-- 分组 -->
    <div v-if="!sel.isConnector" class="panel-section group-sec">
      <div class="panel-title">
        分组
        <span v-if="sel.isGroup" class="muted small">含 {{ sel.childCount }} 个元素</span>
        <span v-else-if="sel.inGroup && sel.parentGroupName" class="muted small">位于「{{ sel.parentGroupName }}」</span>
      </div>
      <div class="ops">
        <el-button @click="ed().group()"><el-icon><FolderAdd /></el-icon>&nbsp;{{ sel.count > 1 ? '编成分组' : '单独成组' }}</el-button>
        <el-button v-if="sel.hasGroup" @click="ed().ungroup()">解散分组</el-button>
        <el-button v-if="sel.isGroup" @click="ed().enterGroup()">进入编辑</el-button>
        <el-button v-if="sel.isGroup" @click="ed().selectGroupChildren()">选中组内全部</el-button>
        <el-button v-if="sel.inGroup" @click="ed().moveOutOfGroup()">移出分组</el-button>
        <el-button v-if="sel.inGroup && sel.count === 1" @click="ed().selectParentGroup()">选中所在分组</el-button>
      </div>
    </div>

    <!-- 对齐 -->
    <div v-if="!sel.isConnector" class="panel-section">
      <div class="panel-title">对齐 <span class="muted small">{{ sel.count === 1 ? '相对画布' : '相对选区' }}</span></div>
      <div class="btn-row">
        <el-tooltip content="左对齐"><el-button text @click="ed().align('left')">⫷</el-button></el-tooltip>
        <el-tooltip content="水平居中"><el-button text @click="ed().align('hcenter')">⫼</el-button></el-tooltip>
        <el-tooltip content="右对齐"><el-button text @click="ed().align('right')">⫸</el-button></el-tooltip>
        <el-tooltip content="顶部对齐"><el-button text @click="ed().align('top')">⊤</el-button></el-tooltip>
        <el-tooltip content="垂直居中"><el-button text @click="ed().align('vcenter')">⊖</el-button></el-tooltip>
        <el-tooltip content="底部对齐"><el-button text @click="ed().align('bottom')">⊥</el-button></el-tooltip>
      </div>
      <div v-if="sel.count >= 3" class="btn-row">
        <el-button @click="ed().distribute('x')">水平等距</el-button>
        <el-button @click="ed().distribute('y')">垂直等距</el-button>
      </div>
    </div>

    <!-- 位置尺寸 -->
    <div v-if="!sel.isConnector" class="panel-section">
      <div class="panel-title">位置与尺寸</div>
      <div class="grid2">
        <el-input-number :model-value="p.x" :controls="false" class="w-full" @change="(v: any) => ed().setSelectionBox('x', v ?? 0)"><template #prefix>X</template></el-input-number>
        <el-input-number :model-value="p.y" :controls="false" class="w-full" @change="(v: any) => ed().setSelectionBox('y', v ?? 0)"><template #prefix>Y</template></el-input-number>
        <template v-if="sel.count === 1 && !sel.isGroup">
          <el-input-number :model-value="p.width" :min="1" :controls="false" class="w-full" @change="(v: any) => set({ width: v })"><template #prefix>W</template></el-input-number>
          <el-input-number v-if="!sel.isLine" :model-value="p.height" :min="1" :controls="false" class="w-full" :disabled="sel.isText" @change="(v: any) => set({ height: v })"><template #prefix>H</template></el-input-number>
        </template>
        <el-input-number v-if="sel.count === 1" :model-value="p.rotation" :controls="false" class="w-full" @change="(v: any) => set({ rotation: v ?? 0 })"><template #prefix>⟳</template></el-input-number>
      </div>
      <div v-if="sel.count === 1" class="row" style="margin-top: 8px">
        <el-checkbox :model-value="p.lockRatio" @change="(v: any) => set({ lockRatio: v })">锁定宽高比</el-checkbox>
        <el-checkbox v-if="sel.isText" :model-value="p.autoWidth" @change="(v: any) => set({ autoWidth: v })">自动宽度</el-checkbox>
      </div>
    </div>

    <!-- 文字 -->
    <div v-if="sel.isText" class="panel-section">
      <div class="panel-title">
        文字
        <el-popover v-model:visible="polish.open" placement="left" :width="300" trigger="click">
          <template #reference><el-button text type="primary" @click.capture="onPolishClick"><el-icon><MagicStick /></el-icon>&nbsp;AI 改写</el-button></template>
          <div class="row">
            <el-select v-model="polish.instruction" filterable allow-create style="flex: 1">
              <el-option v-for="i in INSTRUCTIONS" :key="i" :label="i" :value="i" />
            </el-select>
            <el-button type="primary" :loading="polish.loading" @click="doPolish">改写</el-button>
          </div>
          <div v-for="(o, i) in polish.options" :key="i" class="polish-opt" @click="set({ text: o }), (polish.open = false)">{{ o }}</div>
        </el-popover>
      </div>
      <el-input v-model="textDraft" type="textarea" :autosize="{ minRows: 2, maxRows: 6 }" @change="set({ text: textDraft })" />
      <el-select :model-value="p.fontFamily" class="w-full mt" placeholder="字体" @change="(v: any) => set({ fontFamily: v })">
        <el-option v-for="f in fonts" :key="f.value" :label="f.label" :value="f.value">
          <span :style="{ fontFamily: f.value }">{{ f.label }}</span>
        </el-option>
      </el-select>
      <!-- 字号 + 大小写 -->
      <div class="row mt">
        <el-input-number :model-value="p.fontSize" :min="4" :max="1000" style="flex: 1" controls-position="right" @change="(v: any) => set({ fontSize: v })" />
        <el-select :model-value="p.textCase" style="width: 96px; flex-shrink: 0" title="大小写" @change="(v: any) => set({ textCase: v })">
          <el-option label="Aa 原样" value="none" />
          <el-option label="AA 大写" value="upper" />
          <el-option label="aa 小写" value="lower" />
          <el-option label="Ab 首字母" value="title" />
        </el-select>
      </div>
      <!-- 字形：粗体 / 斜体 / 下划线 / 删除线，等宽铺满一行 -->
      <div class="seg-row">
        <el-button :type="p.fontWeight === 'bold' || p.fontWeight >= 600 ? 'primary' : ''" title="加粗" @click="set({ fontWeight: p.fontWeight === 'bold' || p.fontWeight >= 600 ? 'normal' : 'bold' })"><b>B</b></el-button>
        <el-button :type="p.italic ? 'primary' : ''" title="斜体" @click="set({ italic: !p.italic })"><i>I</i></el-button>
        <el-button :type="p.textDecoration === 'under' ? 'primary' : ''" title="下划线" @click="set({ textDecoration: p.textDecoration === 'under' ? 'none' : 'under' })"><u>U</u></el-button>
        <el-button :type="p.textDecoration === 'delete' ? 'primary' : ''" title="删除线" @click="set({ textDecoration: p.textDecoration === 'delete' ? 'none' : 'delete' })"><s>S</s></el-button>
      </div>
      <!-- 对齐方式，等宽铺满一行 -->
      <el-radio-group :model-value="p.textAlign" class="seg-row" @change="(v: any) => set({ textAlign: v })">
        <el-radio-button value="left">左对齐</el-radio-button>
        <el-radio-button value="center">居中</el-radio-button>
        <el-radio-button value="right">右对齐</el-radio-button>
        <el-radio-button value="justify">两端</el-radio-button>
      </el-radio-group>
      <div class="row">
        <label>行高</label>
        <el-slider :model-value="Number(p.lineHeight?.toFixed?.(2) ?? 1.3)" :min="0.8" :max="3" :step="0.05" style="flex: 1" @change="(v: any) => set({ lineHeight: v })" />
      </div>
      <div class="row">
        <label>字距</label>
        <el-slider :model-value="p.letterSpacing" :min="-10" :max="100" style="flex: 1" @change="(v: any) => set({ letterSpacing: v })" />
      </div>
      <div class="panel-title mt">文字颜色</div>
      <FillEditor :value="p.fill" :allow-none="false" :allow-image="false" @change="(f) => set({ fill: f })" />
    </div>

    <!-- 3D 立体字 -->
    <div v-if="sel.isText" class="panel-section">
      <div class="panel-title">
        3D 立体
        <el-switch :model-value="!!t3d" @change="(v: any) => set3D(v ? {} : null)" />
      </div>
      <template v-if="t3d">
        <div class="row">
          <label>厚度</label>
          <el-slider :model-value="t3d.depth" :min="1" :max="80" :step="0.5" style="flex: 1" @change="(v: any) => set3D({ depth: v })" />
        </div>
        <div class="row">
          <label>方向</label>
          <div class="dirs">
            <el-button v-for="d in DIRS" :key="d.a" :type="Math.round(t3d.angle) === d.a ? 'primary' : ''" @click="set3D({ angle: d.a })">{{ d.l }}</el-button>
          </div>
        </div>
        <div class="row">
          <label>角度</label>
          <el-slider :model-value="t3d.angle" :min="0" :max="359" style="flex: 1" @change="(v: any) => set3D({ angle: v })" />
        </div>
        <div class="row">
          <label>侧面</label>
          <el-color-picker :model-value="t3d.color" @change="(c: any) => c && set3D({ color: c })" />
          <span class="muted small-label">渐暗</span>
          <el-slider :model-value="t3d.shade" :min="0" :max="1" :step="0.05" style="flex: 1" @change="(v: any) => set3D({ shade: v })" />
        </div>
        <div class="row">
          <label>投影</label>
          <el-switch :model-value="t3d.soft" @change="(v: any) => set3D({ soft: v })" />
          <el-color-picker v-if="t3d.soft" :model-value="t3d.softColor ?? 'rgba(0,0,0,0.35)'" show-alpha @change="(c: any) => c && set3D({ softColor: c })" />
        </div>
      </template>
      <p v-else class="tip">开启后由多层阴影叠出立体侧面，可调厚度、方向和侧面颜色；左侧「文字」面板有 8 种立体字预设。</p>
    </div>

    <!-- 填充 -->
    <div v-if="!sel.isText && !sel.isLine && !sel.isGroup && !special" class="panel-section">
      <div class="panel-title">{{ sel.isImage ? '图片' : '填充' }}</div>
      <FillEditor :value="p.fill" @change="(f) => set({ fill: f })" />
    </div>

    <!-- 形状蒙版 -->
    <div v-if="isShape && sel.isImage" class="panel-section">
      <div class="panel-title">形状蒙版</div>
      <div class="mask-grid">
        <el-button v-for="m in MASKS" :key="m.label" @click="ed().convertShape(m.tag, m.extra)">{{ m.label }}</el-button>
      </div>
    </div>

    <!-- 形状参数 -->
    <div v-if="!special && (supportsRadius || sel.tag === 'Star' || sel.tag === 'Polygon' || sel.tag === 'Arrow')" class="panel-section">
      <div class="panel-title">形状</div>
      <div v-if="supportsRadius" class="row">
        <label>圆角</label>
        <el-slider :model-value="p.cornerRadius" :min="0" :max="Math.max(10, Math.round(Math.min(p.width, p.height) / 2))" style="flex: 1" @change="(v: any) => set({ cornerRadius: v })" />
      </div>
      <div v-if="sel.tag === 'Polygon'" class="row">
        <label>边数</label>
        <el-input-number :model-value="p.sides" :min="3" :max="20" @change="(v: any) => set({ sides: v })" />
      </div>
      <template v-if="sel.tag === 'Star'">
        <div class="row">
          <label>角数</label>
          <el-input-number :model-value="p.corners" :min="3" :max="30" @change="(v: any) => set({ corners: v })" />
        </div>
        <div class="row">
          <label>内径</label>
          <el-slider :model-value="p.innerRadius" :min="0.1" :max="1" :step="0.05" style="flex: 1" @change="(v: any) => set({ innerRadius: v })" />
        </div>
      </template>
      <template v-if="sel.tag === 'Arrow'">
        <div class="row">
          <label>起点</label>
          <el-select :model-value="p.startArrow" @change="(v: any) => set({ startArrow: v })">
            <el-option v-for="a in ['none', 'arrow', 'angle', 'triangle', 'circle', 'square', 'mark']" :key="a" :label="a" :value="a" />
          </el-select>
        </div>
        <div class="row">
          <label>终点</label>
          <el-select :model-value="p.endArrow" @change="(v: any) => set({ endArrow: v })">
            <el-option v-for="a in ['none', 'arrow', 'angle', 'triangle', 'circle', 'square', 'mark']" :key="a" :label="a" :value="a" />
          </el-select>
        </div>
      </template>
    </div>

    <!-- 描边 -->
    <div v-if="!sel.isGroup && !special" class="panel-section">
      <div class="panel-title">描边</div>
      <div class="row">
        <el-color-picker :model-value="stroke" show-alpha @change="setStroke" />
        <el-input-number :model-value="p.strokeWidth" :min="0" :max="200" controls-position="right" class="w-full" @change="(v: any) => set({ strokeWidth: v })" />
        <el-checkbox :model-value="!!p.dashPattern?.length" @change="(v: any) => set({ dashPattern: v ? [Math.max(4, p.strokeWidth * 3), Math.max(3, p.strokeWidth * 2)] : undefined })">虚线</el-checkbox>
      </div>
    </div>

    <!-- 效果 -->
    <div class="panel-section">
      <div class="panel-title">效果</div>
      <div class="row">
        <label>透明度</label>
        <el-slider :model-value="Math.round(p.opacity * 100)" :min="0" :max="100" style="flex: 1" @change="(v: any) => set({ opacity: v / 100 })" />
      </div>
      <div class="row">
        <label>模糊</label>
        <el-slider :model-value="p.blur" :min="0" :max="60" style="flex: 1" @change="(v: any) => set({ blur: v || undefined })" />
      </div>
      <p v-if="t3d" class="tip">已开启 3D 立体，阴影由「3D 立体」设置控制。</p>
      <div v-if="!t3d" class="row">
        <label>阴影</label>
        <el-switch :model-value="shadow.enabled" @change="(v: any) => setShadow({ enabled: v })" />
        <el-color-picker v-if="shadow.enabled" :model-value="shadow.color" show-alpha @change="(c: any) => setShadow({ color: c ?? 'rgba(0,0,0,0.3)' })" />
      </div>
      <div v-if="shadow.enabled && !t3d" class="grid3">
        <el-input-number :model-value="shadow.x" :controls="false" @change="(v: any) => setShadow({ x: v ?? 0 })"><template #prefix>X</template></el-input-number>
        <el-input-number :model-value="shadow.y" :controls="false" @change="(v: any) => setShadow({ y: v ?? 0 })"><template #prefix>Y</template></el-input-number>
        <el-input-number :model-value="shadow.blur" :min="0" :controls="false" @change="(v: any) => setShadow({ blur: v ?? 0 })"><template #prefix>糊</template></el-input-number>
      </div>
    </div>

    <!-- 操作 -->
    <div class="panel-section">
      <div class="panel-title">图层操作</div>
      <div class="ops">
        <el-tooltip content="置顶"><el-button @click="ed().arrange('top')"><el-icon><Top /></el-icon></el-button></el-tooltip>
        <el-tooltip content="上移一层"><el-button @click="ed().arrange('up')"><el-icon><ArrowUp /></el-icon></el-button></el-tooltip>
        <el-tooltip content="下移一层"><el-button @click="ed().arrange('down')"><el-icon><ArrowDown /></el-icon></el-button></el-tooltip>
        <el-tooltip content="置底"><el-button @click="ed().arrange('bottom')"><el-icon><Bottom /></el-icon></el-button></el-tooltip>
        <el-tooltip content="水平翻转"><el-button @click="ed().flip('x')">⇋</el-button></el-tooltip>
        <el-tooltip content="垂直翻转"><el-button @click="ed().flip('y')">⇵</el-button></el-tooltip>
      </div>
      <div class="ops">
        <el-button @click="ed().duplicate()"><el-icon><CopyDocument /></el-icon>&nbsp;副本</el-button>
        <el-button @click="ed().toggleLock()"><el-icon><Lock /></el-icon>&nbsp;{{ p.locked ? '解锁' : '锁定' }}</el-button>
        <el-tooltip :content="p.locked ? '已锁定，请先解锁' : '删除'">
          <el-button type="danger" plain :disabled="p.locked" @click="ed().deleteSelected()"><el-icon><Delete /></el-icon></el-button>
        </el-tooltip>
      </div>
      <div v-if="p.locked" class="lock-tip"><el-icon><Lock /></el-icon>&nbsp;已锁定：不能移动、缩放或删除，点「解锁」后再编辑</div>
    </div>
  </div>
</template>

<style scoped>
.lock-tip {
  display: flex;
  align-items: center;
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-color-warning);
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name {
  flex: 1;
}
.small {
  font-weight: normal;
}
.mt {
  margin-top: 8px;
}
/* 等宽分段按钮行：每个按钮平分宽度，不换行 */
.seg-row {
  display: flex;
  width: 100%;
  gap: 8px;
  margin-bottom: 14px;
}
.seg-row > .el-button,
.seg-row :deep(.el-radio-button) {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.seg-row.el-radio-group {
  gap: 0;
}
.seg-row :deep(.el-radio-button__inner) {
  width: 100%;
  padding-left: 0;
  padding-right: 0;
}
.btn-row {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}
.btn-row .el-button {
  font-size: 16px;
  padding: 4px 8px;
  margin: 0;
}
.mask-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.mask-grid .el-button {
  margin: 0;
}
.ops {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.ops .el-button {
  margin: 0;
}
.polish-opt {
  padding: 8px;
  margin-top: 6px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
  line-height: 1.5;
}
.polish-opt:hover {
  background: var(--drop-bg);
}
.dirs {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 4px;
  flex: 1;
}
.dirs .el-button {
  margin: 0;
  padding: 0;
}
.small-label {
  font-size: 12px;
  white-space: nowrap;
}
</style>
