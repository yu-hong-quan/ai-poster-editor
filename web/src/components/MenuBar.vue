<script setup lang="ts">
import { computed } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import { feedbackMailto } from '@/config/about'

/**
 * 顶部菜单栏：文件 / 编辑 / 视图 / 帮助。
 * 编辑、视图类命令直接调用编辑器；文件、帮助类命令通过 command 事件交给 TopBar（涉及弹窗）。
 */
const emit = defineEmits<{ command: [cmd: string] }>()
const store = useEditorStore()

interface Item {
  cmd: string
  label: string
  icon?: string
  shortcut?: string
  divided?: boolean
  disabled?: boolean
  checked?: boolean
}
interface Menu {
  key: string
  label: string
  items: Item[]
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const mod = isMac ? '⌘' : 'Ctrl+'

const menus = computed<Menu[]>(() => {
  const sel = store.selection
  const has = !!sel
  return [
    {
      key: 'file',
      label: '文件',
      items: [
        { cmd: 'new', label: '新建…', icon: 'DocumentAdd' },
        { cmd: 'open', label: '打开我的作品…', icon: 'FolderOpened' },
        { cmd: 'productImages', label: 'AI 产品图工作台', icon: 'MagicStick' },
        { cmd: 'save', label: '保存', icon: 'Finished', shortcut: `${mod}S`, divided: true },
        { cmd: 'saveAs', label: '另存为副本', icon: 'CopyDocument' },
        { cmd: 'template', label: '保存为模板…', icon: 'Collection' },
        { cmd: 'importJson', label: '导入 JSON…', icon: 'Upload', divided: true },
        { cmd: 'exportJson', label: '导出 JSON', icon: 'Document' },
        { cmd: 'export', label: '导出图片 / PDF / PPTX…', icon: 'Download' },
      ],
    },
    {
      key: 'edit',
      label: '编辑',
      items: [
        { cmd: 'undo', label: '撤销', icon: 'RefreshLeft', shortcut: `${mod}Z`, disabled: !store.canUndo },
        { cmd: 'redo', label: '重做', icon: 'RefreshRight', shortcut: `${mod}Y`, disabled: !store.canRedo },
        { cmd: 'cut', label: '剪切', icon: 'Scissor', shortcut: `${mod}X`, divided: true, disabled: !has },
        { cmd: 'copy', label: '复制', icon: 'CopyDocument', shortcut: `${mod}C`, disabled: !has },
        { cmd: 'paste', label: '粘贴', icon: 'DocumentCopy', shortcut: `${mod}V` },
        { cmd: 'duplicate', label: '创建副本', icon: 'Files', shortcut: `${mod}D`, disabled: !has },
        { cmd: 'delete', label: '删除', icon: 'Delete', shortcut: 'Del', disabled: !has },
        { cmd: 'selectAll', label: '全选', icon: 'Select', shortcut: `${mod}A`, divided: true },
        { cmd: 'group', label: '编成分组', icon: 'FolderAdd', shortcut: `${mod}G`, disabled: !has },
        { cmd: 'ungroup', label: '解散分组', icon: 'Folder', shortcut: `${mod}Shift+G`, disabled: !sel?.hasGroup },
        { cmd: 'lock', label: sel?.props.locked ? '解锁' : '锁定', icon: 'Lock', shortcut: `${mod}L`, disabled: !has },
      ],
    },
    {
      key: 'view',
      label: '视图',
      items: [
        { cmd: 'zoomIn', label: '放大', icon: 'ZoomIn', shortcut: `${mod}+` },
        { cmd: 'zoomOut', label: '缩小', icon: 'ZoomOut', shortcut: `${mod}-` },
        { cmd: 'zoomFit', label: '适应画布', icon: 'FullScreen', shortcut: `${mod}0` },
        { cmd: 'zoom100', label: '实际大小 100%', icon: 'Aim' },
        { cmd: 'fullscreen', label: '画布全屏', icon: 'Monitor', shortcut: 'F', divided: true },
        { cmd: 'hand', label: '抓手工具', icon: 'Pointer', shortcut: 'H', checked: store.handMode },
        { cmd: 'theme:light', label: '浅色主题', icon: 'Sunny', divided: true, checked: store.themeMode === 'light' },
        { cmd: 'theme:dark', label: '黑夜主题', icon: 'Moon', checked: store.themeMode === 'dark' },
        { cmd: 'theme:auto', label: '跟随系统', icon: 'Monitor', checked: store.themeMode === 'auto' },
      ],
    },
    {
      key: 'help',
      label: '帮助',
      items: [
        { cmd: 'keys', label: '快捷键与手势', icon: 'Key' },
        { cmd: 'feedback', label: '问题反馈（发邮件）', icon: 'Message' },
        { cmd: 'about', label: '关于绘境 / 联系作者', icon: 'InfoFilled', divided: true },
      ],
    },
  ]
})

/** 紧凑布局只保留文件 / 帮助（编辑、视图在工具栏和手势中都可完成） */
const visibleMenus = computed(() => (store.compact ? menus.value.filter((m) => m.key === 'file' || m.key === 'help') : menus.value))

function run(cmd: string) {
  const ed = getEditor()
  if (cmd.startsWith('theme:')) return store.setThemeMode(cmd.slice(6) as any)
  switch (cmd) {
    case 'undo':
      return ed.undo()
    case 'redo':
      return ed.redo()
    case 'cut':
      return ed.cut()
    case 'copy':
      return ed.copy()
    case 'paste':
      return ed.paste()
    case 'duplicate':
      return ed.duplicate()
    case 'delete':
      return ed.deleteSelected()
    case 'selectAll':
      return ed.selectAll()
    case 'group':
      return ed.group()
    case 'ungroup':
      return ed.ungroup()
    case 'lock':
      return ed.toggleLock()
    case 'zoomIn':
      return ed.zoomIn()
    case 'zoomOut':
      return ed.zoomOut()
    case 'zoomFit':
      return ed.zoomFit()
    case 'zoom100':
      return ed.zoomTo(1)
    case 'fullscreen':
      return store.toggleCanvasFullscreen()
    case 'hand':
      return ed.setHandMode(!ed.handMode)
    case 'feedback':
      return (window.location.href = feedbackMailto())
    default:
      emit('command', cmd)
  }
}
</script>

<template>
  <nav class="menubar">
    <el-dropdown v-for="m in visibleMenus" :key="m.key" trigger="click" popper-class="menubar-popper" @command="run">
      <el-button text class="menu-btn guest-allow">{{ m.label }}</el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item v-for="it in m.items" :key="it.cmd" :command="it.cmd" :divided="it.divided" :disabled="it.disabled" :class="{ 'guest-allow': m.key === 'view' || m.key === 'help' }">
            <span class="mi">
              <el-icon class="mi-icon"><component :is="it.icon" v-if="it.icon" /></el-icon>
              <span class="mi-label">{{ it.label }}</span>
              <el-icon v-if="it.checked" class="mi-check"><Check /></el-icon>
              <span v-if="it.shortcut" class="mi-key">{{ it.shortcut }}</span>
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </nav>
</template>

<style scoped>
.menubar {
  display: flex;
  align-items: center;
  gap: 0;
}
.menu-btn {
  margin: 0 !important;
  padding: 0 10px;
  font-size: 14px;
}
.mi {
  display: flex;
  align-items: center;
  min-width: 220px;
  gap: 8px;
}
.mi-icon {
  margin: 0 !important;
  width: 16px;
}
.mi-label {
  flex: 1;
}
.mi-check {
  color: var(--primary);
}
.mi-key {
  margin-left: 16px;
  font-size: 12px;
  color: var(--muted);
}
</style>
