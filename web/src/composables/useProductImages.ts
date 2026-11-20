import { computed, onActivated, onDeactivated, onBeforeUnmount, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ApiError, aiApi, type AiConfig } from '@/api'
import { productImagesApi, type AiUsage, type ProductImageJob, type ProductImageOptions } from '@/api/productImages'

/** 工作台任务状态：只轮询已创建任务；网络恢复绝不隐式重复提交生图。 */
export function useProductImages() {
  const form = reactive<ProductImageOptions>({ products: [], scenes: [], model: '', aspect_ratio: '1:1', image_size: '1K', count: 1 })
  const prompt = ref('')
  const config = ref<AiConfig>()
  const configError = ref('')
  const usage = ref<AiUsage>()
  const jobs = ref<ProductImageJob[]>([])
  const selected = ref<ProductImageJob>()
  const loading = ref(false)
  const submitting = ref(false)
  const optimizing = ref(false)
  const error = ref('')
  const historyError = ref('')
  const hasMore = ref(false)
  const ready = computed(() => !!config.value?.configured && !!config.value?.enabled)
  const active = computed(() => jobs.value.find(j => j.status === 'running'))
  const pending = ref<(ProductImageOptions & { prompt: string; request_key: string })>()
  let disposed = false
  let activeView = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let polling = false
  let selectionVersion = 0
  let pollDelay = 4000

  async function loadUsage() {
    try { const value = await productImagesApi.usage(); if (!disposed) usage.value = value }
    catch { /* 用量展示不可用时仍由服务端执行额度校验，不影响查询已有任务。 */ }
  }

  function merge(job: ProductImageJob) {
    const i = jobs.value.findIndex(j => j.id === job.id)
    if (i < 0) jobs.value.unshift(job)
    else jobs.value[i] = job
    if (selected.value?.id === job.id) selected.value = job
  }

  async function select(job: ProductImageJob) {
    const version = ++selectionVersion
    selected.value = job
    error.value = ''
    try {
      const current = await productImagesApi.get(job.id)
      if (!disposed && version === selectionVersion) merge(current)
    } catch (e) { if (!disposed && version === selectionVersion) error.value = (e as Error).message }
  }

  async function loadConfig() {
    configError.value = ''
    try {
      const data = await aiApi.config()
      if (disposed) return
      config.value = data
      if (!form.model || !data.imageModels.includes(form.model)) form.model = data.imageModel
    } catch (e) { configError.value = (e as Error).message }
  }

  async function history(more = false) {
    if (loading.value) return
    loading.value = true
    historyError.value = ''
    try {
      const rows = await productImagesApi.history(more ? jobs.value.length : 0)
      if (disposed) return
      if (more) {
        for (const row of rows) if (!jobs.value.some(j => j.id === row.id)) jobs.value.push(row)
      } else {
        jobs.value = rows
        const refreshed = rows.find(j => j.id === selected.value?.id)
        if (refreshed) selected.value = refreshed
      }
      hasMore.value = rows.length === 20
      if (!more && !selected.value && rows[0]) await select(rows.find(j => j.status === 'running') || rows[0])
    } catch (e) { if (!disposed) historyError.value = (e as Error).message }
    finally { loading.value = false }
  }

  async function poll() {
    if (disposed || !activeView || polling) return
    clearTimeout(timer)
    polling = true
    try {
      for (const job of jobs.value.filter(j => j.status === 'running')) {
        const result = await productImagesApi.get(job.id)
        if (disposed) return
        merge(result)
      }
      error.value = ''
      pollDelay = 4000
    } catch (e) {
      if (!disposed) error.value = (e as Error).message
      // 限流遵守服务端 Retry-After，网络失败退避，避免轮询本身变成刷接口。
      pollDelay = e instanceof ApiError && e.retryAfter ? Math.min(300000, Math.max(4000, e.retryAfter * 1000)) : Math.min(60000, pollDelay * 2)
    }
    finally {
      polling = false
      if (!disposed && activeView) timer = setTimeout(poll, pollDelay)
    }
  }

  async function optimize() {
    if (!prompt.value.trim()) return ElMessage.warning('请填写创作要求')
    optimizing.value = true
    const original = prompt.value
    try {
      const result = await productImagesApi.polish(original)
      if (!disposed && prompt.value === original) prompt.value = result.prompt
    } catch (e) { ElMessage.error((e as Error).message) }
    finally { optimizing.value = false; void loadUsage() }
  }

  async function create() {
    if (submitting.value) return
    if (!pending.value) {
      if (!form.products.length) return ElMessage.warning('请至少上传一张产品图')
      if (!prompt.value.trim()) return ElMessage.warning('请填写创作要求')
      pending.value = { ...JSON.parse(JSON.stringify(form)), prompt: prompt.value.trim(), request_key: crypto.randomUUID() }
    }
    submitting.value = true
    error.value = ''
    try {
      const job = await productImagesApi.create(pending.value!)
      if (disposed) return
      merge(job)
      selected.value = job
      ++selectionVersion
      pending.value = undefined
    } catch (e) {
      // 4xx 已明确拒绝创建；网络/5xx 保留同一请求键，下一次点击仅确认原提交。
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) pending.value = undefined
      error.value = (e as Error).message
      if (e instanceof ApiError && e.status === 409) await history()
    } finally { submitting.value = false; void loadUsage() }
  }

  function reuse(job: ProductImageJob) {
    Object.assign(form, JSON.parse(JSON.stringify(job.options)))
    prompt.value = job.prompt
  }
  async function init() { await Promise.all([loadConfig(), history(), loadUsage()]); if (!disposed) void poll() }
  void init()
  // 工具切换保留表单，但离开产品图时停止轮询；回到工作区再恢复，避免后台刷请求。
  onActivated(() => { activeView = true; clearTimeout(timer); void poll(); void loadUsage() })
  onDeactivated(() => { activeView = false; clearTimeout(timer) })
  onBeforeUnmount(() => { disposed = true; clearTimeout(timer) })
  return { form, prompt, config, configError, usage, jobs, selected, loading, submitting, optimizing, error, historyError, hasMore, ready, active, pending, loadConfig, history, select, optimize, create, reuse }
}
