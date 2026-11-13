import { getTheme, slidesToPages, type SlideContent } from './ppt'
import type { PosterDoc } from './types'

/** 内置 PPT 模板（整套演示文稿），基于版式 + 主题生成，可直接修改内容 */
export interface PptDeck {
  id: string
  title: string
  theme: string
  desc: string
  slides: SlideContent[]
}

export const PPT_DECKS: PptDeck[] = [
  {
    id: 'report',
    title: '年度工作汇报',
    theme: 'business',
    desc: '8 页 · 商务蓝',
    slides: [
      { layout: 'cover', title: '2026 年度工作汇报', subtitle: '回顾成绩 · 总结经验 · 规划未来', author: '汇报人：XXX · 2026.12', notes: '开场：简单自我介绍，说明汇报结构。' },
      { layout: 'section', subtitle: '01', title: '年度业绩回顾', bullets: ['用数据说话，回顾全年关键成果'] },
      { layout: 'threePoints', title: '核心指标', points: [{ title: '营收增长 32%', text: '全年营收 1.2 亿，超额完成目标' }, { title: '新增客户 860 家', text: '重点行业覆盖率提升至 45%' }, { title: '满意度 96%', text: '客户续约率创历史新高' }] },
      { layout: 'content', title: '重点项目', bullets: ['完成新一代平台上线，性能提升 3 倍', '打通线上线下渠道，转化率提升 18%', '组建数据团队，搭建统一指标体系', '推动流程自动化，人效提升 25%'] },
      { layout: 'twoColumn', title: '问题与改进', left: { heading: '存在的问题', bullets: ['跨部门协作效率偏低', '新人培养周期较长', '部分流程依赖人工'] }, right: { heading: '改进措施', bullets: ['建立周例会与共享看板', '完善导师制与知识库', '推进流程线上化、自动化'] } },
      { layout: 'section', subtitle: '02', title: '明年工作规划', bullets: ['聚焦增长与效率两条主线'] },
      { layout: 'content', title: '2027 目标', bullets: ['营收增长 40%，突破 1.7 亿', '拓展 3 个新行业，打造标杆案例', '核心系统全面云原生化', '团队规模扩充至 120 人'] },
      { layout: 'ending', title: '谢谢聆听', subtitle: '欢迎提问与交流' },
    ],
  },
  {
    id: 'launch',
    title: '产品发布会',
    theme: 'tech',
    desc: '7 页 · 科技深色',
    slides: [
      { layout: 'cover', title: '绘境 2.0 产品发布', subtitle: '用 AI 重新定义设计效率', author: '产品团队 · 2026 秋季发布会' },
      { layout: 'quote', quote: '好的工具，应该让每个人都能做出好设计。', author: '产品愿景' },
      { layout: 'threePoints', title: '三大核心能力', points: [{ title: 'AI 一键成稿', text: '输入一句话，生成完整海报与 PPT' }, { title: '专业级编辑', text: '吸附、分组、3D 文字、矢量图形' }, { title: '多端协同', text: '桌面与平板无缝衔接' }] },
      { layout: 'imageText', title: '全新 AI 引擎', bullets: ['理解版式与配色规律', '自动生成配图与文案', '一键换主题、换风格'] },
      { layout: 'twoColumn', title: '新旧版本对比', left: { heading: '1.0', bullets: ['手动排版', '单一海报', '本地导出'] }, right: { heading: '2.0', bullets: ['AI 自动排版', '海报 / PPT / 流程图', '云端保存与模板'] } },
      { layout: 'content', title: '上市计划', bullets: ['12 月 20 日开放公测', '个人版永久免费', '团队版首年 5 折'] },
      { layout: 'ending', title: '即刻体验', subtitle: 'THANK YOU' },
    ],
  },
  {
    id: 'lesson',
    title: '教学课件',
    theme: 'fresh',
    desc: '7 页 · 清新绿',
    slides: [
      { layout: 'cover', title: '认识光合作用', subtitle: '初中生物 · 第三章', author: '授课教师：XXX' },
      { layout: 'content', title: '学习目标', bullets: ['理解光合作用的概念与意义', '掌握光合作用的原料、条件与产物', '能设计简单实验验证光合作用'] },
      { layout: 'imageText', title: '什么是光合作用', bullets: ['绿色植物利用光能', '把二氧化碳和水转化为有机物', '同时释放出氧气'] },
      { layout: 'threePoints', title: '三个关键要素', points: [{ title: '原料', text: '二氧化碳和水' }, { title: '条件', text: '光照与叶绿体' }, { title: '产物', text: '有机物（淀粉）和氧气' }] },
      { layout: 'quote', quote: '光合作用是地球上最重要的化学反应。', author: '课堂小结' },
      { layout: 'content', title: '课后思考', bullets: ['为什么温室大棚要适当补充二氧化碳？', '夜晚植物还能进行光合作用吗？'] },
      { layout: 'ending', title: '下课啦', subtitle: '记得完成课后练习' },
    ],
  },
]

/** 生成 PPT 文档（16:9） */
export function deckToDoc(deck: PptDeck, W = 1920, H = 1080): PosterDoc {
  return { version: 1, type: 'ppt', theme: deck.theme, pages: slidesToPages(deck.slides, getTheme(deck.theme), W, H) }
}
