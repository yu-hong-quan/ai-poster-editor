import { SIZE_PRESETS, type DocType, type SizePreset } from './types'

export interface DocTypeDef {
  type: DocType
  label: string
  icon: string
  /** 页面称呼 */
  pageLabel: string
  defaultTitle: string
  presets: SizePreset[]
  /** 左侧面板标签 */
  tabs: { key: string; label: string; icon: string }[]
}

export const DOC_TYPES: Record<DocType, DocTypeDef> = {
  poster: {
    type: 'poster',
    label: '海报',
    icon: 'Picture',
    pageLabel: '页',
    defaultTitle: '未命名海报',
    presets: SIZE_PRESETS,
    tabs: [
      { key: 'ai', label: 'AI', icon: 'MagicStick' },
      { key: 'templates', label: '模板', icon: 'Grid' },
      { key: 'text', label: '文字', icon: 'EditPen' },
      { key: 'shapes', label: '素材', icon: 'Star' },
      { key: 'images', label: '图片', icon: 'Picture' },
    ],
  },
  ppt: {
    type: 'ppt',
    label: 'PPT',
    icon: 'Monitor',
    pageLabel: '幻灯片',
    defaultTitle: '未命名演示文稿',
    presets: [
      { name: '宽屏 16:9', width: 1920, height: 1080 },
      { name: '标准 4:3', width: 1440, height: 1080 },
      { name: '竖屏 9:16', width: 1080, height: 1920 },
    ],
    tabs: [
      { key: 'ai', label: 'AI', icon: 'MagicStick' },
      { key: 'slides', label: '版式', icon: 'Files' },
      { key: 'templates', label: '模板', icon: 'Grid' },
      { key: 'text', label: '文字', icon: 'EditPen' },
      { key: 'shapes', label: '素材', icon: 'Star' },
      { key: 'images', label: '图片', icon: 'Picture' },
    ],
  },
  flowchart: {
    type: 'flowchart',
    label: '流程图',
    icon: 'Share',
    pageLabel: '页',
    defaultTitle: '未命名流程图',
    presets: [
      { name: '横版画布', width: 2400, height: 1600 },
      { name: '竖版画布', width: 1600, height: 2400 },
      { name: 'A4 横向', width: 3508, height: 2480 },
      { name: 'A3 横向（工艺图）', width: 4961, height: 3508 },
      { name: '16:9', width: 1920, height: 1080 },
    ],
    tabs: [
      { key: 'ai', label: 'AI', icon: 'MagicStick' },
      { key: 'flow', label: '图形', icon: 'Share' },
      { key: 'templates', label: '模板', icon: 'Grid' },
      { key: 'text', label: '文字', icon: 'EditPen' },
      { key: 'images', label: '图片', icon: 'Picture' },
    ],
  },
}

export const DOC_TYPE_LIST = Object.values(DOC_TYPES)
