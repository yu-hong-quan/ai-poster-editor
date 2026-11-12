import { PointerEvent, type IUI } from 'leafer-editor'
import type { PosterEditor } from './editor'

/** 是否为触摸为主的设备（平板 / 手机） */
export const isCoarsePointer = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export interface GestureHandlers {
  /** 长按（触摸）：在屏幕坐标处弹出菜单 */
  onLongPress?: (clientX: number, clientY: number) => void
}

const LONG_PRESS_MS = 550
const LONG_PRESS_MOVE = 10
/** 双指落点距离选区多少像素以内，算作“在选中元素上” */
const SELECTION_SLOP = 40

/**
 * 手势控制（补充 Leafer 自带能力）：
 * - Leafer 自带：双指平移 / 捏合缩放画布；触控板双指滑动平移、捏合（Ctrl+滚轮）缩放
 * - 本模块：
 *   1. 双指落在选中元素上 → 双指移动 / 缩放 / 旋转该元素（否则仍操作画布）
 *   2. 触摸长按 → 回调弹出菜单
 *   3. 双击 / 双指轻点空白处 → 适应画布
 *   4. 阻止浏览器自身的页面缩放手势
 */
export function bindGestures(ed: PosterEditor, view: HTMLElement, h: GestureHandlers = {}) {
  const editorCfg = ed.app.editor.config as any
  const original = { moveable: editorCfg.moveable, resizeable: editorCfg.resizeable, rotateable: editorCfg.rotateable }
  let elementGesture = false

  // ---------------- 双指变换选中元素
  function touchOnSelection(touches: TouchList) {
    const list = ed.selected
    if (!list.length || list.some((u) => u.locked)) return false
    const rect = view.getBoundingClientRect()
    const pts = [...touches].slice(0, 2).map((t) => ({ x: t.clientX - rect.left, y: t.clientY - rect.top }))
    pts.push({ x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 })
    return list.some((ui: IUI) => {
      const b = ui.getBounds('box', 'world')
      return pts.some(
        (p) => p.x >= b.x - SELECTION_SLOP && p.x <= b.x + b.width + SELECTION_SLOP && p.y >= b.y - SELECTION_SLOP && p.y <= b.y + b.height + SELECTION_SLOP,
      )
    })
  }

  function setElementGesture(on: boolean) {
    if (on === elementGesture) return
    elementGesture = on
    // Editor 的 moveable / resizeable / rotateable 为字符串时，会接管多点触控的移动 / 缩放 / 旋转事件
    editorCfg.moveable = on ? 'gesture' : original.moveable
    editorCfg.resizeable = on ? 'gesture' : original.resizeable
    editorCfg.rotateable = on ? 'gesture' : original.rotateable
    if (!on) ed.commit()
  }

  // ---------------- 长按
  let pressTimer: number | undefined
  let pressStart: { x: number; y: number } | null = null
  const cancelPress = () => {
    clearTimeout(pressTimer)
    pressTimer = undefined
    pressStart = null
  }

  // ---------------- 双指轻点
  let twoFingerTapStart = 0
  let twoFingerMoved = false

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length >= 2) {
      cancelPress()
      setElementGesture(touchOnSelection(e.touches))
      twoFingerTapStart = e.touches.length === 2 ? Date.now() : 0
      twoFingerMoved = false
      return
    }
    // 单指：开始长按计时
    const t = e.touches[0]
    pressStart = { x: t.clientX, y: t.clientY }
    clearTimeout(pressTimer)
    pressTimer = window.setTimeout(() => {
      if (!pressStart || ed.app.editor.dragging) return
      h.onLongPress?.(pressStart.x, pressStart.y)
      pressStart = null
    }, LONG_PRESS_MS)
  }

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length >= 2) twoFingerMoved = true
    if (pressStart) {
      const t = e.touches[0]
      if (Math.hypot(t.clientX - pressStart.x, t.clientY - pressStart.y) > LONG_PRESS_MOVE) cancelPress()
    }
  }

  const onTouchEnd = (e: TouchEvent) => {
    cancelPress()
    if (e.touches.length === 0) {
      // 双指轻点（两指同时快速点一下、没有移动）→ 适应画布
      if (twoFingerTapStart && !twoFingerMoved && Date.now() - twoFingerTapStart < 250 && !elementGesture) ed.zoomFit()
      twoFingerTapStart = 0
      setElementGesture(false)
    }
  }

  // Safari 的私有手势事件：阻止整页缩放
  const preventPage = (e: Event) => e.preventDefault()

  view.addEventListener('touchstart', onTouchStart, { capture: true, passive: true })
  view.addEventListener('touchmove', onTouchMove, { capture: true, passive: true })
  view.addEventListener('touchend', onTouchEnd, { capture: true, passive: true })
  view.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: true })
  view.addEventListener('gesturestart', preventPage)
  view.addEventListener('gesturechange', preventPage)

  // ---------------- 双击空白处适应画布（鼠标 / 触摸通用）
  const offDoubleTap = ed.app.on_(PointerEvent.DOUBLE_TAP, (e: PointerEvent) => {
    const t = e.target as any
    if (ed.app.editor.innerEditing || ed.app.editor.dragging) return
    if (!t || t === ed.frame || t.isLeafer || t.isApp) ed.zoomFit()
  })

  return () => {
    cancelPress()
    setElementGesture(false)
    view.removeEventListener('touchstart', onTouchStart, { capture: true })
    view.removeEventListener('touchmove', onTouchMove, { capture: true })
    view.removeEventListener('touchend', onTouchEnd, { capture: true })
    view.removeEventListener('touchcancel', onTouchEnd, { capture: true })
    view.removeEventListener('gesturestart', preventPage)
    view.removeEventListener('gesturechange', preventPage)
    ed.app.off_(offDoubleTap)
  }
}
