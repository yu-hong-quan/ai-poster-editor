import { adminRequest } from './request'
import type { AdminProfile, Overview, PageResult } from '../types'

export interface ManagedUser {
  id: string; nickname: string; phone: string | null; email: string | null
  works: number; created_at: number; last_login_at: number | null
}
export interface ManagedPoster {
  id: string; user_id: string; title: string; owner: string | null; thumbnail: string | null
  doc_type: 'poster' | 'ppt' | 'flowchart'; folder_id: string | null; folder_name?: string | null
  created_at: number; updated_at: number
  data?: import('@platform/core/types').PosterDoc
}
export interface TrashPoster { id: string; user_id: string; title: string; owner: string | null; deleted_at: number }
export interface Folder { id: string; name: string }

/** 所有写入仅接收显式元信息字段，禁止传递或修改用户设计正文。 */
export const adminApi = {
  login: (account: string, password: string) => adminRequest<{ token: string; admin: AdminProfile }>('/auth/login', { method: 'POST', body: JSON.stringify({ account, password }) }),
  me: () => adminRequest<AdminProfile>('/auth/me'),
  logout: () => adminRequest('/auth/logout', { method: 'POST' }),
  overview: () => adminRequest<Overview>('/dashboard'),
  users: (query: URLSearchParams) => adminRequest<PageResult<ManagedUser>>(`/users?${query}`),
  posters: (query: URLSearchParams) => adminRequest<PageResult<ManagedPoster>>(`/posters?${query}`),
  poster: (id: string) => adminRequest<ManagedPoster>(`/posters/${encodeURIComponent(id)}`),
  folders: (id: string) => adminRequest<Folder[]>(`/folders?user_id=${encodeURIComponent(id)}`),
  create: (fields: { user_id: string; title: string; doc_type: string; folder_id: string | null }) => adminRequest<{ id: string }>('/posters', { method: 'POST', body: JSON.stringify(fields) }),
  update: (id: string, fields: { title: string; folder_id: string | null; updated_at: number }) => adminRequest(`/posters/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(fields) }),
  remove: (poster: ManagedPoster, reason: string) => adminRequest(`/posters/${encodeURIComponent(poster.id)}`, { method: 'DELETE', body: JSON.stringify({ reason, updated_at: poster.updated_at }) }),
  trash: (query: URLSearchParams) => adminRequest<PageResult<TrashPoster>>(`/trash?${query}`),
  restore: (id: string) => adminRequest(`/trash/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
}
