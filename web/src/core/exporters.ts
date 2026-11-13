import type { IUI } from 'leafer-editor'
import type { PosterEditor } from './editor'
import { isConnector, isFlowNode } from './flow'
import type { PresentSlide } from './pptAnim'
import { CHART_COLORS } from './chart'

/** 依次加载每一页并回调（由 store.forEachPage 提供） */
export type PageIterator = (fn: (index: number, name: string, notes: string) => Promise<void>) => Promise<void>

// ---------------------------------------------------------------- 工具

function parseColor(c: unknown): { hex: string; alpha: number } | null {
  if (typeof c !== 'string') return null
  const s = c.trim()
  let m = /^#([0-9a-f]{3})$/i.exec(s)
  if (m) return { hex: m[1].split('').map((x) => x + x).join('').toUpperCase(), alpha: 1 }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s)
  if (m) return { hex: m[1].toUpperCase(), alpha: m[2] ? parseInt(m[2], 16) / 255 : 1 }
  m = /^rgba?\(([^)]+)\)$/i.exec(s)
  if (m) {
    const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim())
    const hex = [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0')).join('')
    return { hex: hex.toUpperCase(), alpha: Number(a) }
  }
  return null
}

const firstFont = (f: unknown) => (typeof f === 'string' ? f.split(',')[0].replace(/["']/g, '').trim() : 'Microsoft YaHei') || 'Microsoft YaHei'

async function elementImage(ui: IUI, frame: IUI): Promise<{ data: string; x: number; y: number; w: number; h: number } | null> {
  try {
    const res: any = await ui.export('png', { pixelRatio: 2 })
    // 导出图片对应元素的渲染包围盒（含阴影 / 旋转）
    const b = ui.getBounds('render', frame)
    return { data: res.data as string, x: b.x, y: b.y, w: b.width, h: b.height }
  } catch {
    return null
  }
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// ---------------------------------------------------------------- PDF

/** 每页一张图片的 PDF（页面尺寸 = 画板尺寸） */
export async function exportPdf(ed: PosterEditor, eachPage: PageIterator, filename: string, pixelRatio = 1.5) {
  const { jsPDF } = await import('jspdf')
  let pdf: InstanceType<typeof jsPDF> | null = null
  await eachPage(async () => {
    ed.app.editor.cancel()
    const { width: w, height: h } = ed.size
    // export 的 fill 会替换画板背景，仅在画板无背景时补白底
    const res: any = await ed.frame.export('jpg', { pixelRatio, quality: 0.9, ...(ed.frame.fill ? {} : { fill: '#ffffff' }) })
    const orientation = w >= h ? 'landscape' : 'portrait'
    if (!pdf) pdf = new jsPDF({ orientation, unit: 'px', format: [w, h], hotfixes: ['px_scaling'], compress: true })
    else pdf.addPage([w, h], orientation)
    pdf.addImage(res.data, 'JPEG', 0, 0, w, h)
  })
  if (pdf) (pdf as InstanceType<typeof jsPDF>).save(`${filename}.pdf`)
}

// ---------------------------------------------------------------- PPTX

/**
 * 导出 PPTX：
 * - editable：文字、纯色矩形 / 椭圆转为 PPT 原生对象（可在 PowerPoint 中编辑），
 *   其余元素（图片、渐变、星形、流程图、连线、带阴影或旋转的元素等）逐个导出为图片放到原位置；
 * - image：每页整页图片（视觉 100% 一致）。
 * 演讲备注写入 PPT 备注。
 */
export async function exportPptx(ed: PosterEditor, eachPage: PageIterator, filename: string, mode: 'editable' | 'image' = 'editable') {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  const { width: W0, height: H0 } = ed.size
  const inchW = 13.333
  const k = inchW / W0 // 英寸 / px（以第一页尺寸为准）
  pptx.defineLayout({ name: 'CUSTOM', width: inchW, height: H0 * k })
  pptx.layout = 'CUSTOM'
  const pt = (px: number) => Math.max(1, Math.round(px * k * 72 * 10) / 10)

  await eachPage(async (_i, _name, notes) => {
    ed.app.editor.cancel()
    const frame = ed.frame
    const slide = pptx.addSlide()
    if (notes) slide.addNotes(notes)

    if (mode === 'image') {
      const res: any = await frame.export('png', { pixelRatio: 2 })
      slide.background = { data: res.data }
      return
    }

    // 背景：纯色直接用颜色，渐变 / 图片背景渲染成图片
    const bg = parseColor(frame.fill)
    if (bg) slide.background = { color: bg.hex }
    else if (frame.fill) {
      const kids = [...(frame.children as IUI[])]
      const vis = kids.map((c) => c.visible)
      kids.forEach((c) => (c.visible = false))
      const res: any = await frame.export('png', { pixelRatio: 1 })
      kids.forEach((c, i) => (c.visible = vis[i]))
      slide.background = { data: res.data }
    }

    const handle = async (ui: IUI) => {
      if (ui.visible === false) return
      const anyUi = ui as any
      const b = ui.getBounds('box', frame)
      const pos = { x: b.x * k, y: b.y * k, w: Math.max(b.width, 1) * k, h: Math.max(b.height, 1) * k }
      const plain = !anyUi.shadow && !anyUi.innerShadow && !anyUi.blur && !ui.rotation && !ui.skewX && !ui.skewY && (ui.scaleX ?? 1) > 0 && (ui.scaleY ?? 1) > 0

      // 图表：导出为 PowerPoint 原生图表（可在 PowerPoint 中编辑数据）
      const chart = anyUi.data?.chart
      if (chart && plain) {
        const type = chart.type === 'line' ? pptx.ChartType.line : chart.type === 'pie' ? pptx.ChartType.pie : chart.type === 'donut' ? pptx.ChartType.doughnut : pptx.ChartType.bar
        const pie = chart.type === 'pie' || chart.type === 'donut'
        const colors = pie
          ? chart.labels.map((_: string, i: number) => (i === 0 ? chart.series[0]?.color : CHART_COLORS[i % CHART_COLORS.length]))
          : chart.series.map((s: any) => s.color)
        slide.addChart(
          type,
          (pie ? chart.series.slice(0, 1) : chart.series).map((s: any) => ({ name: s.name, labels: chart.labels, values: s.values.map((v: number) => v || 0) })),
          {
            ...pos,
            barDir: chart.type === 'hbar' ? 'bar' : 'col',
            chartColors: colors.map((c: string) => (parseColor(c)?.hex ?? '4F7CFF')),
            showTitle: !!chart.title,
            title: chart.title,
            titleFontSize: pt(chart.fontSize * 1.3),
            showLegend: chart.showLegend,
            legendPos: 'b',
            legendFontSize: pt(chart.fontSize),
            showValue: chart.showValues && !pie,
            showPercent: chart.showValues && pie,
            dataLabelFontSize: pt(chart.fontSize * 0.85),
            catAxisLabelFontSize: pt(chart.fontSize * 0.9),
            valAxisLabelFontSize: pt(chart.fontSize * 0.85),
            valGridLine: chart.showGrid ? { color: 'E2E8F0', size: 1 } : { style: 'none' },
            holeSize: chart.type === 'donut' ? 58 : undefined,
          } as any,
        )
        return
      }

      // 普通分组：递归处理子元素（流程图节点 / 连线整体导出为图片）
      if ((ui.tag === 'Group' || ui.tag === 'Box') && !isFlowNode(ui) && !isConnector(ui) && !anyUi.fill && plain) {
        for (const c of ui.children as IUI[]) await handle(c)
        return
      }

      if (ui.tag === 'Text' && plain) {
        const color = parseColor(anyUi.fill)
        if (color && !anyUi.boxStyle && !anyUi.stroke) {
          const lh = anyUi.lineHeight
          slide.addText(String(anyUi.text ?? ''), {
            ...pos,
            margin: 0,
            fontSize: pt(anyUi.fontSize ?? 16),
            fontFace: firstFont(anyUi.fontFamily),
            color: color.hex,
            transparency: Math.round((1 - color.alpha * (ui.opacity ?? 1)) * 100),
            bold: anyUi.fontWeight === 'bold' || Number(anyUi.fontWeight) >= 600,
            italic: !!anyUi.italic,
            underline: anyUi.textDecoration === 'under' ? { style: 'sng' } : undefined,
            strike: anyUi.textDecoration === 'delete' ? 'sngStrike' : undefined,
            align: ['center', 'right'].includes(anyUi.textAlign) ? anyUi.textAlign : anyUi.textAlign === 'justify' ? 'justify' : 'left',
            valign: anyUi.verticalAlign === 'middle' ? 'middle' : anyUi.verticalAlign === 'bottom' ? 'bottom' : 'top',
            lineSpacingMultiple: typeof lh === 'object' && lh?.type === 'percent' ? lh.value : undefined,
            charSpacing: typeof anyUi.letterSpacing === 'number' && anyUi.letterSpacing ? pt(anyUi.letterSpacing) : undefined,
            fit: 'none',
            wrap: true,
          } as any)
          return
        }
      }

      if ((ui.tag === 'Rect' || ui.tag === 'Ellipse') && plain) {
        const fill = anyUi.fill == null ? null : parseColor(anyUi.fill)
        const stroke = anyUi.stroke == null ? null : parseColor(anyUi.stroke)
        const fillOk = anyUi.fill == null || fill
        const strokeOk = anyUi.stroke == null || stroke
        const radius = typeof anyUi.cornerRadius === 'number' ? anyUi.cornerRadius : 0
        if (fillOk && strokeOk && !Array.isArray(anyUi.cornerRadius) && !anyUi.dashPattern) {
          const op = ui.opacity ?? 1
          const shape = ui.tag === 'Ellipse' ? pptx.ShapeType.ellipse : radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect
          slide.addShape(shape, {
            ...pos,
            fill: fill ? { color: fill.hex, transparency: Math.round((1 - fill.alpha * op) * 100) } : { type: 'none' },
            line: stroke ? { color: stroke.hex, width: pt(anyUi.strokeWidth ?? 1), transparency: Math.round((1 - stroke.alpha * op) * 100) } : { type: 'none' },
            rectRadius: radius ? Math.min(1, radius / (Math.min(b.width, b.height) / 2)) : undefined,
          } as any)
          return
        }
      }

      // 其它：导出为图片
      const img = await elementImage(ui, frame)
      if (img) slide.addImage({ data: img.data, x: img.x * k, y: img.y * k, w: img.w * k, h: img.h * k })
    }

    for (const ui of frame.children as IUI[]) await handle(ui)
  })

  const blob = (await pptx.write({ outputType: 'blob' })) as Blob
  download(blob, `${filename}.pptx`)
}

/** 放映用：每页渲染为底图，带进入动画的元素单独渲染，放映时按顺序叠加出现 */
export async function renderSlides(ed: PosterEditor, eachPage: PageIterator, maxWidth = 1920): Promise<PresentSlide[]> {
  const out: PresentSlide[] = []
  await eachPage(async (_i, name, notes) => {
    ed.app.editor.cancel()
    const frame = ed.frame
    const { width: W, height: H } = ed.size
    const ratio = Math.min(2, Math.max(0.5, maxWidth / (W || maxWidth)))
    const animated = (frame.children as IUI[])
      .filter((u) => u.visible !== false && (u as any).data?.anim)
      .sort((a, b) => (a as any).data.anim.order - (b as any).data.anim.order)
    animated.forEach((u) => (u.visible = false))
    const res: any = await frame.export('png', { pixelRatio: ratio })
    animated.forEach((u) => (u.visible = true))
    const anims: PresentSlide['anims'] = []
    for (const u of animated) {
      const img = await elementImage(u, frame)
      if (img) anims.push({ src: img.data, effect: (u as any).data.anim.effect, x: (img.x / W) * 100, y: (img.y / H) * 100, w: (img.w / W) * 100, h: (img.h / H) * 100 })
    }
    out.push({ src: res.data as string, notes, name, width: W, height: H, transition: (frame as any).data?.transition ?? 'none', anims })
  })
  return out
}
