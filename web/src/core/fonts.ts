import type { CustomFont } from './types'

const loaded = new Map<string, Promise<void>>()

/** 用 FontFace 加载自定义字体。Canvas 只能使用已加载完成的字体，所以渲染前必须等待。 */
export function loadFont(font: CustomFont): Promise<void> {
  if (!loaded.has(font.family)) {
    const p = (async () => {
      const face = new FontFace(font.family, `url(${font.url})`)
      await face.load()
      document.fonts.add(face)
    })()
    p.catch(() => loaded.delete(font.family))
    loaded.set(font.family, p)
  }
  return loaded.get(font.family)!
}

export async function loadFonts(fonts: CustomFont[] = []): Promise<void> {
  await Promise.allSettled(fonts.map(loadFont))
}

export function fontFamilyValue(family: string) {
  return `"${family}"`
}
