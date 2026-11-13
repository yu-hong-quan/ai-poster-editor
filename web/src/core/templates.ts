import type { IUIInputData } from 'leafer-editor'
import { linearFill } from './paint'
import { DEFAULT_FONT } from './editor'
import { uid, type PosterDoc } from './types'

export const SERIF = '"Songti SC","SimSun","Noto Serif SC",serif'

export type TextOpts = Partial<{
  bold: boolean
  color: string
  align: 'left' | 'center' | 'right'
  lh: number
  ls: number
  font: string
  name: string
  opacity: number
  italic: boolean
}>

export const T = (text: string, x: number, y: number, width: number, fontSize: number, o: TextOpts = {}): IUIInputData =>
  ({
    tag: 'Text',
    name: o.name,
    text,
    x,
    y,
    width,
    fontSize,
    fontWeight: o.bold ? 'bold' : 'normal',
    fill: o.color ?? '#222222',
    textAlign: o.align ?? 'left',
    lineHeight: { type: 'percent', value: o.lh ?? 1.3 },
    letterSpacing: o.ls ?? 0,
    fontFamily: o.font ?? DEFAULT_FONT,
    opacity: o.opacity ?? 1,
    italic: o.italic,
    editable: true,
  }) as IUIInputData

export const R = (x: number, y: number, width: number, height: number, fill: any, extra: IUIInputData = {}): IUIInputData => ({
  tag: 'Rect',
  x,
  y,
  width,
  height,
  fill,
  editable: true,
  ...extra,
})

export const E = (x: number, y: number, size: number, fill: any, extra: IUIInputData = {}): IUIInputData => ({
  tag: 'Ellipse',
  x,
  y,
  width: size,
  height: size,
  fill,
  editable: true,
  ...extra,
})

export interface BuiltinTemplate {
  id: string
  title: string
  category: string
  width: number
  height: number
  /** 预览色，用于模板卡片（内置模板没有缩略图） */
  preview: string
  build: () => IUIInputData[]
  fill: any
}

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'promo',
    title: '大促活动',
    category: '电商促销',
    width: 1080,
    height: 1920,
    preview: 'linear-gradient(160deg,#ff512f,#f09819)',
    fill: linearFill(['#ff512f', '#f09819'], 70),
    build: () => [
      E(-260, -200, 900, 'rgba(255,255,255,0.12)'),
      E(620, 1300, 700, 'rgba(255,255,255,0.1)'),
      T('DOUBLE 11', 90, 220, 900, 64, { bold: true, color: '#fff3c4', ls: 12 }),
      T('年终狂欢节', 90, 320, 900, 150, { bold: true, color: '#ffffff', name: '标题' }),
      T('全场低至 5 折 · 满 300 减 50', 90, 540, 900, 52, { color: '#fff3c4', name: '副标题' }),
      R(90, 760, 900, 520, '#ffffff', { cornerRadius: 40, shadow: { x: 0, y: 20, blur: 60, color: 'rgba(120,30,0,0.25)' } }),
      T('¥', 170, 860, 100, 90, { bold: true, color: '#ff512f' }),
      T('199', 250, 820, 500, 220, { bold: true, color: '#ff512f', name: '价格' }),
      T('限时抢购价', 170, 1080, 600, 48, { color: '#666666' }),
      T('原价 ¥399', 170, 1150, 600, 40, { color: '#aaaaaa' }),
      R(290, 1460, 500, 120, '#1f1f1f', { cornerRadius: 60 }),
      T('立即抢购 →', 290, 1490, 500, 52, { bold: true, color: '#ffffff', align: 'center', name: '按钮文字' }),
      T('活动时间：11.01 - 11.11', 90, 1700, 900, 38, { color: '#ffffff', align: 'center', opacity: 0.85 }),
    ],
  },
  {
    id: 'study',
    title: '学习打卡',
    category: '学习教育',
    width: 1080,
    height: 1920,
    preview: 'linear-gradient(180deg,#e8f1ff,#ffffff)',
    fill: linearFill(['#dfeaff', '#ffffff'], 90),
    build: () => [
      R(80, 120, 160, 64, '#3867ff', { cornerRadius: 32 }),
      T('DAY 21', 80, 132, 160, 34, { bold: true, color: '#ffffff', align: 'center' }),
      T('今日学习打卡', 80, 240, 920, 120, { bold: true, color: '#1a2b6b', name: '标题' }),
      T('坚持的第 21 天，比昨天更进一步', 80, 400, 920, 46, { color: '#5a6a9a', name: '副标题' }),
      R(80, 560, 920, 900, '#ffffff', { cornerRadius: 36, shadow: { x: 0, y: 16, blur: 48, color: 'rgba(56,103,255,0.15)' } }),
      T('📘 今日完成', 140, 620, 800, 50, { bold: true, color: '#1a2b6b' }),
      T('· 英语单词 50 个\n· 数学错题整理 2 页\n· 阅读《人类简史》30 分钟\n· 编程练习 1 小时', 140, 720, 800, 44, { color: '#333333', lh: 1.9, name: '清单' }),
      R(140, 1160, 800, 16, '#e6ecff', { cornerRadius: 8 }),
      R(140, 1160, 560, 16, '#3867ff', { cornerRadius: 8, name: '进度条' }),
      T('本周目标完成 70%', 140, 1200, 800, 38, { color: '#5a6a9a' }),
      T('“ 学而不思则罔，思而不学则殆。”', 80, 1580, 920, 48, { color: '#1a2b6b', align: 'center', font: SERIF }),
      T('—— 每天进步一点点 ——', 80, 1700, 920, 34, { color: '#8a97c0', align: 'center' }),
    ],
  },
  {
    id: 'invite',
    title: '活动邀请函',
    category: '活动会议',
    width: 1080,
    height: 1920,
    preview: 'linear-gradient(180deg,#0f1c3f,#1e3a7a)',
    fill: linearFill(['#0b1533', '#1e3a7a'], 90),
    build: () => [
      E(540, -300, 1000, 'rgba(110,160,255,0.12)'),
      R(80, 80, 920, 1760, undefined, { stroke: '#c9a45c', strokeWidth: 3, cornerRadius: 12 }),
      T('INVITATION', 80, 260, 920, 54, { color: '#c9a45c', align: 'center', ls: 18 }),
      T('诚挚邀请您参加', 80, 420, 920, 60, { color: '#ffffff', align: 'center' }),
      T('2026 年度技术峰会', 80, 530, 920, 88, { bold: true, color: '#ffffff', align: 'center', name: '标题' }),
      { tag: 'Line', x: 390, y: 720, width: 300, stroke: '#c9a45c', strokeWidth: 3, editable: true },
      T('AI · 云原生 · 前端工程化', 80, 780, 920, 48, { color: '#c9d6ff', align: 'center' }),
      T('时间：2026 年 12 月 20 日 14:00\n地点：上海国际会议中心 3F', 80, 1060, 920, 44, { color: '#ffffff', align: 'center', lh: 1.9 }),
      R(340, 1420, 400, 110, '#c9a45c', { cornerRadius: 55 }),
      T('扫码报名', 340, 1446, 400, 48, { bold: true, color: '#0b1533', align: 'center' }),
      T('期待您的莅临', 80, 1660, 920, 40, { color: '#c9a45c', align: 'center', ls: 8 }),
    ],
  },
  {
    id: 'festival',
    title: '节日祝福',
    category: '节日节气',
    width: 1080,
    height: 1920,
    preview: 'linear-gradient(180deg,#b3001b,#e8473e)',
    fill: linearFill(['#a10016', '#e8473e'], 90),
    build: () => [
      E(140, 260, 800, 'rgba(255,215,130,0.15)'),
      E(240, 360, 600, 'rgba(255,215,130,0.18)'),
      T('福', 240, 420, 600, 420, { bold: true, color: '#ffd782', align: 'center', font: SERIF, name: '主字' }),
      T('新春快乐', 80, 1020, 920, 130, { bold: true, color: '#ffffff', align: 'center', font: SERIF, ls: 20, name: '标题' }),
      T('HAPPY NEW YEAR', 80, 1190, 920, 44, { color: '#ffd782', align: 'center', ls: 14 }),
      T('愿新的一年，所求皆如愿，所行化坦途', 80, 1380, 920, 44, { color: '#ffe9c2', align: 'center' }),
      R(440, 1600, 200, 6, '#ffd782', { cornerRadius: 3 }),
      T('xx 公司 敬贺', 80, 1660, 920, 38, { color: '#ffe9c2', align: 'center' }),
    ],
  },
  {
    id: 'hiring',
    title: '招聘海报',
    category: '企业招聘',
    width: 1080,
    height: 1920,
    preview: 'linear-gradient(180deg,#ffe14d,#ffe14d)',
    fill: '#ffe14d',
    build: () => [
      R(0, 0, 1080, 760, '#111111'),
      T('WE ARE\nHIRING', 80, 160, 920, 160, { bold: true, color: '#ffe14d', lh: 1.05, name: '标题' }),
      T('加入我们，一起做点酷的事', 80, 560, 920, 52, { color: '#ffffff' }),
      T('热招岗位', 80, 860, 920, 60, { bold: true, color: '#111111' }),
      R(80, 960, 920, 120, '#111111', { cornerRadius: 20 }),
      T('前端开发工程师    15-30K', 120, 995, 860, 46, { bold: true, color: '#ffe14d' }),
      R(80, 1110, 920, 120, '#111111', { cornerRadius: 20 }),
      T('AI 算法工程师    25-45K', 120, 1145, 860, 46, { bold: true, color: '#ffe14d' }),
      R(80, 1260, 920, 120, '#111111', { cornerRadius: 20 }),
      T('产品经理    18-35K', 120, 1295, 860, 46, { bold: true, color: '#ffe14d' }),
      T('六险一金 · 弹性工作 · 年度旅游 · 免费三餐', 80, 1480, 920, 40, { color: '#333333' }),
      T('简历投递：hr@example.com', 80, 1720, 920, 44, { bold: true, color: '#111111' }),
    ],
  },
  {
    id: 'quote',
    title: '极简语录',
    category: '文艺语录',
    width: 1080,
    height: 1080,
    preview: 'linear-gradient(180deg,#f4efe6,#f4efe6)',
    fill: '#f4efe6',
    build: () => [
      T('“', 100, 80, 200, 260, { color: '#c2b8a3', font: SERIF }),
      T('生活不是等待风暴过去，\n而是学会在雨中跳舞。', 120, 360, 840, 64, { color: '#3b3226', font: SERIF, lh: 1.7, name: '正文' }),
      { tag: 'Line', x: 120, y: 760, width: 120, stroke: '#3b3226', strokeWidth: 3, editable: true },
      T('Vivian Greene', 120, 800, 840, 40, { color: '#8a7f6d', font: 'Georgia,serif' }),
    ],
  },
  {
    id: 'cover',
    title: '公众号封面',
    category: '新媒体',
    width: 900,
    height: 383,
    preview: 'linear-gradient(90deg,#6a5cff,#ff6fb1)',
    fill: linearFill(['#6a5cff', '#ff6fb1'], 0),
    build: () => [
      E(640, -120, 420, 'rgba(255,255,255,0.15)'),
      E(720, 180, 260, 'rgba(255,255,255,0.12)'),
      R(60, 70, 130, 44, 'rgba(255,255,255,0.25)', { cornerRadius: 22 }),
      T('干货分享', 60, 79, 130, 26, { bold: true, color: '#ffffff', align: 'center' }),
      T('一文读懂 Canvas 渲染引擎', 60, 146, 760, 44, { bold: true, color: '#ffffff', name: '标题' }),
      T('从零实现一个海报编辑器', 60, 240, 640, 30, { color: '#f4ecff' }),
    ],
  },
  {
    id: 'square-sale',
    title: '新品上市',
    category: '电商促销',
    width: 1080,
    height: 1080,
    preview: 'linear-gradient(135deg,#0f2027,#2c5364)',
    fill: linearFill(['#0f2027', '#2c5364'], 45),
    build: () => [
      E(560, 300, 600, linearFill(['#43e97b', '#38f9d7'], 45), { opacity: 0.9 }),
      T('NEW', 80, 100, 600, 60, { bold: true, color: '#43e97b', ls: 10 }),
      T('新品\n首发', 80, 200, 600, 180, { bold: true, color: '#ffffff', lh: 1.1, name: '标题' }),
      T('轻盈 · 智能 · 长续航', 80, 640, 600, 44, { color: '#c8e6e0' }),
      R(80, 820, 320, 100, '#43e97b', { cornerRadius: 50 }),
      T('立即预约', 80, 845, 320, 44, { bold: true, color: '#0f2027', align: 'center' }),
    ],
  },
]

export function templateToDoc(t: BuiltinTemplate): PosterDoc {
  return {
    version: 1,
    pages: [
      {
        id: uid(),
        name: '第 1 页',
        json: { tag: 'Frame', width: t.width, height: t.height, fill: t.fill, children: t.build() },
      },
    ],
  }
}
