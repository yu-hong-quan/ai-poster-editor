import type { IUIInputData } from 'leafer-editor'
import type { AiLayout, CopyVariant } from '@/api'
import { linearFill } from './paint'
import { DEFAULT_FONT } from './editor'

export const AI_IMAGE_SLOT = 'ai-image-slot'

const FONT_MAP: Record<string, string> = {
  sans: DEFAULT_FONT,
  serif: '"Songti SC","SimSun","Noto Serif SC",serif',
  display: '"Heiti SC","SimHei","PingFang SC",sans-serif',
}

const ROLE_NAMES: Record<string, string> = {
  title: '标题',
  subtitle: '副标题',
  body: '正文',
  tag: '标签',
  cta: '行动号召',
  deco: '装饰文字',
}

const isColor = (c: unknown): c is string => typeof c === 'string' && /^(#[0-9a-f]{3,8}|rgba?\()/i.test(c.trim())
const num = (v: unknown, d: number) => (typeof v === 'number' && isFinite(v) ? v : d)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** 把 AI 返回的版式 JSON 转成 Leafer 元素数据 */
export function buildFromAiLayout(layout: AiLayout, W: number, H: number) {
  let fill: any = '#ffffff'
  const bg = layout.background
  if (bg?.type === 'linear' && Array.isArray(bg.colors) && bg.colors.filter(isColor).length >= 2) {
    fill = linearFill(bg.colors.filter(isColor), num(bg.angle, 90))
  } else if (bg && 'color' in bg && isColor(bg.color)) {
    fill = bg.color
  }

  const children: IUIInputData[] = []

  if (layout.imagePrompt && layout.imagePrompt.trim()) {
    const a = layout.imageArea ?? { x: 0, y: 0, width: W, height: H }
    const x = clamp(num(a.x, 0), 0, W),
      y = clamp(num(a.y, 0), 0, H)
    children.push({
      tag: 'Rect',
      id: AI_IMAGE_SLOT,
      name: 'AI 配图',
      x,
      y,
      width: clamp(num(a.width, W), 20, W - x),
      height: clamp(num(a.height, H), 20, H - y),
      cornerRadius: num(a.radius, 0),
      opacity: clamp(num(a.opacity, 1), 0.05, 1),
      fill: linearFill(['rgba(255,255,255,0.35)', 'rgba(160,160,180,0.35)'], 45),
    })
  }

  for (const el of layout.elements ?? []) {
    const x = clamp(num(el.x, 0), -W, W * 2),
      y = clamp(num(el.y, 0), -H, H * 2)
    const width = Math.max(4, num(el.width, W * 0.5))
    const color = isColor(el.color) ? el.color : '#222222'
    const opacity = clamp(num(el.opacity, 1), 0, 1)
    switch (el.type) {
      case 'text': {
        if (!el.text) break
        const fontSize = clamp(num(el.fontSize, 36), 8, 800)
        children.push({
          tag: 'Text',
          name: ROLE_NAMES[el.role ?? ''] ?? undefined,
          text: String(el.text),
          x,
          y,
          width,
          fontSize,
          fontWeight: el.fontWeight === 'bold' || Number(el.fontWeight) >= 600 ? 'bold' : 'normal',
          fill: color,
          textAlign: el.align ?? 'left',
          lineHeight: { type: 'percent', value: clamp(num(el.lineHeight, 1.3), 0.8, 3) },
          letterSpacing: num(el.letterSpacing, 0),
          fontFamily: FONT_MAP[el.fontFamily ?? 'sans'] ?? DEFAULT_FONT,
          opacity,
        } as IUIInputData)
        break
      }
      case 'rect':
        children.push({
          tag: 'Rect',
          x,
          y,
          width,
          height: Math.max(1, num(el.height, 40)),
          fill: color,
          cornerRadius: num(el.radius, 0),
          opacity,
          ...(isColor(el.stroke) && num(el.strokeWidth, 0) > 0 ? { stroke: el.stroke, strokeWidth: el.strokeWidth } : {}),
        })
        break
      case 'ellipse':
        children.push({ tag: 'Ellipse', x, y, width, height: Math.max(1, num(el.height, width)), fill: color, opacity })
        break
      case 'line':
        children.push({ tag: 'Line', x, y, width, stroke: color, strokeWidth: Math.max(1, num(el.strokeWidth, 2)), opacity })
        break
    }
  }
  return { fill, children }
}

/** 把一套 AI 文案排成一组文字元素（居中堆叠） */
export function buildFromCopy(v: CopyVariant, W: number, H: number, color = '#222222'): IUIInputData[] {
  const width = Math.round(W * 0.82)
  const x = Math.round((W - width) / 2)
  let y = Math.round(H * 0.3)
  const items: IUIInputData[] = []
  const push = (text: string, fontSize: number, bold: boolean, name: string, gap: number) => {
    if (!text) return
    const lines = Math.max(1, Math.ceil((text.length * fontSize) / width))
    items.push({
      tag: 'Text',
      name,
      text,
      x,
      y,
      width,
      fontSize,
      fontWeight: bold ? 'bold' : 'normal',
      textAlign: 'center',
      fill: color,
      fontFamily: DEFAULT_FONT,
      lineHeight: { type: 'percent', value: 1.35 },
    } as IUIInputData)
    y += Math.round(lines * fontSize * 1.35 + gap)
  }
  push(v.title, Math.round(W * 0.09), true, '标题', W * 0.03)
  push(v.subtitle, Math.round(W * 0.045), false, '副标题', W * 0.05)
  push(v.body, Math.round(W * 0.034), false, '正文', W * 0.05)
  push(v.slogan, Math.round(W * 0.04), true, '口号', W * 0.04)
  push(v.cta, Math.round(W * 0.042), true, '行动号召', 0)
  return items
}
