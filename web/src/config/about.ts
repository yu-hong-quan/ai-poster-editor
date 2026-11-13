import pkg from '../../package.json'

/** 关于我们 / 联系作者 配置。修改联系方式只需改这里。 */
export const APP_NAME = '绘境'
export const APP_NAME_EN = 'Huijing'
export const APP_VERSION = pkg.version
export const APP_SLOGAN = 'AI 设计工作台 · 海报 / PPT / 流程图'

export interface ContactItem {
  label: string
  /** 展示的文字；为空则不显示该项 */
  value: string
  /** 点击跳转的链接（可选） */
  href?: string
  /** Element Plus 图标名 */
  icon: string
}

/** 作者邮箱：「关于」中的联系方式与「帮助 → 问题反馈」都使用它 */
export const AUTHOR_EMAIL = '15017872695@163.com'

/** 反馈邮件链接（自动带上产品名和版本号） */
export const feedbackMailto = () => `mailto:${AUTHOR_EMAIL}?subject=${encodeURIComponent(`绘境 问题反馈 v${pkg.version}`)}`

export const CONTACTS: ContactItem[] = [
  { label: '邮箱', value: AUTHOR_EMAIL, href: `mailto:${AUTHOR_EMAIL}`, icon: 'Message' },
  // 以下按需补充，value 为空时不显示
  { label: '微信', value: '', icon: 'ChatLineRound' },
  { label: 'QQ 群', value: '', icon: 'User' },
]

export const FEATURES = [
  { icon: 'Picture', title: '海报', desc: '模板、花字与 3D 立体字、图片裁剪蒙版、对齐吸附' },
  { icon: 'Monitor', title: 'PPT', desc: '版式与主题、演讲备注、放映、导出可编辑 PPTX / PDF' },
  { icon: 'Share', title: '流程图', desc: '通用流程图与工业 P&ID 符号、智能连线、自动排版' },
  { icon: 'MagicStick', title: 'AI', desc: '一键生成海报 / 整套 PPT / 流程图，文案、配图、配色' },
]

