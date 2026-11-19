import { computed, ref, watch } from 'vue'

export type ThemeMode = 'light' | 'dark' | 'system'
const STORAGE_KEY = 'huijing-admin-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
function readTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch { return 'system' }
}
/** 偏好独立于平台端，跟随系统时持续响应系统配色变化。 */
export const themeMode = ref<ThemeMode>(readTheme())
const systemDark = ref(media.matches)
export const darkMode = computed(() => themeMode.value === 'dark' || (themeMode.value === 'system' && systemDark.value))
function applyTheme() {
  document.documentElement.classList.toggle('dark', darkMode.value)
  document.documentElement.style.colorScheme = darkMode.value ? 'dark' : 'light'
  try { localStorage.setItem(STORAGE_KEY, themeMode.value) } catch { /* 存储受限时本次会话仍可切换主题。 */ }
}
media.addEventListener('change', event => { systemDark.value = event.matches })
watch([themeMode, darkMode], applyTheme, { immediate: true })
