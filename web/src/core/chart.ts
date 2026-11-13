import type { IUIInputData } from 'leafer-editor'

/**
 * 图表组件：柱状图 / 条形图 / 折线图 / 饼图 / 环形图。
 * 图表是一个分组（Group），数据保存在 data.chart 中；修改数据或调整尺寸时按数据重新生成子元素，
 * 文字不会被拉伸。导出 PPTX 时转换为 PowerPoint 原生图表（可在 PowerPoint 中继续编辑数据）。
 */
export type ChartType = 'bar' | 'hbar' | 'line' | 'pie' | 'donut'

export interface ChartSeries {
  name: string
  values: number[]
  color: string
}

export interface ChartSpec {
  type: ChartType
  title: string
  labels: string[]
  series: ChartSeries[]
  width: number
  height: number
  showValues: boolean
  showLegend: boolean
  showGrid: boolean
  textColor: string
  fontSize: number
}

export const CHART_TYPES: { value: ChartType; label: string }[] = [
  { value: 'bar', label: '柱状图' },
  { value: 'hbar', label: '条形图' },
  { value: 'line', label: '折线图' },
  { value: 'pie', label: '饼图' },
  { value: 'donut', label: '环形图' },
]

export const CHART_COLORS = ['#4f7cff', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16']

export function defaultChart(type: ChartType, width = 900, height = 560): ChartSpec {
  const pie = type === 'pie' || type === 'donut'
  return {
    type,
    title: pie ? '市场份额' : '季度营收（万元）',
    labels: pie ? ['产品 A', '产品 B', '产品 C', '其他'] : ['Q1', 'Q2', 'Q3', 'Q4'],
    series: pie
      ? [{ name: '份额', values: [42, 28, 18, 12], color: CHART_COLORS[0] }]
      : [
          { name: '2025', values: [120, 168, 150, 210], color: CHART_COLORS[0] },
          { name: '2026', values: [150, 190, 230, 280], color: CHART_COLORS[1] },
        ],
    width,
    height,
    showValues: true,
    showLegend: true,
    showGrid: true,
    textColor: '#475569',
    fontSize: Math.max(14, Math.round(height / 30)),
  }
}

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'

const text = (t: string, x: number, y: number, width: number, fontSize: number, fill: string, extra: Record<string, any> = {}): IUIInputData =>
  ({ tag: 'Text', text: t, x, y, width, fontSize, fill, fontFamily: FONT, textAlign: 'center', ...extra }) as IUIInputData

/** 取一个“好看”的坐标轴最大值和刻度数 */
function niceScale(max: number): { max: number; ticks: number } {
  if (max <= 0) return { max: 1, ticks: 4 }
  const pow = Math.pow(10, Math.floor(Math.log10(max)))
  const steps = [1, 2, 2.5, 5, 10]
  for (const s of steps) {
    const step = s * pow / 2
    const n = Math.ceil(max / step)
    if (n <= 6) return { max: n * step, ticks: n }
  }
  return { max: Math.ceil(max / pow) * pow, ticks: 5 }
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))

/** 根据数据生成图表的子元素（坐标相对于图表左上角） */
export function buildChart(spec: ChartSpec): IUIInputData[] {
  const { width: W, height: H, fontSize: fs, textColor: tc } = spec
  const out: IUIInputData[] = [
    // 透明底板：撑起图表的点击区域和尺寸
    { tag: 'Rect', name: '图表区域', width: W, height: H, fill: 'rgba(255,255,255,0.001)' },
  ]
  let top = 0
  if (spec.title) {
    out.push(text(spec.title, 0, 0, W, fs * 1.3, '#1f2937', { fontWeight: 'bold' }))
    top = fs * 2.2
  }
  const pie = spec.type === 'pie' || spec.type === 'donut'
  const legendItems = pie ? spec.labels.map((l, i) => ({ name: l, color: pieColor(spec, i) })) : spec.series.map((s) => ({ name: s.name, color: s.color }))
  let bottom = H
  if (spec.showLegend && legendItems.length) {
    const itemW = Math.min(W / legendItems.length, fs * 8)
    const startX = (W - itemW * legendItems.length) / 2
    legendItems.forEach((it, i) => {
      const x = startX + i * itemW
      out.push({ tag: 'Rect', x, y: H - fs * 1.1, width: fs * 0.9, height: fs * 0.9, cornerRadius: 3, fill: it.color })
      out.push(text(it.name, x + fs * 1.3, H - fs * 1.25, itemW - fs * 1.5, fs, tc, { textAlign: 'left' }))
    })
    bottom = H - fs * 2.4
  }

  if (pie) return [...out, ...buildPie(spec, top, bottom)]
  return [...out, ...buildAxes(spec, top, bottom)]
}

function pieColor(spec: ChartSpec, i: number) {
  return i === 0 ? spec.series[0]?.color ?? CHART_COLORS[0] : CHART_COLORS[i % CHART_COLORS.length]
}

function buildPie(spec: ChartSpec, top: number, bottom: number): IUIInputData[] {
  const out: IUIInputData[] = []
  const values = spec.series[0]?.values ?? []
  const total = values.reduce((a, b) => a + Math.max(0, b || 0), 0) || 1
  const size = Math.max(10, Math.min(spec.width, bottom - top) * 0.92)
  const cx = spec.width / 2
  const cy = top + (bottom - top) / 2
  const r = size / 2
  let angle = -90
  values.forEach((v, i) => {
    const sweep = (Math.max(0, v || 0) / total) * 360
    if (sweep <= 0) return
    out.push({
      tag: 'Ellipse',
      x: cx - r,
      y: cy - r,
      width: size,
      height: size,
      startAngle: angle,
      endAngle: angle + sweep,
      innerRadius: spec.type === 'donut' ? 0.58 : 0,
      fill: pieColor(spec, i),
      stroke: '#ffffff',
      strokeWidth: 2,
    } as IUIInputData)
    if (spec.showValues && sweep > 12) {
      const mid = ((angle + sweep / 2) * Math.PI) / 180
      const lr = spec.type === 'donut' ? r * 0.79 : r * 0.62
      const pct = `${Math.round((v / total) * 100)}%`
      out.push(text(pct, cx + Math.cos(mid) * lr - 60, cy + Math.sin(mid) * lr - spec.fontSize * 0.6, 120, spec.fontSize, '#ffffff', { fontWeight: 'bold' }))
    }
    angle += sweep
  })
  return out
}

function buildAxes(spec: ChartSpec, top: number, bottom: number): IUIInputData[] {
  const out: IUIInputData[] = []
  const { fontSize: fs, textColor: tc } = spec
  const n = spec.labels.length
  const all = spec.series.flatMap((s) => s.values.map((v) => v || 0))
  const { max, ticks } = niceScale(Math.max(0, ...all))
  const horizontal = spec.type === 'hbar'
  const axisLabelW = horizontal ? Math.min(spec.width * 0.22, fs * 6) : fs * 3.4
  const left = axisLabelW + fs * 0.4
  const right = spec.width - fs * 0.5
  const plotTop = top + fs * 0.6
  const plotBottom = bottom - fs * 1.8
  const pw = right - left
  const ph = plotBottom - plotTop
  const grid = 'rgba(148,163,184,0.35)'

  // 网格与数值刻度
  for (let t = 0; t <= ticks; t++) {
    const v = (max / ticks) * t
    if (horizontal) {
      const x = left + (pw * t) / ticks
      if (spec.showGrid || t === 0) out.push({ tag: 'Line', x, y: plotTop, width: ph, rotation: 90, stroke: t === 0 ? '#94a3b8' : grid, strokeWidth: 1 } as IUIInputData)
      out.push(text(fmt(v), x - 50, plotBottom + fs * 0.4, 100, fs * 0.85, tc))
    } else {
      const y = plotBottom - (ph * t) / ticks
      if (spec.showGrid || t === 0) out.push({ tag: 'Line', x: left, y, width: pw, stroke: t === 0 ? '#94a3b8' : grid, strokeWidth: 1 } as IUIInputData)
      out.push(text(fmt(v), 0, y - fs * 0.55, axisLabelW, fs * 0.85, tc, { textAlign: 'right' }))
    }
  }

  const sCount = Math.max(1, spec.series.length)
  if (spec.type === 'line') {
    const step = n > 1 ? pw / (n - 1) : 0
    const px = (i: number) => (n > 1 ? left + step * i : left + pw / 2)
    const py = (v: number) => plotBottom - (Math.max(0, v || 0) / max) * ph
    spec.labels.forEach((l, i) => out.push(text(l, px(i) - 60, plotBottom + fs * 0.4, 120, fs * 0.9, tc)))
    spec.series.forEach((s) => {
      const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join('')
      if (d) out.push({ tag: 'Path', path: d, stroke: s.color, strokeWidth: Math.max(3, fs * 0.2), strokeJoin: 'round', strokeCap: 'round' } as IUIInputData)
      s.values.forEach((v, i) => {
        const r = Math.max(5, fs * 0.32)
        out.push({ tag: 'Ellipse', x: px(i) - r, y: py(v) - r, width: r * 2, height: r * 2, fill: '#ffffff', stroke: s.color, strokeWidth: Math.max(2, fs * 0.16) })
        if (spec.showValues) out.push(text(fmt(v || 0), px(i) - 60, py(v) - fs * 1.7, 120, fs * 0.85, s.color, { fontWeight: 'bold' }))
      })
    })
    return out
  }

  // 柱状 / 条形
  const band = (horizontal ? ph : pw) / Math.max(1, n)
  const barW = (band * 0.7) / sCount
  spec.labels.forEach((l, i) => {
    if (horizontal) out.push(text(l, 0, plotTop + band * i + band / 2 - fs * 0.55, axisLabelW, fs * 0.9, tc, { textAlign: 'right' }))
    else out.push(text(l, left + band * i, plotBottom + fs * 0.4, band, fs * 0.9, tc))
    spec.series.forEach((s, k) => {
      const v = Math.max(0, s.values[i] || 0)
      const len = (v / max) * (horizontal ? pw : ph)
      const off = band * 0.15 + barW * k
      if (horizontal) {
        const y = plotTop + band * i + off
        out.push({ tag: 'Rect', x: left, y, width: Math.max(1, len), height: barW * 0.92, cornerRadius: [0, 4, 4, 0], fill: s.color })
        if (spec.showValues) out.push(text(fmt(v), left + len + fs * 0.3, y + barW * 0.46 - fs * 0.5, 120, fs * 0.85, tc, { textAlign: 'left' }))
      } else {
        const x = left + band * i + off
        out.push({ tag: 'Rect', x, y: plotBottom - len, width: barW * 0.92, height: Math.max(1, len), cornerRadius: [4, 4, 0, 0], fill: s.color })
        if (spec.showValues) out.push(text(fmt(v), x - 30, plotBottom - len - fs * 1.3, barW * 0.92 + 60, fs * 0.85, tc))
      }
    })
  })
  return out
}
