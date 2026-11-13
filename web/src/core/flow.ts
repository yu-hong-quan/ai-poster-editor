import { Connector } from 'leafer-connector'
import { UI, type IUI, type IUIInputData } from 'leafer-editor'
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
  startArrow: string
  endArrow: string
  label?: string
}

export interface FlowNodeStyle {
  fill?: string
  stroke?: string
  strokeWidth?: number
  fontSize?: number
  color?: string
}

const newId = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`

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
  constructor(private ed: PosterEditor) {}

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

  connectors(): IUI[] {
    return (this.frame.children as IUI[]).filter(isConnector)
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

  private makeConnector(data: ConnData): Connector | null {
    const from = this.nodeById(data.from),
      to = this.nodeById(data.to)
    if (!from || !to || from === to) return null
    const [side1, side2] = this.sidesFor(from, to)
    const c: Connector = new Connector(this.ed.app as any, {
      from,
      to,
      // 初始出入边：上下关系走 底→顶，左右关系走 右→左（节点移动后动态更新，见下方 update 包装）
      opt1: { side: side1 },
      opt2: { side: side2 },
      routeType: data.route,
      stroke: data.stroke,
      strokeWidth: data.strokeWidth,
      dashPattern: data.dashPattern,
      startArrow: data.startArrow as any,
      endArrow: data.endArrow as any,
      cornerRadius: 10,
      padding: 24,
      margin: 2,
      label: data.label ? { text: data.label, editable: true, style: LABEL_STYLE } : undefined,
      labelOnDoubleClick: true,
      updateMode: 'render',
      renderThrottleMs: 16,
      onLabelChange: ({ newText }: { newText: string }) => {
        const cur = (c as any).data?.conn ?? data
        ;(c as any).data = { conn: { ...cur, label: newText } }
        this.ed.commit()
      },
    } as any)
    ;(c as any).data = { conn: { ...data } }
    c.name = '连线'
    c.editable = true
    // 连线只能被选中（改样式 / 删除），不能直接移动或缩放
    ;(c as any).editConfig = { moveable: false, resizeable: false, rotateable: false, skewable: false }
    // 出入边随节点相对位置动态变化：每次重新计算路径前按当前位置更新 opt1 / opt2
    // （插件以节点包围盒为缓存 key，节点移动后才会进入这里重算，开销很小）
    const opts = (c as any).options
    const rawUpdate = (c as any).update.bind(c)
    ;(c as any).update = () => {
      if (from.parent && to.parent) {
        const [s1, s2] = this.sidesFor(from, to)
        opts.opt1 = { ...(opts.opt1 ?? {}), side: s1 }
        opts.opt2 = { ...(opts.opt2 ?? {}), side: s2 }
      }
      return rawUpdate()
    }
    // 插件内部的端点手柄只在 point 模式使用，却停在 (0,0) 撑大连线的包围盒（选框从画板左上角开始），
    // 节点模式下不需要，直接移出分组
    for (const h of [(c as any).fromHandle, (c as any).toHandle]) if (h?.parent === c) h.remove()
    return c
  }

  private sidesFor(from: IUI, to: IUI): ['top' | 'bottom' | 'left' | 'right', 'top' | 'bottom' | 'left' | 'right'] {
    const a = from.getBounds('box', this.frame),
      b = to.getBounds('box', this.frame)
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
      const idx = this.frame.children.indexOf(c)
      const n = this.makeConnector((c as any).data.conn)
      c.destroy()
      if (n) this.frame.add(n, idx)
    }
    if (sel.some(isConnector)) this.ed.app.editor.cancel()
  }

  /** 页面 JSON 载入后，把静态的连线数据重建为可交互的 Connector */
  hydrate() {
    const children = this.frame.children as IUI[]
    for (const old of [...children]) {
      if (!isConnector(old) || old instanceof Connector) continue
      const idx = children.indexOf(old)
      const c = this.makeConnector((old as any).data.conn)
      old.destroy()
      if (c) this.frame.add(c, idx)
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
