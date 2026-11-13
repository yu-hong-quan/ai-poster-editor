<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import type { LayerNode } from '@/core/types'

const store = useEditorStore()
const selected = computed(() => new Set(store.selection?.ids ?? []))
const expanded = ref(new Set<number>())
const editing = ref<number | null>(null)
const editName = ref('')

const ICONS: Record<string, string> = {
  Text: 'T',
  Rect: '▭',
  Ellipse: '◯',
  Polygon: '⬡',
  Star: '☆',
  Line: '╱',
  Arrow: '→',
  Image: '',
  Group: '▣',
  Box: '▣',
}

/** 使用 Element Plus 图标的图层类型 */
const ICON_COMP: Record<string, string> = { Image: 'Picture', Flow: 'Share', Connector: 'Connection' }

const isGroup = (n: LayerNode) => !!n.children

interface Row {
  node: LayerNode
  depth: number
  parentId: number | null
}
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const walk = (list: LayerNode[], depth: number, parentId: number | null) => {
    for (const n of list) {
      out.push({ node: n, depth, parentId })
      if (n.children && expanded.value.has(n.id)) walk(n.children, depth + 1, n.id)
    }
  }
  walk(store.layers, 0, null)
  return out
})

/** 选中组内元素时自动展开它的所有上级分组 */
watch(
  () => [store.selection?.ids, store.layers] as const,
  () => {
    const ids = new Set(store.selection?.ids ?? [])
    if (!ids.size) return
    const next = new Set(expanded.value)
    const walk = (list: LayerNode[], path: number[]): boolean => {
      let hit = false
      for (const n of list) {
        if (ids.has(n.id)) {
          path.forEach((p) => next.add(p))
          hit = true
        }
        if (n.children && walk(n.children, [...path, n.id])) hit = true
      }
      return hit
    }
    walk(store.layers, [])
    if (next.size !== expanded.value.size) expanded.value = next
  },
)

function toggleExpand(id: number) {
  const s = new Set(expanded.value)
  s.has(id) ? s.delete(id) : s.add(id)
  expanded.value = s
}
function expandAll(open: boolean) {
  const s = new Set<number>()
  if (open) {
    const walk = (list: LayerNode[]) => list.forEach((n) => n.children && (s.add(n.id), walk(n.children)))
    walk(store.layers)
  }
  expanded.value = s
}

function onClick(e: MouseEvent, n: LayerNode) {
  getEditor().selectById(n.id, e.shiftKey || e.ctrlKey || e.metaKey)
}

function startRename(n: LayerNode) {
  editing.value = n.id
  editName.value = n.name
}
function finishRename() {
  if (editing.value != null) getEditor().rename(editing.value, editName.value.trim())
  editing.value = null
}

// ---------------- 拖拽：上/下半区 = 排在它前/后，分组行中间区 = 放入分组
type DropMode = 'before' | 'after' | 'inside'
const dragId = ref<number | null>(null)
const dropHint = ref<{ id: number; mode: DropMode } | null>(null)

function onDragStart(e: DragEvent, n: LayerNode) {
  dragId.value = n.id
  e.dataTransfer?.setData('text/plain', String(n.id))
}
function onDragOver(e: DragEvent, n: LayerNode) {
  if (dragId.value == null || dragId.value === n.id) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const ratio = (e.clientY - rect.top) / rect.height
  let mode: DropMode = ratio < 0.5 ? 'before' : 'after'
  if (isGroup(n) && ratio > 0.25 && ratio < 0.75) mode = 'inside'
  dropHint.value = { id: n.id, mode }
}
function onDrop() {
  const hint = dropHint.value
  if (dragId.value != null && hint) {
    const ed = getEditor()
    if (hint.mode === 'inside') {
      ed.moveIntoGroup(dragId.value, hint.id)
      expanded.value = new Set([...expanded.value, hint.id])
    } else {
      // 面板从上到下 = 图层从顶到底，排在某行"上方"等于它之后（更高层）
      ed.moveLayer(dragId.value, hint.id, hint.mode === 'before')
    }
  }
  dragId.value = null
  dropHint.value = null
}

const sel = computed(() => store.selection)
</script>

<template>
  <div class="layers">
    <div class="toolbar">
      <el-tooltip content="把选中元素编成分组 (Ctrl+G)">
        <el-button :disabled="!sel" @click="getEditor().group()"><el-icon><FolderAdd /></el-icon>&nbsp;分组</el-button>
      </el-tooltip>
      <el-tooltip content="解散选中的分组 (Ctrl+Shift+G)">
        <el-button :disabled="!sel?.hasGroup" @click="getEditor().ungroup()">解散</el-button>
      </el-tooltip>
      <el-tooltip content="移出所在分组">
        <el-button :disabled="!sel?.inGroup" @click="getEditor().moveOutOfGroup()">移出</el-button>
      </el-tooltip>
      <el-dropdown trigger="click" @command="(c: string) => (c === 'open' ? expandAll(true) : c === 'close' ? expandAll(false) : getEditor().ungroupAll())">
        <el-button text><el-icon><MoreFilled /></el-icon></el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="open">展开全部分组</el-dropdown-item>
            <el-dropdown-item command="close">折叠全部分组</el-dropdown-item>
            <el-dropdown-item command="ungroupAll" divided>解散全部分组</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <div v-if="!rows.length" class="empty muted">画布上还没有元素</div>
    <div
      v-for="{ node: n, depth } in rows"
      :key="n.id"
      class="layer"
      :class="{
        active: selected.has(n.id),
        hidden: !n.visible,
        group: isGroup(n),
        'drop-before': dropHint?.id === n.id && dropHint.mode === 'before',
        'drop-after': dropHint?.id === n.id && dropHint.mode === 'after',
        'drop-inside': dropHint?.id === n.id && dropHint.mode === 'inside',
      }"
      :style="{ paddingLeft: 8 + depth * 16 + 'px' }"
      draggable="true"
      @dragstart="onDragStart($event, n)"
      @dragover.prevent="onDragOver($event, n)"
      @dragleave="dropHint = null"
      @drop.prevent="onDrop"
      @click="onClick($event, n)"
      @dblclick="startRename(n)"
    >
      <span class="caret" @click.stop="isGroup(n) && toggleExpand(n.id)">
        <template v-if="isGroup(n)">{{ expanded.has(n.id) ? '▾' : '▸' }}</template>
      </span>
      <span class="icon">
        <el-icon v-if="isGroup(n)"><component :is="expanded.has(n.id) ? 'FolderOpened' : 'Folder'" /></el-icon>
        <el-icon v-else-if="ICON_COMP[n.tag]"><component :is="ICON_COMP[n.tag]" /></el-icon>
        <template v-else>{{ ICONS[n.tag] ?? '◇' }}</template>
      </span>
      <el-input v-if="editing === n.id" v-model="editName" autofocus @blur="finishRename" @keydown.enter="finishRename" @click.stop />
      <span v-else class="lname">
        {{ n.name }}
        <span v-if="isGroup(n)" class="count">{{ n.children!.length }}</span>
      </span>
      <span class="actions" @click.stop>
        <el-tooltip v-if="isGroup(n)" content="进入分组编辑"><el-icon @click="getEditor().enterGroup(n.id)"><Edit /></el-icon></el-tooltip>
        <el-icon :class="{ on: n.locked }" @click="getEditor().toggleLock(n.id)"><component :is="n.locked ? 'Lock' : 'Unlock'" /></el-icon>
        <el-icon :class="{ on: !n.visible }" @click="getEditor().toggleVisible(n.id)"><component :is="n.visible ? 'View' : 'Hide'" /></el-icon>
      </span>
    </div>
    <p class="tip pad">
      拖到行的上/下边缘调整层级；拖到分组行中间放入该分组；拖到分组外即移出。双击重命名，Shift 点击多选。锁定/隐藏分组会作用于组内全部元素。
    </p>
  </div>
</template>

<style scoped>
.layers {
  padding-bottom: 6px;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  background: var(--panel);
  z-index: 1;
}
.toolbar .el-button {
  margin: 0;
}
.toolbar .el-dropdown {
  margin-left: auto;
}
.empty {
  padding: 30px;
  text-align: center;
}
.layer {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding-right: 10px;
  cursor: pointer;
  border: 2px solid transparent;
  border-left: none;
  border-right: none;
}
.layer:hover {
  background: var(--hover);
}
.layer.active {
  background: var(--active-strong);
}
.layer.group .lname {
  font-weight: 600;
}
.layer.hidden .lname,
.layer.hidden .icon {
  opacity: 0.4;
}
.layer.drop-before {
  border-top-color: var(--primary);
}
.layer.drop-after {
  border-bottom-color: var(--primary);
}
.layer.drop-inside {
  background: var(--drop-bg);
  outline: 1px dashed var(--primary);
}
.caret {
  width: 12px;
  color: var(--muted);
  font-size: 11px;
}
.icon {
  width: 18px;
  display: flex;
  justify-content: center;
  color: var(--label);
}
.lname {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.count {
  font-weight: normal;
  font-size: 11px;
  color: var(--muted);
  background: var(--hover);
  border-radius: 8px;
  padding: 0 6px;
  margin-left: 4px;
}
.actions {
  display: flex;
  gap: 8px;
  color: var(--muted);
  visibility: hidden;
}
.actions .on {
  visibility: visible;
  color: var(--text);
}
.layer:hover .actions,
.layer .actions:has(.on) {
  visibility: visible;
}
.pad {
  padding: 10px 14px;
}
</style>
