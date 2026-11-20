import { clearSession, session } from '../stores/session'

/** 后台请求独立封装，只携带独立管理员令牌；普通平台令牌不会被读取。 */
export async function adminRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('管理接口路径无效')
  const controller = new AbortController()
  const requestToken = session.token
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const headers = new Headers(options.headers)
    if (requestToken) headers.set('Authorization', `Bearer ${requestToken}`)
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
    // 显式 Bearer 鉴权不依赖自动附带的 Cookie，避免将普通平台会话带入管理边界。
    const response = await fetch(`/api/admin${path}`, { ...options, headers, credentials: 'omit', signal: controller.signal })
    if (response.status === 401) {
      // 旧请求的 401 不能清除用户刚完成的新登录；登录失败也不代表其他会话被撤销。
      if (path !== '/auth/login' && session.token === requestToken) clearSession()
      throw new Error(path === '/auth/login' ? '管理员账号或密码错误' : '管理员会话已失效，请重新登录')
    }
    if (response.status === 403) throw new Error('当前管理员没有操作权限')
    if (!response.ok) {
      const error = await response.json().catch(() => null)
      throw new Error(typeof error?.detail === 'string' ? error.detail : `请求失败（${response.status}），请检查输入后重试`)
    }
    if (response.status === 204) return undefined as T
    return await response.json() as T
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('请求超时，请检查网络后重试')
    if (error instanceof TypeError) throw new Error('无法连接服务器，请检查网络后重试')
    throw error
  } finally {
    clearTimeout(timer)
  }
}
