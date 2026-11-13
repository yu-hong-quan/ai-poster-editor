/**
 * 内置字体的文件清单（由 Vite 在构建时收集，只包含 woff2 和用到的字重）。
 * 本模块由 webFonts.ts 按需动态加载；字体文件本身仍在实际使用时才下载。
 */
export const FONT_CSS = import.meta.glob<string>(
  [
    '../../node_modules/@fontsource/noto-sans-sc/{400,700}.css',
    '../../node_modules/@fontsource/noto-serif-sc/{400,700}.css',
    '../../node_modules/@fontsource/{zcool-kuaile,zcool-qingke-huangyou,zcool-xiaowei,ma-shan-zheng,long-cang,zhi-mang-xing,liu-jian-mao-cao}/400.css',
  ],
  // 按字体懒加载：只有用到某款字体时才下载它的分片清单
  { query: '?raw', import: 'default' },
)

export const FONT_URLS = import.meta.glob<string>(
  [
    '../../node_modules/@fontsource/{noto-sans-sc,noto-serif-sc}/files/*-{400,700}-normal.woff2',
    '../../node_modules/@fontsource/{zcool-kuaile,zcool-qingke-huangyou,zcool-xiaowei,ma-shan-zheng,long-cang,zhi-mang-xing,liu-jian-mao-cao}/files/*-400-normal.woff2',
  ],
  { query: '?url', import: 'default', eager: true },
)
