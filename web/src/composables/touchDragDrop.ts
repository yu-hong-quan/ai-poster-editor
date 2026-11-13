/**
 * 触摸屏拖放适配：浏览器的 HTML5 拖放（draggable / dragstart / drop）只支持鼠标，平板上无法使用。
 *
 * 这里在触摸时模拟一遍标准拖放事件，现有的 dragstart / dragover / drop 处理代码无需修改：
 *   长按 [draggable="true"] 元素约 0.35 秒 → 出现跟随手指的半透明预览 → 松手时在手指下方的元素上触发 drop。
 * 长按前手指移动超过 10px 视为滚动，不会触发拖动。
 */
const LONG_PRESS_MS = 350
const MOVE_TOLERANCE = 10

function makeDragEvent(type: string, dt: DataTransfer, x: number, y: number): Event {
  try {
    return new DragEvent(type, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt, clientX: x, clientY: y })
  } catch {
    // 旧浏览器不支持 DragEvent 构造函数：用普通事件补上 dataTransfer 和坐标
    const e = new Event(type, { bubbles: true, cancelable: true })
    Object.defineProperties(e, { dataTransfer: { value: dt }, clientX: { value: x }, clientY: { value: y } })
    return e
  }
}

function newDataTransfer(): DataTransfer {
  try {
    return new DataTransfer()
  } catch {
    // 兜底：实现 setData / getData 即可满足本项目用法
    const store = new Map<string, string>()
    return {
      dropEffect: 'move',
      effectAllowed: 'all',
      files: [] as unknown as FileList,
      items: [] as unknown as DataTransferItemList,
      types: [],
      setData: (k: string, v: string) => void store.set(k, v),
      getData: (k: string) => store.get(k) ?? '',
      clearData: () => store.clear(),
      setDragImage: () => {},
    } as unknown as DataTransfer
  }
}

export function installTouchDragDrop() {
  let timer = 0
  let source: HTMLElement | null = null
  let startX = 0
  let startY = 0
  let pointerId = -1
  let dragging = false
  let dt: DataTransfer | null = null
  let ghost: HTMLElement | null = null
  let over: Element | null = null
  let lastX = 0
  let lastY = 0

  const reset = () => {
    clearTimeout(timer)
    ghost?.remove()
    ghost = null
    source?.classList.remove('touch-drag-source')
    source = null
    dragging = false
    dt = null
    over = null
    pointerId = -1
    document.documentElement.classList.remove('touch-dragging')
  }

  const targetAt = (x: number, y: number) => document.elementFromPoint(x, y)

  const startDrag = () => {
    if (!source) return
    dragging = true
    dt = newDataTransfer()
    source.dispatchEvent(makeDragEvent('dragstart', dt, startX, startY))
    source.classList.add('touch-drag-source')
    document.documentElement.classList.add('touch-dragging')
    navigator.vibrate?.(12)

    const r = source.getBoundingClientRect()
    const g = source.cloneNode(true) as HTMLElement
    const scale = Math.min(1, 120 / Math.max(r.width, r.height))
    Object.assign(g.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${r.width}px`,
      height: `${r.height}px`,
      margin: '0',
      pointerEvents: 'none',
      zIndex: '99999',
      opacity: '0.85',
      transformOrigin: 'center',
      boxShadow: '0 12px 30px rgba(0,0,0,0.25)',
      borderRadius: '10px',
    })
    g.dataset.scale = String(scale)
    document.body.appendChild(g)
    ghost = g
    moveGhost(startX, startY)
    dragOverAt(startX, startY)
  }

  const moveGhost = (x: number, y: number) => {
    if (!ghost) return
    const w = ghost.offsetWidth
    const h = ghost.offsetHeight
    ghost.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) scale(${ghost.dataset.scale})`
  }

  const dragOverAt = (x: number, y: number) => {
    if (!dt) return
    const t = targetAt(x, y)
    if (t !== over) {
      if (over) over.dispatchEvent(makeDragEvent('dragleave', dt, x, y))
      if (t) t.dispatchEvent(makeDragEvent('dragenter', dt, x, y))
      over = t
    }
    t?.dispatchEvent(makeDragEvent('dragover', dt, x, y))
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    const el = (e.target as Element | null)?.closest?.('[draggable="true"]') as HTMLElement | null
    if (!el) return
    reset()
    source = el
    pointerId = e.pointerId
    startX = lastX = e.clientX
    startY = lastY = e.clientY
    timer = window.setTimeout(startDrag, LONG_PRESS_MS)
  }

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    lastX = e.clientX
    lastY = e.clientY
    if (!dragging) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > MOVE_TOLERANCE) reset() // 视为滚动
      return
    }
    moveGhost(e.clientX, e.clientY)
    dragOverAt(e.clientX, e.clientY)
  }

  const finish = (drop: boolean) => {
    if (dragging && dt && source) {
      const t = targetAt(lastX, lastY)
      if (drop && t) t.dispatchEvent(makeDragEvent('drop', dt, lastX, lastY))
      source.dispatchEvent(makeDragEvent('dragend', dt, lastX, lastY))
      // 吞掉拖动结束后可能触发的一次点击，避免误触发“点击添加”
      const swallow = (ev: Event) => {
        ev.stopPropagation()
        ev.preventDefault()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400)
    }
    reset()
  }

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return
    lastX = e.clientX
    lastY = e.clientY
    finish(true)
  }

  const onPointerCancel = (e: PointerEvent) => {
    if (e.pointerId === pointerId) finish(false)
  }

  // 拖动中阻止页面滚动；长按时阻止系统菜单
  const onTouchMove = (e: TouchEvent) => {
    if (dragging) e.preventDefault()
  }
  const onContextMenu = (e: Event) => {
    if (source) e.preventDefault()
  }

  const opt = { capture: true, passive: false } as AddEventListenerOptions
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('pointermove', onPointerMove, true)
  window.addEventListener('pointerup', onPointerUp, true)
  window.addEventListener('pointercancel', onPointerCancel, true)
  window.addEventListener('touchmove', onTouchMove, opt)
  window.addEventListener('contextmenu', onContextMenu, true)

  return () => {
    reset()
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('pointermove', onPointerMove, true)
    window.removeEventListener('pointerup', onPointerUp, true)
    window.removeEventListener('pointercancel', onPointerCancel, true)
    window.removeEventListener('touchmove', onTouchMove, opt)
    window.removeEventListener('contextmenu', onContextMenu, true)
  }
}
