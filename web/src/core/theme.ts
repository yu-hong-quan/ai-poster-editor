/** 浅色 / 深色 / 跟随系统 主题 */
export type ThemeMode = 'light' | 'dark' | 'auto'

const KEY = 'ai-poster-editor:theme'
const media = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null

export function getThemeMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'auto') return v
  } catch {
    /* 存储不可用时使用默认值 */
  }
  return 'auto'
}

export function isDark(mode: ThemeMode) {
  return mode === 'dark' || (mode === 'auto' && !!media?.matches)
}

/** 应用主题：html.dark 同时驱动本项目变量和 Element Plus 暗色变量 */
export function applyTheme(mode: ThemeMode) {
  const dark = isDark(mode)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1b1c20' : '#ffffff')
}

export function saveThemeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* ignore */
  }
  applyTheme(mode)
}

/** 跟随系统时监听系统主题变化 */
export function watchSystemTheme(get: () => ThemeMode, onChange?: () => void) {
  const fn = () => {
    if (get() === 'auto') {
      applyTheme('auto')
      onChange?.()
    }
  }
  media?.addEventListener('change', fn)
  return () => media?.removeEventListener('change', fn)
}
