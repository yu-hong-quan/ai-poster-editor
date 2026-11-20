import { defineStore } from 'pinia'

import { computed, ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { PosterEditor, blankPage } from '@/core/editor'
import { History, type HistoryEntry } from '@/core/history'
import { loadFonts } from '@/core/fonts'
import { uid, type CustomFont, type DocType, type LayerNode, type PageData, type PosterDoc, type SelectionInfo } from '@/core/types'
import { DOC_TYPES } from '@/core/docTypes'
import { getThemeMode, isDark, saveThemeMode, watchSystemTheme, type ThemeMode } from '@/core/theme'
import { applyThemeToJson, buildSlide, getTheme, slidesToPages, type SlideContent, type SlideLayout } from '@/core/ppt'
import { aiApi, posterApi, templateApi, uploadFile, type AiConfig } from '@/api'

/** AI 未开放时的统一提示 */
export const AI_BETA_MESSAGE = 'AI 功能还在内测中，敬请期待！'

const DRAFT_KEY = 'ai-poster-editor:draft'

/** Leafer 实例不放进响应式系统 */
let core: PosterEditor | null = null
export const getEditor = () => {
  if (!core) throw new Error('editor not ready')
  return core
}

export const useEditorStore = defineStore('editor', () => {
  const ready = ref(false)
  /** 文档类型：海报 / PPT / 流程图 */
  const docType = ref<DocType>('poster')
  const docDef = computed(() => DOC_TYPES[docType.value])
  /** PPT 主题 */
  const pptTheme = ref('business')
  /** 页面缩略图（页 id → dataURL） */
  const thumbs = ref<Record<string, string>>({})
  /** 当前页备注（PPT） */
  const notes = ref('')
  /** 放映模式 */
  const presenting = ref(false)
  // ---------------------------------------------------------------- 响应式布局（平板）

  /** 视口宽度；< 1200 为紧凑布局（面板改为抽屉），< 1100 为窄屏（顶栏只显示图标） */
  const viewportW = ref(window.innerWidth)
  const compact = computed(() => viewportW.value < 1200)
  const narrow = computed(() => viewportW.value < 1100)
  /** 触摸为主的设备 */
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  /** 紧凑布局下右侧属性抽屉是否打开 */
  const rightOpen = ref(false)
  const onResize = () => {
    const wasCompact = compact.value
    viewportW.value = window.innerWidth
    // 从紧凑切回宽屏时抽屉状态复位
    if (wasCompact && !compact.value) rightOpen.value = false
    // 画布容器尺寸变化后的重新适应由编辑器监听 Leafer 的 resize 事件同步完成
  }
  window.addEventListener('resize', onResize)
  window.addEventListener('orientationchange', onResize)

  /** 主题：浅色 / 深色 / 跟随系统 */
  const themeMode = ref<ThemeMode>(getThemeMode())
  const darkMode = ref(isDark(themeMode.value))
  function setThemeMode(mode: ThemeMode) {
    themeMode.value = mode
    saveThemeMode(mode)
    darkMode.value = isDark(mode)
  }
  watchSystemTheme(
    () => themeMode.value,
    () => (darkMode.value = isDark(themeMode.value)),
  )
  /** 画布区全屏 */
  const canvasFullscreen = ref(false)
  const connectMode = ref(false)
  const connectFrom = ref(false)
  const title = ref('未命名海报')
  const posterId = ref<string | null>(null)
  /** 当前海报所在分组（新海报保存时使用） */
  const posterFolderId = ref<string | null>(null)
  /** 是否显示「保存海报」对话框（新海报首次保存） */
  const savePrompt = ref(false)

  // 多页：大 JSON 不进响应式，只保留页面元信息
  let pageData: PageData[] = []
  const pages = ref<{ id: string; name: string }[]>([])
  const currentPage = ref(0)

  const selection = shallowRef<SelectionInfo | null>(null)
  const layers = shallowRef<LayerNode[]>([])
  const canvas = ref({ width: 1080, height: 1920, fill: '#ffffff' as any })
  const zoom = ref(1)
  const handMode = ref(false)
  const flowPlaying = ref(false)
  const canUndo = ref(false)
  const canRedo = ref(false)
  /** 操作记录 */
  const historyEntries = shallowRef<HistoryEntry[]>([])
  const historyPos = ref(0)
  const dirty = ref(false)
  const saving = ref(false)
  const fonts = ref<CustomFont[]>([])
  const aiConfig = ref<AiConfig | null>(null)
  /** AI 是否可用；配置未加载完时视为不可用 */
  const aiEnabled = computed(() => !!aiConfig.value?.enabled)
  const leftTab = ref('templates')
  /** 是否显示「选择设计类型」开始页（首次进入 / 退出登录、换账号后） */
  const showStart = ref(false)
  /** 模板列表变化时自增，通知模板面板刷新 */
  const templatesVersion = ref(0)

  // ---------------------------------------------------------------- refresh

  function refreshSelection() {
    if (!core) return
    selection.value = core.getSelectionInfo()
  }
  function refreshLayers() {
    if (!core) return
    layers.value = core.getLayers()
  }
  function refreshCanvas() {
    if (!core) return
    canvas.value = { width: core.frame.width ?? 0, height: core.frame.height ?? 0, fill: core.frame.fill }
  }

  let draftTimer: number | undefined
  function scheduleDraft() {
    clearTimeout(draftTimer)
    draftTimer = window.setTimeout(saveDraft, 1500)
  }

  // ---------------------------------------------------------------- init

  async function init(view: HTMLElement) {
    core = new PosterEditor(view)
    if (import.meta.env.DEV) (window as any).__posterEditor = core // 便于调试
    core.on('select', refreshSelection)
    core.on('change', () => {
      dirty.value = true
      refreshSelection()
      refreshLayers()
      refreshCanvas()
      scheduleDraft()
      scheduleThumb()
    })
    core.on('history', () => {
      canUndo.value = core!.history.canUndo
      canRedo.value = core!.history.canRedo
      historyEntries.value = core!.history.entries
      historyPos.value = core!.history.position
    })
    core.notice = (msg) => ElMessage.warning(msg)
    core.on('view', () => {
      zoom.value = core!.zoom
      handMode.value = core!.handMode
      flowPlaying.value = core!.flow.playing
      connectMode.value = core!.connectMode
      connectFrom.value = !!core!.connectFrom
    })

    const draft = readDraft()
    if (draft && !draft.start) {
      await loadDoc(draft.doc, { title: draft.title, posterId: draft.posterId })
      dirty.value = draft.dirty ?? false
    } else {
      // 没有草稿：先放一个空白画布，并显示开始页让用户选择设计类型
      await newDoc('poster', 1080, 1920)
      showStart.value = true
    }
    ready.value = true
    loadAiConfig()
  }

  /** 读取 AI 配置（是否开放与当前账号有关，登录 / 退出后需重新读取） */
  function loadAiConfig() {
    return aiApi
      .config()
      .then((c) => (aiConfig.value = c))
      .catch(() => (aiConfig.value = { enabled: false, message: AI_BETA_MESSAGE, configured: false, chatModel: '', imageModel: '', imageModels: [] }))
  }

  // ---------------------------------------------------------------- 画布全屏

  const FULLSCREEN_SELECTOR = '.canvas-stage'
  function onFullscreenChange() {
    const el = document.fullscreenElement
    const on = !!el && el.matches(FULLSCREEN_SELECTOR)
    if (on === canvasFullscreen.value) return
    canvasFullscreen.value = on
    // 尺寸变化后的重新适应由编辑器在 Leafer resize 事件中同步完成（不再延时，避免画面跳动）
  }
  document.addEventListener('fullscreenchange', onFullscreenChange)

  async function toggleCanvasFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.querySelector<HTMLElement>(FULLSCREEN_SELECTOR)?.requestFullscreen()
    } catch (e: any) {
      ElMessage.warning('浏览器不允许全屏：' + (e?.message ?? e))
    }
  }

  function destroy() {
    document.removeEventListener('fullscreenchange', onFullscreenChange)
    core?.destroy()
    core = null
  }

  // ---------------------------------------------------------------- document

  function syncCurrentPage() {
    if (core && pageData[currentPage.value]) pageData[currentPage.value].json = core.getPageJson()
  }

  function getDoc(): PosterDoc {
    syncCurrentPage()
    return {
      version: 1,
      type: docType.value,
      theme: docType.value === 'ppt' ? pptTheme.value : undefined,
      pages: pageData.map((p) => ({ ...p })),
      fonts: [...fonts.value],
      master: master.value.length ? JSON.parse(JSON.stringify(master.value)) : undefined,
    }
  }

  async function loadDoc(doc: PosterDoc, meta: { title?: string; posterId?: string | null } = {}) {
    if (!doc?.pages?.length) throw new Error('海报数据为空')
    showStart.value = false
    pageData = doc.pages.map((p) => ({ ...p, id: p.id || uid() }))
    resetHistories()
    pages.value = pageData.map((p) => ({ id: p.id, name: p.name }))
    docType.value = doc.type ?? 'poster'
    pptTheme.value = doc.theme ?? 'business'
    thumbs.value = {}
    getEditor().setConnectMode(false)
    fonts.value = doc.fonts ?? []
    master.value = doc.master ?? []
    title.value = meta.title ?? title.value
    posterId.value = meta.posterId ?? null
    if (!posterId.value) posterFolderId.value = null
    await loadFonts(fonts.value)
    currentPage.value = 0
    showPage(0)
    afterPageLoad()
    dirty.value = false
    if (pageData.length > 1) setTimeout(() => refreshAllThumbs(), 300)
  }

  async function newDoc(type: DocType, width: number, height: number) {
    const def = DOC_TYPES[type]
    const first: PageData =
      type === 'ppt'
        ? { id: uid(), name: '封面', notes: '', json: buildSlide('cover', {}, getTheme(pptTheme.value), width, height) }
        : { id: uid(), name: '第 1 页', json: blankPage(width, height) }
    await loadDoc({ version: 1, type, theme: pptTheme.value, pages: [first] }, { title: def.defaultTitle, posterId: null })
    leftTab.value = def.tabs[type === 'poster' ? 1 : 1].key
  }

  /** 开始页：按所选类型（及尺寸，默认第一个预设）新建设计 */
  async function startWith(type: DocType, size?: { width: number; height: number }) {
    const p = size ?? DOC_TYPES[type].presets[0]
    await newDoc(type, p.width, p.height)
    saveDraft()
  }

  /** 回到开始页（换成空白画布并重新选择类型） */
  async function backToStart() {
    await newDoc('poster', 1080, 1920)
    showStart.value = true
    saveDraft()
  }

  function afterPageLoad() {
    refreshSelection()
    refreshLayers()
    refreshCanvas()
    notes.value = pageData[currentPage.value]?.notes ?? ''
    scheduleThumb(50)
  }

  // ---------------------------------------------------------------- 缩略图

  let thumbTimer: number | undefined
  function scheduleThumb(delay = 800) {
    clearTimeout(thumbTimer)
    thumbTimer = window.setTimeout(() => {
      thumbTimer = undefined
      updateThumb()
    }, delay)
  }
  /** 截取当前画布作为当前页缩略图；导出是异步的，期间若已切换页面则丢弃结果（否则会把新页 / 空白画面写给旧页） */
  async function updateThumb() {
    const page = pageData[currentPage.value]
    if (!core || !page) return
    const shownBefore = shownPageId
    try {
      const url = await core.exportThumb(160)
      if (shownPageId !== shownBefore || pageData[currentPage.value]?.id !== page.id) return
      thumbs.value = { ...thumbs.value, [page.id]: url }
    } catch {
      /* 图片未加载完等情况忽略 */
    }
  }

  // ---------------------------------------------------------------- 备注（PPT）

  function setNotes(text: string) {
    notes.value = text
    const page = pageData[currentPage.value]
    if (page) page.notes = text
    dirty.value = true
    scheduleDraft()
  }

  // ---------------------------------------------------------------- PPT

  /** 新增一页指定版式的幻灯片（插在当前页之后） */
  function addSlide(layout: SlideLayout, content: Partial<SlideContent> = {}) {
    syncCurrentPage()
    const { width, height } = getEditor().size
    const page: PageData = {
      id: uid(),
      name: content.title?.slice(0, 12) || `第 ${pageData.length + 1} 页`,
      notes: content.notes ?? '',
      json: buildSlide(layout, content, getTheme(pptTheme.value), width, height),
    }
    insertPage(page)
  }

  function insertPage(page: PageData) {
    pageData.splice(currentPage.value + 1, 0, page)
    pages.value = pageData.map((p) => ({ id: p.id, name: p.name }))
    currentPage.value = currentPage.value + 1
    showPage(currentPage.value)
    afterPageLoad()
    dirty.value = true
    scheduleDraft()
    if (master.value.length) applyMaster()
  }

  /** 应用主题到全部幻灯片（只改颜色字体，保留内容） */
  function applyPptTheme(id: string) {
    syncCurrentPage()
    pptTheme.value = id
    const t = getTheme(id)
    pageData = pageData.map((p) => ({ ...p, json: applyThemeToJson(p.json, t) }))
    getEditor().loadPage(pageData[currentPage.value].json, false)
    getEditor().commit()
    thumbs.value = {}
    afterPageLoad()
    dirty.value = true
    scheduleDraft()
    setTimeout(() => refreshAllThumbs(), 200)
  }

  /** 用 AI 生成的大纲替换全部幻灯片 */
  function loadAiSlides(slides: SlideContent[], deckTitle?: string, withThumbs = true) {
    const { width, height } = getEditor().size
    const newPages = slidesToPages(slides, getTheme(pptTheme.value), width, height)
    if (!newPages.length) return
    pageData = newPages
    resetHistories()
    pages.value = pageData.map((p) => ({ id: p.id, name: p.name }))
    currentPage.value = 0
    thumbs.value = {}
    if (deckTitle) title.value = deckTitle
    showPage(0)
    afterPageLoad()
    dirty.value = true
    scheduleDraft()
    // 后台生成所有页缩略图
    if (withThumbs) setTimeout(() => refreshAllThumbs(), 300)
  }

  /**
   * 离屏缩略图渲染器：在页面外的隐藏画布上逐页渲染缩略图，
   * 不切换当前编辑的页面（不闪烁、不影响选中状态和撤销历史）。
   */
  let thumbRenderer: PosterEditor | null = null
  let thumbRendering: Promise<void> | null = null
  /** 已有缩略图但内容过期、需要离屏重新生成的页面 */
  const staleThumbs = new Set<string>()

  function getThumbRenderer() {
    if (!thumbRenderer) {
      const host = document.createElement('div')
      host.setAttribute('aria-hidden', 'true')
      Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: '800px', height: '600px', pointerEvents: 'none', opacity: '0' })
      document.body.appendChild(host)
      thumbRenderer = new PosterEditor(host)
    }
    return thumbRenderer
  }

  /** 为缺少缩略图的页面生成缩略图（当前页直接用编辑器截图） */
  function refreshAllThumbs() {
    if (!core) return Promise.resolve()
    if (thumbRendering) return thumbRendering
    thumbRendering = (async () => {
      try {
        syncCurrentPage()
        await updateThumb()
        const r = getThumbRenderer()
        // 渲染过程中可能又有页面变为过期，循环直到没有待处理的页面
        for (let round = 0; round < 5; round++) {
          let rendered = 0
          // 页面数据可能在渲染过程中变化，按 id 逐个处理
          for (const id of pageData.map((p) => p.id)) {
            const page = pageData.find((p) => p.id === id)
            if (!page || page.id === pageData[currentPage.value]?.id) continue
            if (thumbs.value[id] && !staleThumbs.has(id)) continue
            staleThumbs.delete(id)
            rendered++
            r.loadPage(page.json)
            await new Promise((res) => setTimeout(res, 60))
            await r.ensureWebFonts()
            // 图片填充需要时间加载，稍等后再截图
            await new Promise((res) => setTimeout(res, 120))
            try {
              const url = await r.exportThumb(160)
              thumbs.value = { ...thumbs.value, [id]: url }
            } catch {
              /* 个别页面导出失败时跳过，切换到该页后会重新生成 */
            }
          }
          if (!rendered) break
        }
      } finally {
        thumbRendering = null
      }
    })()
    return thumbRendering
  }

  // ---------------------------------------------------------------- pages

  /** 每页独立的撤销历史：切换页面后回来仍可撤销 / 重做 */
  const histories = new Map<string, History>()
  let shownPageId: string | null = null

  /** 在画布上显示第 i 页，并接回该页自己的撤销历史 */
  function showPage(i: number) {
    const ed = getEditor()
    if (shownPageId && pageData.some((p) => p.id === shownPageId)) histories.set(shownPageId, ed.history)
    const page = pageData[i]
    ed.loadPage(page.json)
    const h = histories.get(page.id)
    if (h) ed.adoptHistory(h)
    shownPageId = page.id
  }

  function resetHistories() {
    histories.clear()
    shownPageId = null
  }

  function switchPage(i: number) {
    if (i === currentPage.value || !pageData[i]) return
    // 离开的页面：若有未生成的缩略图更新，改用离屏渲染器生成（不能直接截当前画布——导出是异步的，
    // 完成时画布已换成新页面，会把旧页缩略图覆盖成空白）
    const leaving = pageData[currentPage.value]
    const pending = thumbTimer !== undefined
    clearTimeout(thumbTimer)
    thumbTimer = undefined
    syncCurrentPage()
    currentPage.value = i
    showPage(i)
    afterPageLoad()
    if (leaving && (pending || !thumbs.value[leaving.id])) {
      staleThumbs.add(leaving.id)
      setTimeout(() => refreshAllThumbs(), 0)
    }
  }

  function addPage(copyCurrent = false) {
    syncCurrentPage()
    const cur = pageData[currentPage.value]
    let json = copyCurrent ? JSON.parse(JSON.stringify(cur.json)) : blankPage(cur.json.width ?? 1080, cur.json.height ?? 1920)
    // PPT 的新空白页沿用主题背景
    if (!copyCurrent && docType.value === 'ppt') json = buildSlide('blank', {}, getTheme(pptTheme.value), cur.json.width ?? 1920, cur.json.height ?? 1080)
    insertPage({ id: uid(), name: `第 ${pageData.length + 1} 页`, notes: copyCurrent ? cur.notes : '', json })
  }

  function deletePage(i: number) {
    if (pageData.length <= 1) return ElMessage.warning('至少保留一页')
    syncCurrentPage()
    pageData.splice(i, 1)
    pages.value = pageData.map((p) => ({ id: p.id, name: p.name }))
    const next = Math.min(i, pageData.length - 1)
    currentPage.value = next
    showPage(next)
    afterPageLoad()
    dirty.value = true
    scheduleDraft()
    if (master.value.length) applyMaster()
  }

  function renamePage(i: number, name: string) {
    if (!pageData[i]) return
    pageData[i].name = name
    pages.value = pageData.map((p) => ({ id: p.id, name: p.name }))
    dirty.value = true
  }

  function movePage(from: number, to: number) {
    if (to < 0 || to >= pageData.length) return
    syncCurrentPage()
    const [p] = pageData.splice(from, 1)
    pageData.splice(to, 0, p)
    pages.value = pageData.map((x) => ({ id: x.id, name: x.name }))
    if (currentPage.value === from) currentPage.value = to
    else if (currentPage.value === to) currentPage.value = from
    dirty.value = true
    if (master.value.length) applyMaster()
  }

  // ---------------------------------------------------------------- PPT 母版 / 切换效果

  /**
   * 母版：放到每一页上的元素（Logo、页脚、页码等），保存在文档的 master 中。
   * 每页里带 data.master 标记的元素由母版生成，默认锁定；页码元素中的 {n} / {total} 自动替换。
   */
  const master = ref<any[]>([])

  function masterCopy(json: any) {
    const c = JSON.parse(JSON.stringify(json))
    delete c.id
    c.locked = true
    c.data = { ...(c.data ?? {}), master: true }
    return c
  }

  /** 把母版同步到全部页面（替换各页原有的母版元素，重算页码） */
  function applyMaster() {
    syncCurrentPage()
    const total = pageData.length
    pageData.forEach((p, i) => {
      const own = ((p.json.children as any[]) ?? []).filter((c) => !c.data?.master)
      const m = master.value.map((j) => {
        const c = JSON.parse(JSON.stringify(j))
        if (c.data?.pageNumber) c.text = String(c.data.format ?? '{n}').replace('{n}', String(i + 1)).replace('{total}', String(total))
        return c
      })
      p.json = { ...p.json, children: [...own, ...m] }
    })
    const ed = getEditor()
    ed.loadPage(pageData[currentPage.value].json, false)
    ed.commit()
    afterPageLoad()
    thumbs.value = {}
    dirty.value = true
    scheduleDraft()
    setTimeout(() => refreshAllThumbs(), 200)
  }

  /** 选中的元素设为母版（从当前页移出，放到每一页） */
  function setMasterFromSelection() {
    const ed = getEditor()
    const list = ed.selected.filter((u) => u.parent === ed.frame && !(u as any).data?.master)
    if (!list.length) return ElMessage.warning('请先在画布上选中要放到每一页的元素，例如 Logo、页脚文字')
    const items = list.map((u) => masterCopy(u.toJSON()))
    ed.app.editor.cancel()
    list.forEach((u) => u.remove())
    master.value = [...master.value, ...items]
    applyMaster()
    ElMessage.success(`已加入母版，${pageData.length} 页都会显示`)
  }

  /** 添加页码（右下角，格式「n / total」） */
  function addPageNumber() {
    if (master.value.some((j) => j.data?.pageNumber)) return ElMessage.info('已经有页码了')
    const { width: W, height: H } = getEditor().size
    const t = getTheme(pptTheme.value)
    master.value = [
      ...master.value,
      masterCopy({
        tag: 'Text',
        name: '页码',
        text: '{n}',
        x: W - 260,
        y: H - 80,
        width: 200,
        fontSize: Math.round(H * 0.024),
        fill: (t as any).muted ?? '#94a3b8',
        textAlign: 'right',
        editable: true,
        data: { pageNumber: true, format: '{n} / {total}' },
      }),
    ]
    applyMaster()
  }

  /** 修改母版：解锁当前页的母版元素编辑后，用它们更新全部页面 */
  function updateMasterFromPage() {
    syncCurrentPage()
    const items = ((pageData[currentPage.value].json.children as any[]) ?? []).filter((c) => c.data?.master)
    master.value = items.map((c) => {
      const m = masterCopy(c)
      // 页码保留占位符，避免把当前页的数字写死
      if (m.data?.pageNumber) m.text = '{n}'
      return m
    })
    applyMaster()
    ElMessage.success('母版已更新到全部页面')
  }

  function clearMaster() {
    master.value = []
    applyMaster()
  }

  /** 把当前页的切换效果应用到全部页面 */
  function applyTransitionToAll(effect: string) {
    syncCurrentPage()
    pageData.forEach((p) => (p.json = { ...p.json, data: { ...(p.json.data ?? {}), transition: effect } }))
    getEditor().setTransition(effect)
    dirty.value = true
    scheduleDraft()
    ElMessage.success('已应用到全部页面')
  }

  /** 依次渲染每一页（用于导出全部页面 / 放映 / PPTX） */
  async function forEachPage(fn: (index: number, name: string, notes: string) => Promise<void>) {
    syncCurrentPage()
    const origin = currentPage.value
    for (let i = 0; i < pageData.length; i++) {
      if (i !== currentPage.value) {
        currentPage.value = i
        showPage(i)
        await new Promise((r) => setTimeout(r, 300))
      }
      await getEditor().ensureWebFonts()
      await fn(i, pageData[i].name, pageData[i].notes ?? '')
    }
    if (currentPage.value !== origin) {
      currentPage.value = origin
      showPage(origin)
    }
    afterPageLoad()
  }

  // ---------------------------------------------------------------- fonts

  async function addFont(font: CustomFont) {
    await loadFonts([font])
    if (!fonts.value.some((f) => f.family === font.family)) fonts.value = [...fonts.value, font]
    dirty.value = true
    scheduleDraft()
  }

  // ---------------------------------------------------------------- save

  async function makeThumbnail(): Promise<string | undefined> {
    try {
      // 缩略图始终用第一页
      if (currentPage.value !== 0) return undefined
      const blob = await getEditor().exportBlob(360)
      return await uploadFile(blob, 'thumb.png', 'thumb')
    } catch {
      return undefined
    }
  }

  /**
   * 保存。新海报首次保存时先弹出「保存海报」对话框选择名称和分组，
   * 对话框确认后带 meta 再次调用。
   */
  async function save(meta?: { title: string; folderId: string | null }) {
    if (saving.value) return
    if (!posterId.value && !meta) {
      savePrompt.value = true
      return
    }
    if (meta) {
      title.value = meta.title
      posterFolderId.value = meta.folderId
    }
    saving.value = true
    try {
      const doc = getDoc()
      const thumb = await makeThumbnail()
      const rec = posterId.value
        ? await posterApi.update(posterId.value, title.value, doc, thumb)
        : await posterApi.create(title.value, doc, thumb, posterFolderId.value)
      posterId.value = rec.id
      dirty.value = false
      saveDraft()
      ElMessage.success('已保存')
    } catch (e: any) {
      ElMessage.error('保存失败：' + e.message)
    } finally {
      saving.value = false
    }
  }

  async function saveAsTemplate(name: string, category: string) {
    const doc = getDoc()
    const thumb = await makeThumbnail()
    await templateApi.create(name, category, doc, thumb)
    ElMessage.success('已保存为模板')
  }

  async function openPoster(id: string) {
    const rec = await posterApi.get(id)
    await loadDoc(rec.data, { title: rec.title, posterId: rec.id })
    posterFolderId.value = (rec as any).folder_id ?? null
    saveDraft()
  }

  // ---------------------------------------------------------------- draft

  function saveDraft() {
    if (!core) return
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ title: title.value, posterId: posterId.value, dirty: dirty.value, start: showStart.value, doc: getDoc() }))
    } catch {
      /* 存储已满或不可用时忽略 */
    }
  }

  function readDraft(): { title: string; posterId: string | null; dirty?: boolean; start?: boolean; doc: PosterDoc } | null {
    try {
      const raw = localStorage.getItem(DRAFT_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  return {
    ready,
    showStart,
    startWith,
    backToStart,
    docType,
    docDef,
    pptTheme,
    thumbs,
    notes,
    presenting,
    canvasFullscreen,
    toggleCanvasFullscreen,
    themeMode,
    darkMode,
    setThemeMode,
    viewportW,
    compact,
    narrow,
    touch,
    rightOpen,
    connectMode,
    connectFrom,
    setNotes,
    addSlide,
    applyPptTheme,
    loadAiSlides,
    refreshAllThumbs,
    title,
    posterId,
    posterFolderId,
    savePrompt,
    pages,
    currentPage,
    selection,
    layers,
    canvas,
    zoom,
    handMode,
    flowPlaying,
    canUndo,
    canRedo,
    historyEntries,
    historyPos,
    dirty,
    saving,
    fonts,
    aiConfig,
    loadAiConfig,
    aiEnabled,
    leftTab,
    templatesVersion,
    init,
    destroy,
    refreshSelection,
    refreshLayers,
    refreshCanvas,
    getDoc,
    loadDoc,
    newDoc,
    switchPage,
    addPage,
    deletePage,
    renamePage,
    movePage,
    forEachPage,
    master,
    setMasterFromSelection,
    addPageNumber,
    updateMasterFromPage,
    clearMaster,
    applyTransitionToAll,
    addFont,
    save,
    saveAsTemplate,
    openPoster,
    saveDraft,
  }
})
