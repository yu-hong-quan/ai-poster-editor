import { adminRequest } from './request'
import type { MenuItem, PageResult, Section } from '../types'

export type SystemKind = 'menus' | 'admins' | 'roles' | 'permissions'
export interface SystemRecord {
  id: string; status: 'active' | 'disabled'; name?: string; account?: string; nickname?: string
  code?: string; description?: string; module?: string; builtin?: number; is_superuser?: boolean
  role_ids?: string[]; permission_ids?: string[]; parent_id?: string | null; route?: Section | null
  icon?: string; permission_code?: string; sort_order?: number; created_at?: number
  children?: SystemRecord[]
}
export interface SystemCatalog {
  roles: SystemRecord[]; permissions: SystemRecord[]; menus: MenuItem[]
  routes: { route: Section; name: string; permission_code: string }[]; icons: string[]
}
/** 只管理系统配置，业务用户与后台用户使用不同接口，避免混淆账号归属。 */
export const systemApi = {
  list: (kind: SystemKind, params: URLSearchParams) => adminRequest<PageResult<SystemRecord>>(`/system/${kind}?${params}`),
  catalog: () => adminRequest<SystemCatalog>('/system/catalog'),
  save: (kind: SystemKind, id: string | null, payload: Record<string, unknown>) => adminRequest<{ id: string }>(`/system/${kind}${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) }),
  remove: (kind: SystemKind, id: string) => adminRequest(`/system/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
}
