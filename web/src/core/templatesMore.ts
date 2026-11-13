import { linearFill } from './paint'
import { PHOTO_TEMPLATES } from './templatesPhoto'
import { BUILTIN_TEMPLATES, E, R, SERIF, T, type BuiltinTemplate } from './templates'

const KAI = '"Kaiti SC","KaiTi","STKaiti",serif'
const radial = (stops: string[]) => ({ type: 'radial', stops })

/** 扩充的海报模板（与 templates.ts 中的基础模板合并为 ALL_TEMPLATES） */
const MORE_TEMPLATES: BuiltinTemplate[] = [
  // ---------------------------------------------------------------- 电商促销
  {
    id: 'double12', title: '年终盛典', category: '电商促销', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#7f0000,#d7261e)', fill: linearFill(['#6b0000', '#d7261e'], 90),
    build: () => [
      E(-200, -260, 860, radial(['rgba(255,215,0,0.35)', 'rgba(255,215,0,0)'])),
      T('12.12', 80, 200, 920, 220, { bold: true, color: '#ffd76a', align: 'center' }),
      T('年终盛典 · 狂欢最后一波', 80, 470, 920, 64, { bold: true, color: '#ffffff', align: 'center', name: '标题' }),
      R(140, 620, 800, 4, '#ffd76a'),
      R(110, 700, 400, 260, '#ffffff', { cornerRadius: 24 }),
      T('满减', 110, 730, 400, 40, { color: '#d7261e', align: 'center' }),
      T('300-60', 110, 790, 400, 88, { bold: true, color: '#d7261e', align: 'center' }),
      R(570, 700, 400, 260, '#ffffff', { cornerRadius: 24 }),
      T('折扣', 570, 730, 400, 40, { color: '#d7261e', align: 'center' }),
      T('5 折起', 570, 790, 400, 88, { bold: true, color: '#d7261e', align: 'center' }),
      T('全场爆款 · 限时直降 · 买贵退差', 80, 1060, 920, 44, { color: '#ffe4b5', align: 'center', ls: 4 }),
      R(290, 1480, 500, 120, '#ffd76a', { cornerRadius: 60 }),
      T('立即抢购', 290, 1510, 500, 56, { bold: true, color: '#7f0000', align: 'center' }),
      T('活动时间：12.10 - 12.12', 80, 1700, 920, 36, { color: '#ffffff', align: 'center', opacity: 0.8 }),
    ],
  },
  {
    id: 'member', title: '会员日', category: '电商促销', width: 1080, height: 1080,
    preview: 'linear-gradient(135deg,#0f172a,#1e3a8a)', fill: linearFill(['#0f172a', '#1e3a8a'], 45),
    build: () => [
      E(640, -120, 560, radial(['rgba(96,165,250,0.45)', 'rgba(96,165,250,0)'])),
      T('MEMBER DAY', 90, 120, 900, 44, { bold: true, color: '#93c5fd', ls: 12 }),
      T('会员专享日', 90, 200, 900, 130, { bold: true, color: '#ffffff', name: '标题' }),
      T('积分翻倍 · 专属折扣 · 生日好礼', 90, 380, 900, 42, { color: '#cbd5e1' }),
      R(90, 520, 900, 300, 'rgba(255,255,255,0.08)', { cornerRadius: 28, stroke: 'rgba(255,255,255,0.2)', strokeWidth: 2 }),
      T('8.8 折', 140, 570, 500, 140, { bold: true, color: '#fde68a' }),
      T('全场商品 · 仅限会员', 140, 740, 600, 36, { color: '#e2e8f0' }),
      R(90, 900, 360, 96, '#fde68a', { cornerRadius: 48 }),
      T('立即开通', 90, 924, 360, 44, { bold: true, color: '#0f172a', align: 'center' }),
    ],
  },
  {
    id: 'opening', title: '新店开业', category: '电商促销', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#fff1f0,#ffccc7)', fill: linearFill(['#fff7f5', '#ffd6cf'], 90),
    build: () => [
      R(0, 0, 1080, 760, '#e8382e'),
      E(-180, 520, 520, '#ff6b5e', { opacity: 0.5 }),
      E(760, 420, 460, '#ffb4a8', { opacity: 0.5 }),
      T('GRAND OPENING', 80, 180, 920, 48, { bold: true, color: '#ffd8d2', align: 'center', ls: 10 }),
      T('盛大开业', 80, 270, 920, 180, { bold: true, color: '#ffffff', align: 'center', name: '标题', font: KAI }),
      T('开业三天 · 全场 7 折', 80, 500, 920, 56, { bold: true, color: '#fff1b8', align: 'center' }),
      R(140, 860, 800, 560, '#ffffff', { cornerRadius: 32, shadow: { x: 0, y: 18, blur: 50, color: 'rgba(232,56,46,0.18)' } }),
      T('开业福利', 140, 920, 800, 60, { bold: true, color: '#e8382e', align: 'center' }),
      T('· 到店即送精美礼品\n· 消费满 100 元抽奖\n· 办卡立享 9 折终身', 220, 1030, 640, 44, { color: '#444444', lh: 1.9 }),
      T('地址：XX 市 XX 路 88 号  电话：000-0000000', 80, 1560, 920, 36, { color: '#8c3a33', align: 'center' }),
      T('期待您的光临', 80, 1660, 920, 48, { bold: true, color: '#e8382e', align: 'center', ls: 8 }),
    ],
  },
  // ---------------------------------------------------------------- 学习教育
  {
    id: 'course', title: '课程招生', category: '学习教育', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#1d4ed8,#60a5fa)', fill: linearFill(['#1d4ed8', '#60a5fa'], 90),
    build: () => [
      E(600, -200, 700, 'rgba(255,255,255,0.08)'),
      R(80, 160, 260, 64, '#fde047', { cornerRadius: 32 }),
      T('火热招生中', 80, 172, 260, 36, { bold: true, color: '#1d4ed8', align: 'center' }),
      T('Python 编程\n零基础训练营', 80, 280, 920, 110, { bold: true, color: '#ffffff', lh: 1.25, name: '标题' }),
      T('8 周系统学习 · 项目实战 · 助教 1 对 1 答疑', 80, 600, 920, 40, { color: '#dbeafe' }),
      R(80, 720, 920, 640, '#ffffff', { cornerRadius: 32 }),
      T('课程亮点', 140, 780, 800, 52, { bold: true, color: '#1d4ed8' }),
      T('01  语法基础与编程思维\n02  数据分析与可视化\n03  爬虫与自动化办公\n04  完整项目作品集', 140, 870, 800, 42, { color: '#334155', lh: 2 }),
      T('早鸟价 ¥699', 80, 1440, 920, 80, { bold: true, color: '#fde047', align: 'center' }),
      T('原价 ¥1299 · 前 50 名报名再送教材', 80, 1550, 920, 38, { color: '#e0f2fe', align: 'center' }),
      R(290, 1660, 500, 110, '#ffffff', { cornerRadius: 55 }),
      T('扫码报名', 290, 1688, 500, 50, { bold: true, color: '#1d4ed8', align: 'center' }),
    ],
  },
  {
    id: 'reading', title: '读书分享会', category: '学习教育', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#f5efe6,#e8dcc8)', fill: '#f5efe6',
    build: () => [
      R(80, 80, 920, 1760, undefined, { stroke: '#8b6f47', strokeWidth: 3 }),
      T('READING CLUB', 80, 220, 920, 40, { color: '#8b6f47', align: 'center', ls: 14 }),
      T('读书分享会', 80, 300, 920, 140, { bold: true, color: '#3b2f22', align: 'center', font: SERIF, name: '标题' }),
      R(480, 490, 120, 4, '#8b6f47'),
      T('本期共读', 80, 580, 920, 40, { color: '#8b6f47', align: 'center' }),
      T('《人类简史》', 80, 650, 920, 96, { bold: true, color: '#3b2f22', align: 'center', font: SERIF }),
      T('从认知革命到科学革命，\n一起重新理解我们自己。', 80, 820, 920, 46, { color: '#5c4a35', align: 'center', font: SERIF, lh: 1.8 }),
      R(200, 1120, 680, 300, 'rgba(139,111,71,0.08)', { cornerRadius: 16 }),
      T('时间：每周六 19:30\n地点：城市书房 2 楼\n人数：限 30 人', 200, 1170, 680, 40, { color: '#3b2f22', align: 'center', lh: 1.8 }),
      T('“ 读书是和许多高尚的人谈话 ”', 80, 1600, 920, 40, { color: '#8b6f47', align: 'center', font: SERIF }),
    ],
  },
  {
    id: 'countdown', title: '考试倒计时', category: '学习教育', width: 1080, height: 1080,
    preview: 'linear-gradient(135deg,#111827,#374151)', fill: '#111827',
    build: () => [
      T('距离期末考试还有', 80, 140, 920, 52, { color: '#9ca3af', align: 'center' }),
      T('30', 80, 230, 920, 420, { bold: true, color: '#fbbf24', align: 'center', name: '天数' }),
      T('天', 80, 680, 920, 64, { bold: true, color: '#ffffff', align: 'center' }),
      R(340, 800, 400, 4, '#fbbf24'),
      T('每天进步一点点，结果就会不一样', 80, 850, 920, 40, { color: '#d1d5db', align: 'center' }),
    ],
  },
  // ---------------------------------------------------------------- 活动会议
  {
    id: 'techTalk', title: '技术讲座', category: '活动会议', width: 1920, height: 1080,
    preview: 'linear-gradient(135deg,#020617,#0e7490)', fill: linearFill(['#020617', '#0c4a6e'], 30),
    build: () => [
      E(1300, -300, 900, radial(['rgba(34,211,238,0.35)', 'rgba(34,211,238,0)'])),
      T('TECH TALK · 第 12 期', 140, 160, 1200, 40, { bold: true, color: '#22d3ee', ls: 8 }),
      T('大模型应用开发\n从入门到落地', 140, 240, 1200, 110, { bold: true, color: '#ffffff', lh: 1.2, name: '标题' }),
      T('RAG · Agent · 工具调用 · 评测与上线', 140, 560, 1200, 44, { color: '#94a3b8' }),
      R(140, 700, 820, 200, 'rgba(255,255,255,0.06)', { cornerRadius: 20, stroke: 'rgba(34,211,238,0.4)', strokeWidth: 2 }),
      T('主讲人：张工  资深架构师\n时间：12 月 18 日 19:30  线上直播', 190, 745, 760, 40, { color: '#e2e8f0', lh: 1.7 }),
      R(1240, 700, 520, 200, '#22d3ee', { cornerRadius: 20 }),
      T('免费报名', 1240, 765, 520, 64, { bold: true, color: '#020617', align: 'center' }),
    ],
  },
  {
    id: 'musicFest', title: '音乐节', category: '活动会议', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#1e1b4b,#be185d)', fill: linearFill(['#0b0a2a', '#9d174d'], 90),
    build: () => [
      E(-300, 1100, 1000, radial(['rgba(244,114,182,0.45)', 'rgba(244,114,182,0)'])),
      E(500, 100, 800, radial(['rgba(56,189,248,0.35)', 'rgba(56,189,248,0)'])),
      T('SUMMER', 40, 260, 1000, 170, { bold: true, color: '#f0abfc', ls: 4, align: 'center' }),
      T('MUSIC FESTIVAL', 80, 470, 920, 76, { bold: true, color: '#ffffff', ls: 12, align: 'center', name: '标题' }),
      T('2026 夏日音乐节', 80, 600, 920, 56, { color: '#fbcfe8', align: 'center' }),
      T('7.20 - 7.22', 80, 1180, 920, 120, { bold: true, color: '#ffffff', align: 'center' }),
      T('城市滨江公园 · 三天三夜 · 30+ 乐队', 80, 1340, 920, 40, { color: '#fbcfe8', align: 'center' }),
      R(290, 1560, 500, 110, 'rgba(0,0,0,0)', { cornerRadius: 55, stroke: '#ffffff', strokeWidth: 4 }),
      T('早鸟票开售', 290, 1590, 500, 48, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
  {
    id: 'marathon', title: '城市马拉松', category: '活动会议', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#f97316,#fbbf24)', fill: linearFill(['#f97316', '#fbbf24'], 90),
    build: () => [
      R(-200, 1100, 1500, 260, 'rgba(255,255,255,0.18)', { rotation: -12 }),
      R(-200, 1260, 1500, 120, 'rgba(255,255,255,0.12)', { rotation: -12 }),
      T('RUN', 60, 160, 960, 300, { bold: true, color: '#ffffff', italic: true }),
      T('2026 城市马拉松', 70, 520, 900, 90, { bold: true, color: '#7c2d12', name: '标题' }),
      T('全程 42.195KM · 半程 21.0975KM · 欢乐跑 5KM', 70, 660, 920, 36, { color: '#7c2d12' }),
      T('奔跑吧，\n为热爱出发！', 70, 820, 900, 96, { bold: true, color: '#ffffff', lh: 1.3 }),
      T('比赛日期：3 月 15 日\n起点：市民广场', 70, 1520, 900, 44, { color: '#7c2d12', lh: 1.7 }),
      R(70, 1720, 420, 100, '#7c2d12', { cornerRadius: 50 }),
      T('立即报名', 70, 1744, 420, 46, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
  // ---------------------------------------------------------------- 节日节气
  {
    id: 'midAutumn', title: '中秋团圆', category: '节日节气', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#0b1d3a,#1e3a5f)', fill: linearFill(['#071225', '#1e3a5f'], 90),
    build: () => [
      E(290, 240, 500, radial(['#fff7d6', '#f6d98b'])),
      E(240, 190, 600, radial(['rgba(255,236,170,0.35)', 'rgba(255,236,170,0)'])),
      T('中秋', 80, 860, 920, 220, { bold: true, color: '#f6d98b', align: 'center', font: KAI, name: '标题' }),
      T('MID-AUTUMN FESTIVAL', 80, 1120, 920, 40, { color: '#c8b98a', align: 'center', ls: 10 }),
      T('但愿人长久，千里共婵娟', 80, 1260, 920, 56, { color: '#ffffff', align: 'center', font: KAI }),
      R(460, 1380, 160, 3, '#f6d98b'),
      T('月圆人团圆 · 中秋快乐', 80, 1440, 920, 40, { color: '#c8d4e8', align: 'center' }),
    ],
  },
  {
    id: 'christmas', title: '圣诞快乐', category: '节日节气', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#14532d,#166534)', fill: linearFill(['#0f3d23', '#166534'], 90),
    build: () => [
      ...Array.from({ length: 18 }, (_, i) => E((i * 211) % 1040, (i * 397) % 1800, 10 + (i % 4) * 6, '#ffffff', { opacity: 0.6 })),
      { tag: 'Polygon', x: 340, y: 380, width: 400, height: 520, sides: 3, fill: '#22c55e', editable: true },
      { tag: 'Star', x: 495, y: 320, width: 90, height: 90, corners: 5, innerRadius: 0.45, fill: '#fde047', editable: true },
      R(500, 900, 80, 90, '#7c2d12'),
      T('Merry Christmas', 40, 1090, 1000, 92, { bold: true, color: '#ffffff', align: 'center', font: 'Georgia,serif', italic: true, name: '标题' }),
      T('圣诞快乐 · 愿你被温暖包围', 80, 1260, 920, 52, { color: '#fecaca', align: 'center' }),
      R(340, 1460, 400, 100, '#dc2626', { cornerRadius: 50 }),
      T('领取圣诞礼物', 340, 1486, 400, 44, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
  {
    id: 'newYear', title: '新年快乐', category: '节日节气', width: 1080, height: 1080,
    preview: 'linear-gradient(135deg,#7f1d1d,#dc2626)', fill: linearFill(['#7f1d1d', '#dc2626'], 45),
    build: () => [
      E(-160, -160, 520, radial(['rgba(253,224,71,0.4)', 'rgba(253,224,71,0)'])),
      E(720, 720, 520, radial(['rgba(253,224,71,0.35)', 'rgba(253,224,71,0)'])),
      T('2027', 80, 180, 920, 240, { bold: true, color: '#fde047', align: 'center', name: '年份' }),
      T('新年快乐', 80, 470, 920, 120, { bold: true, color: '#ffffff', align: 'center', font: KAI, ls: 16 }),
      T('HAPPY NEW YEAR', 80, 640, 920, 40, { color: '#fecaca', align: 'center', ls: 12 }),
      T('万事胜意 · 平安喜乐', 80, 820, 920, 44, { color: '#fde68a', align: 'center' }),
    ],
  },
  // ---------------------------------------------------------------- 企业招聘
  {
    id: 'campus', title: '校园招聘', category: '企业招聘', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#eff6ff,#ffffff)', fill: '#f8fbff',
    build: () => [
      R(0, 0, 1080, 640, linearFill(['#2563eb', '#3b82f6'], 45)),
      T('2027 届', 80, 150, 920, 56, { bold: true, color: '#bfdbfe' }),
      T('校园招聘\n正式启动', 80, 230, 920, 130, { bold: true, color: '#ffffff', lh: 1.15, name: '标题' }),
      R(80, 720, 920, 200, '#ffffff', { cornerRadius: 24, shadow: { x: 0, y: 10, blur: 30, color: 'rgba(37,99,235,0.12)' } }),
      T('技术类', 120, 760, 300, 48, { bold: true, color: '#2563eb' }),
      T('前端 / 后端 / 算法 / 测试', 120, 830, 860, 36, { color: '#475569' }),
      R(80, 960, 920, 200, '#ffffff', { cornerRadius: 24, shadow: { x: 0, y: 10, blur: 30, color: 'rgba(37,99,235,0.12)' } }),
      T('产品与设计', 120, 1000, 400, 48, { bold: true, color: '#2563eb' }),
      T('产品经理 / 交互设计 / 视觉设计', 120, 1070, 860, 36, { color: '#475569' }),
      R(80, 1200, 920, 200, '#ffffff', { cornerRadius: 24, shadow: { x: 0, y: 10, blur: 30, color: 'rgba(37,99,235,0.12)' } }),
      T('运营与市场', 120, 1240, 400, 48, { bold: true, color: '#2563eb' }),
      T('用户运营 / 内容运营 / 品牌市场', 120, 1310, 860, 36, { color: '#475569' }),
      T('网申时间：9 月 1 日 - 10 月 31 日', 80, 1530, 920, 40, { color: '#1e293b', align: 'center' }),
      R(290, 1640, 500, 110, '#2563eb', { cornerRadius: 55 }),
      T('立即投递', 290, 1668, 500, 50, { bold: true, color: '#ffffff', align: 'center' }),
    ],
  },
  // ---------------------------------------------------------------- 文艺语录
  {
    id: 'morning', title: '早安语录', category: '文艺语录', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#fde68a,#fca5a5)', fill: linearFill(['#fef3c7', '#fecaca'], 90),
    build: () => [
      E(640, 160, 280, radial(['#fff7d6', '#fbbf24'])),
      T('早安', 100, 300, 600, 160, { bold: true, color: '#7c2d12', font: KAI, name: '标题' }),
      T('GOOD MORNING', 100, 500, 800, 40, { color: '#b45309', ls: 10 }),
      R(100, 600, 120, 4, '#b45309'),
      T('生活明朗，\n万物可爱。\n人间值得，\n未来可期。', 100, 760, 880, 72, { color: '#451a03', font: SERIF, lh: 1.7 }),
      T('12 月 13 日 · 星期五', 100, 1700, 880, 36, { color: '#92400e' }),
    ],
  },
  // ---------------------------------------------------------------- 新媒体
  {
    id: 'xhsCover', title: '小红书封面', category: '新媒体', width: 1242, height: 1660,
    preview: 'linear-gradient(180deg,#fff1f2,#ffe4e6)', fill: '#fff5f6',
    build: () => [
      R(80, 80, 1082, 1500, '#ffffff', { cornerRadius: 40, shadow: { x: 0, y: 16, blur: 50, color: 'rgba(244,63,94,0.12)' } }),
      R(150, 170, 300, 80, '#f43f5e', { cornerRadius: 40 }),
      T('干货分享', 150, 186, 300, 44, { bold: true, color: '#ffffff', align: 'center' }),
      T('新手做海报\n必看的 5 个技巧', 150, 320, 950, 120, { bold: true, color: '#111111', lh: 1.25, name: '标题' }),
      T('① 留白比堆满更高级\n② 一张图只讲一件事\n③ 字体不超过两种\n④ 主色 + 辅色 + 点缀色\n⑤ 对齐、对齐、还是对齐', 150, 700, 950, 52, { color: '#444444', lh: 1.9 }),
      T('收藏起来慢慢看 ♡', 150, 1400, 950, 44, { color: '#f43f5e' }),
    ],
  },
  {
    id: 'videoCover', title: '视频封面 16:9', category: '新媒体', width: 1920, height: 1080,
    preview: 'linear-gradient(90deg,#facc15,#f97316)', fill: linearFill(['#facc15', '#f97316'], 0),
    build: () => [
      R(1150, 0, 770, 1080, '#111111'),
      T('3 分钟\n学会 AI 做 PPT', 120, 230, 1000, 120, { bold: true, color: '#111111', lh: 1.15, name: '标题' }),
      R(120, 700, 520, 100, '#111111', { cornerRadius: 50 }),
      T('保姆级教程 ▶', 120, 724, 520, 48, { bold: true, color: '#facc15', align: 'center' }),
      T('EP.01', 1150, 460, 770, 160, { bold: true, color: '#facc15', align: 'center' }),
    ],
  },
  // ---------------------------------------------------------------- 美食餐饮
  {
    id: 'coffeeMenu', title: '咖啡菜单', category: '美食餐饮', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#3b2a20,#5c4033)', fill: '#2f221a',
    build: () => {
      const items = [['美式咖啡', '18'], ['拿铁', '22'], ['燕麦拿铁', '26'], ['焦糖玛奇朵', '28'], ['摩卡', '28'], ['冷萃', '25']]
      return [
        T('COFFEE', 80, 160, 920, 150, { bold: true, color: '#d6b38a', align: 'center', ls: 20 }),
        T('今日咖啡 · MENU', 80, 340, 920, 48, { color: '#f5e6d3', align: 'center', ls: 6, name: '标题' }),
        R(240, 440, 600, 2, '#d6b38a'),
        ...items.flatMap(([n, p], i) => [
          T(n, 160, 540 + i * 150, 560, 54, { color: '#f5e6d3' }),
          T(`¥${p}`, 700, 540 + i * 150, 220, 54, { bold: true, color: '#d6b38a', align: 'right' }),
          R(160, 620 + i * 150, 760, 1, 'rgba(214,179,138,0.25)'),
        ]),
        T('第二杯半价 · 每日 14:00 - 17:00', 80, 1560, 920, 40, { color: '#d6b38a', align: 'center' }),
        T('营业时间 08:00 - 22:00', 80, 1680, 920, 34, { color: '#a08870', align: 'center' }),
      ]
    },
  },
  // ---------------------------------------------------------------- 旅行生活
  {
    id: 'travel', title: '旅行海报', category: '旅行生活', width: 1080, height: 1920,
    preview: 'linear-gradient(180deg,#38bdf8,#0ea5e9 60%,#0369a1)', fill: linearFill(['#7dd3fc', '#0ea5e9', '#0369a1'], 90),
    build: () => [
      E(660, 200, 240, '#fef3c7'),
      { tag: 'Path', path: 'M0 1300 L260 900 L460 1150 L700 760 L1080 1300 Z', fill: '#0c4a6e', opacity: 0.8, editable: true },
      { tag: 'Path', path: 'M0 1500 C300 1380 620 1580 1080 1420 L1080 1920 L0 1920 Z', fill: '#075985', editable: true },
      T('去看看\n世界吧', 90, 260, 900, 150, { bold: true, color: '#ffffff', lh: 1.15, name: '标题' }),
      T('TRAVEL · EXPLORE · DISCOVER', 90, 660, 900, 36, { color: '#e0f2fe', ls: 8 }),
      T('云南 7 日深度游', 90, 1620, 900, 64, { bold: true, color: '#ffffff' }),
      T('大理 · 丽江 · 香格里拉 · 泸沽湖', 90, 1720, 900, 38, { color: '#bae6fd' }),
    ],
  },
]

export const ALL_TEMPLATES: BuiltinTemplate[] = [...BUILTIN_TEMPLATES, ...MORE_TEMPLATES, ...PHOTO_TEMPLATES]
