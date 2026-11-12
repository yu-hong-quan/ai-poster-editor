import type { IUIInputData } from 'leafer-editor'
import { linearFill } from './paint'
import { uid, type PageData } from './types'

/**
 * PPT：主题 + 版式。
 * 版式生成的元素带 data.role（title / subtitle / body / muted / accent / accent2 / onAccent / card / image），
 * 切换主题时按 role 重新着色，因此用户修改过的文字内容和位置都会保留。
 */

export interface PptTheme {
  id: string
  name: string
  bg: any
  bgAlt: any // 封面 / 章节页 / 结束页背景
  title: string
  titleOnAlt: string
  text: string
  textOnAlt: string
  muted: string
  accent: string
  accent2: string
  card: string
  font: string
  titleFont: string
  preview: string // 主题卡片 CSS
}

const SANS = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'
const SERIF = '"Songti SC","SimSun","Noto Serif SC",serif'

export const PPT_THEMES: PptTheme[] = [
  {
    id: 'business', name: '商务蓝', bg: '#ffffff', bgAlt: linearFill(['#0b2a5b', '#1d4ed8'], 135),
    title: '#0b2a5b', titleOnAlt: '#ffffff', text: '#334155', textOnAlt: '#dbeafe', muted: '#94a3b8', accent: '#1d4ed8', accent2: '#60a5fa', card: '#f1f5f9',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#0b2a5b,#1d4ed8)',
  },
  {
    id: 'tech', name: '科技深色', bg: '#0f172a', bgAlt: linearFill(['#020617', '#0e7490'], 135),
    title: '#f8fafc', titleOnAlt: '#ffffff', text: '#cbd5e1', textOnAlt: '#a5f3fc', muted: '#64748b', accent: '#06b6d4', accent2: '#a78bfa', card: '#1e293b',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#020617,#0e7490)',
  },
  {
    id: 'minimal', name: '极简黑白', bg: '#ffffff', bgAlt: '#111111',
    title: '#111111', titleOnAlt: '#ffffff', text: '#3f3f46', textOnAlt: '#d4d4d8', muted: '#a1a1aa', accent: '#111111', accent2: '#a1a1aa', card: '#f4f4f5',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#111,#555)',
  },
  {
    id: 'fresh', name: '清新绿', bg: '#f7fdf9', bgAlt: linearFill(['#047857', '#34d399'], 135),
    title: '#064e3b', titleOnAlt: '#ffffff', text: '#365f50', textOnAlt: '#d1fae5', muted: '#86a99b', accent: '#059669', accent2: '#fbbf24', card: '#e7f6ee',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#047857,#34d399)',
  },
  {
    id: 'vivid', name: '活力橙', bg: '#fffaf5', bgAlt: linearFill(['#ea580c', '#f59e0b'], 135),
    title: '#7c2d12', titleOnAlt: '#ffffff', text: '#57534e', textOnAlt: '#ffedd5', muted: '#a8a29e', accent: '#ea580c', accent2: '#0ea5e9', card: '#fff1e6',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#ea580c,#f59e0b)',
  },
  {
    id: 'academic', name: '学术红', bg: '#fdfbf7', bgAlt: linearFill(['#7f1d1d', '#b91c1c'], 135),
    title: '#7f1d1d', titleOnAlt: '#ffffff', text: '#44403c', textOnAlt: '#fee2e2', muted: '#a8a29e', accent: '#991b1b', accent2: '#ca8a04', card: '#f5efe6',
    font: SERIF, titleFont: SERIF, preview: 'linear-gradient(135deg,#7f1d1d,#b91c1c)',
  },
  {
    id: 'violet', name: '梦幻紫', bg: linearFill(['#faf5ff', '#eef2ff'], 135), bgAlt: linearFill(['#6d28d9', '#db2777'], 135),
    title: '#4c1d95', titleOnAlt: '#ffffff', text: '#475569', textOnAlt: '#f3e8ff', muted: '#a5b4fc', accent: '#7c3aed', accent2: '#ec4899', card: '#ffffff',
    font: SANS, titleFont: SANS, preview: 'linear-gradient(135deg,#6d28d9,#db2777)',
  },
]

export const getTheme = (id?: string) => PPT_THEMES.find((t) => t.id === id) ?? PPT_THEMES[0]

export type SlideLayout = 'cover' | 'section' | 'content' | 'twoColumn' | 'imageText' | 'threePoints' | 'quote' | 'ending' | 'blank'

export const SLIDE_LAYOUTS: { key: SlideLayout; label: string; alt: boolean }[] = [
  { key: 'cover', label: '封面', alt: true },
  { key: 'section', label: '章节页', alt: true },
  { key: 'content', label: '标题 + 要点', alt: false },
  { key: 'twoColumn', label: '两栏对比', alt: false },
  { key: 'imageText', label: '图文', alt: false },
  { key: 'threePoints', label: '三点并列', alt: false },
  { key: 'quote', label: '引用', alt: false },
  { key: 'ending', label: '结束页', alt: true },
  { key: 'blank', label: '空白', alt: false },
]

export interface SlideContent {
  layout: SlideLayout
  title?: string
  subtitle?: string
  bullets?: string[]
  left?: { heading?: string; bullets?: string[] }
  right?: { heading?: string; bullets?: string[] }
  points?: { title: string; text: string }[]
  quote?: string
  author?: string
  notes?: string
  imagePrompt?: string
}

/** 按 role 返回颜色 / 字体 */
function roleStyle(role: string, t: PptTheme, alt: boolean): Record<string, any> {
  switch (role) {
    case 'title':
      return { fill: alt ? t.titleOnAlt : t.title, fontFamily: t.titleFont }
    case 'subtitle':
      return { fill: alt ? t.textOnAlt : t.accent, fontFamily: t.font }
    case 'body':
      return { fill: alt ? t.textOnAlt : t.text, fontFamily: t.font }
    case 'muted':
      return { fill: alt ? t.textOnAlt : t.muted, fontFamily: t.font }
    case 'onAccent':
      return { fill: '#ffffff', fontFamily: t.titleFont }
    case 'accentText':
      return { fill: t.accent, fontFamily: t.titleFont }
    case 'accent':
      return { fill: t.accent }
    case 'accent2':
      return { fill: t.accent2 }
    case 'card':
      return { fill: t.card }
    case 'image':
      return { fill: t.card, stroke: t.muted }
    default:
      return {}
  }
}

function el(role: string, data: IUIInputData, t: PptTheme, alt: boolean): IUIInputData {
  return { editable: true, ...data, ...roleStyle(role, t, alt), data: { role } } as IUIInputData
}

function text(role: string, s: string, x: number, y: number, w: number, fontSize: number, t: PptTheme, alt: boolean, extra: IUIInputData = {}) {
  return el(role, { tag: 'Text', text: s, x, y, width: w, fontSize, lineHeight: { type: 'percent', value: 1.35 }, ...extra } as IUIInputData, t, alt)
}

const bulletText = (items?: string[]) => (items ?? []).filter(Boolean).map((b) => `•  ${b}`).join('\n')

/** 生成一张幻灯片（画板 JSON） */
export function buildSlide(layout: SlideLayout, c: Partial<SlideContent>, t: PptTheme, W: number, H: number): Record<string, any> {
  const alt = SLIDE_LAYOUTS.find((l) => l.key === layout)?.alt ?? false
  const s = H / 1080 // 以 1080 高为基准缩放字号
  const px = Math.round(W * 0.07) // 左右边距
  const cw = W - px * 2
  const ch: IUIInputData[] = []
  const title = c.title ?? ''

  switch (layout) {
    case 'cover':
      ch.push(el('accent2', { tag: 'Ellipse', x: W * 0.62, y: -H * 0.25, width: H * 0.95, height: H * 0.95, opacity: 0.18 }, t, alt))
      ch.push(el('accent2', { tag: 'Rect', x: px, y: H * 0.3, width: 12 * s, height: H * 0.26, cornerRadius: 6 * s }, t, alt))
      ch.push(text('title', title || '演示文稿标题', px + 50 * s, H * 0.3, cw * 0.8, 92 * s, t, alt, { fontWeight: 'bold' }))
      ch.push(text('subtitle', c.subtitle ?? '副标题 / 一句话说明主题', px + 50 * s, H * 0.3 + 150 * s, cw * 0.75, 40 * s, t, alt))
      ch.push(text('muted', c.author ?? '汇报人 · 日期', px + 50 * s, H * 0.8, cw * 0.6, 28 * s, t, alt))
      break
    case 'section':
      ch.push(text('accentText', c.subtitle || '01', px, H * 0.26, 400 * s, 160 * s, t, alt, { fontWeight: 'bold', fill: t.accent2, opacity: 0.9 }))
      ch.push(text('title', title || '章节标题', px, H * 0.48, cw * 0.8, 80 * s, t, alt, { fontWeight: 'bold' }))
      ch.push(text('body', bulletText(c.bullets).replace(/•\s+/g, '') || '本章节的简要说明', px, H * 0.48 + 120 * s, cw * 0.7, 32 * s, t, alt))
      break
    case 'content':
      ch.push(text('title', title || '标题', px, H * 0.09, cw, 60 * s, t, alt, { fontWeight: 'bold' }))
      ch.push(el('accent', { tag: 'Rect', x: px, y: H * 0.09 + 95 * s, width: 90 * s, height: 8 * s, cornerRadius: 4 * s }, t, alt))
      ch.push(text('body', bulletText(c.bullets) || '•  要点一\n•  要点二\n•  要点三', px, H * 0.09 + 150 * s, cw * 0.9, 36 * s, t, alt, { lineHeight: { type: 'percent', value: 1.9 } }))
      break
    case 'twoColumn': {
      ch.push(text('title', title || '对比分析', px, H * 0.09, cw, 60 * s, t, alt, { fontWeight: 'bold' }))
      const gap = 60 * s,
        colW = (cw - gap) / 2,
        top = H * 0.27,
        colH = H * 0.62
      ;[c.left, c.right].forEach((col, i) => {
        const x = px + i * (colW + gap)
        ch.push(el('card', { tag: 'Rect', x, y: top, width: colW, height: colH, cornerRadius: 20 * s }, t, alt))
        ch.push(el(i ? 'accent2' : 'accent', { tag: 'Rect', x, y: top, width: colW, height: 10 * s, cornerRadius: [20 * s, 20 * s, 0, 0] }, t, alt))
        ch.push(text('title', col?.heading || (i ? '方案 B' : '方案 A'), x + 40 * s, top + 50 * s, colW - 80 * s, 40 * s, t, alt, { fontWeight: 'bold' }))
        ch.push(text('body', bulletText(col?.bullets) || '•  说明一\n•  说明二', x + 40 * s, top + 120 * s, colW - 80 * s, 30 * s, t, alt, { lineHeight: { type: 'percent', value: 1.8 } }))
      })
      break
    }
    case 'imageText': {
      ch.push(text('title', title || '图文介绍', px, H * 0.09, cw * 0.48, 56 * s, t, alt, { fontWeight: 'bold' }))
      ch.push(el('accent', { tag: 'Rect', x: px, y: H * 0.09 + 90 * s, width: 90 * s, height: 8 * s, cornerRadius: 4 * s }, t, alt))
      ch.push(text('body', bulletText(c.bullets) || '•  图片说明要点一\n•  图片说明要点二', px, H * 0.09 + 140 * s, cw * 0.45, 32 * s, t, alt, { lineHeight: { type: 'percent', value: 1.8 } }))
      ch.push(el('image', { tag: 'Rect', name: '图片占位', x: px + cw * 0.52, y: H * 0.12, width: cw * 0.48, height: H * 0.76, cornerRadius: 20 * s, strokeWidth: 2, dashPattern: [10, 8] }, t, alt))
      break
    }
    case 'threePoints': {
      ch.push(text('title', title || '三个关键点', px, H * 0.09, cw, 60 * s, t, alt, { fontWeight: 'bold' }))
      const gap = 40 * s,
        cardW = (cw - gap * 2) / 3,
        top = H * 0.3,
        cardH = H * 0.55
      const pts = c.points?.length ? c.points.slice(0, 3) : [{ title: '要点一', text: '说明' }, { title: '要点二', text: '说明' }, { title: '要点三', text: '说明' }]
      pts.forEach((p, i) => {
        const x = px + i * (cardW + gap)
        ch.push(el('card', { tag: 'Rect', x, y: top, width: cardW, height: cardH, cornerRadius: 20 * s }, t, alt))
        ch.push(el(i === 1 ? 'accent2' : 'accent', { tag: 'Ellipse', x: x + 40 * s, y: top + 40 * s, width: 80 * s, height: 80 * s }, t, alt))
        ch.push(text('onAccent', String(i + 1), x + 40 * s, top + 52 * s, 80 * s, 40 * s, t, alt, { textAlign: 'center', fontWeight: 'bold' }))
        ch.push(text('title', p.title, x + 40 * s, top + 150 * s, cardW - 80 * s, 38 * s, t, alt, { fontWeight: 'bold' }))
        ch.push(text('body', p.text, x + 40 * s, top + 215 * s, cardW - 80 * s, 28 * s, t, alt, { lineHeight: { type: 'percent', value: 1.6 } }))
      })
      break
    }
    case 'quote':
      ch.push(text('accentText', '“', px, H * 0.12, 200 * s, 240 * s, t, alt, { fontFamily: SERIF, opacity: 0.4 }))
      ch.push(text('title', c.quote || title || '在这里写一句有分量的话。', px + 60 * s, H * 0.34, cw - 120 * s, 56 * s, t, alt, { textAlign: 'center', lineHeight: { type: 'percent', value: 1.5 } }))
      ch.push(text('muted', c.author ? `—— ${c.author}` : '—— 出处', px, H * 0.72, cw, 30 * s, t, alt, { textAlign: 'center' }))
      break
    case 'ending':
      ch.push(el('accent2', { tag: 'Ellipse', x: -H * 0.3, y: H * 0.45, width: H * 0.9, height: H * 0.9, opacity: 0.15 }, t, alt))
      ch.push(text('title', title || '谢谢观看', px, H * 0.36, cw, 110 * s, t, alt, { textAlign: 'center', fontWeight: 'bold' }))
      ch.push(text('subtitle', c.subtitle ?? 'THANK YOU', px, H * 0.36 + 160 * s, cw, 36 * s, t, alt, { textAlign: 'center', letterSpacing: 10 * s }))
      break
    case 'blank':
      break
  }

  return {
    tag: 'Frame',
    width: W,
    height: H,
    fill: alt ? t.bgAlt : t.bg,
    data: { layout, alt },
    children: ch,
  }
}

/** 把主题应用到一页的 JSON（只改颜色 / 字体，不动内容和位置） */
export function applyThemeToJson(json: Record<string, any>, t: PptTheme): Record<string, any> {
  const alt = !!json.data?.alt
  const walk = (node: any) => {
    const role = node.data?.role
    if (role) {
      const st = roleStyle(role, t, alt)
      // accentText 的序号保留 accent2 颜色
      if (role === 'accentText' && json.data?.layout === 'section') st.fill = t.accent2
      Object.assign(node, st)
    }
    ;(node.children ?? []).forEach(walk)
  }
  const out = JSON.parse(JSON.stringify(json))
  out.fill = alt ? t.bgAlt : t.bg
  ;(out.children ?? []).forEach(walk)
  return out
}

/** AI 大纲 → 幻灯片页面 */
export function slidesToPages(slides: SlideContent[], t: PptTheme, W: number, H: number): PageData[] {
  return slides.map((sl, i) => ({
    id: uid(),
    name: sl.title ? sl.title.slice(0, 12) : `第 ${i + 1} 页`,
    notes: sl.notes ?? '',
    json: buildSlide(SLIDE_LAYOUTS.some((l) => l.key === sl.layout) ? sl.layout : 'content', sl, t, W, H),
  }))
}
