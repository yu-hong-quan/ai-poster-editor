import type { PosterDoc } from '@/core/types'

// ---------- 登录态 ----------

let authToken = ''
let onUnauthorized: (() => void) | null = null

/** 设置登录令牌，之后的请求自动携带 Authorization 头 */
export function setAuthToken(token: string) {
  authToken = token
}

/** 接口返回 401（未登录 / 登录过期）时的回调 */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

/** 接口错误，附带 HTTP 状态码 */
export class ApiError extends Error {
  status: number
  retryAfter = 0
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** 各业务模块共用鉴权、401 处理和接口错误格式。 */
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }
  if (authToken) headers.Authorization = `Bearer ${authToken}`
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init?.headers as Record<string, string>) } })
  if (res.status === 401 && !url.startsWith('/api/auth/login') && !url.startsWith('/api/auth/register')) onUnauthorized?.()
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const data = await res.json()
      if (data?.detail) msg = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    } catch {
      /* ignore */
    }
    const error = new ApiError(msg, res.status)
    error.retryAfter = Number(res.headers.get('Retry-After')) || 0
    throw error
  }
  return res.json() as Promise<T>
}

const post = <T>(url: string, body: unknown) => request<T>(url, { method: 'POST', body: JSON.stringify(body) })

// ---------- 账号 ----------

export type AccountType = 'phone' | 'email'

export interface UserInfo {
  id: string
  phone: string | null
  email: string | null
  nickname: string
  avatar: string | null
  created_at: number
  last_login_at: number | null
  stats: { works: number; worksByType: Partial<Record<'poster' | 'ppt' | 'flowchart', number>>; assets: number; templates: number }
}

export interface AuthResult {
  token: string
  user: UserInfo
}

export interface Captcha {
  id: string
  bg: string
  piece: string
  y: number
  width: number
  height: number
  pieceSize: number
}

export const authApi = {
  captcha: () => request<Captcha>('/api/auth/captcha'),
  verifyCaptcha: (id: string, x: number, track: number[][]) => post<{ ticket: string }>('/api/auth/captcha/verify', { id, x, track }),
  login: (type: AccountType, account: string, password: string, ticket: string) =>
    post<AuthResult>('/api/auth/login', { type, account, password, ticket }),
  register: (type: AccountType, account: string, password: string, ticket: string, nickname = '') =>
    post<AuthResult>('/api/auth/register', { type, account, password, ticket, nickname }),
  logout: () => post<{ ok: boolean }>('/api/auth/logout', {}),
  me: () => request<UserInfo>('/api/auth/me'),
  updateProfile: (fields: { nickname?: string }) => request<UserInfo>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(fields) }),
  uploadAvatar: (file: Blob, filename: string) => {
    const fd = new FormData()
    fd.append('file', file, filename)
    return request<UserInfo>('/api/auth/avatar', { method: 'POST', body: fd })
  },
}

// ---------- 海报 ----------

export interface PosterSummary {
  id: string
  title: string
  doc_type?: 'poster' | 'ppt' | 'flowchart'
  thumbnail?: string | null
  folder_id?: string | null
  created_at: number
  updated_at: number
}
export interface PosterRecord extends PosterSummary {
  data: PosterDoc
}

export const posterApi = {
  list: () => request<PosterSummary[]>('/api/posters'),
  get: (id: string) => request<PosterRecord>(`/api/posters/${id}`),
  create: (title: string, data: PosterDoc, thumbnail?: string, folderId?: string | null) =>
    post<PosterRecord>('/api/posters', { title, data, thumbnail, folder_id: folderId ?? null }),
  /** 只改元信息：标题 / 分组（folder_id 传 null 表示移到未分组） */
  patch: (id: string, fields: { title?: string; folder_id?: string | null }) =>
    request<PosterSummary>(`/api/posters/${id}`, { method: 'PATCH', body: JSON.stringify(fields) }),
  update: (id: string, title: string, data: PosterDoc, thumbnail?: string) =>
    request<PosterRecord>(`/api/posters/${id}`, { method: 'PUT', body: JSON.stringify({ title, data, thumbnail }) }),
  remove: (id: string) => request(`/api/posters/${id}`, { method: 'DELETE' }),
}

// ---------- 分享链接 ----------

export interface ShareInfo {
  token: string
  views: number
  created_at: number
}

export interface SharedPoster {
  title: string
  data: PosterDoc
  doc_type: 'poster' | 'ppt' | 'flowchart'
  thumbnail?: string | null
  updated_at: number
  author: string
  author_avatar?: string | null
  views: number
}

export const shareApi = {
  get: (posterId: string) => request<{ share: ShareInfo | null }>(`/api/posters/${posterId}/share`),
  create: (posterId: string) => post<{ share: ShareInfo }>(`/api/posters/${posterId}/share`, {}),
  remove: (posterId: string) => request(`/api/posters/${posterId}/share`, { method: 'DELETE' }),
  view: (token: string) => request<SharedPoster>(`/api/share/${encodeURIComponent(token)}`),
  copy: (token: string) => post<PosterSummary>(`/api/share/${encodeURIComponent(token)}/copy`, {}),
}

/** 分享页地址 */
export const shareUrl = (token: string) => `${location.origin}${location.pathname}#/s/${token}`

// ---------- 模板 ----------

export interface TemplateRecord {
  id: string
  title: string
  doc_type?: 'poster' | 'ppt' | 'flowchart'
  category: string
  data: PosterDoc
  thumbnail?: string | null
}

export const templateApi = {
  list: () => request<TemplateRecord[]>('/api/templates'),
  create: (title: string, category: string, data: PosterDoc, thumbnail?: string) =>
    post<TemplateRecord>('/api/templates', { title, category, data, thumbnail }),
  remove: (id: string) => request(`/api/templates/${id}`, { method: 'DELETE' }),
  patch: (id: string, fields: { title?: string; category?: string }) =>
    request<TemplateRecord>(`/api/templates/${id}`, { method: 'PATCH', body: JSON.stringify(fields) }),
  renameCategory: (oldName: string, newName: string) =>
    post<{ updated: number }>('/api/templates/rename-category', { old: oldName, new: newName }),
}

// ---------- 分组（海报 / 素材） ----------

export type FolderKind = 'poster' | 'asset'

export interface Folder {
  id: string
  kind: FolderKind
  name: string
  count: number
}

export interface FolderStats {
  folders: Folder[]
  total: number
  ungrouped: number
}

export const folderApi = {
  list: (kind: FolderKind) => request<FolderStats>(`/api/folders?kind=${kind}`),
  create: (kind: FolderKind, name: string) => post<Folder>('/api/folders', { kind, name }),
  rename: (id: string, name: string) => request(`/api/folders/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),
  remove: (id: string) => request(`/api/folders/${id}`, { method: 'DELETE' }),
}

// ---------- 上传 ----------

export async function uploadFile(
  file: Blob,
  filename = 'image.png',
  kind: '' | 'thumb' | 'font' = '',
  folderId?: string | null,
): Promise<string> {
  const fd = new FormData()
  fd.append('file', file, filename)
  fd.append('kind', kind)
  fd.append('folder_id', folderId ?? '')
  const res = await request<{ url: string }>('/api/uploads', { method: 'POST', body: fd })
  return res.url
}

export interface Asset {
  url: string
  ai: boolean
  folder_id: string | null
}

/** folder: 'all' | 'none'（未分组） | 分组 id */
export const listUploads = (folder = 'all', aiOnly = false) =>
  request<Asset[]>(`/api/uploads?folder=${encodeURIComponent(folder)}&ai=${aiOnly}`)

export const assetApi = {
  move: (urls: string[], folderId: string | null) => post<{ moved: number }>('/api/assets/move', { urls, folder_id: folderId }),
  remove: (urls: string[]) => post<{ deleted: number }>('/api/assets/delete', { urls }),
}

// ---------- 访问统计 ----------

export interface SiteStats {
  totalPv: number
  totalUv: number
  todayPv: number
  todayUv: number
  users: number
  recent: { day: string; pv: number; uv: number }[]
}

export const statsApi = {
  visit: (visitor: string) => post<{ ok: boolean }>('/api/stats/visit', { visitor }),
  get: () => request<SiteStats>('/api/stats'),
}

// ---------- AI ----------

export interface AiConfig {
  /** AI 是否对当前用户开放（未开放时显示内测提示） */
  enabled: boolean
  message: string
  configured: boolean
  chatModel: string
  imageModel: string
  imageModels: string[]
}

export interface CopyVariant {
  title: string
  subtitle: string
  body: string
  slogan: string
  cta: string
  tags: string[]
}

export interface Palette {
  name: string
  background: string
  primary: string
  secondary: string
  accent: string
  text: string
}

export interface AiLayoutElement {
  type: 'text' | 'rect' | 'ellipse' | 'line'
  role?: string
  text?: string
  x: number
  y: number
  width: number
  height?: number
  fontSize?: number
  fontWeight?: string | number
  color?: string
  align?: 'left' | 'center' | 'right'
  lineHeight?: number
  letterSpacing?: number
  fontFamily?: string
  radius?: number
  opacity?: number
  stroke?: string
  strokeWidth?: number
}

export interface AiLayout {
  background?: { type: 'solid'; color: string } | { type: 'linear'; colors: string[]; angle?: number }
  imagePrompt?: string
  imageArea?: { x: number; y: number; width: number; height: number; radius?: number; opacity?: number }
  elements: AiLayoutElement[]
}

export interface ImageTask {
  id: string
  status: 'running' | 'succeeded' | 'failed' | 'violation'
  progress?: number
  results?: string[]
  error?: string
}

export interface ImageRequest {
  prompt: string
  model?: string
  aspectRatio?: string
  imageSize?: string
  images?: string[]
}

export const aiApi = {
  config: () => request<AiConfig>('/api/ai/config'),
  copywriting: (topic: string, style = '', extra = '') =>
    post<{ variants: CopyVariant[] }>('/api/ai/copywriting', { topic, style, extra }),
  polish: (text: string, instruction: string) => post<{ options: string[] }>('/api/ai/polish', { text, instruction }),
  palette: (topic: string) => post<{ palettes: Palette[] }>('/api/ai/palette', { topic }),
  layout: (body: { topic: string; style: string; width: number; height: number; withImage: boolean; copyText?: unknown }) =>
    post<AiLayout>('/api/ai/layout', body),
  imagePrompt: (text: string) => post<{ prompt: string }>('/api/ai/image-prompt', { text }),
  ppt: (body: { topic: string; pages: number; audience?: string; style?: string }) =>
    post<{ title?: string; slides: import('@/core/ppt').SlideContent[] }>('/api/ai/ppt', body),
  flowchart: (body: { description: string; kind: 'flow' | 'industrial'; direction: 'auto' | 'TB' | 'LR' }) =>
    post<import('@/core/flow').FlowSpec & { title?: string }>('/api/ai/flowchart', body),
  submitImage: (body: ImageRequest) => post<ImageTask>('/api/ai/image', { ...body, request_key: crypto.randomUUID() }),
  imageResult: (id: string) => request<ImageTask>(`/api/ai/image/${id}`),

  /** 提交并轮询直到完成 */
  async generateImage(this: void,
    body: ImageRequest,
    onProgress?: (p: number) => void,
    signal?: { cancelled: boolean },
  ): Promise<string[]> {
    const task = await post<ImageTask>('/api/ai/image', { ...body, request_key: crypto.randomUUID() })
    const start = Date.now()
    while (true) {
      await new Promise((r) => setTimeout(r, 2500))
      if (signal?.cancelled) throw new Error('已取消')
      const r = await request<ImageTask>(`/api/ai/image/${task.id}`)
      onProgress?.(r.progress ?? 0)
      if (r.status === 'succeeded') return r.results ?? []
      if (r.status === 'failed' || r.status === 'violation') throw new Error(r.error || '生成失败')
      if (Date.now() - start > 6 * 60 * 1000) throw new Error('生成超时，请稍后重试')
    }
  },
}
