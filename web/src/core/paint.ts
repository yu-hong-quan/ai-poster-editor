/** 填充 / 阴影 在 Leafer 数据与属性面板表单之间的转换 */

export type FillKind = 'none' | 'solid' | 'linear' | 'radial' | 'image'

export interface FillState {
  kind: FillKind
  color: string
  colors: string[]
  angle: number
  url: string
  mode: 'cover' | 'fit' | 'stretch' | 'repeat'
  align: string
}

export const defaultFill = (): FillState => ({
  kind: 'solid',
  color: '#333333',
  colors: ['#6a5cff', '#ff6fb1'],
  angle: 90,
  url: '',
  mode: 'cover',
  align: 'center',
})

const r2 = (n: number) => Math.round(n * 1000) / 1000

export function linearFill(colors: string[], angle = 90): any {
  const rad = (angle * Math.PI) / 180
  const cx = Math.cos(rad) / 2,
    cy = Math.sin(rad) / 2
  return {
    type: 'linear',
    from: { type: 'percent', x: r2(0.5 - cx), y: r2(0.5 - cy) },
    to: { type: 'percent', x: r2(0.5 + cx), y: r2(0.5 + cy) },
    stops: colors,
  }
}

export function imageFill(url: string, mode: FillState['mode'] = 'cover', align = 'center'): any {
  return { type: 'image', url, mode, align }
}

function stopColors(stops: any[]): string[] {
  return (stops || []).map((s) => (typeof s === 'string' ? s : String(s?.color ?? '#000')))
}

export function parseFill(fill: any): FillState {
  const s = defaultFill()
  if (Array.isArray(fill)) fill = fill[fill.length - 1]
  if (fill == null || fill === '' || fill === 'none' || fill === 'transparent') {
    s.kind = 'none'
    return s
  }
  if (typeof fill === 'string') {
    s.kind = 'solid'
    s.color = fill
    return s
  }
  switch (fill.type) {
    case 'solid':
      s.kind = 'solid'
      s.color = typeof fill.color === 'string' ? fill.color : '#333333'
      break
    case 'linear': {
      s.kind = 'linear'
      s.colors = stopColors(fill.stops)
      const f = fill.from,
        t = fill.to
      if (f && t && typeof f === 'object' && typeof t === 'object') {
        s.angle = Math.round((Math.atan2(t.y - f.y, t.x - f.x) * 180) / Math.PI + 360) % 360
      }
      break
    }
    case 'radial':
    case 'angular':
      s.kind = 'radial'
      s.colors = stopColors(fill.stops)
      break
    case 'image':
      s.kind = 'image'
      s.url = fill.url
      s.mode = fill.mode || 'cover'
      s.align = fill.align || 'center'
      break
  }
  if (s.colors.length < 2) s.colors = [...s.colors, '#ffffff', '#000000'].slice(0, 2)
  return s
}

export function buildFill(s: FillState): any {
  switch (s.kind) {
    case 'none':
      return undefined
    case 'solid':
      return s.color
    case 'linear':
      return linearFill(s.colors, s.angle)
    case 'radial':
      return { type: 'radial', stops: s.colors }
    case 'image':
      return imageFill(s.url, s.mode, s.align)
  }
}

export interface ShadowState {
  enabled: boolean
  x: number
  y: number
  blur: number
  color: string
}

export function parseShadow(shadow: any): ShadowState {
  const sh = Array.isArray(shadow) ? shadow[0] : shadow
  if (!sh || typeof sh !== 'object') return { enabled: false, x: 0, y: 6, blur: 16, color: 'rgba(0,0,0,0.3)' }
  return {
    enabled: sh.visible !== false,
    x: sh.x ?? 0,
    y: sh.y ?? 0,
    blur: sh.blur ?? 0,
    color: typeof sh.color === 'string' ? sh.color : 'rgba(0,0,0,0.3)',
  }
}

export function buildShadow(s: ShadowState) {
  return s.enabled ? { x: s.x, y: s.y, blur: s.blur, color: s.color } : undefined
}

/** 粗略亮度，用于 AI 配色时判断深浅 */
export function luminance(color: string): number {
  const m = /^#?([0-9a-f]{6})/i.exec(color.trim())
  if (!m) return 0.5
  const n = parseInt(m[1], 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}
