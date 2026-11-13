import type { IUIInputData } from 'leafer-editor'

/**
 * 泳道图：按部门 / 角色划分区域，流程节点放在泳道上方。
 * 泳道是一个分组，数据保存在 data.swimlane；修改泳道或调整尺寸时重新生成（文字不被拉伸），
 * 插入时放在画板最底层，不遮挡节点与连线。
 */
export interface SwimlaneSpec {
  lanes: string[]
  /** horizontal：泳道横向排列（上下堆叠，标题在左侧）；vertical：泳道纵向排列（左右并排，标题在顶部） */
  orientation: 'horizontal' | 'vertical'
  width: number
  height: number
  title: string
  headerColor: string
  fontSize: number
}

export function defaultSwimlane(orientation: SwimlaneSpec['orientation'], width: number, height: number): SwimlaneSpec {
  return {
    lanes: ['申请人', '部门经理', '人事部'],
    orientation,
    width,
    height,
    title: '',
    headerColor: '#e0e7ff',
    fontSize: 22,
  }
}

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'

export function buildSwimlane(spec: SwimlaneSpec): IUIInputData[] {
  const { width: W, height: H, fontSize: fs } = spec
  const n = Math.max(1, spec.lanes.length)
  const out: IUIInputData[] = []
  const titleH = spec.title ? fs * 2.2 : 0
  const head = fs * 2.6
  if (spec.title) {
    out.push({ tag: 'Rect', width: W, height: titleH, fill: spec.headerColor, stroke: '#94a3b8', strokeWidth: 2 })
    out.push({ tag: 'Text', text: spec.title, y: titleH / 2 - fs * 0.7, width: W, fontSize: fs * 1.1, fontWeight: 'bold', fill: '#1e293b', fontFamily: FONT, textAlign: 'center' } as IUIInputData)
  }
  const bodyH = H - titleH
  spec.lanes.forEach((name, i) => {
    const fill = i % 2 ? '#ffffff' : '#f8fafc'
    if (spec.orientation === 'horizontal') {
      const laneH = bodyH / n
      const y = titleH + laneH * i
      out.push({ tag: 'Rect', x: 0, y, width: W, height: laneH, fill, stroke: '#94a3b8', strokeWidth: 2 })
      out.push({ tag: 'Rect', x: 0, y, width: head, height: laneH, fill: spec.headerColor, stroke: '#94a3b8', strokeWidth: 2 })
      // 标题竖排：每个字一行
      out.push({
        tag: 'Text',
        text: name.split('').join('\n'),
        x: 0,
        y: y + laneH / 2 - (name.length * fs * 1.25) / 2,
        width: head,
        fontSize: fs,
        fontWeight: 'bold',
        fill: '#1e293b',
        fontFamily: FONT,
        textAlign: 'center',
        lineHeight: { type: 'percent', value: 1.25 },
      } as IUIInputData)
    } else {
      const laneW = W / n
      const x = laneW * i
      out.push({ tag: 'Rect', x, y: titleH, width: laneW, height: bodyH, fill, stroke: '#94a3b8', strokeWidth: 2 })
      out.push({ tag: 'Rect', x, y: titleH, width: laneW, height: head, fill: spec.headerColor, stroke: '#94a3b8', strokeWidth: 2 })
      out.push({ tag: 'Text', text: name, x, y: titleH + head / 2 - fs * 0.65, width: laneW, fontSize: fs, fontWeight: 'bold', fill: '#1e293b', fontFamily: FONT, textAlign: 'center' } as IUIInputData)
    }
  })
  return out
}
