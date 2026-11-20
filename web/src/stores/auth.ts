import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { authApi, setAuthToken, setUnauthorizedHandler, type AccountType, type AuthResult, type UserInfo } from '@/api'

const TOKEN_KEY = 'huijing-token'
/** 本次会话用户主动选择了「先逛逛」（游客浏览）；关闭标签页后失效 */
const GUEST_KEY = 'huijing-guest'

function readGuest() {
  try {
    return sessionStorage.getItem(GUEST_KEY) === '1'
  } catch {
    return false
  }
}

function writeGuest(on: boolean) {
  try {
    if (on) sessionStorage.setItem(GUEST_KEY, '1')
    else sessionStorage.removeItem(GUEST_KEY)
  } catch {
    /* ignore */
  }
}

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

function writeToken(t: string) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 隐私模式等存储不可用时，本次会话内仍然有效 */
  }
}

/** 页面路由：设计页 / 登录 / 注册 / 分享预览（基于 hash，无需引入路由库） */
export type Route = 'home' | 'login' | 'register' | 'share' | 'presenter' | 'product-images'

function parseRoute(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  if (h.startsWith('s/')) return 'share'
  if (h === 'presenter') return 'presenter'
  if (h === 'product-images') return 'product-images'
  return h === 'login' || h === 'register' ? h : 'home'
}

/** 分享页的 token（#/s/<token>） */
function parseShareToken() {
  const m = location.hash.match(/^#\/?s\/([A-Za-z0-9_-]+)/)
  return m ? m[1] : ''
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(readToken())
  const user = ref<UserInfo | null>(null)
  /** 启动时的登录态检查是否完成 */
  const ready = ref(false)
  const loggedIn = computed(() => !!token.value && !!user.value)

  const route = ref<Route>(parseRoute())
  const shareToken = ref(parseShareToken())
  window.addEventListener('hashchange', () => {
    route.value = parseRoute()
    shareToken.value = parseShareToken()
    // 手动改地址回到设计页：未登录且未选择游客浏览时仍跳回登录页
    if (ready.value) redirectIfGuest()
  })
  /** 登录成功后要返回的地址（例如从分享页去登录） */
  const returnTo = ref('')
  function go(r: Exclude<Route, 'share' | 'presenter'>) {
    location.hash = r === 'home' ? '' : `/${r}`
    route.value = r
  }
  /** 登录 / 注册成功后：有返回地址就回去，否则进入设计页 */
  /** 游客浏览：用户在登录页点了「先逛逛」 */
  const guestBrowsing = ref(readGuest())
  function browseAsGuest() {
    guestBrowsing.value = true
    writeGuest(true)
    go('home')
  }
  /** 未登录且没有选择「先逛逛」时，访问设计页重定向到登录页 */
  function redirectIfGuest() {
    if (!loggedIn.value && route.value === 'product-images') {
      returnTo.value = '/product-images'
      go('login')
    } else if (!loggedIn.value && !guestBrowsing.value && route.value === 'home') go('login')
  }

  function afterAuth() {
    const back = returnTo.value
    returnTo.value = ''
    if (back) location.hash = back
    else go('home')
  }

  /** 「登录后才能操作」提示框 */
  const promptVisible = ref(false)
  const promptReason = ref('')
  function promptLogin(reason = '') {
    if (route.value === 'product-images') {
      returnTo.value = '/product-images'
      return go('login')
    }
    if (route.value !== 'home') return
    // 没选择游客浏览（例如登录过期）：直接去登录页
    if (!guestBrowsing.value) return go('login')
    promptReason.value = reason
    promptVisible.value = true
  }

  setAuthToken(token.value)
  let checking = false
  setUnauthorizedHandler(() => {
    const had = !!token.value
    clear()
    // 启动时令牌过期：静默转为游客；游客访问受保护接口：静默失败（界面本身已拦截操作）
    if (checking || !had) return
    ElMessage.warning('登录已过期，请重新登录')
    promptLogin()
  })

  function clear() {
    token.value = ''
    user.value = null
    setAuthToken('')
    writeToken('')
  }

  async function init() {
    // 没有令牌：立即跳转，避免先闪一下设计页
    if (!token.value) redirectIfGuest()
    if (token.value) {
      checking = true
      try {
        user.value = await authApi.me()
      } catch {
        /* 401 已在回调中清除；网络错误时保持令牌，稍后可重试 */
      } finally {
        checking = false
      }
    }
    ready.value = true
    redirectIfGuest()
  }

  function apply(res: AuthResult) {
    token.value = res.token
    user.value = res.user
    setAuthToken(res.token)
    writeToken(res.token)
  }

  async function login(type: AccountType, account: string, password: string, ticket: string) {
    apply(await authApi.login(type, account, password, ticket))
  }

  async function register(type: AccountType, account: string, password: string, ticket: string) {
    apply(await authApi.register(type, account, password, ticket))
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch {
      /* 忽略网络错误，本地照样退出 */
    }
    clear()
    // 退出登录后直接去登录页（如需游客浏览，可在登录页点「先逛逛」）
    guestBrowsing.value = false
    writeGuest(false)
    go('login')
  }

  async function refresh() {
    if (token.value) user.value = await authApi.me()
  }

  async function updateNickname(nickname: string) {
    user.value = await authApi.updateProfile({ nickname })
  }

  async function uploadAvatar(file: File) {
    user.value = await authApi.uploadAvatar(file, file.name || 'avatar.png')
  }

  return {
    token,
    user,
    ready,
    loggedIn,
    route,
    shareToken,
    returnTo,
    go,
    afterAuth,
    guestBrowsing,
    browseAsGuest,
    promptVisible,
    promptReason,
    promptLogin,
    init,
    login,
    register,
    logout,
    refresh,
    updateNickname,
    uploadAvatar,
  }
})

/** 手机号 / 邮箱脱敏展示 */
export function maskAccount(u: Pick<UserInfo, 'phone' | 'email'> | null) {
  if (!u) return ''
  if (u.phone) return u.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')
  if (u.email) {
    const [name, domain] = u.email.split('@')
    return `${name.slice(0, 2)}${'*'.repeat(Math.max(2, Math.min(6, name.length - 2)))}@${domain}`
  }
  return ''
}
