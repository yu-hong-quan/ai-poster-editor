import { request } from './index'

export interface ProductImageOptions {
  products: string[]
  scenes: string[]
  model: string
  aspect_ratio: '1:1' | '3:4' | '4:3' | '9:16' | '16:9'
  image_size: '1K' | '2K' | '4K'
  count: number
}
export interface ProductImageItem {
  id: string
  position: number
  status: 'submitting' | 'running' | 'succeeded' | 'failed'
  progress: number
  results: string[]
  error: string
}
export interface ProductImageJob {
  id: string
  prompt: string
  options: ProductImageOptions
  created_at: number
  status: 'running' | 'succeeded' | 'partial' | 'failed'
  items: ProductImageItem[]
}
const base = '/api/product-images'
export interface AiUsage { image_used: number; image_limit: number; text_used: number; text_limit: number; resets_at: number }
/** 产品图接口沿用平台鉴权；创建的请求键在网络重试时保持不变。 */
export const productImagesApi = {
  usage: () => request<AiUsage>('/api/ai/usage'),
  polish: (text: string) => request<{ prompt: string }>(`${base}/prompt`, { method: 'POST', body: JSON.stringify({ text }) }),
  create: (body: ProductImageOptions & { prompt: string; request_key: string }) =>
    request<ProductImageJob>(`${base}/jobs`, { method: 'POST', body: JSON.stringify(body) }),
  history: (offset = 0) => request<ProductImageJob[]>(`${base}/jobs?offset=${offset}`),
  get: (id: string) => request<ProductImageJob>(`${base}/jobs/${id}`),
}
