import type { PosterDoc } from '@/core/types'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const data = await res.json()
      if (data?.detail) msg = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  return res.json() as Promise<T>
}

const post = <T>(url: string, body: unknown) => request<T>(url, { method: 'POST', body: JSON.stringify(body) })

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

// ---------- AI ----------

export interface AiConfig {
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
  submitImage: (body: ImageRequest) => post<ImageTask>('/api/ai/image', body),
  imageResult: (id: string) => request<ImageTask>(`/api/ai/image/${id}`),

  /** 提交并轮询直到完成 */
  async generateImage(this: void,
    body: ImageRequest,
    onProgress?: (p: number) => void,
    signal?: { cancelled: boolean },
  ): Promise<string[]> {
    const task = await post<ImageTask>('/api/ai/image', body)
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
