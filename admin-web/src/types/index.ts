/** 与平台文档类型枚举一致；管理字段为待实现的后台接口契约。 */
export type DocType = 'poster' | 'ppt' | 'flowchart'
export type Section = 'overview' | 'users' | 'works' | 'templates' | 'assets' | 'ai' | 'system'
export interface AdminRecord {
  id: string
  title: string
  owner: string
  category: string
  status: string
  created_at: number
  doc_type?: DocType
  description: string
}
export interface VisitDay { day: string; pv: number; uv: number }
export interface Overview {
  users: number
  works: number
  templates: number
  assets: number
  recent: VisitDay[]
}
/** 预留服务端分页格式，尚未接入真实管理接口。 */
export interface PageResult<T> { items: T[]; total: number; page: number; page_size: number }
