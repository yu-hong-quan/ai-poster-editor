/**
 * 流程图 / 工业流程图（P&ID 风格）图形库。
 * 每个图形用 (w, h) => SVG path 生成，节点改变尺寸时重新生成路径，线宽和文字不会被拉伸。
 */

export type FlowGroup = 'flow' | 'industrial'

export interface FlowShapeDef {
  key: string
  label: string
  group: FlowGroup
  w: number
  h: number
  /** 文字位置：inside 居中在图形内；below 在图形下方（工业符号） */
  labelPos: 'inside' | 'below'
  text: string
  fill: string
  path: (w: number, h: number) => string
}

const n = (v: number) => Math.round(v * 100) / 100
const K = 0.5523 // 圆弧贝塞尔近似系数

/** 椭圆（4 段三次贝塞尔） */
function ellipse(cx: number, cy: number, rx: number, ry: number) {
  const kx = rx * K,
    ky = ry * K
  return (
    `M${n(cx - rx)} ${n(cy)} C${n(cx - rx)} ${n(cy - ky)} ${n(cx - kx)} ${n(cy - ry)} ${n(cx)} ${n(cy - ry)} ` +
    `C${n(cx + kx)} ${n(cy - ry)} ${n(cx + rx)} ${n(cy - ky)} ${n(cx + rx)} ${n(cy)} ` +
    `C${n(cx + rx)} ${n(cy + ky)} ${n(cx + kx)} ${n(cy + ry)} ${n(cx)} ${n(cy + ry)} ` +
    `C${n(cx - kx)} ${n(cy + ry)} ${n(cx - rx)} ${n(cy + ky)} ${n(cx - rx)} ${n(cy)} Z `
  )
}

/** 圆角矩形 */
function roundRect(x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2)
  const k = r * (1 - K)
  return (
    `M${n(x + r)} ${n(y)} L${n(x + w - r)} ${n(y)} C${n(x + w - k)} ${n(y)} ${n(x + w)} ${n(y + k)} ${n(x + w)} ${n(y + r)} ` +
    `L${n(x + w)} ${n(y + h - r)} C${n(x + w)} ${n(y + h - k)} ${n(x + w - k)} ${n(y + h)} ${n(x + w - r)} ${n(y + h)} ` +
    `L${n(x + r)} ${n(y + h)} C${n(x + k)} ${n(y + h)} ${n(x)} ${n(y + h - k)} ${n(x)} ${n(y + h - r)} ` +
    `L${n(x)} ${n(y + r)} C${n(x)} ${n(y + k)} ${n(x + k)} ${n(y)} ${n(x + r)} ${n(y)} Z `
  )
}

const poly = (pts: number[][], close = true) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + (close ? ' Z ' : ' ')
const line = (x1: number, y1: number, x2: number, y2: number) => `M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)} `

/** 阀门基础：领结形（两个对顶三角形） */
function bowtie(x: number, y: number, w: number, h: number) {
  return poly([[x, y], [x + w / 2, y + h / 2], [x, y + h]]) + poly([[x + w, y], [x + w / 2, y + h / 2], [x + w, y + h]])
}

/** 立式容器：矩形 + 椭圆封头 */
function vessel(x: number, y: number, w: number, h: number) {
  const head = Math.min(w * 0.25, h * 0.2)
  const k = head * K,
    rx = w / 2
  const kx = rx * K
  return (
    `M${n(x)} ${n(y + head)} C${n(x)} ${n(y + head - k)} ${n(x + rx - kx)} ${n(y)} ${n(x + rx)} ${n(y)} ` +
    `C${n(x + rx + kx)} ${n(y)} ${n(x + w)} ${n(y + head - k)} ${n(x + w)} ${n(y + head)} ` +
    `L${n(x + w)} ${n(y + h - head)} C${n(x + w)} ${n(y + h - head + k)} ${n(x + rx + kx)} ${n(y + h)} ${n(x + rx)} ${n(y + h)} ` +
    `C${n(x + rx - kx)} ${n(y + h)} ${n(x)} ${n(y + h - head + k)} ${n(x)} ${n(y + h - head)} Z `
  )
}

/** 卧式容器 */
function hvessel(x: number, y: number, w: number, h: number) {
  const head = Math.min(h * 0.25, w * 0.2)
  const k = head * K,
    ry = h / 2,
    ky = ry * K
  return (
    `M${n(x + head)} ${n(y)} L${n(x + w - head)} ${n(y)} C${n(x + w - head + k)} ${n(y)} ${n(x + w)} ${n(y + ry - ky)} ${n(x + w)} ${n(y + ry)} ` +
    `C${n(x + w)} ${n(y + ry + ky)} ${n(x + w - head + k)} ${n(y + h)} ${n(x + w - head)} ${n(y + h)} ` +
    `L${n(x + head)} ${n(y + h)} C${n(x + head - k)} ${n(y + h)} ${n(x)} ${n(y + ry + ky)} ${n(x)} ${n(y + ry)} ` +
    `C${n(x)} ${n(y + ry - ky)} ${n(x + head - k)} ${n(y)} ${n(x + head)} ${n(y)} Z `
  )
}

const WHITE = '#ffffff'

export const FLOW_SHAPES: FlowShapeDef[] = [
  // ---------------------------------------------------------------- 通用流程图
  { key: 'terminator', label: '开始/结束', group: 'flow', w: 200, h: 80, labelPos: 'inside', text: '开始', fill: '#e8f5e9', path: (w, h) => roundRect(0, 0, w, h, h / 2) },
  { key: 'process', label: '处理', group: 'flow', w: 200, h: 100, labelPos: 'inside', text: '处理步骤', fill: '#eef2ff', path: (w, h) => roundRect(0, 0, w, h, 8) },
  { key: 'decision', label: '判断', group: 'flow', w: 200, h: 130, labelPos: 'inside', text: '条件?', fill: '#fff7e6', path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) },
  { key: 'io', label: '输入/输出', group: 'flow', w: 210, h: 100, labelPos: 'inside', text: '输入数据', fill: '#e6f7ff', path: (w, h) => poly([[w * 0.18, 0], [w, 0], [w * 0.82, h], [0, h]]) },
  {
    key: 'document', label: '文档', group: 'flow', w: 200, h: 110, labelPos: 'inside', text: '文档', fill: '#f9f0ff',
    path: (w, h) => `M0 0 L${w} 0 L${w} ${n(h * 0.85)} C${n(w * 0.75)} ${n(h * 0.7)} ${n(w * 0.25)} ${n(h * 1.05)} 0 ${n(h * 0.88)} Z `,
  },
  {
    key: 'subprocess', label: '子流程', group: 'flow', w: 200, h: 100, labelPos: 'inside', text: '子流程', fill: '#eef2ff',
    path: (w, h) => poly([[0, 0], [w, 0], [w, h], [0, h]]) + line(w * 0.1, 0, w * 0.1, h) + line(w * 0.9, 0, w * 0.9, h),
  },
  {
    key: 'database', label: '数据库', group: 'flow', w: 160, h: 120, labelPos: 'inside', text: '数据库', fill: '#e6fffb',
    path: (w, h) => {
      const ry = h * 0.12
      const k = ry * K,
        kx = (w / 2) * K
      return (
        ellipse(w / 2, ry, w / 2, ry) +
        `M0 ${n(ry)} L0 ${n(h - ry)} C0 ${n(h - ry + k)} ${n(w / 2 - kx)} ${n(h)} ${n(w / 2)} ${n(h)} C${n(w / 2 + kx)} ${n(h)} ${w} ${n(h - ry + k)} ${w} ${n(h - ry)} L${w} ${n(ry)} `
      )
    },
  },
  { key: 'manualInput', label: '手动输入', group: 'flow', w: 200, h: 100, labelPos: 'inside', text: '手动输入', fill: '#e6f7ff', path: (w, h) => poly([[0, h * 0.3], [w, 0], [w, h], [0, h]]) },
  { key: 'preparation', label: '准备', group: 'flow', w: 210, h: 100, labelPos: 'inside', text: '准备', fill: '#fff7e6', path: (w, h) => poly([[w * 0.15, 0], [w * 0.85, 0], [w, h / 2], [w * 0.85, h], [w * 0.15, h], [0, h / 2]]) },
  {
    key: 'delay', label: '延迟', group: 'flow', w: 180, h: 100, labelPos: 'inside', text: '等待', fill: '#fff1f0',
    path: (w, h) => {
      const r = h / 2,
        x = w - r
      return `M0 0 L${n(x)} 0 C${n(x + r * K)} 0 ${w} ${n(r - r * K)} ${w} ${n(r)} C${w} ${n(r + r * K)} ${n(x + r * K)} ${h} ${n(x)} ${h} L0 ${h} Z `
    },
  },
  { key: 'manualOp', label: '人工操作', group: 'flow', w: 200, h: 100, labelPos: 'inside', text: '人工操作', fill: '#fff7e6', path: (w, h) => poly([[0, 0], [w, 0], [w * 0.82, h], [w * 0.18, h]]) },
  { key: 'connector', label: '连接点', group: 'flow', w: 70, h: 70, labelPos: 'inside', text: 'A', fill: WHITE, path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) },
  { key: 'offPage', label: '跨页连接', group: 'flow', w: 90, h: 100, labelPos: 'inside', text: '1', fill: WHITE, path: (w, h) => poly([[0, 0], [w, 0], [w, h * 0.65], [w / 2, h], [0, h * 0.65]]) },
  {
    key: 'note', label: '注释', group: 'flow', w: 200, h: 110, labelPos: 'inside', text: '备注说明', fill: '#fffbe6',
    path: (w, h) => {
      const c = Math.min(28, w * 0.2, h * 0.3)
      return poly([[0, 0], [w - c, 0], [w, c], [w, h], [0, h]]) + poly([[w - c, 0], [w - c, c], [w, c]], false)
    },
  },

  // ---------------------------------------------------------------- 工业流程图（P&ID 风格）
  {
    key: 'pump', label: '离心泵', group: 'industrial', w: 80, h: 80, labelPos: 'below', text: 'P-101', fill: WHITE,
    path: (w, h) => {
      const r = Math.min(w, h) * 0.4,
        cx = w / 2,
        cy = h * 0.45
      return ellipse(cx, cy, r, r) + poly([[cx, cy - r], [w, cy - r], [w, cy - r * 0.55], [cx + r * 0.85, cy - r * 0.55]], false) + poly([[cx - r * 0.75, cy + r * 0.65], [cx - r, h], [cx + r, h], [cx + r * 0.75, cy + r * 0.65]], false)
    },
  },
  {
    key: 'compressor', label: '压缩机', group: 'industrial', w: 90, h: 90, labelPos: 'below', text: 'C-101', fill: WHITE,
    path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) + line(w * 0.15, h * 0.15, w * 0.85, h * 0.32) + line(w * 0.15, h * 0.85, w * 0.85, h * 0.68),
  },
  {
    key: 'fan', label: '风机', group: 'industrial', w: 80, h: 80, labelPos: 'below', text: 'F-101', fill: WHITE,
    path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) + poly([[w / 2, h / 2], [w * 0.5, h * 0.12], [w * 0.68, h * 0.3]]) + poly([[w / 2, h / 2], [w * 0.88, h * 0.5], [w * 0.7, h * 0.68]]) + poly([[w / 2, h / 2], [w * 0.5, h * 0.88], [w * 0.32, h * 0.7]]) + poly([[w / 2, h / 2], [w * 0.12, h * 0.5], [w * 0.3, h * 0.32]]),
  },
  {
    key: 'motor', label: '电机', group: 'industrial', w: 70, h: 70, labelPos: 'below', text: 'M-101', fill: WHITE,
    path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) + poly([[w * 0.28, h * 0.7], [w * 0.28, h * 0.3], [w * 0.5, h * 0.55], [w * 0.72, h * 0.3], [w * 0.72, h * 0.7]], false),
  },
  { key: 'gateValve', label: '闸阀', group: 'industrial', w: 70, h: 40, labelPos: 'below', text: 'V-101', fill: WHITE, path: (w, h) => bowtie(0, 0, w, h) },
  { key: 'globeValve', label: '截止阀', group: 'industrial', w: 70, h: 40, labelPos: 'below', text: 'V-102', fill: WHITE, path: (w, h) => bowtie(0, 0, w, h) + ellipse(w / 2, h / 2, h * 0.16, h * 0.16) },
  { key: 'ballValve', label: '球阀', group: 'industrial', w: 70, h: 40, labelPos: 'below', text: 'V-103', fill: WHITE, path: (w, h) => bowtie(0, 0, w, h) + ellipse(w / 2, h / 2, h * 0.28, h * 0.28) },
  { key: 'checkValve', label: '止回阀', group: 'industrial', w: 70, h: 40, labelPos: 'below', text: 'V-104', fill: WHITE, path: (w, h) => bowtie(0, 0, w, h) + line(w / 2, 0, w / 2, h) },
  {
    key: 'controlValve', label: '调节阀', group: 'industrial', w: 70, h: 80, labelPos: 'below', text: 'FV-101', fill: WHITE,
    path: (w, h) => {
      const vh = h * 0.5,
        vy = h - vh
      return bowtie(0, vy, w, vh) + line(w / 2, vy + vh / 2, w / 2, h * 0.22) + `M${n(w * 0.2)} ${n(h * 0.22)} C${n(w * 0.2)} ${n(-h * 0.04)} ${n(w * 0.8)} ${n(-h * 0.04)} ${n(w * 0.8)} ${n(h * 0.22)} Z `
    },
  },
  { key: 'tankV', label: '立式储罐', group: 'industrial', w: 100, h: 170, labelPos: 'below', text: 'T-101', fill: WHITE, path: (w, h) => vessel(0, 0, w, h) },
  { key: 'tankH', label: '卧式储罐', group: 'industrial', w: 180, h: 90, labelPos: 'below', text: 'V-201', fill: WHITE, path: (w, h) => hvessel(0, 0, w, h) },
  {
    key: 'reactor', label: '反应釜', group: 'industrial', w: 120, h: 170, labelPos: 'below', text: 'R-101', fill: WHITE,
    path: (w, h) => vessel(0, h * 0.12, w, h * 0.88) + line(w / 2, 0, w / 2, h * 0.72) + poly([[w * 0.25, h * 0.66], [w * 0.75, h * 0.78]], false) + poly([[w * 0.25, h * 0.78], [w * 0.75, h * 0.66]], false) + poly([[w * 0.4, 0], [w * 0.6, 0], [w * 0.6, h * 0.08], [w * 0.4, h * 0.08]]),
  },
  {
    key: 'column', label: '塔器', group: 'industrial', w: 80, h: 240, labelPos: 'below', text: 'T-201', fill: WHITE,
    path: (w, h) => {
      let p = vessel(0, 0, w, h)
      for (let i = 1; i <= 6; i++) {
        const y = h * (0.15 + i * 0.1)
        p += i % 2 ? line(0, y, w * 0.7, y) : line(w * 0.3, y, w, y)
      }
      return p
    },
  },
  {
    key: 'heatExchanger', label: '换热器', group: 'industrial', w: 90, h: 90, labelPos: 'below', text: 'E-101', fill: WHITE,
    path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) + poly([[0, h / 2], [w * 0.28, h / 2], [w * 0.4, h * 0.25], [w * 0.6, h * 0.75], [w * 0.72, h / 2], [w, h / 2]], false),
  },
  {
    key: 'shellTube', label: '管壳换热器', group: 'industrial', w: 200, h: 80, labelPos: 'below', text: 'E-102', fill: WHITE,
    path: (w, h) => hvessel(0, 0, w, h) + line(w * 0.18, h * 0.3, w * 0.82, h * 0.3) + line(w * 0.18, h * 0.5, w * 0.82, h * 0.5) + line(w * 0.18, h * 0.7, w * 0.82, h * 0.7),
  },
  {
    key: 'filter', label: '过滤器', group: 'industrial', w: 80, h: 110, labelPos: 'below', text: 'S-101', fill: WHITE,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h], [0, h]]) + line(0, 0, w, h) + line(w * 0.2, h * 0.5, w * 0.8, h * 0.5),
  },
  {
    key: 'cyclone', label: '旋风分离器', group: 'industrial', w: 90, h: 160, labelPos: 'below', text: 'S-201', fill: WHITE,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h * 0.4], [w * 0.6, h * 0.9], [w * 0.6, h], [w * 0.4, h], [w * 0.4, h * 0.9], [0, h * 0.4]]) + line(w * 0.3, 0, w * 0.3, h * 0.25) + line(w * 0.7, 0, w * 0.7, h * 0.25),
  },
  {
    key: 'hopper', label: '料仓', group: 'industrial', w: 110, h: 160, labelPos: 'below', text: 'H-101', fill: WHITE,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h * 0.6], [w * 0.62, h], [w * 0.38, h], [0, h * 0.6]]),
  },
  {
    key: 'boiler', label: '锅炉/加热炉', group: 'industrial', w: 120, h: 150, labelPos: 'below', text: 'B-101', fill: WHITE,
    path: (w, h) => poly([[0, h * 0.3], [w * 0.3, 0], [w * 0.7, 0], [w, h * 0.3], [w, h], [0, h]]) + `M${n(w * 0.35)} ${n(h * 0.9)} C${n(w * 0.2)} ${n(h * 0.7)} ${n(w * 0.45)} ${n(h * 0.6)} ${n(w * 0.5)} ${n(h * 0.45)} C${n(w * 0.55)} ${n(h * 0.6)} ${n(w * 0.8)} ${n(h * 0.7)} ${n(w * 0.65)} ${n(h * 0.9)} Z `,
  },
  {
    key: 'coolingTower', label: '冷却塔', group: 'industrial', w: 130, h: 150, labelPos: 'below', text: 'CT-101', fill: WHITE,
    path: (w, h) => `M${n(w * 0.15)} 0 L${n(w * 0.85)} 0 C${n(w * 0.7)} ${n(h * 0.45)} ${n(w * 0.75)} ${n(h * 0.7)} ${w} ${h} L0 ${h} C${n(w * 0.25)} ${n(h * 0.7)} ${n(w * 0.3)} ${n(h * 0.45)} ${n(w * 0.15)} 0 Z `,
  },
  {
    key: 'conveyor', label: '输送机', group: 'industrial', w: 220, h: 60, labelPos: 'below', text: 'CV-101', fill: WHITE,
    path: (w, h) => roundRect(0, 0, w, h, h / 2) + ellipse(h / 2, h / 2, h * 0.3, h * 0.3) + ellipse(w - h / 2, h / 2, h * 0.3, h * 0.3),
  },
  {
    key: 'mixer', label: '混合器', group: 'industrial', w: 100, h: 100, labelPos: 'below', text: 'MX-101', fill: WHITE,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h], [0, h]]) + line(0, 0, w, h) + line(w, 0, 0, h),
  },
  {
    key: 'instrument', label: '仪表', group: 'industrial', w: 70, h: 70, labelPos: 'inside', text: 'PI\n101', fill: WHITE,
    path: (w, h) => ellipse(w / 2, h / 2, w / 2, h / 2) + line(0, h / 2, w, h / 2),
  },
  {
    key: 'instrumentDcs', label: 'DCS 仪表', group: 'industrial', w: 70, h: 70, labelPos: 'inside', text: 'TIC\n101', fill: WHITE,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h], [0, h]]) + ellipse(w / 2, h / 2, w / 2, h / 2) + line(0, h / 2, w, h / 2),
  },
]

export const FLOW_SHAPE_MAP = new Map(FLOW_SHAPES.map((s) => [s.key, s]))

/** 连线样式预设 */
export interface ConnStyle {
  key: string
  label: string
  stroke: string
  strokeWidth: number
  dashPattern?: number[]
  endArrow: string
}

export const CONN_STYLES: ConnStyle[] = [
  { key: 'flow', label: '流程线', stroke: '#475569', strokeWidth: 2.5, endArrow: 'triangle' },
  { key: 'pipe', label: '工艺管线', stroke: '#111827', strokeWidth: 4, endArrow: 'triangle' },
  { key: 'signal', label: '信号线', stroke: '#2563eb', strokeWidth: 2, dashPattern: [8, 6], endArrow: 'triangle' },
  { key: 'utility', label: '公用工程', stroke: '#16a34a', strokeWidth: 3, dashPattern: [16, 5, 3, 5], endArrow: 'triangle' },
  { key: 'plain', label: '无箭头', stroke: '#475569', strokeWidth: 2.5, endArrow: 'none' },
]
