import { statsApi } from '@/api'

const KEY = 'huijing-visitor'

/** 匿名访客 ID：保存在浏览器本地，用于统计独立访客数（不含任何个人信息） */
export function visitorId() {
  try {
    let id = localStorage.getItem(KEY)
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9]/g, '')
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return 'anon' + Math.random().toString(36).slice(2, 12)
  }
}

let reported = false

/** 每次打开页面上报一次访问（服务端对同一访客 30 分钟内的刷新去重） */
export function reportVisit() {
  if (reported) return
  reported = true
  statsApi.visit(visitorId()).catch(() => {})
}

/** 数字格式化：12345 -> 1.2 万 */
export function formatCount(n: number) {
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)} 亿`
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)} 万`
  return n.toLocaleString('zh-CN')
}
