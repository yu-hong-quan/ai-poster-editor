import { reactive } from 'vue'

import type { AdminProfile } from '../types'

/** 管理令牌只在内存保存，只有服务端验证通过的管理员才能进入后台。 */
export const session = reactive({ token: '', admin: null as AdminProfile | null })

/** 按钮可见性只是交互提示，权限最终由服务端逐次校验。 */
export function hasPermission(code: string): boolean {
  return !!session.admin && (session.admin.is_superuser || session.admin.permissions.includes(code))
}
