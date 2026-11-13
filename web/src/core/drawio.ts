import type { IUI } from 'leafer-editor'
import type { PosterEditor } from './editor'
import type { PageIterator } from './exporters'
import { isConnector, isFlowNode, labelOf, labelPosOf, shapeOf, type ConnData } from './flow'
import { FLOW_SHAPE_MAP } from './flowShapes'

/**
 * 导出 draw.io（diagrams.net）文件：.drawio 是未压缩的 mxGraph XML，可直接在 draw.io 中打开继续编辑，
 * 也可在 draw.io 中另存为 Visio（.vsdx）。
 * - 通用流程图形 → draw.io 内置形状（可编辑）；
 * - 工业 P&ID 符号 → 以 SVG 图片嵌入（保持外观），文字在下方；
 * - 连线 → 带起止节点的边（保留颜色、线宽、虚线、箭头、文字、固定连接边）；
 * - 泳道 → draw.io 泳道；普通文字 / 矩形一并导出。
 */

/** 通用流程图形到 draw.io 样式的映射 */
const SHAPE_STYLE: Record<string, string> = {
  process: 'rounded=0;',
  terminator: 'rounded=1;arcSize=50;',
  decision: 'rhombus;',
  io: 'shape=parallelogram;perimeter=parallelogramPerimeter;fixedSize=1;',
  document: 'shape=document;boundedLbl=1;',
  subprocess: 'shape=process;backgroundOutline=1;',
  database: 'shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=15;',
  manualInput: 'shape=manualInput;size=15;',
  preparation: 'shape=hexagon;perimeter=hexagonPerimeter2;fixedSize=1;',
  delay: 'shape=delay;',
  manualOp: 'shape=trapezoid;perimeter=trapezoidPerimeter;flipV=1;fixedSize=1;',
  connector: 'ellipse;',
  offPage: 'shape=offPageConnector;size=0.25;',
  note: 'shape=note;size=16;',
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** draw.io 中 html=1 的标签：换行用 <br>（整体再做 XML 转义） */
const label = (s: string) => esc(s.split('\n').map((l) => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>'))
const color = (c: unknown, fallback: string) => (typeof c === 'string' && /^#|^rgb/.test(c) ? c : fallback)
const r = (v: number) => Math.round(v * 10) / 10

function svgDataUri(d: string, w: number, h: number, stroke: string, strokeWidth: number, fill: string) {
  const pad = strokeWidth
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}" viewBox="${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}"><path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/></svg>`
  // draw.io 的 image 样式：data:image/svg+xml,<base64>（不带 ;base64，因为分号是样式分隔符）
  return 'data:image/svg+xml,' + btoa(unescape(encodeURIComponent(svg)))
}

const SIDE_POINT: Record<string, [number, number]> = { top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5] }

/** 把当前画板转换为一个 draw.io <diagram> */
function pageToDiagram(ed: PosterEditor, name: string, index: number): string {
  const frame = ed.frame
  const cells: string[] = ['<mxCell id="0" />', '<mxCell id="1" parent="0" />']
  let seq = 0
  const nid = () => `c${index}_${++seq}`
  const idMap = new Map<string, string>()

  const geo = (b: { x: number; y: number; width: number; height: number }) =>
    `<mxGeometry x="${r(b.x)}" y="${r(b.y)}" width="${r(b.width)}" height="${r(b.height)}" as="geometry" />`

  const visit = (ui: IUI) => {
    if (ui.visible === false) return
    const any = ui as any
    const b = ui.getBounds('box', frame)

    if (any.data?.swimlane) {
      const s = any.data.swimlane
      const n = Math.max(1, s.lanes.length)
      const titleH = s.title ? s.fontSize * 2.2 : 0
      const head = Math.round(s.fontSize * 2.6)
      if (s.title) cells.push(`<mxCell id="${nid()}" value="${label(s.title)}" style="rounded=0;whiteSpace=wrap;html=1;fillColor=${s.headerColor};strokeColor=#94a3b8;fontStyle=1;" vertex="1" parent="1">${geo({ x: b.x, y: b.y, width: b.width, height: titleH })}</mxCell>`)
      s.lanes.forEach((lane: string, i: number) => {
        const horizontal = s.orientation === 'horizontal'
        const lb = horizontal
          ? { x: b.x, y: b.y + titleH + ((b.height - titleH) / n) * i, width: b.width, height: (b.height - titleH) / n }
          : { x: b.x + (b.width / n) * i, y: b.y + titleH, width: b.width / n, height: b.height - titleH }
        cells.push(`<mxCell id="${nid()}" value="${label(lane)}" style="swimlane;html=1;horizontal=${horizontal ? 0 : 1};startSize=${head};fillColor=${s.headerColor};strokeColor=#94a3b8;swimlaneFillColor=${i % 2 ? '#ffffff' : '#f8fafc'};" vertex="1" parent="1">${geo(lb)}</mxCell>`)
      })
      return
    }

    if (isFlowNode(ui)) {
      const key = any.data.flow as string
      const def = FLOW_SHAPE_MAP.get(key)
      const shape = shapeOf(ui) as any
      const lab = labelOf(ui) as any
      const text = String(lab?.text ?? '')
      const fill = color(shape?.fill, '#ffffff')
      const stroke = color(shape?.stroke, '#334155')
      const sw = shape?.strokeWidth ?? 2
      const font = `fontColor=${color(lab?.fill, '#1f2937')};fontSize=${Math.round(lab?.fontSize ?? 18)};`
      const id = nid()
      if (ui.id) idMap.set(ui.id, id)
      let style: string
      if (SHAPE_STYLE[key]) {
        style = `${SHAPE_STYLE[key]}whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=${sw};${font}`
      } else {
        // P&ID 符号：嵌入 SVG，文字按节点设置放在外侧
        const w = ui.width ?? def?.w ?? 80,
          h = ui.height ?? def?.h ?? 80
        const img = svgDataUri(def ? def.path(w, h) : `M0 0H${w}V${h}H0Z`, w, h, stroke, sw, fill)
        const pos = labelPosOf(ui)
        const lp =
          pos === 'inside'
            ? ''
            : pos === 'top'
              ? 'verticalLabelPosition=top;verticalAlign=bottom;'
              : pos === 'left'
                ? 'labelPosition=left;align=right;'
                : pos === 'right'
                  ? 'labelPosition=right;align=left;'
                  : 'verticalLabelPosition=bottom;verticalAlign=top;'
        style = `shape=image;html=1;verticalAlign=middle;imageAspect=0;image=${img};${lp}${font}`
      }
      cells.push(`<mxCell id="${id}" value="${label(text)}" style="${style}" vertex="1" parent="1">${geo(b)}</mxCell>`)
      return
    }

    if (isConnector(ui)) return // 连线在节点之后统一处理（需要节点 id）

    if (ui.tag === 'Text') {
      cells.push(`<mxCell id="${nid()}" value="${label(String(any.text ?? ''))}" style="text;html=1;whiteSpace=wrap;align=${any.textAlign ?? 'left'};verticalAlign=top;fontColor=${color(any.fill, '#1f2937')};fontSize=${Math.round(any.fontSize ?? 16)};${any.fontWeight === 'bold' || Number(any.fontWeight) >= 600 ? 'fontStyle=1;' : ''}" vertex="1" parent="1">${geo(b)}</mxCell>`)
      return
    }
    if (ui.tag === 'Rect' || ui.tag === 'Ellipse') {
      const fill = typeof any.fill === 'string' ? any.fill : 'none'
      cells.push(`<mxCell id="${nid()}" value="" style="${ui.tag === 'Ellipse' ? 'ellipse;' : any.cornerRadius ? 'rounded=1;' : 'rounded=0;'}html=1;fillColor=${fill};strokeColor=${color(any.stroke, 'none')};strokeWidth=${any.strokeWidth ?? 1};" vertex="1" parent="1">${geo(b)}</mxCell>`)
      return
    }
    if (ui.children?.length && (ui.tag === 'Group' || ui.tag === 'Box')) (ui.children as IUI[]).forEach(visit)
  }

  ;(frame.children as IUI[]).forEach(visit)

  // 连线
  for (const c of frame.children as IUI[]) {
    if (!isConnector(c)) continue
    const d = (c as any).data.conn as ConnData
    const src = idMap.get(d.from),
      tgt = idMap.get(d.to)
    if (!src || !tgt) continue
    const route = d.route === 'bezier' ? 'curved=1;' : d.route === 'straight' ? 'edgeStyle=none;' : 'edgeStyle=orthogonalEdgeStyle;rounded=1;'
    const dash = d.dashPattern?.length ? `dashed=1;dashPattern=${d.dashPattern.join(' ')};` : ''
    const arrow = (a: string) => (a && a !== 'none' ? 'block' : 'none')
    const exit = d.fromSide ? `exitX=${SIDE_POINT[d.fromSide][0]};exitY=${SIDE_POINT[d.fromSide][1]};exitDx=0;exitDy=0;` : ''
    const entry = d.toSide ? `entryX=${SIDE_POINT[d.toSide][0]};entryY=${SIDE_POINT[d.toSide][1]};entryDx=0;entryDy=0;` : ''
    const style = `${route}html=1;strokeColor=${d.stroke};strokeWidth=${d.strokeWidth};${dash}endArrow=${arrow(d.endArrow)};endFill=1;startArrow=${arrow(d.startArrow)};startFill=1;${exit}${entry}`
    const pts = d.bend ? `<Array as="points"><mxPoint x="${d.bend.x}" y="${d.bend.y}" /></Array>` : ''
    cells.push(`<mxCell id="${nid()}" value="${label(d.label ?? '')}" style="${style}" edge="1" parent="1" source="${src}" target="${tgt}"><mxGeometry relative="1" as="geometry">${pts}</mxGeometry></mxCell>`)
  }

  const { width, height } = ed.size
  return `<diagram id="page${index + 1}" name="${esc(name)}"><mxGraphModel dx="0" dy="0" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${Math.round(width)}" pageHeight="${Math.round(height)}" math="0" shadow="0"><root>${cells.join('')}</root></mxGraphModel></diagram>`
}

/** 导出全部页面为一个 .drawio 文件（每页一个 draw.io 页签） */
export async function exportDrawio(ed: PosterEditor, eachPage: PageIterator, filename: string) {
  const diagrams: string[] = []
  await eachPage(async (i, name) => {
    ed.app.editor.cancel()
    diagrams.push(pageToDiagram(ed, name || `第 ${i + 1} 页`, i))
  })
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="huijing" agent="绘境" version="24.0.0">${diagrams.join('')}</mxfile>`
  const blob = new Blob([xml], { type: 'application/xml' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${filename}.drawio`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return xml
}
