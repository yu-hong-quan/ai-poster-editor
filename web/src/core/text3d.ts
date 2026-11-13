/**
 * 3D 立体字：用多层零模糊的硬阴影沿同一方向逐层叠加形成「侧面厚度」，
 * 最底下再垫一层柔和投影增加悬浮感。Leafer 按数组顺序绘制阴影（先画的在下层），
 * 所以离文字最远的层放在最前面。参数保存在 Text 的 data.text3d，便于再次编辑。
 */

export interface Text3D {
  /** 厚度（px） */
  depth: number
  /** 方向角度：0 向右，90 向下（默认 45° 右下） */
  angle: number
  /** 侧面颜色 */
  color: string
  /** 侧面由近到远逐渐变暗的程度 0~1 */
  shade: number
  /** 底部柔和投影 */
  soft: boolean
  /** 柔和投影颜色 */
  softColor?: string
}

export const DEFAULT_3D: Text3D = { depth: 10, angle: 45, color: '#c2410c', shade: 0.35, soft: true, softColor: 'rgba(0,0,0,0.35)' }

/** 解析 #rgb / #rrggbb / rgb(a) 颜色 */
function parse(c: string): [number, number, number, number] {
  const s = c.trim()
  let m = /^#([0-9a-f]{3})$/i.exec(s)
  if (m) {
    const [r, g, b] = m[1].split('').map((x) => parseInt(x + x, 16))
    return [r, g, b, 1]
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s)
  if (m) {
    const n = parseInt(m[1], 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1]
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s)
  if (m) {
    const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim())
    return [Number(r), Number(g), Number(b), Number(a)]
  }
  return [0, 0, 0, 1]
}

/** 把颜色向黑色混合 t（0~1） */
function darken(c: string, t: number) {
  const [r, g, b, a] = parse(c)
  const k = 1 - Math.max(0, Math.min(1, t))
  return `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},${a})`
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** 生成 Leafer shadow 数组 */
export function build3DShadow(t: Text3D) {
  const depth = Math.max(0, t.depth)
  if (!depth) return undefined
  const rad = (t.angle * Math.PI) / 180
  const dx = Math.cos(rad),
    dy = Math.sin(rad)
  // 每层最多 1.5px 间距，层数上限 48，保证侧面连续又不过多
  const steps = Math.min(48, Math.max(1, Math.ceil(depth / 1.5)))
  const stride = depth / steps
  const layers: { x: number; y: number; blur: number; color: string }[] = []
  for (let i = steps; i >= 1; i--) {
    layers.push({ x: r2(dx * stride * i), y: r2(dy * stride * i), blur: 0, color: darken(t.color, (t.shade * i) / steps) })
  }
  if (t.soft) {
    // 柔和投影放在最底层（数组最前）
    layers.unshift({ x: r2(dx * depth * 1.3), y: r2(dy * depth * 1.3 + depth * 0.4), blur: r2(depth * 1.2 + 6), color: t.softColor ?? 'rgba(0,0,0,0.35)' })
  }
  return layers
}

/** 生成用于预览卡片的 CSS text-shadow（与画布效果一致） */
export function css3DShadow(t: Text3D, scale = 1) {
  const list = build3DShadow({ ...t, depth: t.depth * scale }) ?? []
  // CSS text-shadow 先写的在上层，与 Leafer 相反
  return [...list].reverse().map((s) => `${s.x}px ${s.y}px ${s.blur}px ${s.color}`).join(', ')
}

/** 立体字预设 */
export interface Text3DPreset {
  key: string
  label: string
  /** 文字本身样式 */
  text: Record<string, any>
  /** 预览用 CSS 字色 / 渐变 */
  css: Record<string, string>
  t3d: Text3D
}

export const TEXT_3D_PRESETS: Text3DPreset[] = [
  {
    key: 'classic',
    label: '经典立体',
    text: { text: '立体标题', fill: '#facc15', fontWeight: 'bold' },
    css: { color: '#facc15' },
    t3d: { depth: 10, angle: 45, color: '#c2410c', shade: 0.4, soft: true },
  },
  {
    key: 'gold',
    label: '鎏金立体',
    text: { text: '鎏金大字', fontWeight: 'bold', fill: { type: 'linear', from: 'top', to: 'bottom', stops: ['#fff7cc', '#f5c542', '#b7791f'] } },
    css: { background: 'linear-gradient(#fff7cc,#f5c542,#b7791f)', '-webkit-background-clip': 'text', color: 'transparent' },
    t3d: { depth: 8, angle: 60, color: '#7c4a03', shade: 0.45, soft: true },
  },
  {
    key: 'candy',
    label: '糖果立体',
    text: { text: '甜蜜时光', fill: '#ffffff', fontWeight: 'bold', stroke: '#ec4899', strokeWidth: 3, strokeAlign: 'outside' },
    css: { color: '#ffffff', '-webkit-text-stroke': '1px #ec4899' },
    t3d: { depth: 9, angle: 50, color: '#ec4899', shade: 0.3, soft: true, softColor: 'rgba(236,72,153,0.35)' },
  },
  {
    key: 'neon',
    label: '霓虹立体',
    text: { text: 'NEON 3D', fill: '#67e8f9', fontWeight: 'bold' },
    css: { color: '#67e8f9' },
    t3d: { depth: 8, angle: 45, color: '#7c3aed', shade: 0.2, soft: true, softColor: 'rgba(103,232,249,0.6)' },
  },
  {
    key: 'outline',
    label: '黑白描边',
    text: { text: '描边立体', fill: '#ffffff', fontWeight: 'bold', stroke: '#111111', strokeWidth: 4, strokeAlign: 'outside' },
    css: { color: '#ffffff', '-webkit-text-stroke': '1px #111' },
    t3d: { depth: 10, angle: 45, color: '#111111', shade: 0, soft: false },
  },
  {
    key: 'long',
    label: '长投影',
    text: { text: 'LONG', fill: '#ffffff', fontWeight: 'bold' },
    css: { color: '#ffffff' },
    t3d: { depth: 40, angle: 45, color: '#1e3a8a', shade: 0.7, soft: false },
  },
  {
    key: 'retro',
    label: '复古红',
    text: { text: '复古风', fill: '#fef3c7', fontWeight: 'bold' },
    css: { color: '#fef3c7' },
    t3d: { depth: 12, angle: 30, color: '#b91c1c', shade: 0.25, soft: true },
  },
  {
    key: 'ice',
    label: '冰蓝立体',
    text: { text: 'COOL', fill: '#e0f2fe', fontWeight: 'bold', stroke: '#0369a1', strokeWidth: 2, strokeAlign: 'outside' },
    css: { color: '#e0f2fe', '-webkit-text-stroke': '0.6px #0369a1' },
    t3d: { depth: 10, angle: 45, color: '#0369a1', shade: 0.35, soft: true, softColor: 'rgba(3,105,161,0.3)' },
  },
  {
    key: 'mint',
    label: '薄荷立体',
    text: { text: '清新夏日', fill: '#ffffff', fontWeight: 'bold' },
    css: { color: '#ffffff' },
    t3d: { depth: 9, angle: 50, color: '#059669', shade: 0.3, soft: true, softColor: 'rgba(5,150,105,0.3)' },
  },
  {
    key: 'blackGold',
    label: '黑金立体',
    text: { text: '尊享', fontWeight: 'bold', fill: { type: 'linear', from: 'top', to: 'bottom', stops: ['#fde68a', '#d4a017', '#a16207'] } },
    css: { background: 'linear-gradient(#fde68a,#d4a017,#a16207)', '-webkit-background-clip': 'text', color: 'transparent' },
    t3d: { depth: 10, angle: 45, color: '#1f1f1f', shade: 0.2, soft: true, softColor: 'rgba(0,0,0,0.5)' },
  },
  {
    key: 'fire',
    label: '火焰立体',
    text: { text: '火热开售', fontWeight: 'bold', fill: { type: 'linear', from: 'top', to: 'bottom', stops: ['#fde047', '#f97316'] } },
    css: { background: 'linear-gradient(#fde047,#f97316)', '-webkit-background-clip': 'text', color: 'transparent' },
    t3d: { depth: 10, angle: 50, color: '#991b1b', shade: 0.35, soft: true },
  },
  {
    key: 'up',
    label: '向上浮起',
    text: { text: '浮起来', fill: '#ffffff', fontWeight: 'bold' },
    css: { color: '#ffffff' },
    t3d: { depth: 10, angle: 90, color: '#2563eb', shade: 0.45, soft: true },
  },
]
