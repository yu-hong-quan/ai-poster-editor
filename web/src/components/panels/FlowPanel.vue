<script setup lang="ts">
import { computed } from 'vue'
import { ElMessageBox } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { FLOW_SHAPES, type FlowShapeDef } from '@/core/flowShapes'
import { FLOW_EXAMPLES } from '@/core/flowExamples'
import type { FlowSpec } from '@/core/flow'
import { exportDrawio } from '@/core/drawio'
import { ElMessage } from 'element-plus'

const store = useEditorStore()
const basic = FLOW_SHAPES.filter((s) => s.group === 'flow')
const industrial = FLOW_SHAPES.filter((s) => s.group === 'industrial')

/** 图形预览：缩放到 44×34 的 SVG */
function preview(s: FlowShapeDef) {
  const k = Math.min(44 / s.w, 34 / s.h)
  const w = s.w * k,
    h = s.h * k
  return { d: s.path(s.w, s.h), view: `-3 -3 ${s.w + 6} ${s.h + 6}`, w, h }
}

/** 点击：选中了节点则在其右侧/下方添加并连线，否则放在视图中心 */
function add(key: string) {
  const ed = getEditor()
  const sel = ed.selected[0]
  // 工艺流程习惯从左到右，普通流程图从上到下
  if (sel && store.selection?.isFlowNode) ed.flow.addNext(sel, isIndustrial(key) ? 'right' : 'down', key)
  else ed.addFlowNode(key)
}
const isIndustrial = (key: string) => industrial.some((s) => s.key === key)

function onDragStart(e: DragEvent, key: string) {
  e.dataTransfer?.setData('text/flow-shape', key)
}

const connecting = computed(() => store.connectMode)

async function toDrawio() {
  try {
    await exportDrawio(getEditor(), store.forEachPage, store.title || 'flowchart')
    ElMessage.success('已导出 .drawio 文件，可在 draw.io（diagrams.net）中打开，并可另存为 Visio')
  } catch (e: any) {
    ElMessage.error('导出失败：' + e.message)
  }
}

async function loadExample(spec: FlowSpec, name: string) {
  if (getEditor().frame.children.length) {
    try {
      await ElMessageBox.confirm(`载入示例「${name}」会替换当前页内容（可撤销），继续吗？`, '载入示例', { type: 'info' })
    } catch {
      return
    }
  }
  getEditor().flow.buildFromSpec(spec, { replace: true })
}
</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">连线与排版</div>
      <div class="tools">
        <el-button :type="connecting ? 'primary' : ''" @click="getEditor().setConnectMode(!connecting)">
          <el-icon><Connection /></el-icon>&nbsp;{{ connecting ? '退出连线' : '连线工具' }}
        </el-button>
        <el-dropdown trigger="click" @command="(d: 'TB' | 'LR') => getEditor().flow.autoLayout(d)">
          <el-button><el-icon><Operation /></el-icon>&nbsp;自动排版</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="TB">从上到下</el-dropdown-item>
              <el-dropdown-item command="LR">从左到右</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
      <div class="tools mt">
        <el-dropdown trigger="click" @command="(o: 'horizontal' | 'vertical') => getEditor().addSwimlane(o)">
          <el-button><el-icon><Grid /></el-icon>&nbsp;泳道图</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="horizontal">横向泳道（标题在左）</el-dropdown-item>
              <el-dropdown-item command="vertical">纵向泳道（标题在上）</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button @click="toDrawio"><el-icon><Download /></el-icon>&nbsp;导出 draw.io</el-button>
      </div>
      <p v-if="connecting" class="tip hl">
        {{ store.connectFrom ? '再点击目标节点完成连线' : '点击起点节点' }}；点在节点边缘会吸附到该边的连接点 · Esc 退出
      </p>
      <p v-else class="tip">选中一个节点后点击下方图形，会自动添加到其后并连线；也可选中多个节点在右侧「依次连接」。</p>
    </div>

    <div class="panel-section">
      <div class="panel-title">流程图</div>
      <div class="shape-grid">
        <div v-for="s in basic" :key="s.key" class="shape" :title="s.label" draggable="true" @dragstart="onDragStart($event, s.key)" @click="add(s.key)">
          <svg :viewBox="preview(s).view" :width="preview(s).w" :height="preview(s).h">
            <path :d="preview(s).d" :fill="s.fill" class="pv-flow" :stroke-width="Math.max(s.w, s.h) / 40" />
          </svg>
          <span>{{ s.label }}</span>
        </div>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">工业流程图（P&amp;ID）</div>
      <div class="shape-grid">
        <div v-for="s in industrial" :key="s.key" class="shape" :title="s.label" draggable="true" @dragstart="onDragStart($event, s.key)" @click="add(s.key)">
          <svg :viewBox="preview(s).view" :width="preview(s).w" :height="preview(s).h">
            <path :d="preview(s).d" class="pv-ind" :stroke-width="Math.max(s.w, s.h) / 40" />
          </svg>
          <span>{{ s.label }}</span>
        </div>
      </div>
      <p class="tip">工艺管线请选中连线后在右侧切换为「工艺管线 / 信号线 / 公用工程」样式。</p>
    </div>

    <div class="panel-section">
      <div class="panel-title">示例</div>
      <div v-for="ex in FLOW_EXAMPLES" :key="ex.name" class="example" @click="loadExample(ex.spec, ex.name)">
        <el-icon><Share /></el-icon> {{ ex.name }}
        <span class="muted">{{ ex.desc }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tools.mt {
  margin-top: 8px;
}
.tools {
  display: flex;
  gap: 6px;
}
.tools .el-button {
  margin: 0;
}
.hl {
  color: var(--primary);
}
.shape-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}
.shape {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  height: 66px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
  font-size: 11px;
  color: var(--label);
  text-align: center;
  line-height: 1.1;
}
.shape svg {
  flex-shrink: 0;
}
/* 预览图形跟随主题：描边用文字色，工业符号底色用卡片色 */
.pv-flow {
  stroke: var(--sketch-strong);
}
.pv-ind {
  stroke: currentColor;
  fill: var(--card-bg);
}
.shape:hover {
  color: var(--primary);
  background: var(--active-strong);
}
.example {
  padding: 8px 10px;
  margin-bottom: 6px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
}
.example .muted {
  margin-left: auto;
  font-size: 12px;
}
.example:hover {
  background: var(--active-strong);
}
</style>
