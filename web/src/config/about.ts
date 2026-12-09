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

/** 作者邮箱：「关于」中的联系方式与「帮助 → 问题反馈」都使用它。公开仓库请填可对外公开的联系邮箱。 */
export const AUTHOR_EMAIL = 'hello@example.com'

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


/** 版权提示（「关于」弹窗底部展示），按需修改 */
export const COPYRIGHT_NOTICE = [
  '本软件的源代码、界面设计、Logo 以及内置的模板与素材，著作权归作者所有，保留所有权利。未经作者书面许可，不得复制、修改、分发或用于商业用途。',
  '你使用本软件创作的作品归你所有。上传的图片、字体等素材请确保拥有合法的使用权，因素材侵权产生的责任由上传者承担。',
  'AI 生成的文字和图片仅供参考，商用前请自行核实内容，并遵守相应 AI 服务的使用条款。',
]
