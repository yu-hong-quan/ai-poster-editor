import { reactive } from 'vue'

import type { AdminProfile } from '../types'

const TOKEN_KEY = 'huijing-admin-token'

function readToken(): string {
  try { return sessionStorage.getItem(TOKEN_KEY) || '' }
  catch { return '' }
}

/** 页签存储仅保存独立管理令牌，身份、权限及菜单始终重新向服务端获取。 */
export const session = reactive({ token: readToken(), admin: null as AdminProfile | null, ready: false, restoreError: '' })
let restoring: Promise<void> | null = null

/** 登录成功后保存页签会话；不保存密码或可被篡改的权限快照。 */
export function setSession(token: string, admin: AdminProfile): void {
  try { sessionStorage.setItem(TOKEN_KEY, token) } catch { /* 存储受限时仍允许本次页面内使用。 */ }
  session.token = token
  session.admin = admin
  session.ready = true
  session.restoreError = ''
}

/** 退出、令牌失效或本人重设密码时，同时清除内存和页签中的令牌。 */
export function clearSession(): void {
  try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* 不影响内存登录态的清理。 */ }
  session.token = ''
  session.admin = null
  session.ready = true
  session.restoreError = ''
}

/** 合并并发恢复请求；保留临时网络错误下的令牌，且旧请求不能覆盖新的登录状态。 */
export function restoreSession(loadProfile: () => Promise<AdminProfile>): Promise<void> {
  if (restoring) return restoring
  const expectedToken = session.token
  if (!expectedToken) { session.ready = true; return Promise.resolve() }
  session.ready = false
  session.restoreError = ''
  restoring = (async () => {
    try {
      const admin = await Promise.resolve().then(loadProfile)
      if (session.token === expectedToken) session.admin = admin
    } catch (error) {
      // 401 已由统一请求层清理。网络异常不等于会话失效，不应强制退出。
      if (session.token === expectedToken) session.restoreError = error instanceof Error ? error.message : '无法验证登录状态，请稍后重试'
    } finally {
      if (session.token === expectedToken || !session.token) session.ready = true
      restoring = null
    }
  })()
  return restoring
}

/** 按钮可见性只是交互提示，权限最终由服务端逐次校验。 */
export function hasPermission(code: string): boolean {
  return !!session.admin && (session.admin.is_superuser || session.admin.permissions.includes(code))
}
