<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import HandIcon from './icons/HandIcon.vue'
import { ElMessage } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { uploadFile } from '@/api'
import { bindGestures } from '@/core/gestures'

const emit = defineEmits<{ ready: [view: HTMLElement] }>()
const store = useEditorStore()
const view = ref<HTMLElement>()
const dragOver = ref(false)

const menu = ref({ show: false, x: 0, y: 0 })

onMounted(() => emit('ready', view.value!))

// 编辑器就绪后绑定手势；长按弹出与右键相同的菜单
let unbindGestures: (() => void) | undefined
watch(
  () => store.ready,
  (ready) => {
    if (!ready || unbindGestures) return
    unbindGestures = bindGestures(getEditor(), view.value!, {
      onLongPress: (x, y) => (menu.value = { show: true, x: Math.min(x, window.innerWidth - 200), y: Math.min(y, window.innerHeight - 360) }),
    })
  },
)
onBeforeUnmount(() => unbindGestures?.())

function onContextMenu(e: MouseEvent) {
  e.preventDefault()
  menu.value = { show: true, x: e.clientX, y: e.clientY }
}
function closeMenu() {
  menu.value.show = false
}
/** 紧凑布局下点画布时收起浮动的左侧面板 */
function onCanvasPointerDown() {
  closeMenu()
  if (store.compact && store.leftTab) store.leftTab = ''
}
function run(fn: (ed: ReturnType<typeof getEditor>) => void) {
  fn(getEditor())
  closeMenu()
}

// 拖拽图片文件到画布
async function onDrop(e: DragEvent) {
  dragOver.value = false
  const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'))
  const url = e.dataTransfer?.getData('text/poster-image')
  const flowKey = e.dataTransfer?.getData('text/flow-shape')
  if (flowKey) {
    const ed = getEditor()
    const p = ed.clientToFrame(e.clientX, e.clientY)
    const ui = ed.addFlowNode(flowKey, p)
    ui.x = (ui.x ?? 0) - (ui.width ?? 0) / 2
    ui.y = (ui.y ?? 0) - (ui.height ?? 0) / 2
    return
  }
  try {
    if (url) await getEditor().addImage(url)
    for (const f of files) await getEditor().addImage(await uploadFile(f, f.name))
  } catch (err: any) {
    ElMessage.error('添加图片失败：' + err.message)
  }
}
</script>

<template>
  <div
    class="canvas-wrap"
    :class="{ hand: store.handMode }"
    @contextmenu="onContextMenu"
    @pointerdown="onCanvasPointerDown"
    @dragover.prevent="dragOver = true"
    @dragleave="dragOver = false"
    @drop.prevent="onDrop"
  >
    <div ref="view" class="leafer-view"></div>
    <div v-if="dragOver" class="drop-mask">松开鼠标添加图片</div>
    <!-- 全屏时顶栏不可见，提供悬浮工具栏（不使用下拉等会传送到 body 的组件，否则全屏内看不到） -->
    <div v-if="store.canvasFullscreen" class="fs-bar" @pointerdown.stop>
      <el-tooltip content="选择 V" :teleported="false"><el-button text class="guest-allow" :class="{ on: !store.handMode }" @click="getEditor().setHandMode(false)"><el-icon><Pointer /></el-icon></el-button></el-tooltip>
      <el-tooltip content="抓手 H" :teleported="false"><el-button text class="guest-allow" :class="{ on: store.handMode }" @click="getEditor().setHandMode(!store.handMode)"><el-icon><HandIcon /></el-icon></el-button></el-tooltip>
      <span class="sep"></span>
      <el-tooltip content="撤销" :teleported="false"><el-button text :disabled="!store.canUndo" @click="getEditor().undo()"><el-icon><RefreshLeft /></el-icon></el-button></el-tooltip>
      <el-tooltip content="重做" :teleported="false"><el-button text :disabled="!store.canRedo" @click="getEditor().redo()"><el-icon><RefreshRight /></el-icon></el-button></el-tooltip>
      <span class="sep"></span>
      <el-button text class="guest-allow" @click="getEditor().zoomOut()"><el-icon><ZoomOut /></el-icon></el-button>
      <el-button text class="zoom guest-allow" @click="getEditor().zoomFit()">{{ Math.round(store.zoom * 100) }}%</el-button>
      <el-button text class="guest-allow" @click="getEditor().zoomIn()"><el-icon><ZoomIn /></el-icon></el-button>
      <span class="sep"></span>
      <el-button text class="guest-allow" @click="store.toggleCanvasFullscreen()"><el-icon><Close /></el-icon>&nbsp;退出全屏</el-button>
    </div>
    <!-- 紧凑布局：打开属性 / 图层抽屉 -->
    <el-button
      v-if="store.compact && !store.canvasFullscreen"
      class="props-toggle"
      :type="store.selection ? 'primary' : ''"
      @pointerdown.stop
      @click="store.rightOpen = !store.rightOpen"
    >
      <el-icon><Operation /></el-icon>&nbsp;{{ store.selection ? '属性' : '画布' }}
    </el-button>
    <div v-if="store.handMode" class="mode-tip">抓手模式：拖动平移画布 · 按 V 返回选择</div>
    <div v-if="store.connectMode" class="mode-tip conn">
      连线模式：{{ store.connectFrom ? '点击目标节点' : '点击起点节点' }} · Esc 退出
    </div>
    <div v-if="!store.ready" class="loading">加载中…</div>

    <ul v-if="menu.show" class="ctx-menu" :style="{ left: menu.x + 'px', top: menu.y + 'px' }" @pointerdown.stop>
      <template v-if="store.selection">
        <li @click="run((e) => e.copy())">复制<span>Ctrl+C</span></li>
        <li @click="run((e) => e.cut())">剪切<span>Ctrl+X</span></li>
        <li @click="run((e) => e.duplicate())">创建副本<span>Ctrl+D</span></li>
        <li @click="run((e) => e.deleteSelected())">删除<span>Del</span></li>
        <hr />
        <li @click="run((e) => e.arrange('top'))">置于顶层</li>
        <li @click="run((e) => e.arrange('up'))">上移一层<span>Ctrl+]</span></li>
        <li @click="run((e) => e.arrange('down'))">下移一层<span>Ctrl+[</span></li>
        <li @click="run((e) => e.arrange('bottom'))">置于底层</li>
        <hr />
        <li @click="run((e) => e.group())">编成分组<span>Ctrl+G</span></li>
        <li v-if="store.selection.hasGroup" @click="run((e) => e.ungroup())">解散分组<span>Ctrl+Shift+G</span></li>
        <li v-if="store.selection.isGroup" @click="run((e) => e.enterGroup())">进入分组编辑<span>双击</span></li>
        <li v-if="store.selection.isGroup" @click="run((e) => e.selectGroupChildren())">选中组内全部</li>
        <li v-if="store.selection.inGroup" @click="run((e) => e.moveOutOfGroup())">移出分组</li>
        <li v-if="store.selection.inGroup && store.selection.count === 1" @click="run((e) => e.selectParentGroup())">选中所在分组</li>
        <li @click="run((e) => e.toggleLock())">{{ store.selection.props.locked ? '解锁' : '锁定' }}<span>Ctrl+L</span></li>
        <li @click="run((e) => e.flip('x'))">水平翻转</li>
        <li @click="run((e) => e.flip('y'))">垂直翻转</li>
      </template>
      <template v-else>
        <li :class="{ disabled: !getEditor().hasClipboard() }" @click="run((e) => e.paste())">粘贴<span>Ctrl+V</span></li>
        <li @click="run((e) => e.selectAll())">全选<span>Ctrl+A</span></li>
        <li @click="run((e) => e.zoomFit())">适应画布<span>Ctrl+0</span></li>
      </template>
    </ul>
  </div>
</template>

<style scoped>
.canvas-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  background: var(--canvas-bg);
  background-image: radial-gradient(var(--dot) 1px, transparent 1px);
  background-size: 20px 20px;
}
.leafer-view {
  position: absolute;
  inset: 0;
  /* 手势交给画布处理，阻止浏览器滚动 / 整页缩放 */
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.canvas-wrap.hand .leafer-view {
  cursor: grab;
}
.canvas-wrap.hand .leafer-view:active {
  cursor: grabbing;
}
.props-toggle {
  position: absolute;
  right: 14px;
  top: 14px;
  z-index: 20;
  box-shadow: 0 4px 14px var(--shadow);
}
.fs-bar {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 10px;
  border-radius: 12px;
  background: var(--overlay-bg);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
}
.fs-bar .el-button {
  margin: 0;
  font-size: 16px;
}
.fs-bar .el-button.on {
  color: var(--primary);
  background: var(--active-strong);
}
.fs-bar .zoom {
  min-width: 64px;
  font-size: 14px;
}
.fs-bar .sep {
  width: 1px;
  height: 20px;
  margin: 0 6px;
  background: var(--border);
}
/* 全屏时提示条下移，避开工具栏 */
.fs-bar ~ .mode-tip {
  top: 72px;
}
.mode-tip.conn {
  background: rgba(79, 124, 255, 0.9);
}
.mode-tip {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  border-radius: 14px;
  font-size: 12px;
  color: #fff;
  background: rgba(0, 0, 0, 0.6);
  pointer-events: none;
}
.drop-mask,
.loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  color: var(--primary);
  background: rgba(79, 124, 255, 0.08);
  border: 2px dashed var(--primary);
  pointer-events: none;
}
.loading {
  border: none;
  background: var(--canvas-bg);
  color: var(--muted);
}
.ctx-menu {
  position: fixed;
  z-index: 3000;
  margin: 0;
  padding: 6px 0;
  list-style: none;
  min-width: 210px;
  font-size: 14px;
  background: var(--card-bg);
  border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.15);
}
.ctx-menu li {
  display: flex;
  justify-content: space-between;
  padding: 9px 16px;
  cursor: pointer;
}
.ctx-menu li span {
  color: var(--muted);
  font-size: 12px;
}
.ctx-menu li:hover {
  background: var(--hover);
}
.ctx-menu li.disabled {
  color: #bbb;
  pointer-events: none;
}
.ctx-menu hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 4px 0;
}
</style>
