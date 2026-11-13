import type { IUIInputData } from 'leafer-editor'
import { linearFill } from './paint'

/**
 * 组合素材：装饰（优惠券、价格牌、分割线、边框……）与文字组合（标题组、日期块、数据卡片……）。
 * 坐标按 1080 宽画布设计，添加时整体按画布宽度等比缩放，并作为一个分组插入，方便整体移动。
 */
export interface Composite {
  key: string
  label: string
  /** 面板预览 CSS 背景 */
  css: string
  /** 预览上的文字 */
  preview?: string
  previewColor?: string
  w: number
  h: number
  build: () => IUIInputData[]
}

const SANS = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'
const SERIF = '"Songti SC","SimSun","Noto Serif SC",serif'

const T = (text: string, x: number, y: number, width: number, fontSize: number, extra: Record<string, any> = {}): IUIInputData =>
  ({ tag: 'Text', text, x, y, width, fontSize, fill: '#222222', fontFamily: SANS, textAlign: 'center', lineHeight: { type: 'percent', value: 1.25 }, ...extra }) as IUIInputData

// ------------------------------------------------------------------ 装饰

export const DECORATIONS: Composite[] = [
  {
    key: 'coupon', label: '优惠券', css: 'linear-gradient(90deg,#ff4d4f 70%,#ff7875 70%)', preview: '¥50', previewColor: '#fff', w: 640, h: 220,
    build: () => [
      { tag: 'Rect', width: 640, height: 220, cornerRadius: 22, fill: linearFill(['#ff4d4f', '#ff7a45'], 0) },
      { tag: 'Line', x: 440, y: 22, width: 176, rotation: 90, stroke: 'rgba(255,255,255,0.7)', strokeWidth: 3, dashPattern: [10, 8] },
      T('¥', 40, 64, 60, 56, { fill: '#fff', fontWeight: 'bold', textAlign: 'left' }),
      T('50', 92, 34, 240, 120, { fill: '#fff', fontWeight: 'bold', textAlign: 'left' }),
      T('满 299 元可用', 40, 160, 380, 30, { fill: 'rgba(255,255,255,0.9)', textAlign: 'left' }),
      T('立即\n领取', 448, 62, 180, 44, { fill: '#fff', fontWeight: 'bold' }),
    ],
  },
  {
    key: 'priceTag', label: '价格牌', css: '#111', preview: '¥99', previewColor: '#ffd60a', w: 420, h: 220,
    build: () => [
      { tag: 'Rect', width: 420, height: 220, cornerRadius: 26, fill: '#111111' },
      T('限时价', 0, 26, 420, 34, { fill: '#ffd60a', letterSpacing: 6 }),
      T('¥99', 0, 72, 420, 110, { fill: '#ffffff', fontWeight: 'bold' }),
    ],
  },
  {
    key: 'burstBadge', label: '爆炸贴', css: 'radial-gradient(circle,#ffd60a 55%,transparent 56%)', preview: '限时', previewColor: '#d4380d', w: 300, h: 300,
    build: () => [
      { tag: 'Star', width: 300, height: 300, corners: 18, innerRadius: 0.82, fill: '#ffd60a', stroke: '#ff7a00', strokeWidth: 4 },
      T('限时\n特惠', 0, 92, 300, 52, { fill: '#d4380d', fontWeight: 'bold' }),
    ],
  },
  {
    key: 'cornerRibbon', label: '角标丝带', css: 'linear-gradient(135deg,transparent 45%,#ff4d4f 45%,#ff4d4f 65%,transparent 65%)', preview: 'NEW', previewColor: '#ff4d4f', w: 360, h: 80,
    build: () => [
      { tag: 'Rect', width: 360, height: 80, fill: '#ff4d4f', shadow: { x: 0, y: 6, blur: 12, color: 'rgba(0,0,0,0.2)' } },
      T('NEW', 0, 16, 360, 44, { fill: '#fff', fontWeight: 'bold', letterSpacing: 8 }),
    ],
  },
  {
    key: 'gradButton', label: '渐变按钮', css: 'linear-gradient(90deg,#4f7cff,#22d3ee)', preview: '立即参与', previewColor: '#fff', w: 480, h: 120,
    build: () => [
      { tag: 'Rect', width: 480, height: 120, cornerRadius: 60, fill: linearFill(['#4f7cff', '#22d3ee'], 0), shadow: { x: 0, y: 14, blur: 30, color: 'rgba(79,124,255,0.35)' } },
      T('立即参与 →', 0, 34, 480, 48, { fill: '#fff', fontWeight: 'bold' }),
    ],
  },
  {
    key: 'outlineButton', label: '描边按钮', css: 'linear-gradient(#fff,#fff)', preview: '了解更多', previewColor: '#111', w: 420, h: 110,
    build: () => [
      { tag: 'Rect', width: 420, height: 110, cornerRadius: 55, stroke: '#111111', strokeWidth: 4 },
      T('了解更多', 0, 30, 420, 44, { fill: '#111111', fontWeight: 'bold', letterSpacing: 4 }),
    ],
  },
  {
    key: 'dotDivider', label: '圆点分割线', css: 'radial-gradient(circle,#94a3b8 30%,transparent 32%) 0 50%/14px 14px repeat-x', w: 720, h: 12,
    build: () => [{ tag: 'Line', y: 6, width: 720, stroke: '#94a3b8', strokeWidth: 10, strokeCap: 'round', dashPattern: [0, 26] }],
  },
  {
    key: 'diamondDivider', label: '菱形分割线', css: 'linear-gradient(#c9a45c,#c9a45c) 0 50%/100% 2px no-repeat', w: 720, h: 30,
    build: () => [
      { tag: 'Line', y: 15, width: 320, stroke: '#c9a45c', strokeWidth: 3 },
      { tag: 'Polygon', x: 345, y: 0, width: 30, height: 30, sides: 4, fill: '#c9a45c' },
      { tag: 'Line', x: 400, y: 15, width: 320, stroke: '#c9a45c', strokeWidth: 3 },
    ],
  },
  {
    key: 'gradDivider', label: '渐变分割线', css: 'linear-gradient(90deg,transparent,#4f7cff,transparent) 0 50%/100% 4px no-repeat', w: 720, h: 6,
    build: () => [{ tag: 'Rect', width: 720, height: 6, cornerRadius: 3, fill: linearFill(['rgba(79,124,255,0)', '#4f7cff', 'rgba(79,124,255,0)'], 0) }],
  },
  {
    key: 'roundFrame', label: '圆角边框', css: 'linear-gradient(#fff,#fff)', preview: '▢', previewColor: '#222', w: 900, h: 1300,
    build: () => [{ tag: 'Rect', width: 900, height: 1300, cornerRadius: 36, stroke: '#222222', strokeWidth: 6 }],
  },
  {
    key: 'doubleFrame', label: '双线边框', css: 'linear-gradient(#fff,#fff)', preview: '▣', previewColor: '#c9a45c', w: 900, h: 1300,
    build: () => [
      { tag: 'Rect', width: 900, height: 1300, stroke: '#c9a45c', strokeWidth: 6 },
      { tag: 'Rect', x: 24, y: 24, width: 852, height: 1252, stroke: '#c9a45c', strokeWidth: 2 },
    ],
  },
  {
    key: 'cornerFrame', label: '角花边框', css: 'linear-gradient(#fff,#fff)', preview: '⌜  ⌝', previewColor: '#222', w: 900, h: 1300,
    build: () => {
      const L = 120, s = '#222222'
      const c = (x: number, y: number, dx: number, dy: number): IUIInputData => ({ tag: 'Path', path: `M${x} ${y + dy * L} L${x} ${y} L${x + dx * L} ${y}`, stroke: s, strokeWidth: 8, strokeCap: 'square' })
      return [c(0, 0, 1, 1), c(900, 0, -1, 1), c(0, 1300, 1, -1), c(900, 1300, -1, -1)]
    },
  },
  {
    key: 'dotGrid', label: '圆点阵', css: 'radial-gradient(circle,#4f7cff 30%,transparent 32%) 0 0/16px 16px', w: 260, h: 260,
    build: () => {
      const out: IUIInputData[] = []
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) out.push({ tag: 'Ellipse', x: i * 48, y: j * 48, width: 20, height: 20, fill: '#4f7cff', opacity: 0.6 })
      return out
    },
  },
  {
    key: 'sunset', label: '日落渐变', css: 'linear-gradient(135deg,#ff7e5f,#feb47b)', w: 700, h: 460,
    build: () => [{ tag: 'Rect', width: 700, height: 460, cornerRadius: 40, fill: linearFill(['#ff7e5f', '#feb47b'], 45) }],
  },
  {
    key: 'ocean', label: '海洋渐变', css: 'linear-gradient(135deg,#2193b0,#6dd5ed)', w: 700, h: 460,
    build: () => [{ tag: 'Rect', width: 700, height: 460, cornerRadius: 40, fill: linearFill(['#2193b0', '#6dd5ed'], 45) }],
  },
  {
    key: 'aurora', label: '极光渐变', css: 'linear-gradient(135deg,#00c6ff,#7cf29c,#0072ff)', w: 700, h: 460,
    build: () => [{ tag: 'Rect', width: 700, height: 460, cornerRadius: 40, fill: linearFill(['#00c6ff', '#7cf29c', '#0072ff'], 45) }],
  },
  {
    key: 'quoteMark', label: '大引号', css: 'linear-gradient(#fff,#fff)', preview: '“', previewColor: '#cbd5e1', w: 240, h: 240,
    build: () => [T('“', 0, -40, 240, 300, { fill: '#cbd5e1', fontFamily: SERIF })],
  },
  {
    key: 'tagChips', label: '标签组', css: 'linear-gradient(#fff,#fff)', preview: '# 标签', previewColor: '#4f7cff', w: 720, h: 70,
    build: () =>
      ['新品首发', '限时折扣', '包邮'].flatMap((t, i) => {
        const x = i * 250
        return [
          { tag: 'Rect', x, width: 220, height: 70, cornerRadius: 35, fill: '#eef2ff' } as IUIInputData,
          T(t, x, 17, 220, 32, { fill: '#4f7cff', fontWeight: 'bold' }),
        ]
      }),
  },
]

// ------------------------------------------------------------------ 文字组合

export const TEXT_COMBOS: Composite[] = [
  {
    key: 'titleGroup', label: '标题组', css: 'linear-gradient(#fff,#fff)', preview: '主标题', previewColor: '#111', w: 900, h: 300,
    build: () => [
      T('ANNUAL REPORT', 0, 0, 900, 34, { fill: '#4f7cff', letterSpacing: 8, fontWeight: 'bold' }),
      T('年度总结大会', 0, 56, 900, 110, { fill: '#111111', fontWeight: 'bold' }),
      { tag: 'Rect', x: 400, y: 200, width: 100, height: 8, cornerRadius: 4, fill: '#4f7cff' },
      T('回顾 · 成长 · 展望', 0, 236, 900, 40, { fill: '#666666', letterSpacing: 4 }),
    ],
  },
  {
    key: 'dateBlock', label: '日期块', css: 'linear-gradient(#fff,#fff)', preview: '12', previewColor: '#ff4d4f', w: 300, h: 300,
    build: () => [
      { tag: 'Rect', width: 300, height: 300, cornerRadius: 28, fill: '#ffffff', stroke: '#eeeeee', strokeWidth: 2, shadow: { x: 0, y: 12, blur: 30, color: 'rgba(0,0,0,0.08)' } },
      { tag: 'Rect', width: 300, height: 70, cornerRadius: [28, 28, 0, 0], fill: '#ff4d4f' },
      T('DEC 2026', 0, 18, 300, 32, { fill: '#fff', fontWeight: 'bold', letterSpacing: 3 }),
      T('12', 0, 92, 300, 130, { fill: '#222222', fontWeight: 'bold' }),
      T('星期六', 0, 236, 300, 32, { fill: '#999999' }),
    ],
  },
  {
    key: 'statCard', label: '数据卡片', css: 'linear-gradient(135deg,#eef2ff,#fff)', preview: '98%', previewColor: '#4f7cff', w: 420, h: 260,
    build: () => [
      { tag: 'Rect', width: 420, height: 260, cornerRadius: 28, fill: '#f5f7ff' },
      T('98%', 40, 40, 340, 110, { fill: '#4f7cff', fontWeight: 'bold', textAlign: 'left' }),
      T('用户满意度', 40, 170, 340, 38, { fill: '#555555', textAlign: 'left' }),
    ],
  },
  {
    key: 'quoteBlock', label: '引用块', css: 'linear-gradient(#fff,#fff)', preview: '“语录”', previewColor: '#333', w: 860, h: 360,
    build: () => [
      T('“', 0, -40, 160, 220, { fill: '#4f7cff', fontFamily: SERIF, textAlign: 'left' }),
      T('设计不只是看起来如何、感觉如何，\n设计是它如何运作。', 60, 90, 800, 52, { fill: '#222222', fontFamily: SERIF, textAlign: 'left', lineHeight: { type: 'percent', value: 1.6 } }),
      T('—— Steve Jobs', 60, 290, 800, 34, { fill: '#888888', textAlign: 'left' }),
    ],
  },
  {
    key: 'stepItem', label: '步骤编号', css: 'linear-gradient(#fff,#fff)', preview: '01', previewColor: '#4f7cff', w: 760, h: 160,
    build: () => [
      { tag: 'Ellipse', width: 130, height: 130, fill: '#4f7cff' },
      T('01', 0, 34, 130, 56, { fill: '#fff', fontWeight: 'bold' }),
      T('注册账号', 170, 10, 590, 52, { fill: '#111111', fontWeight: 'bold', textAlign: 'left' }),
      T('填写手机号，一分钟完成注册', 170, 80, 590, 34, { fill: '#777777', textAlign: 'left' }),
    ],
  },
  {
    key: 'eventInfo', label: '活动信息', css: 'linear-gradient(#fff,#fff)', preview: '时间 地点', previewColor: '#333', w: 820, h: 260,
    // 每一行是独立的文字元素，便于单独选中、修改或删除
    build: () => [
      { tag: 'Rect', name: '竖条', width: 8, height: 230, cornerRadius: 4, fill: '#4f7cff' },
      T('时间：2026 年 12 月 20 日 14:00', 40, 0, 780, 40, { name: '时间', fill: '#333333', textAlign: 'left' }),
      T('地点：上海国际会议中心 3F', 40, 88, 780, 40, { name: '地点', fill: '#333333', textAlign: 'left' }),
      T('咨询：400-000-0000', 40, 176, 780, 40, { name: '咨询', fill: '#333333', textAlign: 'left' }),
    ],
  },
  {
    key: 'bigNumber', label: '大数字', css: 'linear-gradient(#fff,#fff)', preview: '10000+', previewColor: '#111', w: 700, h: 260,
    build: () => [
      T('10000+', 0, 0, 700, 150, { fill: '#111111', fontWeight: 'bold' }),
      T('累计服务企业客户', 0, 180, 700, 44, { fill: '#888888', letterSpacing: 4 }),
    ],
  },
  {
    key: 'enCn', label: '中英标题', css: 'linear-gradient(#fff,#fff)', preview: 'SPRING', previewColor: '#16a34a', w: 900, h: 260,
    build: () => [
      T('SPRING', 0, 0, 900, 140, { fill: 'rgba(22,163,74,0.15)', fontWeight: 'bold', letterSpacing: 20 }),
      T('春日限定', 0, 60, 900, 100, { fill: '#16a34a', fontWeight: 'bold', fontFamily: SERIF }),
      T('万物生长 · 不负春光', 0, 190, 900, 38, { fill: '#4b5563', letterSpacing: 6 }),
    ],
  },
]
