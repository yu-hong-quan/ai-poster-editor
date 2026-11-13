/**
 * 内置可商用中文字体（均为 SIL Open Font License 1.1，可免费商用、可嵌入）。
 * 字体文件来自 npm 包 @fontsource/*，随站点一起部署（不依赖 Google Fonts，国内可正常访问）。
 *
 * 每款字体按 unicode-range 切成约 100 个小文件，只下载页面实际用到的字的分片：
 * 注册 FontFace 时并不下载，调用 document.fonts.load(字体, 文本) 时才按需获取。
 * Canvas 只能使用已加载的字体，因此画布在加载完成后需要重新排版（见 ensureWebFonts）。
 */
export interface WebFont {
  label: string
  family: string
  pkg: string
  weights: number[]
}

export const WEB_FONTS: WebFont[] = [
  { label: '思源黑体', family: 'Noto Sans SC', pkg: 'noto-sans-sc', weights: [400, 700] },
  { label: '思源宋体', family: 'Noto Serif SC', pkg: 'noto-serif-sc', weights: [400, 700] },
  { label: '站酷快乐体', family: 'ZCOOL KuaiLe', pkg: 'zcool-kuaile', weights: [400] },
  { label: '站酷庆科黄油体', family: 'ZCOOL QingKe HuangYou', pkg: 'zcool-qingke-huangyou', weights: [400] },
  { label: '站酷小薇体', family: 'ZCOOL XiaoWei', pkg: 'zcool-xiaowei', weights: [400] },
  { label: '马善政楷书', family: 'Ma Shan Zheng', pkg: 'ma-shan-zheng', weights: [400] },
  { label: '龙藏体', family: 'Long Cang', pkg: 'long-cang', weights: [400] },
  { label: '志莽行书', family: 'Zhi Mang Xing', pkg: 'zhi-mang-xing', weights: [400] },
  { label: '刘建毛草', family: 'Liu Jian Mao Cao', pkg: 'liu-jian-mao-cao', weights: [400] },
]

/** 字体下拉框中使用的 CSS font-family 值 */
export const webFontValue = (f: WebFont) => `"${f.family}",${f.family.includes('Serif') ? 'serif' : 'sans-serif'}`

const WEB_FAMILIES = new Set(WEB_FONTS.map((f) => f.family))

/** 从 font-family 字符串中取出第一个字体名 */
export function primaryFamily(value: string | undefined): string {
  return (value ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '')
}

export const isWebFont = (value: string | undefined) => WEB_FAMILIES.has(primaryFamily(value))

/** 与 webFontFiles.ts 中 glob 的相对路径前缀一致（相对路径可避免 Windows 盘符大小写导致的解析问题） */
const FONT_ROOT = '../../node_modules/@fontsource/'

const registered = new Map<string, Promise<void>>()

/** 注册某款字体的 @font-face（只登记，不下载字体文件）。分片清单按需加载，不影响首屏。 */
export function registerWebFont(family: string): Promise<void> {
  const f = WEB_FONTS.find((x) => x.family === family)
  if (!f) return Promise.resolve()
  if (!registered.has(family)) {
    const p = import('./webFontFiles').then(async ({ FONT_CSS, FONT_URLS }) => {
      for (const w of f.weights) {
        const load = FONT_CSS[`${FONT_ROOT}${f.pkg}/${w}.css`]
        if (!load) continue
        const css = await load()
        for (const block of css.split('@font-face').slice(1)) {
          const file = block.match(/url\(\.\/files\/([^)]+?\.woff2)\)/)?.[1]
          const range = block.match(/unicode-range:\s*([^;]+);/)?.[1]
          const url = file && FONT_URLS[`${FONT_ROOT}${f.pkg}/files/${file}`]
          if (!url) continue
          const face = new FontFace(f.family, `url(${url}) format('woff2')`, { weight: String(w), display: 'swap', ...(range ? { unicodeRange: range } : {}) })
          document.fonts.add(face)
        }
      }
    })
    p.catch(() => registered.delete(family))
    registered.set(family, p)
  }
  return registered.get(family)!
}

/**
 * 确保指定文字所需的字体分片已下载。返回是否有新字体加载完成（需要重新排版）。
 * items：[{ family, weight, text }]
 */
export async function loadWebFontText(items: { family: string; weight: number; text: string }[]): Promise<boolean> {
  const todo = items.filter((i) => WEB_FAMILIES.has(i.family) && i.text)
  if (!todo.length) return false
  await Promise.all([...new Set(todo.map((i) => i.family))].map(registerWebFont))
  let changed = false
  await Promise.all(
    todo.map(async ({ family, weight, text }) => {
      const font = `${weight >= 600 ? 700 : 400} 32px "${family}"`
      if (document.fonts.check(font, text)) return
      const faces = await document.fonts.load(font, text).catch(() => [])
      if (faces.length) changed = true
    }),
  )
  return changed
}
