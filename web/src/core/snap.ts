import { Group, Line, type App, type Frame, type IUI, type IBoundsData, type IPointData } from 'leafer-editor'

/**
 * 拖拽吸附 + 参考线。
 * 通过 editor 配置的 beforeMove 钩子修正移动量：在画板坐标系里比较
 * 选中内容的 左/中/右、上/中/下 与画板及其他元素的边线，距离小于阈值则吸附。
 * 画板固定位于 (0,0) 且不缩放，所以 page 坐标 == 画板坐标，参考线直接画在 tree 中。
 */
export class Snapper {
  enabled = true
  private guides?: Group
  private readonly threshold = 6 // 屏幕像素

  constructor(
    private app: () => App,
    private frame: () => Frame,
  ) {}

  mount() {
    this.guides = new Group({ hittable: false, name: '__guides' })
    this.app().tree.add(this.guides)
  }

  /** 画板重建后保证参考线层在最上 */
  bringToTop() {
    if (this.guides) this.app().tree.add(this.guides)
  }

  clear() {
    this.guides?.clear()
  }

  private boundsOf(list: IUI[], frame: Frame): IBoundsData {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const ui of list) {
      const b = ui.getBounds('box', frame)
      minX = Math.min(minX, b.x)
      minY = Math.min(minY, b.y)
      maxX = Math.max(maxX, b.x + b.width)
      maxY = Math.max(maxY, b.y + b.height)
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
  }

  beforeMove = (data: { target: IUI; x: number; y: number }): IPointData | void => {
    const app = this.app()
    const editor = app.editor
    const frame = this.frame()
    if (!this.enabled || !editor || !editor.dragging || !frame) {
      this.clear()
      return
    }
    const list = editor.list.filter((ui) => ui !== frame)
    if (!list.length) return

    const { target } = data
    // 本地移动量 -> 世界 -> 画板坐标
    const world = target.getWorldPointByLocal({ x: data.x, y: data.y }, undefined, true)
    const move = frame.getInnerPoint(world, undefined, true)

    const scale = app.tree.scaleX || 1
    const th = this.threshold / Math.abs(scale)
    const b = this.boundsOf(list, frame)
    const W = frame.width ?? 0,
      H = frame.height ?? 0

    const vLines = [0, W / 2, W]
    const hLines = [0, H / 2, H]
    const selected = new Set(list)
    for (const child of frame.children as IUI[]) {
      if (selected.has(child) || child.visible === false || (child as any).data?.conn) continue
      const cb = child.getBounds('box', frame)
      vLines.push(cb.x, cb.x + cb.width / 2, cb.x + cb.width)
      hLines.push(cb.y, cb.y + cb.height / 2, cb.y + cb.height)
    }

    const nx = b.x + move.x,
      ny = b.y + move.y
    const xs = [nx, nx + b.width / 2, nx + b.width]
    const ys = [ny, ny + b.height / 2, ny + b.height]

    const best = (lines: number[], edges: number[]) => {
      let d = Infinity
      for (const l of lines) for (const e of edges) if (Math.abs(l - e) < Math.abs(d)) d = l - e
      return Math.abs(d) <= th ? d : 0
    }
    const dx = best(vLines, xs)
    const dy = best(hLines, ys)
    move.x += dx
    move.y += dy

    // 画参考线
    this.clear()
    const sw = 1 / Math.abs(scale)
    const fx = [nx + dx, nx + dx + b.width / 2, nx + dx + b.width]
    const fy = [ny + dy, ny + dy + b.height / 2, ny + dy + b.height]
    const near = (a: number, c: number) => Math.abs(a - c) < 0.5
    const drawn = new Set<string>()
    for (const l of vLines) {
      if (fx.some((e) => near(e, l)) && !drawn.has('v' + Math.round(l))) {
        drawn.add('v' + Math.round(l))
        this.guides?.add(new Line({ points: [l, -20 * sw, l, H + 20 * sw], stroke: '#ff2d78', strokeWidth: sw, dashPattern: [4 * sw, 3 * sw] }))
      }
    }
    for (const l of hLines) {
      if (fy.some((e) => near(e, l)) && !drawn.has('h' + Math.round(l))) {
        drawn.add('h' + Math.round(l))
        this.guides?.add(new Line({ points: [-20 * sw, l, W + 20 * sw, l], stroke: '#ff2d78', strokeWidth: sw, dashPattern: [4 * sw, 3 * sw] }))
      }
    }

    if (!dx && !dy) return
    const backWorld = frame.getWorldPoint(move, undefined, true)
    return target.getLocalPoint(backWorld, undefined, true)
  }
}
