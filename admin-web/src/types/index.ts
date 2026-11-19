/** 设计类型与平台一致，权限和菜单由管理接口下发。 */
export type DocType = 'poster' | 'ppt' | 'flowchart'
export type Section = 'overview' | 'users' | 'works' | 'templates' | 'assets' | 'menus' | 'admins' | 'roles' | 'permissions'
export interface MenuItem {
  id: string; name: string; parent_id: string | null; route: Section | null; icon: string
  permission_code: string; sort_order: number; status: string; builtin: number
}
export interface AdminProfile {
  id: string; account: string; nickname: string; is_superuser: boolean
  permissions: string[]; menus: MenuItem[]
}
export interface VisitDay { day: string; pv: number; uv: number }
export interface Overview {
  users: number
  works: number
  templates: number
  assets: number
  recent: VisitDay[]
}
/** 服务端分页格式，查询和分页参数统一使用 page/page_size。 */
export interface PageResult<T> { items: T[]; total: number; page: number; page_size: number }
