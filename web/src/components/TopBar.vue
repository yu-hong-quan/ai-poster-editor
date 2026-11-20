<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { ref } from 'vue'
import HandIcon from './icons/HandIcon.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { GESTURE_LIST, SHORTCUT_LIST } from '@/core/shortcuts'
import ExportDialog from './dialogs/ExportDialog.vue'
import BrandLogo from './BrandLogo.vue'
import MenuBar from './MenuBar.vue'
import ShareDialog from './dialogs/ShareDialog.vue'
import AboutDialog from './dialogs/AboutDialog.vue'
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
const showAbout = ref(false)
const showShare = ref(false)
const auth = useAuthStore()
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
  if (cmd === 'save') store.save()
  if (cmd === 'export') showExport.value = true
  if (cmd === 'keys') showKeys.value = true
  if (cmd === 'about') showAbout.value = true
  if (cmd === 'share') showShare.value = true
}

const THEME_LABEL = { light: '浅色', dark: '黑夜', auto: '跟随系统' } as const

const zoomText = () => Math.round(store.zoom * 100) + '%'
</script>

<template>
  <header class="topbar" :class="{ narrow: store.narrow, compact: store.compact, 'product-mode': auth.route === 'product-images' }">
    <div class="brand guest-allow" title="关于绘境" @click="showAbout = true">
      <BrandLogo :size="30" />
      <span class="brand-name">绘境</span>
    </div>

    <MenuBar v-if="auth.route !== 'product-images'" @command="onCommand" />
    <div v-else class="workspace-title">AI 产品图<span>产品场景创作</span></div>

    <template v-if="!store.showStart && auth.route !== 'product-images'">
      <el-tag class="doc-type narrow-hide" effect="plain" round>{{ store.docDef.label }}</el-tag>
      <el-input v-model="store.title" class="title" placeholder="作品名称" @change="store.dirty = true" />
    </template>

    <div class="tools">
      <template v-if="auth.route !== 'product-images'">
      <el-tooltip content="选择工具 V"><el-button text class="narrow-hide guest-allow" :class="{ 'tool-on': !store.handMode }" @click="getEditor().setHandMode(false)"><el-icon><Pointer /></el-icon></el-button></el-tooltip>
      <el-tooltip content="抓手工具 H（拖动平移画布）"><el-button text class="guest-allow" :class="{ 'tool-on': store.handMode }" @click="getEditor().setHandMode(!store.handMode)"><el-icon><HandIcon /></el-icon></el-button></el-tooltip>
      <el-tooltip v-if="store.docType === 'flowchart'" :content="store.flowPlaying ? '暂停全图连线动画' : '播放全图连线动画'"><el-button text class="guest-allow" :aria-label="store.flowPlaying ? '暂停全图连线动画' : '播放全图连线动画'" @click="getEditor().setFlowPlaying(!store.flowPlaying)"><el-icon><VideoPause v-if="store.flowPlaying" /><VideoPlay v-else /></el-icon></el-button></el-tooltip>
      <el-divider direction="vertical" />
      <el-tooltip content="撤销 Ctrl+Z"><el-button text :disabled="!store.canUndo" @click="getEditor().undo()"><el-icon><RefreshLeft /></el-icon></el-button></el-tooltip>
      <el-tooltip content="重做 Ctrl+Y"><el-button text :disabled="!store.canRedo" @click="getEditor().redo()"><el-icon><RefreshRight /></el-icon></el-button></el-tooltip>
      <el-divider direction="vertical" />
      <el-tooltip content="缩小"><el-button text class="zoom-step guest-allow" @click="getEditor().zoomOut()"><el-icon><ZoomOut /></el-icon></el-button></el-tooltip>
      <el-dropdown trigger="click" @command="(v: number) => (v ? getEditor().zoomTo(v) : getEditor().zoomFit())">
        <el-button text class="zoom guest-allow">{{ zoomText() }}</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item :command="0" class="guest-allow">适应画布</el-dropdown-item>
            <el-dropdown-item v-for="z in [0.25, 0.5, 0.75, 1, 1.5, 2]" :key="z" :command="z" class="guest-allow">{{ z * 100 }}%</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-tooltip content="放大"><el-button text class="zoom-step guest-allow" @click="getEditor().zoomIn()"><el-icon><ZoomIn /></el-icon></el-button></el-tooltip>
      </template>
      <el-dropdown trigger="click" @command="(m: any) => store.setThemeMode(m)">
        <el-button text class="guest-allow" :title="'主题：' + THEME_LABEL[store.themeMode]">
          <el-icon><component :is="store.darkMode ? 'Moon' : 'Sunny'" /></el-icon>
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item v-for="(l, m) in THEME_LABEL" :key="m" :command="m" class="guest-allow" :class="{ 'is-active': store.themeMode === m }">
              <el-icon><component :is="m === 'light' ? 'Sunny' : m === 'dark' ? 'Moon' : 'Monitor'" /></el-icon>{{ l }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-tooltip v-if="auth.route !== 'product-images'" content="画布全屏 F"><el-button text class="guest-allow" @click="store.toggleCanvasFullscreen()"><el-icon><FullScreen /></el-icon></el-button></el-tooltip>
    </div>

    <div v-if="auth.route !== 'product-images'" class="actions">
      <el-button v-if="!auth.loggedIn" type="primary" class="guest-allow" title="游客模式仅可浏览，登录后可使用全部功能" @click="auth.go('login')"><el-icon><User /></el-icon><span class="btn-text">&nbsp;登录 / 注册</span></el-button>
      <span v-if="store.dirty && !store.compact && auth.loggedIn" class="muted unsaved">未保存</span>
      <!-- 游客看不到无法使用的按钮；放映属于“看”，游客也可用 -->
      <template v-if="auth.loggedIn">
        <el-button v-if="store.showStart" @click="auth.go('product-images')"><el-icon><MagicStick /></el-icon><span class="btn-text">&nbsp;产品图</span></el-button>
        <el-button @click="onNew"><el-icon><DocumentAdd /></el-icon><span class="btn-text">&nbsp;新建</span></el-button>
        <el-button @click="onOpenList"><el-icon><FolderOpened /></el-icon><span class="btn-text">&nbsp;我的作品</span></el-button>
        <el-button :loading="store.saving" @click="store.save()"><el-icon><Finished /></el-icon><span class="btn-text">&nbsp;保存</span></el-button>
      </template>
      <el-button v-if="auth.loggedIn" title="生成链接，别人可在线查看这个作品" @click="showShare = true"><el-icon><Share /></el-icon><span class="btn-text">&nbsp;分享</span></el-button>
      <el-button v-if="store.docType === 'ppt'" class="guest-allow" @click="store.presenting = true"><el-icon><VideoPlay /></el-icon><span class="btn-text">&nbsp;放映</span></el-button>
      <el-button v-if="auth.loggedIn" type="primary" @click="showExport = true"><el-icon><Download /></el-icon><span class="btn-text">&nbsp;导出</span></el-button>
    </div>

    <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importJson" />
    <ExportDialog v-model="showExport" />
    <PresentMode />
    <AboutDialog v-model="showAbout" />
    <ShareDialog v-model="showShare" />
    <PosterListDialog v-model="showList" :confirm-discard="confirmDiscard" />
    <NewPosterDialog v-model="showNew" />
    <SaveTemplateDialog v-model="showSaveTemplate" @saved="store.templatesVersion++" />
    <SavePosterDialog v-model="store.savePrompt" />

    <el-dialog v-model="showKeys" title="快捷键与手势" width="520px" class="guest-allow">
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
.workspace-title { display: flex; align-items: center; gap: 16px; padding-left: 18px; border-left: 1px solid var(--border); font-size: 15px; font-weight: 600; color: var(--text); }
.workspace-title span { color: var(--label); font-size: 12px; font-weight: 400; }
.topbar.product-mode .tools { justify-content: flex-end; }
@media (max-width: 640px) { .workspace-title span { display: none; } }
.topbar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
.brand {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  font-size: 18px;
  letter-spacing: 2px;
}
.brand svg {
  flex-shrink: 0;
  filter: drop-shadow(0 2px 6px rgba(79, 124, 255, 0.35));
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
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.tools .el-button {
  margin: 0;
}
.title {
  flex-shrink: 1;
  min-width: 96px;
}
.actions {
  flex-shrink: 0;
}
.zoom {
  min-width: 56px;
}
.tool-on {
  color: var(--primary);
  background: var(--active-strong);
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
/* 紧凑 / 窄屏：缩短标题，按钮只显示图标 */
.topbar.compact .title {
  width: 160px;
}
.topbar.compact .brand-name {
  display: none;
}
.topbar.narrow .title {
  width: 110px;
}
/* 紧凑布局（平板横屏等）右侧操作按钮只显示图标 */
.topbar.compact .actions :deep(.btn-text) {
  display: none;
}
.topbar.compact .actions .el-button {
  padding-left: 12px;
  padding-right: 12px;
}
.topbar.narrow .narrow-hide {
  display: none;
}
.topbar.narrow .zoom-step {
  display: none;
}
.topbar.narrow {
  gap: 8px;
  padding: 0 10px;
}
.topbar.narrow .tools .el-divider {
  display: none;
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
