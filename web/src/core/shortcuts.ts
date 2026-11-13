import type { PosterEditor } from './editor'

export interface ShortcutHandlers {
  save: () => void
  pasteImage: (file: File) => void
  toggleFullscreen: () => void
  /** 返回 false 时不处理任何快捷键（如登录页、分享页覆盖在设计页上时） */
  isActive?: () => boolean
}

function isTyping(e: Event) {
  const el = e.target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

/** 全局快捷键。返回解绑函数 */
export function bindShortcuts(getEditor: () => PosterEditor, h: ShortcutHandlers) {
  const onKey = (e: KeyboardEvent) => {
    if (h.isActive && !h.isActive()) return
    const ed = getEditor()
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()

    if (mod && key === 's') {
      e.preventDefault()
      h.save()
      return
    }
    if (isTyping(e) || ed.app.editor?.innerEditing) return

    if (mod && key === 'z' && !e.shiftKey) return e.preventDefault(), ed.undo()
    if ((mod && key === 'y') || (mod && key === 'z' && e.shiftKey)) return e.preventDefault(), ed.redo()
    if (mod && key === 'c') return ed.copy()
    if (mod && key === 'x') return ed.cut()
    if (mod && key === 'd') return e.preventDefault(), ed.duplicate()
    if (mod && key === 'a') return e.preventDefault(), ed.selectAll()
    if (mod && key === 'g' && !e.shiftKey) return e.preventDefault(), ed.group()
    if (mod && key === 'g' && e.shiftKey) return e.preventDefault(), ed.ungroup()
    if (mod && key === 'l') return e.preventDefault(), ed.toggleLock()
    if (mod && (key === '=' || key === '+')) return e.preventDefault(), ed.zoomIn()
    if (mod && key === '-') return e.preventDefault(), ed.zoomOut()
    if (mod && key === '0') return e.preventDefault(), ed.zoomFit()
    if (mod && key === ']') return e.preventDefault(), ed.arrange(e.shiftKey ? 'top' : 'up')
    if (mod && key === '[') return e.preventDefault(), ed.arrange(e.shiftKey ? 'bottom' : 'down')
    if (key === 'delete' || key === 'backspace') return e.preventDefault(), ed.deleteSelected()
    if (key === 'escape') return ed.connectMode ? ed.setConnectMode(false) : ed.cancelSelect()
    if (!mod && key === 'h') return ed.setHandMode(!ed.handMode)
    if (!mod && key === 'v') return ed.setHandMode(false)
    if (!mod && key === 'f') return e.preventDefault(), h.toggleFullscreen()
  }

  // 粘贴：系统剪贴板有图片则上传插入，否则粘贴内部复制的元素
  const onPaste = (e: ClipboardEvent) => {
    if ((h.isActive && !h.isActive()) || isTyping(e) || getEditor().app.editor?.innerEditing) return
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    e.preventDefault()
    if (file) h.pasteImage(file)
    else getEditor().paste()
  }

  window.addEventListener('keydown', onKey)
  window.addEventListener('paste', onPaste)
  return () => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener('paste', onPaste)
  }
}

export const SHORTCUT_LIST: [string, string][] = [
  ['Ctrl + Z / Ctrl + Y', '撤销 / 重做'],
  ['Ctrl + C / X / V', '复制 / 剪切 / 粘贴（可直接粘贴截图）'],
  ['Ctrl + D', '复制一份'],
  ['Delete / Backspace', '删除'],
  ['Ctrl + A', '全选'],
  ['Ctrl + G / Ctrl + Shift + G', '编成分组 / 解散分组'],
  ['Ctrl + L', '锁定 / 解锁'],
  ['Ctrl + ] / [', '上移 / 下移一层（加 Shift 置顶 / 置底）'],
  ['方向键（Shift 加速）', '微调位置'],
  ['Ctrl + 滚轮 / Ctrl + = -', '缩放画布'],
  ['Ctrl + 0', '适应画布'],
  ['F / Esc', '画布全屏 / 退出全屏'],
  ['滚轮 / 空格 + 拖拽 / 鼠标中键拖拽', '平移画布'],
  ['H / V', '抓手工具（拖动平移画布）/ 选择工具'],
  ['双击画布空白处', '适应画布'],
  ['Shift + 拖拽', '水平 / 垂直移动、等比缩放'],
  ['双击文字', '编辑文字'],
  ['双击分组', '进入分组编辑内部元素'],
  ['Ctrl + S', '保存'],
]

/** 触控板 / 触摸屏手势说明 */
export const GESTURE_LIST: [string, string][] = [
  ['触控板双指滑动', '平移画布'],
  ['触控板双指捏合', '缩放画布'],
  ['双指拖动 / 捏合（触摸屏）', '平移 / 缩放画布'],
  ['双指放在选中元素上', '移动 / 缩放 / 旋转该元素'],
  ['单指拖动画板外空白（触摸屏）', '平移画布'],
  ['单指拖动元素', '移动元素（先点一下选中）'],
  ['长按元素或空白（触摸屏）', '弹出操作菜单'],
  ['双指轻点 / 双击空白处', '适应画布'],
]
