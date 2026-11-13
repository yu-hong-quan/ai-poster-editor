/**
 * 游客只读模式：未登录时拦截设计页上的一切操作（点击、拖拽、输入、快捷键、粘贴、右键…），
 * 只放行“看”的操作：切换面板标签、缩放 / 平移画布、切换页面、主题、全屏、帮助与关于。
 *
 * 放行规则：
 * - 元素或其祖先带有 `guest-allow` 类名；
 * - 滚轮（浏览面板、缩放画布）不拦截；
 * - 抓手模式下允许在画布上拖动平移。
 * 被拦截时弹出“登录后即可使用”的提示。真正的权限校验在服务端，这里只负责交互体验。
 */
export interface GuestGuardOptions {
  /** 当前是否需要拦截（未登录且处于设计页） */
  active: () => boolean
  /** 被拦截时调用（已做节流） */
  onBlocked: () => void
  /** 是否允许在画布上拖动（抓手模式） */
  canvasPanAllowed: () => boolean
}

const POINTER_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'click'] as const
const ALWAYS_BLOCK = ['dblclick', 'contextmenu', 'dragstart', 'drop', 'paste', 'cut', 'beforeinput'] as const
const ALLOW_SELECTOR = '.guest-allow, .el-message, .el-notification, .el-dialog__headerbtn'

/** 游客可用的按键：Esc / Tab / 方向键 / 翻页（放映）/ F（全屏）/ H（抓手）/ Ctrl + = - 0（缩放） */
function keyAllowed(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if (['escape', 'tab', 'f11', 'pageup', 'pagedown', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'control', 'alt', 'meta'].includes(k)) return true
  const mod = e.ctrlKey || e.metaKey
  if (mod && ['=', '+', '-', '0'].includes(k)) return true
  if (!mod && !e.altKey && (k === 'f' || k === 'h')) return !(e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]')
  return false
}

export function installGuestGuard(opts: GuestGuardOptions) {
  let last = 0
  const blocked = () => {
    const now = Date.now()
    if (now - last > 800) {
      last = now
      opts.onBlocked()
    }
  }

  const allowedTarget = (t: EventTarget | null) => {
    const el = t instanceof Element ? t : (t as Node | null)?.parentElement
    if (!el) return true
    if (el.closest(ALLOW_SELECTOR)) return true
    // 点击弹窗遮罩（关闭弹窗）
    if (el.classList.contains('el-overlay-dialog') || el.classList.contains('el-overlay')) return true
    // 抓手模式下允许在画布上拖动平移
    if (el.closest('.canvas-wrap') && el.tagName === 'CANVAS' && opts.canvasPanAllowed()) return true
    return false
  }

  const onPointer = (e: Event) => {
    if (!opts.active() || allowedTarget(e.target)) return
    e.stopPropagation()
    e.stopImmediatePropagation()
    // 阻止输入框获得焦点；touchstart 阻止默认行为会影响滚动，故只拦截传播
    if (e.type !== 'touchstart') e.preventDefault()
    if (e.type === 'click') blocked()
  }

  const onAlways = (e: Event) => {
    if (!opts.active()) return
    const t = e.target as Element | null
    // 弹窗内（如关于）的普通交互不受影响
    if (e.type === 'contextmenu' && t?.closest?.('.guest-allow')) return
    e.stopPropagation()
    e.stopImmediatePropagation()
    e.preventDefault()
    if (e.type !== 'beforeinput') blocked()
  }

  const onKey = (e: KeyboardEvent) => {
    if (!opts.active() || keyAllowed(e)) return
    e.stopPropagation()
    e.stopImmediatePropagation()
    e.preventDefault()
    blocked()
  }

  const opt = { capture: true, passive: false } as AddEventListenerOptions
  for (const t of POINTER_EVENTS) window.addEventListener(t, onPointer, opt)
  for (const t of ALWAYS_BLOCK) window.addEventListener(t, onAlways, opt)
  window.addEventListener('keydown', onKey, opt)

  return () => {
    for (const t of POINTER_EVENTS) window.removeEventListener(t, onPointer, opt)
    for (const t of ALWAYS_BLOCK) window.removeEventListener(t, onAlways, opt)
    window.removeEventListener('keydown', onKey, opt)
  }
}
