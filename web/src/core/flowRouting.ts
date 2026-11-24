/** 正交连线的全图路由：分配端口并评估平行通道，防止不同关系共用一段线。 */
export interface RoutePoint { x: number; y: number }
export interface RouteNode extends RoutePoint { id: string; width: number; height: number; shape?: string }
export type RouteSide = 'top' | 'right' | 'bottom' | 'left'
export interface RouteEdge { key: string; from: string; to: string; fromSide: RouteSide; toSide: RouteSide; bend?: RoutePoint }
export interface EdgeRoute { points: RoutePoint[]; fromPercent: number; toPercent: number }
const CLEARANCE = 14
const GAP = 18
const PAD = 26
const same = (a: number, b: number) => Math.abs(a - b) < .1

/** 世界坐标往返有浮点噪声；统一到万分之一画板像素，避免等价候选路径因平移而换序。 */
export const routingCoordinate = (value: number) => Math.round(value * 10000) / 10000 || 0

/** 路由缓存只依赖画板几何，不携带视口矩阵或 Bounds 的其他运行时字段。 */
export function routingBounds(value: { x: number; y: number; width: number; height: number }) {
  return { x: routingCoordinate(value.x), y: routingCoordinate(value.y), width: routingCoordinate(value.width), height: routingCoordinate(value.height) }
}

/** 连接线和标签的派生几何排除坐标往返噪声，数据参数不做舍入，防止平移污染撤销/草稿。 */
export function stableConnectorSnapshot(value: Record<string, any>): Record<string, any> {
  for (const key of ['x', 'y', 'width', 'height']) if (typeof value[key] === 'number') value[key] = routingCoordinate(value[key])
  if (Array.isArray(value.path)) value.path = value.path.map((n: unknown) => typeof n === 'number' ? routingCoordinate(n) : n)
  else if (typeof value.path === 'string') value.path = value.path.replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi, (n: string) => String(routingCoordinate(Number(n))))
  if (Array.isArray(value.children)) value.children.forEach(stableConnectorSnapshot)
  return value
}

/** 去重和压缩同方向共线点，保留折返，供插件生成圆角而不改变实际连接关系。 */
export function simplifyRoute(points: RoutePoint[]): RoutePoint[] {
  const result: RoutePoint[] = []
  for (const p of points) {
    const b = result.at(-1), a = result.at(-2)
    if (b && same(b.x, p.x) && same(b.y, p.y)) continue
    if (a && b && ((same(a.x, b.x) && same(b.x, p.x) && (b.y - a.y) * (p.y - b.y) >= 0) || (same(a.y, b.y) && same(b.y, p.y) && (b.x - a.x) * (p.x - b.x) >= 0))) result.pop()
    result.push(p)
  }
  return result
}

function anchor(n: RouteNode, side: RouteSide, percent: number) {
  // 与 leafer-connector 的 margin=2、percent 一致，路径首尾准确落在真实端口。
  const link = side === 'left' || side === 'right'
    ? { x: side === 'left' ? n.x - 2 : n.x + n.width + 2, y: n.y - 2 + (n.height + 4) * percent }
    : { x: n.x - 2 + (n.width + 4) * percent, y: side === 'top' ? n.y - 2 : n.y + n.height + 2 }
  // 判断菱形的分支端口落在斜边，不能沿用矩形包围盒，否则线头会悬空。
  if (n.shape === 'decision') {
    if (side === 'left' || side === 'right') {
      link.y = n.y + n.height * percent
      link.x = n.x + n.width / 2 + (side === 'left' ? -1 : 1) * (n.width / 2 * (1 - 2 * Math.abs(percent - .5)) + 2)
    } else {
      link.x = n.x + n.width * percent
      link.y = n.y + n.height / 2 + (side === 'top' ? -1 : 1) * (n.height / 2 * (1 - 2 * Math.abs(percent - .5)) + 2)
    }
  }
  const pad = { ...link }
  if (side === 'left') pad.x = n.x - 2 - PAD
  if (side === 'right') pad.x = n.x + n.width + 2 + PAD
  if (side === 'top') pad.y = n.y - 2 - PAD
  if (side === 'bottom') pad.y = n.y + n.height + 2 + PAD
  return { link, pad }
}

/** 返回线段穿过矩形内部的长度；接触边界不算穿越，水平/竖直使用同一判定。 */
function obstruction(a: RoutePoint, b: RoutePoint, r: RouteNode) {
  if (same(a.y, b.y) && a.y > r.y && a.y < r.y + r.height) return Math.max(0, Math.min(Math.max(a.x, b.x), r.x + r.width) - Math.max(Math.min(a.x, b.x), r.x))
  if (same(a.x, b.x) && a.x > r.x && a.x < r.x + r.width) return Math.max(0, Math.min(Math.max(a.y, b.y), r.y + r.height) - Math.max(Math.min(a.y, b.y), r.y))
  return 0
}

/** 同向重叠惩罚远大于绕行距离；近距离平行线也保持可辨认间隔，交叉只作次级惩罚。 */
function segmentPenalty(a: RoutePoint, b: RoutePoint, c: RoutePoint, d: RoutePoint) {
  const h = same(a.y, b.y), otherH = same(c.y, d.y)
  if (h === otherH) {
    const distance = Math.abs(h ? a.y - c.y : a.x - c.x)
    const overlap = Math.min(Math.max(h ? a.x : a.y, h ? b.x : b.y), Math.max(h ? c.x : c.y, h ? d.x : d.y)) - Math.max(Math.min(h ? a.x : a.y, h ? b.x : b.y), Math.min(h ? c.x : c.y, h ? d.x : d.y))
    return overlap > 1 && distance < GAP ? overlap * (distance < 1 ? 80 : 8) + 300 : 0
  }
  const y = h ? a.y : c.y, x = h ? c.x : a.x
  return x > Math.min(h ? a.x : c.x, h ? b.x : d.x) && x < Math.max(h ? a.x : c.x, h ? b.x : d.x) && y > Math.min(h ? c.y : a.y, h ? d.y : b.y) && y < Math.max(h ? c.y : a.y, h ? d.y : b.y) ? 90 : 0
}

/** 输入按稳定的边键排序，相同作品重载/撤销不会因渲染顺序不同而跳线。 */
export function routeFlowEdges(nodes: RouteNode[], edges: RouteEdge[]): Map<string, EdgeRoute> {
  nodes = nodes.map(n => ({ ...n, ...routingBounds(n) }))
  edges = edges.map(e => e.bend ? { ...e, bend: { x: routingCoordinate(e.bend.x), y: routingCoordinate(e.bend.y) } } : e)
  const byId = new Map(nodes.map(n => [n.id, n]))
  const ports = new Map<string, { edge: RouteEdge; end: 'from' | 'to'; other: RouteNode }[]>()
  for (const edge of edges) for (const end of ['from', 'to'] as const) {
    const other = byId.get(end === 'from' ? edge.to : edge.from)
    if (!other || !byId.has(edge[end])) continue
    const key = `${edge[end]}:${edge[`${end}Side`]}`
    const list = ports.get(key) || []
    list.push({ edge, end, other }); ports.set(key, list)
  }
  const percents = new Map<string, number>()
  for (const [key, list] of ports) {
    const horizontalSide = key.endsWith(':top') || key.endsWith(':bottom')
    list.sort((a, b) => (horizontalSide ? a.other.x + a.other.width / 2 - b.other.x - b.other.width / 2 : a.other.y + a.other.height / 2 - b.other.y - b.other.height / 2) || a.edge.key.localeCompare(b.edge.key) || a.end.localeCompare(b.end))
    list.forEach((entry, i) => percents.set(`${entry.edge.key}:${entry.end}`, list.length === 1 ? .5 : .2 + .6 * i / (list.length - 1)))
  }
  const obstacles = nodes.map(n => ({ ...n, x: n.x - CLEARANCE, y: n.y - CLEARANCE, width: n.width + CLEARANCE * 2, height: n.height + CLEARANCE * 2 }))
  const reserved: RoutePoint[][] = []
  const result = new Map<string, EdgeRoute>()
  // 手动路径优先保留，其余先布短线，再让长距离回线绕行。
  const sorted = [...edges].sort((a, b) => Number(!!b.bend) - Number(!!a.bend) || distance(a) - distance(b) || a.key.localeCompare(b.key))
  function distance(e: RouteEdge) { const a = byId.get(e.from), b = byId.get(e.to); return a && b ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : Infinity }
  for (const edge of sorted) {
    const from = byId.get(edge.from), to = byId.get(edge.to)
    if (!from || !to) continue
    const fp = percents.get(`${edge.key}:from`) ?? .5, tp = percents.get(`${edge.key}:to`) ?? .5
    const s = anchor(from, edge.fromSide, fp), e = anchor(to, edge.toSide, tp)
    const candidates: RoutePoint[][] = []
    const xs = new Set([s.pad.x, e.pad.x, (s.pad.x + e.pad.x) / 2])
    const ys = new Set([s.pad.y, e.pad.y, (s.pad.y + e.pad.y) / 2])
    for (const r of obstacles) { xs.add(r.x - GAP); xs.add(r.x + r.width + GAP); ys.add(r.y - GAP); ys.add(r.y + r.height + GAP) }
    for (const route of reserved) for (const p of route) { xs.add(p.x - GAP); xs.add(p.x + GAP); ys.add(p.y - GAP); ys.add(p.y + GAP) }
    if (edge.bend) {
      const b = edge.bend
      candidates.push([s.pad, edge.fromSide === 'left' || edge.fromSide === 'right' ? { x: b.x, y: s.pad.y } : { x: s.pad.x, y: b.y }, b, edge.toSide === 'left' || edge.toSide === 'right' ? { x: b.x, y: e.pad.y } : { x: e.pad.x, y: b.y }, e.pad])
    } else {
      for (const x of xs) candidates.push([s.pad, { x, y: s.pad.y }, { x, y: e.pad.y }, e.pad])
      for (const y of ys) candidates.push([s.pad, { x: s.pad.x, y }, { x: e.pad.x, y }, e.pad])
    }
    let best: RoutePoint[] = [], bestScore = Infinity
    for (const raw of candidates) {
      const route = simplifyRoute(raw)
      let score = route.length * 16
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i]
        score += Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
        for (const r of obstacles) score += obstruction(a, b, r) * 10000
        for (const other of reserved) for (let j = 1; j < other.length; j++) score += segmentPenalty(a, b, other[j - 1], other[j])
      }
      if (score < bestScore) { bestScore = score; best = route }
    }
    const points = simplifyRoute([s.link, ...best, e.link])
    reserved.push(points)
    result.set(edge.key, { points, fromPercent: fp, toPercent: tp })
  }
  return result
}
