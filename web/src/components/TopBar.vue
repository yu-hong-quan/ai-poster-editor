<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { GESTURE_LIST, SHORTCUT_LIST } from '@/core/shortcuts'
import ExportDialog from './dialogs/ExportDialog.vue'
import PresentMode from './dialogs/PresentMode.vue'
import PosterListDialog from './dialogs/PosterListDialog.vue'
import NewPosterDialog from './dialogs/NewPosterDialog.vue'
import SaveTemplateDialog from './dialogs/SaveTemplateDialog.vue'
import SavePosterDialog from './dialogs/SavePosterDialog.vue'
import type { PosterDoc } from '@/core/types'

const store = useEditorStore()
const showExport = ref(false)
const showList = ref(false)
const showNew = ref(false)
const showKeys = ref(false)
const showSaveTemplate = ref(false)
const fileInput = ref<HTMLInputElement>()

async function confirmDiscard() {
  if (!store.dirty) return true
  try {
    await ElMessageBox.confirm('当前作品有未保存的修改，继续将丢失这些修改。', '提示', { type: 'warning', confirmButtonText: '继续', cancelButtonText: '取消' })
    return true
  } catch {
    return false
  }
}

async function onNew() {
  if (await confirmDiscard()) showNew.value = true
}
async function onOpenList() {
  showList.value = true
}

function onSaveTemplate() {
  showSaveTemplate.value = true
}

function exportJson() {
  const blob = new Blob([JSON.stringify(store.getDoc(), null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${store.title || 'poster'}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

async function importJson(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file || !(await confirmDiscard())) return
  try {
    const doc = JSON.parse(await file.text()) as PosterDoc
    await store.loadDoc(doc, { title: file.name.replace(/\.json$/i, ''), posterId: null })
    ElMessage.success('导入成功')
  } catch (err: any) {
    ElMessage.error('导入失败：' + err.message)
  }
}

function onCommand(cmd: string) {
  if (cmd === 'new') onNew()
  if (cmd === 'open') onOpenList()
  if (cmd === 'template') onSaveTemplate()
  if (cmd === 'exportJson') exportJson()
  if (cmd === 'importJson') fileInput.value?.click()
  if (cmd === 'saveAs') {
    store.posterId = null
    store.title = store.title + ' 副本'
    store.save()
  }
  if (cmd === 'keys') showKeys.value = true
}

const zoomText = () => Math.round(store.zoom * 100) + '%'
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <span class="logo">✦</span>
      <span>AI 设计</span>
    </div>

    <el-dropdown trigger="click" @command="onCommand">
      <el-button text>文件 <el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item command="new" :icon="'DocumentAdd'">新建（海报 / PPT / 流程图）</el-dropdown-item>
          <el-dropdown-item command="open" :icon="'FolderOpened'">我的作品</el-dropdown-item>
          <el-dropdown-item command="saveAs" :icon="'CopyDocument'" divided>另存为副本</el-dropdown-item>
          <el-dropdown-item command="template" :icon="'Collection'">保存为模板</el-dropdown-item>
          <el-dropdown-item command="importJson" :icon="'Upload'" divided>导入 JSON</el-dropdown-item>
          <el-dropdown-item command="exportJson" :icon="'Download'">导出 JSON</el-dropdown-item>
          <el-dropdown-item command="keys" :icon="'Key'" divided>快捷键与手势</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <el-tag class="doc-type" effect="plain" round>{{ store.docDef.label }}</el-tag>
    <el-input v-model="store.title" class="title" placeholder="作品名称" @change="store.dirty = true" />

    <div class="tools">
      <el-tooltip content="选择工具 V"><el-button text :class="{ 'tool-on': !store.handMode }" @click="getEditor().setHandMode(false)"><el-icon><Pointer /></el-icon></el-button></el-tooltip>
      <el-tooltip content="抓手工具 H（拖动平移画布）"><el-button text :class="{ 'tool-on': store.handMode }" @click="getEditor().setHandMode(!store.handMode)">✋</el-button></el-tooltip>
      <el-divider direction="vertical" />
      <el-tooltip content="撤销 Ctrl+Z"><el-button text :disabled="!store.canUndo" @click="getEditor().undo()"><el-icon><RefreshLeft /></el-icon></el-button></el-tooltip>
      <el-tooltip content="重做 Ctrl+Y"><el-button text :disabled="!store.canRedo" @click="getEditor().redo()"><el-icon><RefreshRight /></el-icon></el-button></el-tooltip>
      <el-divider direction="vertical" />
      <el-tooltip content="缩小"><el-button text @click="getEditor().zoomOut()"><el-icon><ZoomOut /></el-icon></el-button></el-tooltip>
      <el-dropdown trigger="click" @command="(v: number) => (v ? getEditor().zoomTo(v) : getEditor().zoomFit())">
        <el-button text class="zoom">{{ zoomText() }}</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item :command="0">适应画布</el-dropdown-item>
            <el-dropdown-item v-for="z in [0.25, 0.5, 0.75, 1, 1.5, 2]" :key="z" :command="z">{{ z * 100 }}%</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-tooltip content="放大"><el-button text @click="getEditor().zoomIn()"><el-icon><ZoomIn /></el-icon></el-button></el-tooltip>
      <el-tooltip content="画布全屏 F"><el-button text @click="store.toggleCanvasFullscreen()"><el-icon><FullScreen /></el-icon></el-button></el-tooltip>
    </div>

    <div class="actions">
      <span v-if="store.dirty" class="muted unsaved">未保存</span>
      <el-button @click="onNew"><el-icon><DocumentAdd /></el-icon>&nbsp;新建</el-button>
      <el-button @click="onOpenList"><el-icon><FolderOpened /></el-icon>&nbsp;我的作品</el-button>
      <el-button :loading="store.saving" @click="store.save()"><el-icon><Finished /></el-icon>&nbsp;保存</el-button>
      <el-button v-if="store.docType === 'ppt'" @click="store.presenting = true"><el-icon><VideoPlay /></el-icon>&nbsp;放映</el-button>
      <el-button type="primary" @click="showExport = true"><el-icon><Download /></el-icon>&nbsp;导出</el-button>
    </div>

    <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importJson" />
    <ExportDialog v-model="showExport" />
    <PresentMode />
    <PosterListDialog v-model="showList" :confirm-discard="confirmDiscard" />
    <NewPosterDialog v-model="showNew" />
    <SaveTemplateDialog v-model="showSaveTemplate" @saved="store.templatesVersion++" />
    <SavePosterDialog v-model="store.savePrompt" />

    <el-dialog v-model="showKeys" title="快捷键与手势" width="520px">
      <el-tabs>
        <el-tab-pane label="快捷键">
          <table class="keys">
            <tr v-for="[k, d] in SHORTCUT_LIST" :key="k">
              <td><kbd>{{ k }}</kbd></td>
              <td>{{ d }}</td>
            </tr>
          </table>
        </el-tab-pane>
        <el-tab-pane label="手势">
          <table class="keys">
            <tr v-for="[k, d] in GESTURE_LIST" :key="k">
              <td><kbd>{{ k }}</kbd></td>
              <td>{{ d }}</td>
            </tr>
          </table>
        </el-tab-pane>
      </el-tabs>
    </el-dialog>
  </header>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 17px;
}
.logo {
  display: inline-flex;
  width: 30px;
  height: 30px;
  font-size: 16px;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  color: #fff;
  background: linear-gradient(135deg, #6a5cff, #ff6fb1);
}
.title {
  width: 240px;
}
.doc-type {
  margin-right: -8px;
}
.title :deep(.el-input__wrapper) {
  box-shadow: none;
}
.title :deep(.el-input__wrapper:hover),
.title :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--border) inset;
}
.tools {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
.zoom {
  min-width: 56px;
}
.tool-on {
  color: var(--primary);
  background: #e8edff;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.actions .el-button {
  margin: 0;
}
.tools .el-button {
  font-size: 16px;
}
.unsaved {
  font-size: 12px;
  margin-right: 6px;
}
.keys {
  width: 100%;
  border-collapse: collapse;
}
.keys td {
  padding: 6px 4px;
  border-bottom: 1px solid var(--border);
}
kbd {
  font-family: inherit;
  background: var(--hover);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 12px;
}
</style>
