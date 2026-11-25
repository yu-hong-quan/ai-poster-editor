import { Connector } from 'leafer-connector'
import { DragEvent, Ellipse, Path, PointerEvent, UI, type IUI, type IUIInputData } from 'leafer-editor'
import '@leafer-in/animate'
import { flowMotionTiming, normalizeFlowMotion, type FlowMotion } from './flowMotion'
import { routeFlowEdges, routingBounds, stableConnectorSnapshot, type EdgeRoute, type RouteEdge } from './flowRouting'
import dagre from '@dagrejs/dagre'
import { FLOW_SHAPE_MAP, CONN_STYLES, type FlowShapeDef } from './flowShapes'
import type { PosterEditor } from './editor'

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'

/** 连线文字：白底深色字，遮住下方线条 */
const LABEL_STYLE = { fontSize: 18, fill: '#334155', fontFamily: FONT, padding: [3, 8], boxStyle: { fill: '#ffffff', stroke: '#cbd5e1', strokeWidth: 1, cornerRadius: 4 } } as any

export type RouteType = 'orthogonal' | 'bezier' | 'straight'

/** 连线的持久化数据（存放在 Connector.data.conn） */
export interface ConnData {
  from: string
  to: string
  route: RouteType
  style: string
  stroke: string
  strokeWidth: number
  dashPattern?: number[]
  motion?: FlowMotion
  startArrow: string
  endArrow: string
  label?: string
  /** 固定的出线边 / 入线边（连接点）；不设则按节点相对位置自动选择 */
  fromSide?: Side
  toSide?: Side
  /** 手动拖拽的拐点（画板坐标）：正交连线会经过这个点 */
  bend?: { x: number; y: number }
}

export type Side = 'top' | 'bottom' | 'left' | 'right'

/** 折线的中点（按长度） */
function polylineMid(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return pts[0] ?? { x: 0, y: 0 }
  const seg = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y))
  let half = seg.reduce((a, b) => a + b, 0) / 2
  for (let i = 0; i < seg.length; i++) {
    if (half <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, half / seg[i]) : 0
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }
    }
    half -= seg[i]
  }
  return pts[0]
}

export interface FlowNodeStyle {
  fill?: string
  stroke?: string
  strokeWidth?: number
  fontSize?: number
  color?: string
}

const newId = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`

/**
 * 从根到当前元素刷新局部矩阵和世界矩阵。
 * 连线在 update 里立刻把世界坐标换成本地路径；父级（尤其是刚成组的分组）矩阵还是旧的时，线会飞走或选框被撑到画板原点。
 */
function syncWorldChain(ui?: IUI | null) {
  if (!ui) return
  const chain: any[] = []
  for (let p: any = ui; p; p = p.parent) chain.push(p)
  for (let i = chain.length - 1; i >= 0; i--) {
    chain[i].__updateLocalMatrix?.()
    chain[i].__updateWorldMatrix?.()
  }
}

/** ui 是否就是 movers 之一，或在其中某个之下（拖分组时整棵子树一起动） */
function coveredByMovers(ui: IUI, movers: IUI[]) {
  for (const m of movers) {
    if (ui === m) return true
    for (let p = ui.parent; p; p = p.parent) if (p === m) return true
  }
  return false
}

/**
 * 两端节点与连线相对同一父级的几何指纹。
 * 优先读 x/y/宽高，避免拖分组时 getBounds 在 lockLayout 下读到半新半旧矩阵。
 */
function relativeGeomKey(from: IUI, to: IUI, parent: IUI) {
  if (from.parent === parent && to.parent === parent) {
    return [from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height].map((n) => Math.round(Number(n) || 0)).join(',')
  }
  const fb = from.getBounds('box', parent),
    tb = to.getBounds('box', parent)
  return [fb.x, fb.y, fb.width, fb.height, tb.x, tb.y, tb.width, tb.height].map((n) => Math.round(n)).join(',')
}

export const isFlowNode = (ui?: IUI | null): boolean => !!ui && ui.tag === 'Box' && !!(ui as any).data?.flow
export const isConnector = (ui?: IUI | null): boolean => !!ui && !!(ui as any).data?.conn

/** 节点文字位置：图形内部 / 上方 / 下方 / 左侧 / 右侧 */
export type LabelPos = 'inside' | 'top' | 'bottom' | 'left' | 'right'

export const LABEL_POS_OPTIONS: { value: LabelPos; label: string }[] = [
  { value: 'inside', label: '内部' },
  { value: 'top', label: '上方' },
  { value: 'bottom', label: '下方' },
  { value: 'left', label: '左侧' },
  { value: 'right', label: '右侧' },
]

/** 图形默认的文字位置（工业符号默认在下方） */
export const defaultLabelPos = (def: FlowShapeDef): LabelPos => (def.labelPos === 'inside' ? 'inside' : 'bottom')

/** 按位置计算文字框（相对节点 Box） */
function labelProps(pos: LabelPos, w: number, h: number, fontSize = 16) {
  const gap = 6
  const side = Math.max(120, w * 1.2) // 左右两侧文字框宽度
  const topH = Math.ceil(fontSize * 1.25 * 3) // 上方最多 3 行，底对齐贴近图形
  switch (pos) {
    case 'inside':
      return { x: 0, y: 0, width: w, height: h, textAlign: 'center' as const, verticalAlign: 'middle' as const, padding: [4, 10] }
    case 'top':
      return { x: -50, y: -gap - topH, width: w + 100, height: topH, textAlign: 'center' as const, verticalAlign: 'bottom' as const, padding: 0 }
    case 'left':
      return { x: -gap - side, y: 0, width: side, height: h, textAlign: 'right' as const, verticalAlign: 'middle' as const, padding: 0 }
    case 'right':
      return { x: w + gap, y: 0, width: side, height: h, textAlign: 'left' as const, verticalAlign: 'middle' as const, padding: 0 }
    default:
      return { x: -50, y: h + gap, width: w + 100, height: undefined, textAlign: 'center' as const, verticalAlign: 'top' as const, padding: 0 }
  }
}

/** 节点当前的文字位置（兼容旧数据） */
export function labelPosOf(box: IUI): LabelPos {
  const data = (box as any).data ?? {}
  const def = FLOW_SHAPE_MAP.get(data.flow)
  return (data.labelPos as LabelPos) ?? (def ? defaultLabelPos(def) : 'inside')
}

/** 生成一个流程图节点（Box + 图形 Path + 文字 Text）的数据 */
export function flowNodeData(key: string, x: number, y: number, text?: string, style: FlowNodeStyle = {}, size?: { w: number; h: number }): IUIInputData {
  const def = FLOW_SHAPE_MAP.get(key) ?? FLOW_SHAPE_MAP.get('process')!
  const w = size?.w ?? def.w,
    h = size?.h ?? def.h
  return {
    tag: 'Box',
    id: newId('n'),
    name: def.label,
    textBox: true,
    overflow: 'show',
    x: Math.round(x),
    y: Math.round(y),
    width: w,
    height: h,
    editable: true,
    data: { flow: def.key, w, h, labelPos: defaultLabelPos(def) },
    children: [
      {
        tag: 'Path',
        name: '__shape',
        path: def.path(w, h),
        fill: style.fill ?? def.fill,
        stroke: style.stroke ?? '#334155',
        strokeWidth: style.strokeWidth ?? 2,
        strokeJoin: 'round',
      },
      {
        tag: 'Text',
        name: '__label',
        text: text ?? def.text,
        fontSize: style.fontSize ?? (def.labelPos === 'inside' ? (def.w < 100 ? 16 : 22) : 16),
        fill: style.color ?? '#1f2937',
        fontFamily: FONT,
        lineHeight: { type: 'percent', value: 1.25 },
        ...labelProps(defaultLabelPos(def), w, h, style.fontSize ?? (def.labelPos === 'inside' ? (def.w < 100 ? 16 : 22) : 16)),
      },
    ],
  } as IUIInputData
}

export const shapeOf = (box: IUI) => (box.children as IUI[] | undefined)?.find((c) => c.name === '__shape')
export const labelOf = (box: IUI) => (box.children as IUI[] | undefined)?.find((c) => c.name === '__label')

/**
 * 流程图管理：节点尺寸同步、连线（leafer-connector）、添加下一步、自动布局、AI 生成。
 * 连线放在画板内（随画板导出），其数据保存在 Connector.data.conn，
 * 页面 JSON 载入后由 hydrate() 重建为可交互的 Connector。
 */
export class FlowManager {
  private motions = new Map<IUI, { animation: ReturnType<Path['animate']> }>()
  /** 成组 / 解散期间禁止渲染驱动的连线重算，否则 dropTo 后矩阵未稳就会把线算偏 */
  private structureEditing = false
  playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(private ed: PosterEditor) {
    document.addEventListener('visibilitychange', this.syncPlayback)
  }

  beginStructureEdit() {
    this.structureEditing = true
  }

  endStructureEdit() {
    this.structureEditing = false
  }

  /** 页面隐藏时停播，返回后仅恢复用户允许的动画，不改变作品配置。 */
  private syncPlayback = () => {
    for (const { animation } of this.motions.values()) {
      if (this.playing && !document.hidden) animation.play()
      else animation.pause()
    }
  }

  setPlaying(playing: boolean) {
    this.playing = playing
    this.syncPlayback()
  }

  destroy() {
    document.removeEventListener('visibilitychange', this.syncPlayback)
    for (const { animation } of this.motions.values()) animation.kill()
    this.motions.clear()
  }

  /** 直接移动原连线的同色虚线，箭头和文字不变；保存时还原静态样式以排除逐帧偏移。 */
  private attachMotion(c: Connector, data: ConnData) {
    const motion = normalizeFlowMotion(data.motion)
    if (!motion.enabled) return
    const wire = (c as any).wire as Path
    const dash = Math.max(8, data.strokeWidth * 4)
    const gap = Math.max(8, data.strokeWidth * 3)
    const pattern = data.dashPattern?.length ? data.dashPattern : [dash, gap]
    wire.dashPattern = pattern
    wire.dashOffset = 0
    const { offset, duration } = flowMotionTiming(motion, pattern.reduce((sum, value) => sum + value, 0))
    const animation = wire.animate({ dashOffset: offset }, { duration, easing: 'linear', loop: true })
    this.motions.set(c as unknown as IUI, { animation })
    this.syncPlayback()
    const serialize = c.toJSON.bind(c)
    c.toJSON = (...args: any[]) => {
      const json = serialize(...args)
      const savedWire = json.children?.[c.children.indexOf(wire)]
      if (savedWire) {
        if (data.dashPattern?.length) savedWire.dashPattern = [...data.dashPattern]
        else delete savedWire.dashPattern
        delete savedWire.dashOffset
      }
      return json
    }
    const destroy = c.destroy.bind(c)
    c.destroy = () => {
      animation.kill()
      this.motions.delete(c as unknown as IUI)
      destroy()
    }
  }

  // ---------------------------------------------------------------- 拐点手柄 / 连接点

  private bendHandle: IUI | null = null
  private bendTarget: IUI | null = null
  private anchorDots: IUI[] = []

  /** 选中单条正交连线时显示拐点手柄：拖动改变走线，双击恢复自动走线 */
  updateBendHandle() {
    const sel = this.ed.selected
    const c = sel.length === 1 && isConnector(sel[0]) && (sel[0] as any).data.conn.route === 'orthogonal' ? sel[0] : null
    this.bendTarget = c
    if (!c) {
      if (this.bendHandle) this.bendHandle.visible = false
      return
    }
    const h = this.ensureBendHandle()
    const route: { x: number; y: number }[] | undefined = (c as any)._route
    const mid = route?.length ? polylineMid(route) : null
    if (!mid) return void (h.visible = false)
    h.x = mid.x
    h.y = mid.y
    h.visible = true
  }

  private ensureBendHandle(): IUI {
    if (this.bendHandle) return this.bendHandle
    const sky = (this.ed.app as any).sky
    const h = new Ellipse({
      width: 16,
      height: 16,
      around: 'center',
      fill: '#ffffff',
      stroke: '#4f7cff',
      strokeWidth: 3,
      cursor: 'move',
      hitRadius: 8,
      visible: false,
    } as any) as unknown as IUI
    sky.add(h)
    h.on(DragEvent.DRAG, (e: DragEvent) => {
      const c = this.bendTarget
      if (!c) return
      h.x = e.x
      h.y = e.y
      const p = this.frame.getInnerPoint({ x: e.x, y: e.y })
      ;(c as any).data = { conn: { ...(c as any).data.conn, bend: { x: Math.round(p.x), y: Math.round(p.y) } } }
      ;(c as any)._lastKey = null // 插件按节点位置缓存走线，拐点变化需清缓存强制重算
      ;(c as any).update?.()
    })
    h.on(DragEvent.END, () => this.ed.commit())
    h.on(PointerEvent.DOUBLE_TAP, () => {
      const c = this.bendTarget
      if (!c) return
      const conn = { ...(c as any).data.conn }
      delete conn.bend
      ;(c as any).data = { conn }
      ;(c as any)._lastKey = null // 插件按节点位置缓存走线，拐点变化需清缓存强制重算
      ;(c as any).update?.()
      this.ed.commit()
      setTimeout(() => this.updateBendHandle(), 50)
    })
    this.bendHandle = h
    return h
  }

  /** 节点上离世界坐标点最近的边；离边足够近时返回该边（连接点吸附），否则返回 undefined（自动） */
  nearestSide(node: IUI, world: { x: number; y: number }): Side | undefined {
    const p = this.frame.getInnerPoint(world)
    const b = node.getBounds('box', this.frame)
    const d: [Side, number][] = [
      ['top', Math.abs(p.y - b.y) / (b.height / 2)],
      ['bottom', Math.abs(b.y + b.height - p.y) / (b.height / 2)],
      ['left', Math.abs(p.x - b.x) / (b.width / 2)],
      ['right', Math.abs(b.x + b.width - p.x) / (b.width / 2)],
    ]
    d.sort((a, c) => a[1] - c[1])
    return d[0][1] < 0.45 ? d[0][0] : undefined
  }

  /** 连线模式下鼠标悬停节点时显示四个连接点，高亮将要吸附的那一个 */
  showAnchors(node: IUI | null, world?: { x: number; y: number }) {
    const sky = (this.ed.app as any).sky
    if (!this.anchorDots.length) {
      for (let i = 0; i < 4; i++) {
        const dot = new Ellipse({ width: 12, height: 12, around: 'center', fill: '#ffffff', stroke: '#4f7cff', strokeWidth: 2, hittable: false, visible: false } as any) as unknown as IUI
        sky.add(dot)
        this.anchorDots.push(dot)
      }
    }
    if (!node) return this.anchorDots.forEach((d) => (d.visible = false))
    const b = node.getBounds('box', this.frame)
    const side = world ? this.nearestSide(node, world) : undefined
    const pts: [Side, number, number][] = [
      ['top', b.x + b.width / 2, b.y],
      ['bottom', b.x + b.width / 2, b.y + b.height],
      ['left', b.x, b.y + b.height / 2],
      ['right', b.x + b.width, b.y + b.height / 2],
    ]
    pts.forEach(([sd, x, y], i) => {
      const w = this.frame.getWorldPoint({ x, y })
      const dot = this.anchorDots[i]
      dot.x = w.x
      dot.y = w.y
      dot.visible = true
      ;(dot as any).fill = sd === side ? '#4f7cff' : '#ffffff'
      dot.scaleX = dot.scaleY = sd === side ? 1.4 : 1
    })
  }

  private get frame() {
    return this.ed.frame
  }

  // ---------------------------------------------------------------- 查询

  nodes(): IUI[] {
    const out: IUI[] = []
    const walk = (list: IUI[]) =>
      list.forEach((u) => {
        if (isFlowNode(u)) out.push(u)
        else if (u.children?.length && !isConnector(u)) walk(u.children as IUI[])
      })
    walk(this.frame.children as IUI[])
    return out
  }

  /** 含分组内部的连线。成组后连线不再是画板的直接子元素，只扫顶层会让走线和刷新全部失效。 */
  connectors(): IUI[] {
    const out: IUI[] = []
    const walk = (list: IUI[]) => {
      for (const u of list) {
        if (isConnector(u)) out.push(u)
        else if (u.children?.length) walk(u.children as IUI[])
      }
    }
    walk(this.frame.children as IUI[])
    return out
  }

  /**
   * 元素刚换过父级（成组 / 解散 / 移入移出）后调用。
   * dropTo 已保持世界位置：连线与两端若仍在同一父级下，只同步缓存键，禁止按半新矩阵重算（否则一点击成组线就跑偏）。
   * 仅当端点拆散到不同父级时才真正重算路径。
   */
  noteStructureChange() {
    for (const c of this.connectors()) {
      const from = (c as any).fromNode as IUI | null | undefined
      const to = (c as any).toNode as IUI | null | undefined
      if (this.adoptConnectorCache(c, from, to)) continue
      ;(c as any)._lastKey = null
      ;(c as any)._relKey = null
      ;(c as any)._allowUpdate = true
      try {
        ;(c as any).update?.()
      } finally {
        ;(c as any)._allowUpdate = false
      }
    }
  }

  /**
   * 拖分组 / 多选平移结束后调用。
   * 整组平移同样只更新缓存；只有相对关系变了才重算。
   */
  afterTransform() {
    for (const c of this.connectors()) {
      const from = (c as any).fromNode as IUI | null | undefined
      const to = (c as any).toNode as IUI | null | undefined
      if (this.adoptConnectorCache(c, from, to)) continue
      ;(c as any)._lastKey = null
      ;(c as any).update?.()
    }
  }

  /**
   * dropTo / 整组平移后：世界外观已正确，把插件的世界缓存键对齐到当前位置，避免下一帧误判“节点动了”而重算。
   * @returns 是否已接管（true 则调用方不要再 update）
   */
  private adoptConnectorCache(c: IUI, from?: IUI | null, to?: IUI | null) {
    if (!from || !to || !c.parent) return false
    if (from.parent !== c.parent || to.parent !== c.parent) return false
    if (!(c as any).wire?.path) return false
    syncWorldChain(from)
    syncWorldChain(to)
    syncWorldChain(c)
    const opt = (c as any).options
    const fb = from.worldBoxBounds
    const tb = to.worldBoxBounds
    if (!opt || !fb || !tb) return false
    // 与 leafer-connector makeNodeKey 格式一致，否则下一帧仍会当成缓存失效
    ;(c as any)._lastKey =
      `${fb.x.toFixed(1)},${fb.y.toFixed(1)},${fb.width.toFixed(1)},${fb.height.toFixed(1)}|` +
      `${tb.x.toFixed(1)},${tb.y.toFixed(1)},${tb.width.toFixed(1)},${tb.height.toFixed(1)}|` +
      `${opt.routeType}|${opt.padding}|${opt.margin}|${opt.cornerRadius}|${opt.scaleMode}`
    ;(c as any)._relKey = relativeGeomKey(from, to, c.parent)
    const conn = (c as any).data?.conn as ConnData | undefined
    if (conn) {
      this.routeFor(conn)
      ;(c as any)._routingKey = this.routingKey
    }
    return true
  }

  /** 当前编辑器正在拖的对象是否同时带着这条连线的两端（整组平移，本地路径不该重算） */
  private isRigidDrag(c: IUI, from: IUI, to: IUI) {
    const ed = this.ed.app.editor as any
    if (!ed?.dragging && !ed?.moving) return false
    const movers = ed.list as IUI[] | undefined
    if (!movers?.length) return false
    return coveredByMovers(c, movers) && coveredByMovers(from, movers) && coveredByMovers(to, movers)
  }

  nodeById(id: string) {
    return this.nodes().find((n) => n.id === id)
  }

  hasFlow() {
    return this.nodes().length > 0 || this.connectors().length > 0
  }

  // ---------------------------------------------------------------- 节点

  /** 节点改变尺寸后重新生成图形路径并调整文字区域（保证线宽和文字不被拉伸） */
  syncNode(box: IUI) {
    const data = (box as any).data
    const def = FLOW_SHAPE_MAP.get(data?.flow)
    if (!def) return
    const w = Math.round(box.width ?? def.w),
      h = Math.round(box.height ?? def.h)
    if (data.w === w && data.h === h) return
    const shape = shapeOf(box)
    if (shape) (shape as any).path = def.path(w, h)
    ;(box as any).data = { ...data, w, h }
    this.layoutLabel(box)
  }

  /** 按节点的文字位置重新摆放文字 */
  layoutLabel(box: IUI) {
    const label = labelOf(box) as any
    if (!label) return
    Object.assign(label, labelProps(labelPosOf(box), Math.round(box.width ?? 0), Math.round(box.height ?? 0), label.fontSize ?? 16))
  }

  /** 修改选中节点的文字位置 */
  setLabelPos(boxes: IUI[], pos: LabelPos) {
    for (const box of boxes.filter(isFlowNode)) {
      ;(box as any).data = { ...(box as any).data, labelPos: pos }
      this.layoutLabel(box)
    }
    this.ed.commit()
  }

  syncAllNodes() {
    this.nodes().forEach((n) => this.syncNode(n))
  }

  /** 更换节点图形，保留位置、文字和颜色 */
  changeShape(box: IUI, key: string) {
    const def = FLOW_SHAPE_MAP.get(key)
    if (!def || !isFlowNode(box)) return
    const shape = shapeOf(box),
      label = labelOf(box)
    const w = def.w,
      h = def.h
    box.width = w
    box.height = h
    box.name = def.label
    // 内部 / 外部类图形互换时，文字位置改为新图形的默认位置
    const oldDef = FLOW_SHAPE_MAP.get((box as any).data.flow)
    const keepPos = oldDef && defaultLabelPos(oldDef) === defaultLabelPos(def)
    ;(box as any).data = { ...(box as any).data, flow: key, w, h, labelPos: keepPos ? labelPosOf(box) : defaultLabelPos(def) }
    if (shape) (shape as any).path = def.path(w, h)
    if (label) this.layoutLabel(box)
    this.ed.commit()
  }

  // ---------------------------------------------------------------- 连线

  private routingKey = ''
  private routingPlan = new Map<string, EdgeRoute>()

  /** 路由只在节点几何或连线关系改变时重算；动画偏移不参与缓存键。 */
  private routeFor(data: ConnData) {
    const actualNodes = this.nodes()
    const byId = new Map(actualNodes.map(n => [n.id!, n]))
    const nodes = actualNodes.map(n => ({ id: n.id!, shape: (n as any).data?.flow, ...routingBounds(n.getBounds('box', this.frame)) }))
    const keyOf = (d: ConnData) => `${d.from}\0${d.to}`
    const current = keyOf(data)
    const entries = this.connectors().map(c => (c as any).data.conn as ConnData).filter(d => keyOf(d) !== current)
    entries.push(data)
    const edges: RouteEdge[] = entries.filter(d => d.route === 'orthogonal').map(d => {
      const from = byId.get(d.from), to = byId.get(d.to)
      const sides = from && to ? this.sidesFor(from, to, d) : ['right', 'left'] as [Side, Side]
      return { key: keyOf(d), from: d.from, to: d.to, fromSide: sides[0], toSide: sides[1], bend: d.bend }
    }).sort((a, b) => a.key.localeCompare(b.key))
    const key = JSON.stringify([nodes, edges])
    if (this.routingKey !== key) {
      this.routingKey = key
      this.routingPlan = routeFlowEdges(nodes, edges)
    }
    return this.routingPlan.get(current)
  }

  private makeConnector(data: ConnData): Connector | null {
    const from = this.nodeById(data.from),
      to = this.nodeById(data.to)
    if (!from || !to || from === to) return null
    const [side1, side2] = this.sidesFor(from, to, data)
    const route = data.route === 'orthogonal' ? this.routeFor(data) : undefined
    // onDraw 可能在构造函数内首次调用，此时 c 还未赋值，用 holder 间接引用
    const holder: { c?: any } = {}
    const c: Connector = new Connector(this.ed.app as any, {
      from,
      to,
      // 初始出入边：上下关系走 底→顶，左右关系走 右→左（节点移动后动态更新，见下方 update 包装）
      opt1: { side: side1, percent: route?.fromPercent ?? .5, ...(route ? { linkPoint: this.frame.getWorldPoint(route.points[0]) } : {}) },
      opt2: { side: side2, percent: route?.toPercent ?? .5, ...(route ? { linkPoint: this.frame.getWorldPoint(route.points[route.points.length - 1]) } : {}) },
      routeType: data.route,
      stroke: data.stroke,
      strokeWidth: data.strokeWidth,
      dashPattern: data.dashPattern,
      startArrow: data.startArrow as any,
      endArrow: data.endArrow as any,
      cornerRadius: 10,
      padding: 26,
      margin: 2,
      label: data.label ? { text: data.label, editable: true, style: LABEL_STYLE } : undefined,
      labelOnDoubleClick: true,
      updateMode: 'render',
      renderThrottleMs: 16,
      // 记录最终走线（world 坐标），有手动拐点时让正交连线经过拐点
      onDraw: ({ defaultResult }: any) => {
        const conn = (holder.c?.data?.conn ?? data) as ConnData
        let pts = defaultResult.points as { x: number; y: number }[]
        let override: any
        if (conn.route === 'orthogonal') {
          const planned = this.routeFor(conn)
          if (planned) {
            pts = planned.points.map(p => this.frame.getWorldPoint(p))
            // 端口也以画板规划为准；s/e 可能来自平移前的世界矩阵，混用会让线头短暂漂移。
            override = { points: pts }
          }
        }
        if (holder.c) {
          holder.c._route = pts
          if (this.bendTarget === holder.c) queueMicrotask(() => this.updateBendHandle())
        }
        return override
      },
      onLabelChange: ({ newText }: { newText: string }) => {
        const cur = (c as any).data?.conn ?? data
        ;(c as any).data = { conn: { ...cur, label: newText } }
        this.ed.commit()
      },
    } as any)
    ;(c as any).data = { conn: { ...data } }
    holder.c = c
    ;(c as any)._lastKey = null // 插件按节点位置缓存走线，拐点变化需清缓存强制重算
      ;(c as any).update?.()
    c.name = '连线'
    c.editable = true
    // 连线只能被选中（改样式 / 删除），不能直接移动或缩放
    ;(c as any).editConfig = { moveable: false, resizeable: false, rotateable: false, skewable: false }
    // 出入边随节点相对位置动态变化：每次重新计算路径前按当前位置更新 opt1 / opt2
    // （插件以节点包围盒为缓存 key，节点移动后才会进入这里重算，开销很小）
    const opts = (c as any).options
    const rawUpdate = (c as any).update.bind(c)
    ;(c as any).update = () => {
      // 成组过程中排版/渲染会抢先 update；有现成路径就先不动，等 adoptConnectorCache 只同步缓存
      if (this.structureEditing && (c as any).wire?.path && !(c as any)._allowUpdate) return
      // 拖整组时 Leafer 会 lockLayout，世界矩阵半新半旧；若仍按 worldBoxBounds 重算，线会当场跑偏
      if (this.isRigidDrag(c, from, to) && (c as any).wire?.path) return
      // 节点和连线可能都在分组里，只刷新画板矩阵不够，分组自己的平移/缩放会漏掉
      syncWorldChain(from)
      syncWorldChain(to)
      syncWorldChain(c)
      if (from.parent && to.parent) {
        // 相对父级的 x/y 没变 = 只是父级在平移，本地路径应原样跟着走
        const parent = c.parent
        if (parent && (c as any).wire?.path) {
          const relKey = relativeGeomKey(from, to, parent)
          if ((c as any)._relKey === relKey && (c as any)._lastKey != null) return
          ;(c as any)._relKey = relKey
        }
        const conn = (c as any).data?.conn as ConnData
        const [s1, s2] = this.sidesFor(from, to, conn)
        const planned = conn.route === 'orthogonal' ? this.routeFor(conn) : undefined
        if ((c as any)._routingKey !== this.routingKey) {
          ;(c as any)._lastKey = null
          ;(c as any)._routingKey = this.routingKey
        }
        opts.opt1 = { ...(opts.opt1 ?? {}), side: s1, percent: planned?.fromPercent ?? .5, linkPoint: planned ? this.frame.getWorldPoint(planned.points[0]) : undefined }
        opts.opt2 = { ...(opts.opt2 ?? {}), side: s2, percent: planned?.toPercent ?? .5, linkPoint: planned ? this.frame.getWorldPoint(planned.points[planned.points.length - 1]) : undefined }
      }
      return rawUpdate()
    }
    // 插件内部的端点手柄只在 point 模式使用，却停在 (0,0) 撑大连线的包围盒（选框从画板左上角开始），
    // 节点模式下不需要，直接移出分组
    for (const h of [(c as any).fromHandle, (c as any).toHandle]) if (h?.parent === c) h.remove()
    // 成组后分组选框是子元素包围盒的并集。残留在原点的手柄 / 空路径会把整组选框拉满画板，解散后各连线自己的选框又正常。
    const rawBox = (c as any).__updateBoxBounds?.bind(c)
    if (rawBox) {
      ;(c as any).__updateBoxBounds = (second?: boolean) => {
        rawBox(second)
        const box = (c as any).__layout?.boxBounds
        if (!box) return
        const parts = [(c as any).wire, (c as any)._labelManager?.label].filter(Boolean)
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity
        for (const part of parts) {
          // 用布局后的局部盒，避免读到尚未同步的 __local（拖分组时会短暂变成从原点撑开）
          const b = part.getBounds?.('box', 'local') ?? part.__local
          if (!b || (b.width < 0.5 && b.height < 0.5)) continue
          minX = Math.min(minX, b.x)
          minY = Math.min(minY, b.y)
          maxX = Math.max(maxX, b.x + b.width)
          maxY = Math.max(maxY, b.y + b.height)
        }
        if (minX === Infinity) return
        box.x = minX
        box.y = minY
        box.width = Math.max(0.1, maxX - minX)
        box.height = Math.max(0.1, maxY - minY)
      }
    }
    this.attachMotion(c, data)
    const serialize = c.toJSON.bind(c)
    c.toJSON = (...args: any[]) => stableConnectorSnapshot(serialize(...args))
    return c
  }

  private sidesFor(from: IUI, to: IUI, fixed?: Partial<ConnData>): [Side, Side] {
    const [a1, a2] = this.autoSides(from, to)
    return [fixed?.fromSide ?? a1, fixed?.toSide ?? a2]
  }

  private autoSides(from: IUI, to: IUI): [Side, Side] {
    const a = routingBounds(from.getBounds('box', this.frame)),
      b = routingBounds(to.getBounds('box', this.frame))
    const dx = b.x + b.width / 2 - (a.x + a.width / 2)
    const dy = b.y + b.height / 2 - (a.y + a.height / 2)
    // 竖向间距明显大于横向时按上下连接（同一行的节点按左右连接）
    const vertical = Math.abs(dy) > Math.max(a.height, b.height) / 2 && Math.abs(dy) >= Math.abs(dx) * 0.6
    if (vertical) return dy > 0 ? ['bottom', 'top'] : ['top', 'bottom']
    return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  }

  /** 按当前节点位置重新确定所有连线的出入边（自动排版 / AI 生成后调用） */
  rebuildConnectors() {
    const sel = this.ed.selected
    for (const c of this.connectors()) {
      const parent = c.parent
      if (!parent) continue
      const idx = parent.children.indexOf(c)
      const n = this.makeConnector((c as any).data.conn)
      c.destroy()
      // 连线在分组里时要放回原分组，不能一律挂回画板
      if (n) parent.add(n, Math.max(0, idx))
    }
    if (sel.some(isConnector)) this.ed.app.editor.cancel()
  }

  /** 页面 JSON 载入后，把静态的连线数据重建为可交互的 Connector（含分组内的连线） */
  hydrate() {
    const pending: { old: IUI; parent: IUI; idx: number }[] = []
    const walk = (list: IUI[]) => {
      for (const old of [...list]) {
        // 已是运行时连线的不要再往下走，否则会扫到导线和手柄
        if (isConnector(old)) {
          if (!(old instanceof Connector)) pending.push({ old, parent: old.parent as IUI, idx: list.indexOf(old) })
        } else if (old.children?.length) walk(old.children as IUI[])
      }
    }
    walk(this.frame.children as IUI[])
    for (const { old, parent, idx } of pending) {
      const c = this.makeConnector((old as any).data.conn)
      old.destroy()
      if (c && parent) parent.add(c, idx)
    }
    requestAnimationFrame(() => this.refreshConnectors())
  }

  /** 强制所有连线重新计算路径 */
  refreshConnectors() {
    this.connectors().forEach((c) => (c as Connector).invalidate?.())
  }

  /** 两个节点之间是否已有连线（同方向） */
  findConnector(from: IUI, to: IUI) {
    return this.connectors().find((c) => {
      const d = (c as any).data.conn as ConnData
      return d.from === from.id && d.to === to.id
    })
  }

  /** 删除端点已不存在的连线 */
  removeDangling(): boolean {
    let removed = false
    const ids = new Set(this.nodes().map((n) => n.id))
    for (const c of this.connectors()) {
      const d = (c as any).data.conn as ConnData
      if (!ids.has(d.from) || !ids.has(d.to)) {
        c.destroy()
        removed = true
      }
    }
    return removed
  }

  /** 连接两个节点。连线插在两端节点之下，避免压住节点 */
  connect(from: IUI, to: IUI, patch: Partial<ConnData> = {}): IUI | null {
    if (!isFlowNode(from) || !isFlowNode(to) || from === to) return null
    // 同方向已有连线则不重复创建
    const exist = this.findConnector(from, to)
    if (exist) return exist
    const preset = CONN_STYLES.find((s) => s.key === (patch.style ?? 'flow')) ?? CONN_STYLES[0]
    const data: ConnData = {
      from: from.id!,
      to: to.id!,
      route: 'orthogonal',
      style: preset.key,
      stroke: preset.stroke,
      strokeWidth: preset.strokeWidth,
      dashPattern: preset.dashPattern,
      startArrow: 'none',
      endArrow: preset.endArrow,
      ...patch,
    }
    const c = this.makeConnector(data)
    if (!c) return null
    const top = (u: IUI) => {
      let t = u
      while (t.parent && t.parent !== this.frame) t = t.parent as IUI
      return t
    }
    const children = this.frame.children as IUI[]
    const idx = Math.min(children.indexOf(top(from)), children.indexOf(top(to)))
    this.frame.add(c, Math.max(0, idx))
    this.ed.commit()
    return c
  }

  /** 修改连线属性（路由、样式、箭头、文字），通过重建实现 */
  updateConnector(c: IUI, patch: Partial<ConnData>): IUI | null {
    if (!isConnector(c)) return null
    let data: ConnData = { ...(c as any).data.conn, ...patch }
    if (patch.style) {
      const preset = CONN_STYLES.find((s) => s.key === patch.style)
      if (preset) data = { ...data, stroke: preset.stroke, strokeWidth: preset.strokeWidth, dashPattern: preset.dashPattern, endArrow: preset.endArrow }
    }
    const idx = this.frame.children.indexOf(c)
    const n = this.makeConnector(data)
    if (!n) return null
    this.ed.app.editor.cancel()
    c.destroy()
    this.frame.add(n, idx)
    this.ed.app.editor.select(n)
    this.ed.commit()
    return n
  }

  reverseConnector(c: IUI) {
    const d = (c as any).data.conn as ConnData
    return this.updateConnector(c, { from: d.to, to: d.from })
  }

  /** 在节点的某个方向添加下一步并自动连线 */
  addNext(box: IUI, dir: 'right' | 'down' | 'left' | 'up', key?: string): IUI | null {
    if (!isFlowNode(box)) return null
    const k = key ?? (box as any).data.flow
    const def = FLOW_SHAPE_MAP.get(k)!
    const b = box.getBounds('box', this.frame)
    const gap = def.labelPos === 'below' ? 140 : 100
    let x = b.x + b.width / 2 - def.w / 2,
      y = b.y + b.height / 2 - def.h / 2
    if (dir === 'right') x = b.x + b.width + gap
    if (dir === 'left') x = b.x - gap - def.w
    if (dir === 'down') y = b.y + b.height + gap
    if (dir === 'up') y = b.y - gap - def.h
    const shape = shapeOf(box) as any
    const same = k === (box as any).data.flow
    const node = UI.one(flowNodeData(k, x, y, undefined, same ? { fill: shape?.fill, stroke: shape?.stroke, strokeWidth: shape?.strokeWidth } : { stroke: shape?.stroke }))
    this.frame.add(node)
    this.connect(box, node, this.connStyleNear(box))
    this.ed.app.editor.select(node)
    this.ed.commit()
    return node
  }

  /** 新连线沿用该节点已有连线的样式（例如工艺管线） */
  private connStyleNear(box: IUI): Partial<ConnData> {
    const c = this.connectors().find((x) => {
      const d = (x as any).data.conn as ConnData
      return d.from === box.id || d.to === box.id
    })
    if (!c) return {}
    const d = (c as any).data.conn as ConnData
    return { style: d.style, stroke: d.stroke, strokeWidth: d.strokeWidth, dashPattern: d.dashPattern, endArrow: d.endArrow, route: d.route }
  }

  /** 粘贴 / 创建副本后：给新节点换新 id，并把一起复制的连线重新指向新节点；只复制了一端的连线丢弃 */
  remapPasted(added: IUI[]): IUI[] {
    const map = new Map<string, string>()
    const walk = (u: IUI) => {
      if (isFlowNode(u)) {
        const nid = newId('n')
        map.set(u.id!, nid)
        u.id = nid
      } else if (u.children?.length && !isConnector(u)) (u.children as IUI[]).forEach(walk)
    }
    added.forEach(walk)
    const result: IUI[] = []
    for (const u of added) {
      if (!isConnector(u)) {
        result.push(u)
        continue
      }
      const d = (u as any).data.conn as ConnData
      const idx = this.frame.children.indexOf(u)
      u.destroy()
      if (map.has(d.from) && map.has(d.to)) {
        const c = this.makeConnector({ ...d, from: map.get(d.from)!, to: map.get(d.to)! })
        if (c) {
          this.frame.add(c, idx)
          result.push(c)
        }
      }
    }
    return result
  }

  // ---------------------------------------------------------------- 自动布局

  /** 用 dagre 对画板上的流程图做分层布局 */
  autoLayout(dir: 'TB' | 'LR' = 'TB', origin?: { x: number; y: number }) {
    const nodes = this.nodes().filter((n) => n.parent === this.frame)
    if (!nodes.length) return
    const g = new dagre.graphlib.Graph()
    g.setGraph({ rankdir: dir, nodesep: dir === 'TB' ? 70 : 60, ranksep: 90, marginx: 0, marginy: 0 })
    g.setDefaultEdgeLabel(() => ({}))
    // 文字在外侧的节点额外预留文字空间
    const room = (n: IUI) => {
      const pos = labelPosOf(n)
      const side = Math.max(120, (n.width ?? 0) * 1.2)
      return { w: pos === 'left' || pos === 'right' ? side + 6 : pos === 'top' || pos === 'bottom' ? 60 : 0, h: pos === 'top' || pos === 'bottom' ? 44 : 0 }
    }
    nodes.forEach((n) => {
      const r = room(n)
      g.setNode(n.id!, { width: (n.width ?? 100) + r.w, height: (n.height ?? 60) + r.h })
    })
    for (const c of this.connectors()) {
      const d = (c as any).data.conn as ConnData
      if (g.hasNode(d.from) && g.hasNode(d.to)) g.setEdge(d.from, d.to, { width: d.label ? 80 : 1, height: d.label ? 30 : 1 })
    }
    dagre.layout(g)
    const graph = g.graph() as any
    const W = this.frame.width ?? 0,
      H = this.frame.height ?? 0
    const ox = origin?.x ?? Math.max(60, (W - (graph.width ?? 0)) / 2)
    const oy = origin?.y ?? Math.max(60, (H - (graph.height ?? 0)) / 2)
    for (const n of nodes) {
      const p = g.node(n.id!) as any
      const pos = labelPosOf(n)
      const r = room(n)
      // 图形在预留框内偏向文字的反方向
      const cx = ox + p.x + (pos === 'left' ? r.w / 2 : pos === 'right' ? -r.w / 2 : 0)
      const cy = oy + p.y + (pos === 'top' ? r.h / 2 : pos === 'bottom' ? -r.h / 2 : 0)
      n.x = Math.round(cx - (n.width ?? 0) / 2)
      n.y = Math.round(cy - (n.height ?? 0) / 2)
    }
    // 自动排版后手动拐点 / 固定连接点已不再合适，恢复自动走线
    for (const c of this.connectors()) {
      const conn = { ...(c as any).data.conn }
      delete conn.bend
      delete conn.fromSide
      delete conn.toSide
      ;(c as any).data = { conn }
    }
    this.rebuildConnectors()
    this.ed.commit()
    return { width: graph.width as number, height: graph.height as number }
  }

  // ---------------------------------------------------------------- AI

  /** 根据 AI 返回的节点 / 边生成流程图并自动布局；画板尺寸不够时自动扩大 */
  buildFromSpec(spec: FlowSpec, opts: { replace: boolean }) {
    if (opts.replace) {
      this.ed.app.editor.cancel()
      this.frame.clear()
    }
    const idMap = new Map<string, IUI>()
    for (const n of spec.nodes ?? []) {
      const key = FLOW_SHAPE_MAP.has(n.type) ? n.type : 'process'
      const node = UI.one(flowNodeData(key, 0, 0, n.label || undefined))
      this.frame.add(node)
      idMap.set(String(n.id), node)
    }
    for (const e of spec.edges ?? []) {
      const a = idMap.get(String(e.from)),
        b = idMap.get(String(e.to))
      if (a && b) this.connect(a, b, { label: e.label || undefined, style: e.style || (spec.kind === 'industrial' ? 'pipe' : 'flow') })
    }
    const dir = spec.direction === 'LR' ? 'LR' : 'TB'
    const size = this.autoLayout(dir, { x: 0, y: 0 })
    if (size) {
      const margin = 120
      const needW = Math.ceil(size.width + margin * 2 + 100),
        needH = Math.ceil(size.height + margin * 2 + 140)
      // 替换整页时画布贴合内容（不小于 1200×800），追加时只在不够大时扩大
      const W = opts.replace ? Math.max(1200, needW) : Math.max(this.frame.width ?? 0, needW)
      const H = opts.replace ? Math.max(800, needH) : Math.max(this.frame.height ?? 0, needH)
      this.frame.width = W
      this.frame.height = H
      this.autoLayout(dir)
    }
    this.ed.commit()
    requestAnimationFrame(() => this.ed.zoomFit())
  }
}

export interface FlowSpec {
  kind?: 'flow' | 'industrial'
  direction?: 'TB' | 'LR'
  title?: string
  nodes: { id: string | number; type: string; label: string }[]
  edges: { from: string | number; to: string | number; label?: string; style?: string }[]
}
