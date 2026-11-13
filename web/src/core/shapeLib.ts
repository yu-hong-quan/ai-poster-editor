/**
 * 扩展基础图形：每个图形是 (w, h) => SVG path，在添加时按目标尺寸生成，
 * 之后用编辑器拉伸会直接改写路径数据（线宽不变）。
 */
const n = (v: number) => Math.round(v * 100) / 100
const poly = (pts: number[][]) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + ' Z'

export interface ShapeDef {
  key: string
  label: string
  /** 宽高比 h / w */
  ratio: number
  /** 只描边、不填充（线条类） */
  stroke?: boolean
  path: (w: number, h: number) => string
  /** 面板预览用的 24×24 路径 */
  preview?: string
}

export const EXTRA_SHAPES: ShapeDef[] = [
  {
    key: 'heart', label: '心形', ratio: 0.9,
    path: (w, h) => `M${n(w / 2)} ${n(h)} C${n(w * 0.05)} ${n(h * 0.68)} 0 ${n(h * 0.42)} 0 ${n(h * 0.28)} C0 ${n(h * 0.1)} ${n(w * 0.14)} 0 ${n(w * 0.28)} 0 C${n(w * 0.4)} 0 ${n(w * 0.47)} ${n(h * 0.08)} ${n(w / 2)} ${n(h * 0.16)} C${n(w * 0.53)} ${n(h * 0.08)} ${n(w * 0.6)} 0 ${n(w * 0.72)} 0 C${n(w * 0.86)} 0 ${w} ${n(h * 0.1)} ${w} ${n(h * 0.28)} C${w} ${n(h * 0.42)} ${n(w * 0.95)} ${n(h * 0.68)} ${n(w / 2)} ${n(h)} Z`,
  },
  {
    key: 'bubble', label: '对话框', ratio: 0.75,
    path: (w, h) => {
      const r = Math.min(w, h) * 0.14, bh = h * 0.8
      return `M${n(r)} 0 H${n(w - r)} Q${w} 0 ${w} ${n(r)} V${n(bh - r)} Q${w} ${n(bh)} ${n(w - r)} ${n(bh)} H${n(w * 0.38)} L${n(w * 0.18)} ${n(h)} L${n(w * 0.22)} ${n(bh)} H${n(r)} Q0 ${n(bh)} 0 ${n(bh - r)} V${n(r)} Q0 0 ${n(r)} 0 Z`
    },
  },
  {
    key: 'roundBubble', label: '圆形气泡', ratio: 0.85,
    path: (w, h) => {
      const rx = w / 2, ry = h * 0.42, cy = ry
      return `M${n(w * 0.22)} ${n(cy + ry * 0.82)} A${n(rx)} ${n(ry)} 0 1 1 ${n(w * 0.4)} ${n(cy + ry * 0.98)} L${n(w * 0.08)} ${n(h)} Z`
    },
  },
  {
    key: 'ribbon', label: '丝带横幅', ratio: 0.28,
    path: (w, h) => poly([[0, 0], [w, 0], [w * 0.94, h / 2], [w, h], [0, h], [w * 0.06, h / 2]]),
  },
  {
    key: 'banner', label: '燕尾旗', ratio: 0.32,
    path: (w, h) => poly([[0, 0], [w, 0], [w, h], [w * 0.5, h * 0.72], [0, h]]),
  },
  {
    key: 'shield', label: '盾牌', ratio: 1.15,
    path: (w, h) => `M${n(w / 2)} 0 L${w} ${n(h * 0.14)} V${n(h * 0.48)} C${w} ${n(h * 0.75)} ${n(w * 0.78)} ${n(h * 0.92)} ${n(w / 2)} ${h} C${n(w * 0.22)} ${n(h * 0.92)} 0 ${n(h * 0.75)} 0 ${n(h * 0.48)} V${n(h * 0.14)} Z`,
  },
  {
    key: 'cloud', label: '云朵', ratio: 0.62,
    path: (w, h) => `M${n(w * 0.25)} ${h} C${n(w * 0.08)} ${h} 0 ${n(h * 0.82)} 0 ${n(h * 0.66)} C0 ${n(h * 0.48)} ${n(w * 0.12)} ${n(h * 0.36)} ${n(w * 0.28)} ${n(h * 0.38)} C${n(w * 0.3)} ${n(h * 0.14)} ${n(w * 0.46)} 0 ${n(w * 0.6)} 0 C${n(w * 0.78)} 0 ${n(w * 0.9)} ${n(h * 0.18)} ${n(w * 0.88)} ${n(h * 0.42)} C${n(w * 0.96)} ${n(h * 0.46)} ${w} ${n(h * 0.58)} ${w} ${n(h * 0.72)} C${w} ${n(h * 0.88)} ${n(w * 0.9)} ${h} ${n(w * 0.76)} ${h} Z`,
  },
  {
    key: 'lightning', label: '闪电', ratio: 1.5,
    path: (w, h) => poly([[w * 0.62, 0], [w * 0.08, h * 0.58], [w * 0.46, h * 0.58], [w * 0.34, h], [w * 0.92, h * 0.4], [w * 0.54, h * 0.4]]),
  },
  {
    key: 'cross', label: '十字', ratio: 1,
    path: (w, h) => poly([[w * 0.34, 0], [w * 0.66, 0], [w * 0.66, h * 0.34], [w, h * 0.34], [w, h * 0.66], [w * 0.66, h * 0.66], [w * 0.66, h], [w * 0.34, h], [w * 0.34, h * 0.66], [0, h * 0.66], [0, h * 0.34], [w * 0.34, h * 0.34]]),
  },
  {
    key: 'arrowBlock', label: '箭头块', ratio: 0.6,
    path: (w, h) => poly([[0, h * 0.28], [w * 0.62, h * 0.28], [w * 0.62, 0], [w, h / 2], [w * 0.62, h], [w * 0.62, h * 0.72], [0, h * 0.72]]),
  },
  {
    key: 'chevron', label: 'V 形箭头', ratio: 0.8,
    path: (w, h) => poly([[0, 0], [w * 0.6, 0], [w, h / 2], [w * 0.6, h], [0, h], [w * 0.4, h / 2]]),
  },
  {
    key: 'diamond', label: '菱形', ratio: 1,
    path: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]),
  },
  {
    key: 'parallelogram', label: '平行四边形', ratio: 0.55,
    path: (w, h) => poly([[w * 0.22, 0], [w, 0], [w * 0.78, h], [0, h]]),
  },
  {
    key: 'trapezoid', label: '梯形', ratio: 0.6,
    path: (w, h) => poly([[w * 0.2, 0], [w * 0.8, 0], [w, h], [0, h]]),
  },
  {
    key: 'semicircle', label: '半圆', ratio: 0.5,
    path: (w, h) => `M0 ${h} A${n(w / 2)} ${h} 0 0 1 ${w} ${h} Z`,
  },
  {
    key: 'tag', label: '价签', ratio: 0.5,
    path: (w, h) => `${poly([[0, 0], [w * 0.78, 0], [w, h / 2], [w * 0.78, h], [0, h]])} M${n(w * 0.8)} ${n(h / 2)} a${n(h * 0.09)} ${n(h * 0.09)} 0 1 0 ${n(-h * 0.18)} 0 a${n(h * 0.09)} ${n(h * 0.09)} 0 1 0 ${n(h * 0.18)} 0 Z`,
  },
  {
    key: 'wave', label: '波浪线', ratio: 0.18, stroke: true,
    path: (w, h) => {
      let d = `M0 ${n(h / 2)}`
      const seg = 4
      for (let i = 0; i < seg; i++) {
        const x0 = (w / seg) * i
        d += ` Q${n(x0 + w / seg / 4)} 0 ${n(x0 + w / seg / 2)} ${n(h / 2)} T${n(x0 + w / seg)} ${n(h / 2)}`
      }
      return d
    },
  },
  {
    key: 'waveBottom', label: '波浪底', ratio: 0.3,
    path: (w, h) => `M0 ${n(h * 0.35)} C${n(w * 0.25)} 0 ${n(w * 0.5)} ${n(h * 0.7)} ${n(w * 0.75)} ${n(h * 0.3)} C${n(w * 0.88)} ${n(h * 0.1)} ${n(w * 0.95)} ${n(h * 0.2)} ${w} ${n(h * 0.3)} V${h} H0 Z`,
  },
]

export const EXTRA_SHAPE_MAP = new Map(EXTRA_SHAPES.map((s) => [s.key, s]))

/** Star / Polygon 等 Leafer 原生图形的扩展预设 */
export const NATIVE_SHAPES: { key: string; label: string; data: Record<string, any> }[] = [
  { key: 'burst', label: '爆炸贴', data: { tag: 'Star', corners: 18, innerRadius: 0.8 } },
  { key: 'seal', label: '印章星', data: { tag: 'Star', corners: 12, innerRadius: 0.88, cornerRadius: 4 } },
  { key: 'pentagon', label: '五边形', data: { tag: 'Polygon', sides: 5 } },
  { key: 'octagon', label: '八边形', data: { tag: 'Polygon', sides: 8 } },
  { key: 'star4', label: '四角星', data: { tag: 'Star', corners: 4, innerRadius: 0.4 } },
  { key: 'pill', label: '胶囊', data: { tag: 'Rect', cornerRadius: 999, ratio: 0.4 } },
]
