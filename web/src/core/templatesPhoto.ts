import { imageFill, linearFill } from './paint'
import { E, R, SERIF, T, type BuiltinTemplate } from './templates'

/**
 * 图片占位：柔和渐变 + 风景图标 + 提示文字（内联 SVG，无需额外资源）。
 * 选中占位图后，在右侧属性面板点「替换图片」即可换成自己的照片，裁剪方式保持「填满」。
 */
export function photoPlaceholder(c1 = '#dbe4f3', c2 = '#b8c6e0', hint = '替换为你的图片') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/>
<g fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" transform="translate(310 190)">
<rect x="0" y="0" width="180" height="140" rx="18"/><circle cx="52" cy="46" r="16"/><path d="M0 112l52-50 40 36 30-26 58 52"/></g>
<text x="400" y="400" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="30" fill="#ffffff" opacity="0.95">${hint}</text>
</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

/** 带图片位的矩形 / 圆形（名称“图片”便于在图层面板识别） */
const PR = (x: number, y: number, w: number, h: number, c1?: string, c2?: string, extra: Record<string, any> = {}) =>
  R(x, y, w, h, imageFill(photoPlaceholder(c1, c2)), { name: '图片（可替换）', ...extra })
const PE = (x: number, y: number, size: number, c1?: string, c2?: string, extra: Record<string, any> = {}) =>
  E(x, y, size, imageFill(photoPlaceholder(c1, c2, '替换头像')), { name: '头像（可替换）', ...extra })

/** 带图片位的模板：选中图片位 → 属性面板「替换图片」 */
export const PHOTO_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'foodPhoto', title: '美食推荐（图片）', category: '美食餐饮', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#f4c7a1 58%,#fffaf3 58%)', fill: '#fffaf3',
    build: () => [
      PR(0, 0, 1080, 1120, '#f8d7b8', '#e9a36e'),
      R(60, 1000, 960, 760, '#ffffff', { cornerRadius: 36, shadow: { x: 0, y: 20, blur: 50, color: 'rgba(120,60,20,0.15)' } }),
      T('今日主厨推荐', 120, 1070, 840, 40, { color: '#e07a3f', ls: 8 }),
      T('黑松露和牛汉堡', 120, 1130, 840, 92, { bold: true, color: '#3b2314', name: '标题' }),
      T('澳洲 M9 和牛 · 手工布里欧修面包 · 现切黑松露', 120, 1260, 840, 36, { color: '#8b6b55' }),
      T('¥', 120, 1380, 60, 56, { bold: true, color: '#e07a3f' }),
      T('128', 170, 1340, 400, 120, { bold: true, color: '#e07a3f' }),
      R(620, 1380, 340, 100, '#3b2314', { cornerRadius: 50 }),
      T('立即预订', 620, 1406, 340, 46, { bold: true, color: '#ffffff', align: 'center' }),
      T('营业时间 11:00 - 22:00 · 外卖满 99 元配送', 120, 1600, 840, 32, { color: '#a08a7a' }),
    ],
  },
  {
    id: 'travelCollage', title: '旅行相册（图片）', category: '旅行生活', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#0f3d3e 18%,#a7c4d4 18%,#a7c4d4 55%,#f2efe9 55%)', fill: '#f2efe9',
    build: () => [
      R(0, 0, 1080, 360, linearFill(['#0f3d3e', '#1f6f6f'], 90)),
      T('TRAVEL DIARY', 80, 110, 920, 44, { bold: true, color: '#a7e3d8', ls: 14 }),
      T('去山海之间', 80, 180, 920, 110, { bold: true, color: '#ffffff', name: '标题', font: SERIF }),
      PR(60, 420, 960, 620, '#a7c4d4', '#5b8fa8', { cornerRadius: 28 }),
      PR(60, 1080, 470, 470, '#c9dcc5', '#7fa37a', { cornerRadius: 28 }),
      PR(550, 1080, 470, 470, '#f1d3b3', '#d69a6a', { cornerRadius: 28 }),
      T('2026 · 夏 · 云南', 60, 1620, 960, 52, { bold: true, color: '#0f3d3e' }),
      T('在洱海边看日出，在雨崩村走进雪山。把喜欢的风景都装进这一页。', 60, 1700, 960, 34, { color: '#5b6b6b' }),
    ],
  },
  {
    id: 'speakerProfile', title: '讲师介绍（图片）', category: '活动会议', width: 1080, height: 1920,
    preview: 'radial-gradient(circle at 50% 30%,#c7d2fe 22%,#1e1b4b 23%)', fill: linearFill(['#1e1b4b', '#312e81'], 90),
    build: () => [
      E(240, 220, 600, 'rgba(129,140,248,0.25)'),
      PE(290, 270, 500, '#c7d2fe', '#818cf8', { stroke: '#ffffff', strokeWidth: 10 }),
      T('特邀讲师', 80, 860, 920, 40, { color: '#a5b4fc', align: 'center', ls: 12 }),
      T('林晓 Lin Xiao', 80, 920, 920, 96, { bold: true, color: '#ffffff', align: 'center', name: '标题' }),
      T('资深产品设计总监 · 10 年设计经验', 80, 1050, 920, 40, { color: '#c7d2fe', align: 'center' }),
      R(140, 1170, 800, 2, 'rgba(255,255,255,0.25)'),
      T('分享主题', 140, 1230, 800, 36, { color: '#a5b4fc' }),
      T('AI 时代，设计师如何\n重新定义工作流', 140, 1290, 800, 64, { bold: true, color: '#ffffff' }),
      T('11 月 28 日 19:30 · 线上直播', 140, 1520, 800, 40, { color: '#e0e7ff' }),
      R(140, 1640, 380, 100, '#818cf8', { cornerRadius: 50 }),
      T('预约直播', 140, 1666, 380, 46, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
  {
    id: 'productLaunch', title: '新品发布（图片）', category: '电商促销', width: 1920, height: 1080,
    preview: 'linear-gradient(90deg,#d6dde8 55%,#0b1220 55%)', fill: '#0b1220',
    build: () => [
      PR(0, 0, 1040, 1080, '#d6dde8', '#9aa8bd'),
      R(1040, 0, 880, 1080, linearFill(['#0b1220', '#111c33'], 90)),
      T('NEW ARRIVAL', 1140, 200, 700, 40, { bold: true, color: '#60a5fa', ls: 12 }),
      T('轻薄本\nAir 14', 1140, 270, 700, 130, { bold: true, color: '#ffffff', name: '标题' }),
      T('1.1kg 轻盈机身 · 2.8K 高刷屏 · 20 小时续航', 1140, 590, 700, 36, { color: '#cbd5e1' }),
      T('首发价', 1140, 700, 300, 36, { color: '#94a3b8' }),
      T('¥5999', 1140, 750, 600, 110, { bold: true, color: '#fbbf24' }),
      R(1140, 920, 360, 96, linearFill(['#3b82f6', '#22d3ee'], 0), { cornerRadius: 48 }),
      T('立即购买', 1140, 944, 360, 46, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
]
