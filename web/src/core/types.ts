import { WEB_FONTS, webFontValue } from './webFonts'
/** 一页 = 一个 Leafer Frame（画板）的 JSON */
export type DocType = 'poster' | 'ppt' | 'flowchart'

export interface PageData {
  id: string
  name: string
  json: Record<string, any>
  /** PPT 演讲备注 */
  notes?: string
}

export interface CustomFont {
  family: string
  url: string
}

/** 海报文档：存储到后端/本地草稿/模板都是这个结构 */
export interface PosterDoc {
  version: 1
  /** 文档类型，缺省为海报（兼容旧数据） */
  type?: DocType
  /** PPT 主题 id */
  theme?: string
  pages: PageData[]
  fonts?: CustomFont[]
  /** PPT 母版：显示在每一页上的元素（JSON） */
  master?: any[]
}

export interface LayerNode {
  id: number // innerId
  tag: string
  name: string
  visible: boolean
  locked: boolean
  children?: LayerNode[]
}

/** 属性面板使用的选中元素快照（纯数据，可放进 Vue 响应式） */
export interface SelectionInfo {
  count: number
  ids: number[]
  tag: string // 多选时为 'Multiple'
  isText: boolean
  isImage: boolean // fill 为图片
  isGroup: boolean
  isLine: boolean
  hasGroup: boolean // 选中项中包含分组
  inGroup: boolean // 选中项都位于某个分组内
  parentGroupName: string
  childCount: number
  isFlowNode?: boolean
  isConnector?: boolean
  isChart?: boolean
  isSwimlane?: boolean
  swimlane?: import('./swimlane').SwimlaneSpec
  chart?: import('./chart').ChartSpec
  flow?: Record<string, any>
  props: Record<string, any>
}

export interface SizePreset {
  name: string
  width: number
  height: number
}

export const SIZE_PRESETS: SizePreset[] = [
  { name: '手机海报 9:16', width: 1080, height: 1920 },
  { name: '小红书 3:4', width: 1242, height: 1660 },
  { name: '方形 1:1', width: 1080, height: 1080 },
  { name: '公众号封面 2.35:1', width: 900, height: 383 },
  { name: '横版海报 16:9', width: 1920, height: 1080 },
  { name: 'A4 竖版', width: 2480, height: 3508 },
  { name: '朋友圈封面', width: 1280, height: 720 },
  { name: '电商主图 800', width: 800, height: 800 },
]

export const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: '默认黑体', value: '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif' },
  { label: '宋体', value: '"Songti SC","SimSun","Noto Serif SC",serif' },
  { label: '楷体', value: '"Kaiti SC","KaiTi","STKaiti",serif' },
  { label: '黑体', value: '"Heiti SC","SimHei",sans-serif' },
  { label: '仿宋', value: '"FangSong","STFangsong",serif' },
  // 内置可商用字体（SIL OFL 1.1，随站点部署，按需加载用到的字）
  ...WEB_FONTS.map((f) => ({ label: f.label, value: webFontValue(f) })),
  { label: 'Arial', value: 'Arial,Helvetica,sans-serif' },
  { label: 'Georgia', value: 'Georgia,serif' },
  { label: 'Impact', value: 'Impact,"Arial Black",sans-serif' },
  { label: 'Courier', value: '"Courier New",monospace' },
]

export const uid = () => Math.random().toString(36).slice(2, 10)
