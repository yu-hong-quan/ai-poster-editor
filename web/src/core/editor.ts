import { App, Frame, UI, Group, RenderEvent, ResizeEvent, EditorEvent, EditorMoveEvent, EditorScaleEvent, PointerEvent, DragEvent, type IUI, type IUIInputData } from 'leafer-editor'
import { History } from './history'
import { describeChange } from './historyLabel'
import { isWebFont, loadWebFontText, primaryFamily } from './webFonts'
import { buildChart, defaultChart, type ChartSpec, type ChartType } from './chart'
import { buildSwimlane, defaultSwimlane, type SwimlaneSpec } from './swimlane'
import { isCoarsePointer } from './gestures'
import { Snapper } from './snap'
import { build3DShadow, type Text3D, type Text3DPreset } from './text3d'
import { EXTRA_SHAPE_MAP, NATIVE_SHAPES } from './shapeLib'
import { ICONS } from './iconLib'
import type { Composite } from './decorLib'
import { FlowManager, flowNodeData, isConnector, isFlowNode, labelOf, labelPosOf, shapeOf } from './flow'
import { imageFill, parseFill, luminance } from './paint'
import type { LayerNode, SelectionInfo } from './types'
import type { Palette } from '@/api'

type EventName = 'select' | 'change' | 'history' | 'view'
type Listener = () => void

export const DEFAULT_FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'

export function blankPage(width: number, height: number, fill: any = '#ffffff') {
  return { tag: 'Frame', name: '画板', width, height, fill, children: [] as IUIInputData[] }
}

const TAG_NAMES: Record<string, string> = {
  Text: '文字',
  Rect: '矩形',
  Ellipse: '圆形',
  Line: '线条',
  Arrow: '箭头',
  Star: '星形',
  Polygon: '多边形',
  Path: '路径',
  Pen: '画笔',
  Image: '图片',
  Group: '分组',
  Box: '分组',
}

export const isGroupTag = (tag: string) => tag === 'Group' || tag === 'Box'

function isImageFill(fill: any) {
  if (Array.isArray(fill)) return fill.some((f) => f?.type === 'image')
  return fill?.type === 'image'
}

/** 组合素材的子元素也需可编辑，否则解散分组后无法在画布上点选 */
function markEditable(list: any[]) {
  for (const el of list) {
    el.editable = true
    if (el.children) markEditable(el.children)
  }
}

/**
 * 深色背景上的组合素材：把深色 / 灰色文字换成白色 / 浅灰，保证可读。
 * 只处理纯色字（渐变字和彩色强调字保持不变）。
 */
function adaptTextForDark(list: any[]) {
  for (const el of list) {
    if (el.children) adaptTextForDark(el.children)
    if (el.tag !== 'Text' || typeof el.fill !== 'string' || !/^#[0-9a-f]{6}$/i.test(el.fill)) continue
    const n = parseInt(el.fill.slice(1), 16)
    const r = (n >> 16) & 255,
      g = (n >> 8) & 255,
      b = n & 255
    const isGray = Math.max(r, g, b) - Math.min(r, g, b) < 24
    if (!isGray) continue
    const l = luminance(el.fill)
    if (l < 0.35) el.fill = '#ffffff'
    else if (l < 0.75) el.fill = 'rgba(255,255,255,0.72)'
  }
}

/** 泳道分组（data.swimlane 中保存泳道数据） */
export function isSwimlane(ui: any): boolean {
  return !!ui && ui.tag === 'Group' && !!ui.data?.swimlane
}

/** 图表分组（data.chart 中保存图表数据） */
export function isChart(ui: any): boolean {
  return !!ui && ui.tag === 'Group' && !!ui.data?.chart
}

/** 读取图片原始尺寸 */
export function loadImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth || 800, height: img.naturalHeight || 800 })
    img.onerror = () => reject(new Error('图片加载失败'))
    img.src = url
  })
}

/**
 * 海报编辑器核心：封装 Leafer App / 画板 / 历史记录 / 吸附等，与 Vue 无关。
 * 画板（Frame）固定在 (0,0)，所有元素都放在画板内，一页的数据 = 画板 JSON。
 */
export class PosterEditor {
  app: App
  frame!: Frame
  history = new History()
  /** 下一次记录历史时使用的操作说明（不设置则自动推断） */
  private pendingLabel: string | undefined
  /** 给用户的提示（由外部接入消息组件） */
  notice: (msg: string) => void = () => {}
  snapper: Snapper
  flow: FlowManager

  /** 连线工具：依次点击两个节点创建连线 */
  connectMode = false
  connectFrom: IUI | null = null

  private listeners = new Map<EventName, Set<Listener>>()
  private changeTimer?: number
  private ignoreChangeUntil = 0
  private clipboard: any[] = []
  private pasteCount = 0
  /** 本轮指针操作里是否移动 / 缩放过选区，松手后用来补一次连线对齐 */
  private movedSelection = false

  constructor(view: HTMLElement) {
    this.snapper = new Snapper(
      () => this.app,
      () => this.frame,
    )
    this.flow = new FlowManager(this)
    const touch = isCoarsePointer()
    this.app = new App({
      view,
      // 触摸设备：更大的点击容差；单指拖动画板外空白处平移画布
      // 注意：不能传 undefined，否则会覆盖 Leafer 的默认 pointer / move 配置
      ...(touch ? { pointer: { hitRadius: 8 }, move: { dragEmpty: true } } : {}),
      zoom: { min: 0.05, max: 16 },
      editor: {
        beforeMove: this.snapper.beforeMove as any,
        stroke: '#4f7cff',
        pointFill: '#ffffff',
        pointSize: touch ? 16 : 9,
        pointRadius: touch ? 16 : 9,
        rotateGap: 15,
        lockRatio: 'corner',
        hover: !touch,
        selectedStyle: undefined,
      },
    })
    this.loadPage(blankPage(1080, 1920))
    this.snapper.mount()

    this.app.editor.on(EditorEvent.SELECT, () => this.emit('select'))
    // 拖过分组 / 多选后记下，松手再对齐连线缓存（拖动中不能重算，否则 lockLayout 下会跑偏）
    this.app.editor.on(EditorMoveEvent.MOVE, () => {
      this.movedSelection = true
    })
    // 流程图节点缩放后重新生成图形，避免线宽 / 文字被拉伸
    this.app.editor.on(EditorScaleEvent.SCALE, () => {
      this.movedSelection = true
      this.selected.forEach((u) => {
        if (isFlowNode(u)) this.flow.syncNode(u)
        // 图表 / 泳道缩放：把缩放量换算成宽高并重新生成，文字不被拉伸
        if (isChart(u)) this.syncChartScale(u)
        if (isSwimlane(u)) this.syncSwimlaneScale(u)
      })
    })
    this.app.on(PointerEvent.TAP, (e: PointerEvent) => this.onConnectTap(e))
    // 拖动已锁定的元素时提示（锁定元素可以选中，但不能移动 / 缩放 / 删除）
    this.app.on(DragEvent.START, (e: DragEvent) => {
      const list = this.selected
      if (!list.length || !list.every((u) => u.locked) || this.handMode) return
      for (let t = e.target as IUI | undefined; t && t !== this.frame; t = t.parent as IUI) {
        if (list.includes(t)) return this.notice('元素已锁定，请先解锁再移动')
      }
    })
    // 连线模式：悬停节点显示连接点
    this.app.on(PointerEvent.MOVE, (e: PointerEvent) => {
      if (!this.connectMode) return
      this.flow.showAnchors(this.flowNodeAt(e), { x: e.x, y: e.y })
    })
    // 选中正交连线时显示拐点手柄；视图缩放 / 平移后跟随
    this.app.editor.on(EditorEvent.SELECT, () => this.flow.updateBendHandle())
    this.app.tree.on(RenderEvent.END, () => this.scheduleChange())
    // 画布容器尺寸变化（全屏 / 退出全屏 / 窗口缩放 / 面板收起）时，在同一帧内重新适应，
    // 避免先按旧视图渲染一帧、再跳到居中位置造成的“闪一下”
    this.app.tree.on(ResizeEvent.RESIZE, (e: ResizeEvent) => {
      if (!e.old?.width || (e.width === e.old.width && e.height === e.old.height)) return
      this.fitPadding = document.fullscreenElement?.matches('.canvas-stage') ? [88, 48, 48, 48] : 48
      this.zoomFit()
    })
    window.addEventListener('pointerup', this.onPointerUp)
  }

  destroy() {
    this.flow.destroy()
    window.removeEventListener('pointerup', this.onPointerUp)
    clearTimeout(this.changeTimer)
    this.app.destroy()
  }

  private onPointerUp = () => {
    this.snapper.clear()
    if (!this.movedSelection) return
    this.movedSelection = false
    // 等 Leafer 解除 lockLayout、清掉 dragging 后再对齐，避免仍走冻结分支
    requestAnimationFrame(() => this.flow.afterTransform())
  }

  // ------------------------------------------------------------------ events

  on(name: EventName, fn: Listener) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set())
    this.listeners.get(name)!.add(fn)
    return () => this.listeners.get(name)?.delete(fn)
  }

  private emit(name: EventName) {
    this.listeners.get(name)?.forEach((fn) => fn())
  }

  private scheduleChange() {
    // 流水动画持续渲染，使用节流而非重置防抖，避免用户修改始终无法进入历史记录。
    if (this.changeTimer !== undefined) return
    this.changeTimer = window.setTimeout(() => {
      this.changeTimer = undefined
      this.checkChange()
    }, 220)
  }

  /** 全图播放状态仅影响预览，不标记作品为修改。 */
  setFlowPlaying(playing: boolean) {
    this.flow.setPlaying(playing)
    this.emit('view')
  }

  // ------------------------------------------------------------------ 内置网络字体

  private fontTimer = 0

  private scheduleWebFonts() {
    clearTimeout(this.fontTimer)
    this.fontTimer = window.setTimeout(() => this.ensureWebFonts(), 150)
  }

  /** 画板中所有文字（含分组 / 流程节点内的文字） */
  private allTexts(): IUI[] {
    const out: IUI[] = []
    const walk = (list?: IUI[]) => list?.forEach((u) => (u.tag === 'Text' ? out.push(u) : walk(u.children as IUI[])))
    walk(this.frame?.children as IUI[])
    return out
  }

  /**
   * 确保画板中用到的内置字体已下载（只下载用到的字），下载完成后重新排版这些文字。
   * 导出前也会调用，避免导出时字体尚未就绪。
   */
  async ensureWebFonts() {
    const texts = this.allTexts().filter((t) => isWebFont((t as any).fontFamily))
    if (!texts.length) return
    const need = new Map<string, { family: string; weight: number; text: string }>()
    for (const t of texts) {
      const family = primaryFamily((t as any).fontFamily)
      const fw = (t as any).fontWeight
      const weight = fw === 'bold' || Number(fw) >= 600 ? 700 : 400
      const key = family + weight
      const item = need.get(key) ?? { family, weight, text: '' }
      item.text += String((t as any).text ?? '')
      need.set(key, item)
    }
    const changed = await loadWebFontText([...need.values()])
    if (changed) {
      for (const t of texts) t.forceUpdate()
      this.app.forceRender()
    }
  }

  private checkChange() {
    this.scheduleWebFonts()
    if (this.app.editor?.dragging) return this.scheduleChange()
    const snap = this.serialize()
    const label = this.pendingLabel
    this.pendingLabel = undefined
    if (Date.now() < this.ignoreChangeUntil) {
      this.history.replaceCurrent(snap)
    } else if (snap !== this.history.current && this.history.push(snap, label ?? this.describe(snap))) {
      this.emit('change')
      this.emit('history')
    }
    this.emit('view')
  }

  /** 外部（属性面板等）修改后立即触发一次检查；label 为操作记录中的说明，不传则自动推断 */
  commit(label?: string) {
    if (label) this.pendingLabel = label
    this.scheduleChange()
  }

  private describe(snap: string): string {
    try {
      const prev = this.history.current
      return describeChange(prev ? JSON.parse(prev) : null, JSON.parse(snap))
    } catch {
      return '编辑'
    }
  }

  // ------------------------------------------------------------------ page / data

  serialize(): string {
    return JSON.stringify(this.frame.toJSON())
  }

  getPageJson(): Record<string, any> {
    return this.frame.toJSON()
  }

  /** 载入一页（重建画板） */
  loadPage(json: Record<string, any>, resetHistory = true) {
    this.app.editor?.cancel()
    if (this.frame) {
      this.frame.remove()
      this.frame.destroy()
    }
    const { x: _x, y: _y, ...rest } = json
    this.frame = new Frame({ ...rest, x: 0, y: 0, editable: false, name: '画板' } as any)
    this.app.tree.add(this.frame, 0)
    this.flow.hydrate()
    this.snapper.bringToTop()
    this.ignoreChangeUntil = Date.now() + 600
    this.scheduleWebFonts()
    if (resetHistory) {
      // 每次载入新页面都使用新的历史对象，旧对象可由外部按页面保存后再接回（adoptHistory）
      this.history = new History()
      this.history.reset(this.serialize())
    }
    this.emit('history')
    this.emit('select')
    this.emit('view')
    requestAnimationFrame(() => this.zoomFit())
  }

  /** 接回某页之前的撤销历史（切换页面后继续撤销 / 重做） */
  adoptHistory(h: History) {
    h.replaceCurrent(this.serialize())
    this.history = h
    this.emit('history')
  }

  undo() {
    const s = this.history.undo()
    if (s) this.restore(s)
  }

  redo() {
    const s = this.history.redo()
    if (s) this.restore(s)
  }

  /** 操作记录：回到第 index 步 */
  gotoHistory(index: number) {
    const s = this.history.goto(index)
    if (s) this.restore(s)
  }

  private restore(snapshot: string) {
    const { width, height } = this.frame
    this.app.editor.cancel()
    this.frame.remove()
    this.frame.destroy()
    this.frame = new Frame({ ...JSON.parse(snapshot), x: 0, y: 0, editable: false })
    this.app.tree.add(this.frame, 0)
    this.flow.hydrate()
    this.snapper.bringToTop()
    this.ignoreChangeUntil = Date.now() + 600
    if (width !== this.frame.width || height !== this.frame.height) requestAnimationFrame(() => this.zoomFit())
    this.emit('history')
    this.emit('change')
    this.emit('select')
  }

  get size() {
    return { width: this.frame.width ?? 0, height: this.frame.height ?? 0 }
  }

  setCanvasSize(width: number, height: number, scaleContent = false) {
    const { width: ow, height: oh } = this.size
    if (scaleContent && ow && oh) {
      const s = Math.min(width / ow, height / oh)
      const dx = (width - ow * s) / 2,
        dy = (height - oh * s) / 2
      for (const child of [...this.frame.children] as IUI[]) {
        // 连线由节点位置自动重新路由，不参与缩放
        if (isConnector(child)) continue
        const ox = child.x ?? 0,
          oy = child.y ?? 0
        if (isFlowNode(child)) {
          // 流程节点：改宽高并重新生成图形，文字字号同比例缩放（不使用缩放变换，避免线宽 / 文字变形）
          child.width = Math.round((child.width ?? 0) * s)
          child.height = Math.round((child.height ?? 0) * s)
          const label = labelOf(child) as any
          if (label) label.fontSize = Math.max(8, Math.round((label.fontSize ?? 16) * s))
          this.flow.syncNode(child)
        } else {
          // scaleOf 以元素自身原点缩放，位置需另行按比例换算
          child.scaleOf({ x: 0, y: 0 }, s, s, true)
        }
        child.x = Math.round(ox * s + dx)
        child.y = Math.round(oy * s + dy)
      }
    }
    this.frame.width = width
    this.frame.height = height
    this.flow.refreshConnectors()
    requestAnimationFrame(() => this.zoomFit())
    this.commit()
  }

  setBackground(fill: any) {
    this.frame.fill = fill
    this.commit()
  }

  // ------------------------------------------------------------------ view

  /** 适应画布。全屏时顶部有悬浮工具栏，额外留出空间（[上, 右, 下, 左]） */
  fitPadding: number | number[] = 48

  zoomFit() {
    this.app.tree.zoom(this.frame, this.fitPadding as any)
    this.emit('view')
  }

  zoomTo(scale: number) {
    this.app.tree.zoom(scale)
    this.emit('view')
  }

  zoomIn() {
    this.app.tree.zoom('in')
    this.emit('view')
  }

  zoomOut() {
    this.app.tree.zoom('out')
    this.emit('view')
  }

  /** 抓手模式：任意位置拖动都平移画布（不选择 / 不移动元素） */
  get handMode() {
    return !!this.app.interaction?.config.move?.drag
  }

  setHandMode(on: boolean) {
    const move = this.app.interaction?.config.move
    if (!move) return
    move.drag = on
    if (on) this.app.editor.cancel()
    this.emit('view')
  }

  get zoom() {
    return Math.abs(this.app.tree.scaleX ?? 1)
  }

  // ------------------------------------------------------------------ add elements

  add(data: IUIInputData | IUI, opts: { select?: boolean; index?: number } = {}): IUI {
    const ui = data instanceof UI ? (data as IUI) : UI.one({ editable: true, ...(data as IUIInputData) })
    this.frame.add(ui, opts.index)
    if (opts.select !== false) this.app.editor.select(ui)
    this.commit()
    return ui
  }

  addText(preset: 'title' | 'subtitle' | 'body' = 'body', text?: string, extra: IUIInputData = {}) {
    const { width: W, height: H } = this.size
    const conf = {
      title: { fontSize: Math.round(W * 0.09), fontWeight: 'bold', text: '双击编辑标题' },
      subtitle: { fontSize: Math.round(W * 0.05), fontWeight: 'normal', text: '添加副标题' },
      body: { fontSize: Math.round(W * 0.035), fontWeight: 'normal', text: '添加正文内容，双击可以编辑文字' },
    }[preset]
    const width = Math.round(W * 0.8)
    return this.add({
      tag: 'Text',
      x: Math.round((W - width) / 2),
      y: Math.round(H * 0.4),
      width,
      fontFamily: DEFAULT_FONT,
      textAlign: 'center',
      fill: '#222222',
      lineHeight: { type: 'percent', value: 1.4 },
      ...conf,
      ...(text ? { text } : {}),
      ...extra,
    } as IUIInputData)
  }

  addShape(kind: string, fillColor = '#4f7cff') {
    const { width: W, height: H } = this.size
    const size = Math.round(Math.min(W, H) * 0.3)
    const base = { x: Math.round((W - size) / 2), y: Math.round((H - size) / 2), width: size, height: size, fill: fillColor }
    const map: Record<string, IUIInputData> = {
      rect: { tag: 'Rect', ...base },
      roundRect: { tag: 'Rect', ...base, cornerRadius: Math.round(size * 0.15) },
      ellipse: { tag: 'Ellipse', ...base },
      triangle: { tag: 'Polygon', ...base, sides: 3 },
      polygon: { tag: 'Polygon', ...base, sides: 6 },
      star: { tag: 'Star', ...base, corners: 5, innerRadius: 0.45 },
      ring: { tag: 'Ellipse', ...base, fill: undefined, stroke: fillColor, strokeWidth: Math.max(4, size * 0.06) },
      line: { tag: 'Line', x: base.x, y: H / 2, width: size * 1.5, stroke: '#333333', strokeWidth: Math.max(3, W * 0.004) },
      dashLine: { tag: 'Line', x: base.x, y: H / 2, width: size * 1.5, stroke: '#333333', strokeWidth: Math.max(3, W * 0.004), dashPattern: [12, 8] },
      arrow: { tag: 'Arrow', x: base.x, y: H / 2, width: size * 1.5, stroke: '#333333', strokeWidth: Math.max(4, W * 0.005), endArrow: 'arrow' },
    }
    return this.add(map[kind] ?? map.rect)
  }

  /** 扩展图形（shapeLib，按目标尺寸生成路径） */
  addExtraShape(key: string, color = '#4f7cff') {
    const def = EXTRA_SHAPE_MAP.get(key)
    if (!def) return
    const { width: W, height: H } = this.size
    const w = Math.round(Math.min(W, H) * (def.stroke ? 0.5 : 0.32))
    const h = Math.round(w * def.ratio)
    return this.add({
      tag: 'Path',
      name: def.label,
      x: Math.round((W - w) / 2),
      y: Math.round((H - h) / 2),
      path: def.path(w, h),
      ...(def.stroke ? { stroke: color, strokeWidth: Math.max(4, Math.round(W * 0.006)), strokeCap: 'round', strokeJoin: 'round' } : { fill: color }),
    } as IUIInputData)
  }

  /** 原生图形预设（爆炸贴、印章星、多边形、胶囊） */
  addNativeShape(key: string, color = '#4f7cff') {
    const def = NATIVE_SHAPES.find((s) => s.key === key)
    if (!def) return
    const { width: W, height: H } = this.size
    const { ratio = 1, ...data } = def.data
    const w = Math.round(Math.min(W, H) * 0.3),
      h = Math.round(w * ratio)
    return this.add({ name: def.label, ...data, x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), width: w, height: h, fill: color } as IUIInputData)
  }

  /** 线性图标：24×24 路径按尺寸缩放路径数据（线宽不随之变粗） */
  addIcon(key: string, color = '#1f2937') {
    const icon = ICONS.find((i) => i.key === key)
    if (!icon) return
    return this.addPathIcon({ label: icon.label, d: icon.d }, color)
  }

  /** 加入任意 24×24 矢量图标（线性图标描边绘制，实心图标填充绘制） */
  addPathIcon(icon: { label: string; d: string; fill?: boolean }, color = '#1f2937') {
    const { width: W, height: H } = this.size
    const size = Math.round(Math.min(W, H) * 0.12)
    const ui = UI.one(
      icon.fill
        ? ({ tag: 'Path', name: icon.label, path: icon.d, fill: color, editable: true } as IUIInputData)
        : ({
            tag: 'Path',
            name: icon.label,
            path: icon.d,
            stroke: color,
            strokeWidth: Math.max(2, Math.round((size / 24) * 1.6)),
            strokeCap: 'round',
            strokeJoin: 'round',
            editable: true,
          } as IUIInputData),
    )
    // 以 resize 方式缩放（改写路径数据），与编辑器拉伸行为一致
    ui.scaleOf({ x: 0, y: 0 }, size / 24, size / 24, true)
    ui.x = Math.round((W - size) / 2)
    ui.y = Math.round((H - size) / 2)
    return this.add(ui)
  }

  /** 组合素材（装饰 / 文字组合）：按画板宽度等比缩放后作为一个分组加入 */
  addComposite(c: Composite) {
    const { width: W, height: H } = this.size
    const k = Math.min(W / 1080, (H * 0.8) / c.h, 1.6)
    const children = c.build()
    if (this.isDarkBackground()) adaptTextForDark(children)
    markEditable(children)
    const g = new Group({ editable: true, name: c.label, children } as any)
    g.scaleX = g.scaleY = Math.round(k * 1000) / 1000
    g.x = Math.round((W - c.w * k) / 2)
    g.y = Math.round((H - c.h * k) / 2)
    return this.add(g as IUI)
  }

  /** 画板背景是否为深色（纯色取本身，渐变取各色标平均亮度；图片背景按浅色处理） */
  isDarkBackground() {
    const f = parseFill(this.frame.fill)
    if (f.kind === 'solid') return luminance(f.color) < 0.45
    if (f.kind === 'linear' || f.kind === 'radial') return f.colors.reduce((s, c) => s + luminance(c), 0) / f.colors.length < 0.45
    return false
  }

  /** 添加图片：用带图片填充的矩形，缩放时为裁剪效果，可随时切换填充模式/替换图片 */
  async addImage(url: string, opts: { asBackground?: boolean; select?: boolean } = {}) {
    const { width: W, height: H } = this.size
    if (opts.asBackground) {
      return this.add(
        { tag: 'Rect', name: '背景图', x: 0, y: 0, width: W, height: H, fill: imageFill(url, 'cover') },
        { index: 0, select: opts.select },
      )
    }
    let { width, height } = await loadImageSize(url).catch(() => ({ width: 800, height: 800 }))
    const s = Math.min((W * 0.6) / width, (H * 0.6) / height, 1)
    width = Math.round(width * s)
    height = Math.round(height * s)
    return this.add(
      { tag: 'Rect', name: '图片', x: Math.round((W - width) / 2), y: Math.round((H - height) / 2), width, height, fill: imageFill(url, 'cover') },
      { select: opts.select },
    )
  }

  /** 替换选中元素的图片（保留尺寸 / 裁剪模式） */
  replaceSelectedImage(url: string): boolean {
    const ui = this.selected[0]
    if (!ui) return false
    const old = parseFill(ui.fill)
    ui.fill = imageFill(url, old.kind === 'image' ? old.mode : 'cover', old.kind === 'image' ? old.align : 'center') as any
    this.commit()
    return true
  }

  // ------------------------------------------------------------------ selection

  get selected(): IUI[] {
    return this.app.editor?.list ?? []
  }

  select(list: IUI | IUI[]) {
    this.app.editor.select(list)
  }

  cancelSelect() {
    this.app.editor.cancel()
  }

  selectAll() {
    const list = (this.frame.children as IUI[]).filter((c) => !c.locked && c.visible !== false)
    if (list.length) this.app.editor.select(list)
  }

  findById(id: number): IUI | undefined {
    const walk = (list: IUI[]): IUI | undefined => {
      for (const ui of list) {
        if (ui.innerId === id) return ui
        if (ui.children?.length) {
          const r = walk(ui.children as IUI[])
          if (r) return r
        }
      }
    }
    return walk(this.frame.children as IUI[])
  }

  selectById(id: number, additive = false) {
    const ui = this.findById(id)
    if (!ui || ui.locked) return
    if (additive) {
      const list = this.selected.includes(ui) ? this.selected.filter((u) => u !== ui) : [...this.selected, ui]
      this.app.editor.select(list)
    } else this.app.editor.select(ui)
  }

  getSelectionInfo(): SelectionInfo | null {
    const list = this.selected
    if (!list.length) return null
    const ui = list[0]
    const single = list.length === 1
    const tag = single ? ui.tag : 'Multiple'
    const b = this.boundsInFrame(list)
    const props: Record<string, any> = {
      // 顶层元素显示自身坐标；分组内元素 / 多选显示画布坐标
      x: Math.round(single && ui.parent === this.frame ? (ui.x ?? 0) : b.x),
      y: Math.round(single && ui.parent === this.frame ? (ui.y ?? 0) : b.y),
      width: Math.round(single ? (ui.width ?? b.width) : b.width),
      height: Math.round(single ? (ui.height ?? b.height) : b.height),
      rotation: Math.round(ui.rotation ?? 0),
      opacity: ui.opacity ?? 1,
      fill: ui.fill,
      stroke: ui.stroke,
      strokeWidth: ui.stroke ? (ui.strokeWidth ?? 0) : 0,
      dashPattern: ui.dashPattern,
      cornerRadius: typeof ui.cornerRadius === 'number' ? ui.cornerRadius : 0,
      shadow: ui.shadow,
      blur: typeof ui.blur === 'number' ? ui.blur : 0,
      locked: !!ui.locked,
      visible: ui.visible !== false,
      name: ui.name ?? '',
      lockRatio: !!ui.lockRatio,
      // PPT 进入动画（只对画板顶层元素生效）
      anim: ui.parent === this.frame ? ((ui as any).data?.anim?.effect ?? '') : null,
      animOrder: (ui as any).data?.anim?.order ?? 0,
    }
    if (ui.tag === 'Text') {
      const t = ui as any
      Object.assign(props, {
        text3d: t.data?.text3d ?? null,
        text: t.text,
        fontFamily: t.fontFamily,
        fontSize: t.fontSize,
        fontWeight: t.fontWeight,
        italic: !!t.italic,
        textAlign: t.textAlign,
        verticalAlign: t.verticalAlign,
        lineHeight: typeof t.lineHeight === 'object' ? t.lineHeight.value : (t.lineHeight ?? 0) / (t.fontSize || 1),
        letterSpacing: typeof t.letterSpacing === 'object' ? 0 : (t.letterSpacing ?? 0),
        textDecoration: typeof t.textDecoration === 'string' ? t.textDecoration : 'none',
        textCase: t.textCase ?? 'none',
        autoWidth: t.width == null,
      })
    }
    if (ui.tag === 'Star') Object.assign(props, { corners: (ui as any).corners, innerRadius: (ui as any).innerRadius })
    if (ui.tag === 'Polygon') Object.assign(props, { sides: (ui as any).sides })
    if (ui.tag === 'Arrow') Object.assign(props, { startArrow: (ui as any).startArrow ?? 'none', endArrow: (ui as any).endArrow ?? 'none' })
    return {
      count: list.length,
      ids: list.map((u) => u.innerId),
      tag,
      isText: single && ui.tag === 'Text',
      isImage: single && isImageFill(ui.fill),
      isGroup: single && isGroupTag(ui.tag) && !isFlowNode(ui) && !isChart(ui) && !isSwimlane(ui),
      isLine: single && (ui.tag === 'Line' || ui.tag === 'Arrow'),
      hasGroup: list.some((u) => isGroupTag(u.tag)),
      inGroup: list.every((u) => !!u.parent && u.parent !== this.frame && isGroupTag(u.parent.tag)),
      parentGroupName: single && ui.parent && ui.parent !== this.frame ? this.layerName(ui.parent as IUI) : '',
      childCount: single && isGroupTag(ui.tag) ? (ui.children?.length ?? 0) : 0,
      isFlowNode: single && isFlowNode(ui),
      isConnector: single && isConnector(ui),
      isChart: single && isChart(ui),
      isSwimlane: single && isSwimlane(ui),
      swimlane: single && isSwimlane(ui) ? JSON.parse(JSON.stringify((ui as any).data.swimlane)) : undefined,
      chart: single && isChart(ui) ? JSON.parse(JSON.stringify((ui as any).data.chart)) : undefined,
      flow: single ? this.flowInfo(ui) : undefined,
      props,
    }
  }

  // ------------------------------------------------------------------ 图表

  /** 插入图表（居中，宽度约为画板的 60%） */
  addChart(type: ChartType) {
    const { width: W, height: H } = this.size
    const w = Math.round(Math.min(W * 0.6, 1200))
    const h = Math.round(Math.min(H * 0.6, w * 0.62))
    const spec = defaultChart(type, w, h)
    const g = new Group({ editable: true, name: '图表', data: { chart: spec }, children: buildChart(spec) } as any)
    g.x = Math.round((W - w) / 2)
    g.y = Math.round((H - h) / 2)
    return this.add(g as IUI)
  }

  /** 修改选中图表的数据 / 样式并重新生成 */
  updateChart(patch: Partial<ChartSpec>) {
    const g = this.selected.find(isChart)
    if (!g) return
    const spec = { ...(g as any).data.chart, ...patch } as ChartSpec
    this.rebuildChart(g, spec)
    this.commit()
    this.emit('select')
  }

  private rebuildChart(g: IUI, spec: ChartSpec) {
    ;(g as any).data = { ...((g as any).data ?? {}), chart: spec }
    ;(g as any).clear()
    for (const c of buildChart(spec)) g.add(UI.one(c))
  }

  private syncChartScale(g: IUI) {
    const sx = Math.abs(g.scaleX ?? 1)
    const sy = Math.abs(g.scaleY ?? 1)
    if (Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) return
    const spec = { ...(g as any).data.chart } as ChartSpec
    spec.width = Math.max(120, Math.round(spec.width * sx))
    spec.height = Math.max(80, Math.round(spec.height * sy))
    spec.fontSize = Math.max(10, Math.round(spec.fontSize * Math.sqrt(sx * sy)))
    g.scaleX = Math.sign(g.scaleX ?? 1) || 1
    g.scaleY = Math.sign(g.scaleY ?? 1) || 1
    this.rebuildChart(g, spec)
  }

  // ------------------------------------------------------------------ 泳道

  /** 插入泳道（放在画板最底层，铺满画板大部分区域） */
  addSwimlane(orientation: SwimlaneSpec['orientation'] = 'horizontal') {
    const { width: W, height: H } = this.size
    const spec = defaultSwimlane(orientation, Math.round(W * 0.86), Math.round(H * 0.8))
    const g = new Group({ editable: true, name: '泳道', data: { swimlane: spec }, children: buildSwimlane(spec) } as any)
    g.x = Math.round((W - spec.width) / 2)
    g.y = Math.round((H - spec.height) / 2)
    this.frame.add(g, 0)
    this.app.editor.select(g)
    this.commit()
    this.emit('change')
    return g
  }

  updateSwimlane(patch: Partial<SwimlaneSpec>) {
    const g = this.selected.find(isSwimlane)
    if (!g) return
    this.rebuildSwimlane(g, { ...(g as any).data.swimlane, ...patch })
    this.commit()
    this.emit('select')
  }

  private rebuildSwimlane(g: IUI, spec: SwimlaneSpec) {
    ;(g as any).data = { ...((g as any).data ?? {}), swimlane: spec }
    ;(g as any).clear()
    for (const c of buildSwimlane(spec)) g.add(UI.one(c))
  }

  private syncSwimlaneScale(g: IUI) {
    const sx = Math.abs(g.scaleX ?? 1)
    const sy = Math.abs(g.scaleY ?? 1)
    if (Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) return
    const spec = { ...(g as any).data.swimlane } as SwimlaneSpec
    spec.width = Math.max(200, Math.round(spec.width * sx))
    spec.height = Math.max(120, Math.round(spec.height * sy))
    g.scaleX = 1
    g.scaleY = 1
    this.rebuildSwimlane(g, spec)
  }

  // ------------------------------------------------------------------ PPT 动画 / 切换

  /** 当前页按顺序排列的动画元素 */
  getAnimations(): { id: number; name: string; effect: string; order: number }[] {
    return (this.frame.children as IUI[])
      .filter((u) => (u as any).data?.anim)
      .map((u) => ({ id: u.innerId, name: this.layerName(u), effect: (u as any).data.anim.effect, order: (u as any).data.anim.order }))
      .sort((a, b) => a.order - b.order)
  }

  /** 设置选中元素的进入动画；effect 为空则移除。新加动画排在最后 */
  setAnimation(effect: string | null) {
    const top = this.selected.filter((u) => u.parent === this.frame)
    if (!top.length) return
    let max = Math.max(0, ...this.getAnimations().map((a) => a.order))
    for (const ui of top) {
      const data = { ...((ui as any).data ?? {}) }
      if (!effect) delete data.anim
      else data.anim = { effect, order: data.anim?.order ?? ++max }
      ;(ui as any).data = data
    }
    this.normalizeAnimOrder()
    this.commit()
    this.emit('select')
    this.emit('change')
  }

  /**
   * 一键为本页元素依次添加进入动画（按从上到下、从左到右的顺序）。
   * 跳过母版元素、锁定元素和铺满大半画板的背景图形。
   */
  animateAll(effect: string) {
    const { width: W, height: H } = this.size
    const list = (this.frame.children as IUI[]).filter((u) => {
      if (u.visible === false || u.locked || (u as any).data?.master) return false
      const b = u.getBounds('box', this.frame)
      return b.width * b.height < W * H * 0.6
    })
    list.sort((a, b) => {
      const ba = a.getBounds('box', this.frame), bb = b.getBounds('box', this.frame)
      return Math.abs(ba.y - bb.y) > 20 ? ba.y - bb.y : ba.x - bb.x
    })
    list.forEach((u, i) => ((u as any).data = { ...((u as any).data ?? {}), anim: { effect, order: i + 1 } }))
    this.commit()
    this.emit('select')
    this.emit('change')
    return list.length
  }

  /** 清除本页全部动画 */
  clearAnimations() {
    for (const u of this.frame.children as IUI[]) {
      if (!(u as any).data?.anim) continue
      const data = { ...(u as any).data }
      delete data.anim
      ;(u as any).data = data
    }
    this.commit()
    this.emit('change')
  }

  /** 调整动画顺序：dir = -1 提前，1 推后 */
  moveAnimation(id: number, dir: -1 | 1) {
    const list = this.getAnimations()
    const i = list.findIndex((a) => a.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    list.forEach((a, k) => {
      const ui = this.findById(a.id) as any
      if (ui) ui.data = { ...ui.data, anim: { ...ui.data.anim, order: k + 1 } }
    })
    this.commit()
    this.emit('change')
  }

  private normalizeAnimOrder() {
    this.getAnimations().forEach((a, k) => {
      const ui = this.findById(a.id) as any
      if (ui && ui.data.anim.order !== k + 1) ui.data = { ...ui.data, anim: { ...ui.data.anim, order: k + 1 } }
    })
  }

  get transition(): string {
    return (this.frame as any).data?.transition ?? 'none'
  }

  /** 当前页的切换效果 */
  setTransition(effect: string) {
    ;(this.frame as any).data = { ...((this.frame as any).data ?? {}), transition: effect }
    this.commit()
    this.emit('change')
  }

  /** 修改选中元素属性 */
  setProps(props: Record<string, any>) {
    for (const ui of this.selected) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'rotation') {
          const delta = v - (ui.rotation ?? 0)
          if (delta) ui.rotateOf('center', delta)
        } else if (k === 'lineHeight') {
          ;(ui as any).lineHeight = { type: 'percent', value: v }
        } else if (k === 'autoWidth') {
          if (v) (ui as any).width = undefined
          else (ui as any).width = Math.round(ui.getBounds('box', 'local').width)
        } else {
          ;(ui as any)[k] = v
        }
      }
    }
    this.app.editor.update()
    this.commit()
  }

  /** 多选时整体移动到某个位置 / 修改尺寸 */
  setSelectionBox(prop: 'x' | 'y', value: number) {
    const list = this.selected
    if (list.length === 1 && list[0].parent === this.frame) return this.setProps({ [prop]: value })
    const b = this.boundsInFrame(list)
    const d = value - b[prop]
    for (const ui of list) prop === 'x' ? ui.move(d, 0) : ui.move(0, d)
    this.app.editor.update()
    this.commit()
  }

  boundsInFrame(list: IUI[]) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const ui of list) {
      const b = ui.getBounds('box', this.frame)
      minX = Math.min(minX, b.x)
      minY = Math.min(minY, b.y)
      maxX = Math.max(maxX, b.x + b.width)
      maxY = Math.max(maxY, b.y + b.height)
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
  }

  // ------------------------------------------------------------------ operations

  deleteSelected() {
    const list = this.selected.filter((u) => !u.locked)
    if (!list.length) {
      if (this.selected.length) this.notice('元素已锁定，请先解锁再删除')
      return
    }
    this.app.editor.cancel()
    list.forEach((ui) => ui.destroy())
    this.flow.removeDangling()
    this.commit()
  }

  copy() {
    this.clipboard = this.selected.map((ui) => ui.toJSON())
    this.pasteCount = 0
  }

  cut() {
    this.copy()
    this.deleteSelected()
  }

  hasClipboard() {
    return this.clipboard.length > 0
  }

  paste() {
    if (!this.clipboard.length) return
    this.pasteCount++
    const off = 20 * this.pasteCount
    const added = this.clipboard.map((json) => {
      const ui = UI.one({ ...json, editable: true })
      ui.x = (ui.x ?? 0) + off
      ui.y = (ui.y ?? 0) + off
      this.frame.add(ui)
      return ui
    })
    this.app.editor.select(this.flow.remapPasted(added))
    this.commit('粘贴')
  }

  duplicate() {
    const list = this.selected
    if (!list.length) return
    const added = list.map((ui) => {
      const c = ui.clone()
      c.x = (c.x ?? 0) + 20
      c.y = (c.y ?? 0) + 20
      ;(ui.parent ?? this.frame).add(c)
      return c
    })
    this.app.editor.select(this.flow.remapPasted(added))
    this.commit('创建副本')
  }

  // ------------------------------------------------------------------ 元素分组

  private groupSeq = 0

  private nextGroupName() {
    const names = new Set<string>()
    const walk = (list: IUI[]) =>
      list.forEach((u) => {
        if (isGroupTag(u.tag)) {
          if (u.name) names.add(u.name)
          walk(u.children as IUI[])
        }
      })
    walk(this.frame.children as IUI[])
    let n = Math.max(this.groupSeq, names.size)
    let name: string
    do name = `分组 ${++n}`
    while (names.has(name))
    this.groupSeq = n
    return name
  }

  /**
   * 把选中元素编成一个分组（单个元素也可以）。
   * 不用 editor.group：它会把多选模拟框的世界变换（含缩放层）写进分组，连线局部路径会错位。
   * 分组只带内容左上角的平移：子元素变成相对坐标，拖动时整组平移、选框贴住内容。
   * dropTo 已保持世界外观，成组期间冻结连线重算，只同步缓存，避免一点击成组线就跑偏。
   */
  group(name?: string) {
    const list = this.selected.filter((u) => !u.locked)
    if (!list.length) return
    const parent = list[0].parent
    if (!parent) return
    const same = list.filter((u) => u.parent === parent)
    if (!same.length) return
    const groupName = name || this.nextGroupName()
    const ordered = [...same].sort((a, b) => parent.children.indexOf(a) - parent.children.indexOf(b))
    // 原点贴内容左上角，避免组停在 (0,0)、内容在远处，拖动时选框虚空一大块
    let minX = Infinity,
      minY = Infinity
    for (const ui of ordered) {
      const b = ui.getBounds('box', parent)
      minX = Math.min(minX, b.x)
      minY = Math.min(minY, b.y)
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return
    const g = new Group({ editable: true, hitChildren: false, name: groupName, x: minX, y: minY })
    this.flow.beginStructureEdit()
    try {
      // 组放在最上层那个元素原来的位置，避免成组后整组掉到最底
      parent.add(g, parent.children.indexOf(ordered[ordered.length - 1]))
      this.flushWorld(parent)
      this.flushWorld(g)
      for (const ui of ordered) ui.dropTo(g)
      this.refreshAfterReparent(g)
    } finally {
      this.flow.endStructureEdit()
    }
    this.commit(`成组 ${groupName}`)
    this.emit('change')
    return g
  }

  /** dropTo 依赖双方当前的世界矩阵，新建分组还没排过版时要先补一次 */
  private flushWorld(ui: IUI) {
    const n = ui as any
    n.__updateLocalMatrix?.()
    n.__updateWorldMatrix?.()
  }

  /** 换父级后先排版再同步连线缓存（调用方需已 beginStructureEdit），最后更新选中 */
  private refreshAfterReparent(select?: IUI | IUI[]) {
    this.app.tree.updateLayout()
    this.flow.noteStructureChange()
    this.app.tree.updateLayout()
    if (select) this.app.editor.select(select as any)
  }

  /** 解散选中的分组（多选时解散其中所有分组），子元素保持原位并被选中 */
  ungroup() {
    const groups = this.selected.filter((u) => isGroupTag(u.tag))
    if (!groups.length) return
    const released: IUI[] = []
    this.flow.beginStructureEdit()
    try {
      for (const g of groups) {
        const p = g.parent
        if (!p) continue
        let idx = p.children.indexOf(g)
        for (const child of [...(g.children ?? [])] as IUI[]) {
          child.dropTo(p, idx++)
          child.editable = true
          released.push(child)
        }
        g.destroy()
      }
      this.refreshAfterReparent(released)
    } finally {
      this.flow.endStructureEdit()
    }
    this.commit('解散分组')
    this.emit('change')
  }

  /** 解散画板中的所有分组（含嵌套） */
  ungroupAll() {
    this.flow.beginStructureEdit()
    try {
      let found = true
      while (found) {
        found = false
        for (const g of [...(this.frame.children as IUI[])].filter((u) => isGroupTag(u.tag))) {
          found = true
          let idx = this.frame.children.indexOf(g)
          for (const child of [...(g.children ?? [])] as IUI[]) {
            child.dropTo(this.frame, idx++)
            child.editable = true
          }
          g.destroy()
        }
      }
      this.app.editor.cancel()
      this.refreshAfterReparent()
    } finally {
      this.flow.endStructureEdit()
    }
    this.commit('解散全部分组')
    this.emit('change')
  }

  /** 选中元素移出所在分组，放到分组上方，保持画面位置不变；分组空了则删除 */
  moveOutOfGroup() {
    const list = this.selected.filter((u) => u.parent && u.parent !== this.frame && u.parent.parent)
    if (!list.length) return
    this.flow.beginStructureEdit()
    try {
      for (const ui of list) {
        const g = ui.parent!
        const gp = g.parent!
        ui.dropTo(gp, gp.children.indexOf(g) + 1)
        ui.editable = true
        if (!g.children.length) g.destroy()
      }
      this.closeOpenedGroups()
      this.refreshAfterReparent(list)
    } finally {
      this.flow.endStructureEdit()
    }
    this.commit('移出分组')
    this.emit('change')
  }

  /** 把元素移入指定分组（放到组内最上层），保持画面位置不变 */
  moveIntoGroup(id: number, groupId: number) {
    const ui = this.findById(id),
      g = this.findById(groupId)
    if (!ui || !g || ui === g || !isGroupTag(g.tag) || this.isAncestor(ui, g)) return
    this.flow.beginStructureEdit()
    try {
      const old = ui.parent
      ui.dropTo(g)
      if (old && old !== this.frame && isGroupTag(old.tag) && !old.children.length) old.destroy()
      this.refreshAfterReparent()
    } finally {
      this.flow.endStructureEdit()
    }
    this.commit('移入分组')
    this.emit('change')
  }

  private isAncestor(a: IUI, b: IUI) {
    for (let p = b.parent; p; p = p.parent) if (p === a) return true
    return false
  }

  /** 进入分组内部编辑（等同双击分组），可直接点选组内元素 */
  enterGroup(id?: number) {
    const g = id != null ? this.findById(id) : this.selected.find((u) => isGroupTag(u.tag))
    if (!g || !isGroupTag(g.tag)) return
    this.app.editor.openGroup(g as any)
    const first = (g.children as IUI[]).find((c) => !c.locked && c.visible !== false)
    if (first) this.app.editor.select(first)
  }

  closeOpenedGroups() {
    const opened = [...(this.app.editor.openedGroupList?.list ?? [])] as any[]
    opened.forEach((g) => this.app.editor.closeGroup(g))
  }

  /** 选中分组内的全部元素 */
  selectGroupChildren(id?: number) {
    const g = id != null ? this.findById(id) : this.selected.find((u) => isGroupTag(u.tag))
    if (!g || !isGroupTag(g.tag)) return
    const list = (g.children as IUI[]).filter((c) => !c.locked && c.visible !== false)
    if (!list.length) return
    this.app.editor.openGroup(g as any)
    this.app.editor.select(list)
  }

  /** 选中元素所在的分组 */
  selectParentGroup() {
    const ui = this.selected[0]
    const g = ui?.parent
    if (!g || g === this.frame || !isGroupTag(g.tag)) return
    this.closeOpenedGroups()
    this.app.editor.select(g as IUI)
  }

  toggleLock(id?: number) {
    const list = id != null ? [this.findById(id)!].filter(Boolean) : this.selected
    if (!list.length) return
    const lock = !list[0].locked
    list.forEach((ui) => (ui.locked = lock))
    if (lock) this.app.editor.cancel()
    this.commit()
    this.emit('change')
  }

  toggleVisible(id: number) {
    const ui = this.findById(id)
    if (!ui) return
    ui.visible = ui.visible === false
    if (!ui.visible && this.selected.includes(ui)) this.app.editor.cancel()
    this.commit()
    this.emit('change')
  }

  rename(id: number, name: string) {
    const ui = this.findById(id)
    if (ui) {
      ui.name = name
      this.commit()
    }
  }

  /** 图层顺序：up/down 一层；top/bottom 到最顶/最底 */
  arrange(action: 'up' | 'down' | 'top' | 'bottom') {
    const list = this.selected
    if (!list.length) return
    for (const ui of action === 'up' || action === 'bottom' ? [...list].reverse() : list) {
      const p = ui.parent
      if (!p) continue
      const children = p.children
      const i = children.indexOf(ui)
      let to = i
      if (action === 'up') to = Math.min(children.length - 1, i + 1)
      if (action === 'down') to = Math.max(0, i - 1)
      if (action === 'top') to = children.length - 1
      if (action === 'bottom') to = 0
      if (to === i) continue
      ui.remove()
      p.add(ui, to)
    }
    this.app.editor.select([...list])
    this.commit()
    this.emit('change')
  }

  /**
   * 图层面板拖拽排序：把 id 放到 targetId 旁边（可跨分组移入/移出）。
   * 使用 dropTo 保持元素在画面上的位置不变。
   */
  moveLayer(id: number, targetId: number, after: boolean) {
    const ui = this.findById(id),
      target = this.findById(targetId)
    if (!ui || !target || ui === target || !target.parent || this.isAncestor(ui, target)) return
    const p = target.parent
    const old = ui.parent
    if (old === p) ui.remove()
    let idx = p.children.indexOf(target)
    if (after) idx += 1
    if (old === p) p.add(ui, idx)
    else ui.dropTo(p, idx)
    ui.editable = true
    if (old && old !== p && old !== this.frame && isGroupTag(old.tag) && !old.children.length) old.destroy()
    this.commit()
    this.emit('change')
  }

  /** 形状蒙版：把选中元素换成另一种形状，保留位置/尺寸/填充（图片即被裁成该形状） */
  convertShape(tag: 'Rect' | 'Ellipse' | 'Star' | 'Polygon', extra: Record<string, any> = {}) {
    const ui = this.selected[0]
    const p = ui?.parent
    if (!ui || !p || ui.tag === 'Text') return
    const json: Record<string, any> = ui.toJSON()
    for (const k of ['tag', 'cornerRadius', 'sides', 'corners', 'innerRadius', 'points', 'path', 'children']) delete json[k]
    const idx = p.children.indexOf(ui)
    const n = UI.one({ ...json, tag, editable: true, ...extra } as IUIInputData)
    this.app.editor.cancel()
    ui.destroy()
    p.add(n, idx)
    this.app.editor.select(n)
    this.commit()
  }

  flip(axis: 'x' | 'y') {
    if (!this.selected.length) return
    this.app.editor.flip(axis)
    this.commit(axis === 'x' ? '水平翻转' : '垂直翻转')
  }

  /** 对齐：单选相对画板，多选相对选区 */
  align(type: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') {
    const list = this.selected
    if (!list.length) return
    const ref = list.length === 1 ? { x: 0, y: 0, ...this.size } : this.boundsInFrame(list)
    for (const ui of list) {
      const b = ui.getBounds('box', this.frame)
      let dx = 0,
        dy = 0
      if (type === 'left') dx = ref.x - b.x
      if (type === 'hcenter') dx = ref.x + ref.width / 2 - (b.x + b.width / 2)
      if (type === 'right') dx = ref.x + ref.width - (b.x + b.width)
      if (type === 'top') dy = ref.y - b.y
      if (type === 'vcenter') dy = ref.y + ref.height / 2 - (b.y + b.height / 2)
      if (type === 'bottom') dy = ref.y + ref.height - (b.y + b.height)
      ui.move(dx, dy)
    }
    this.app.editor.update()
    this.commit()
  }

  /** 等间距分布（至少 3 个元素） */
  distribute(axis: 'x' | 'y') {
    const list = this.selected
    if (list.length < 3) return
    const items = list.map((ui) => ({ ui, b: ui.getBounds('box', this.frame) }))
    const key = axis === 'x' ? 'x' : 'y',
      size = axis === 'x' ? 'width' : 'height'
    items.sort((a, b) => a.b[key] - b.b[key])
    const first = items[0].b,
      last = items[items.length - 1].b
    const total = last[key] + last[size] - first[key]
    const used = items.reduce((s, i) => s + i.b[size], 0)
    const gap = (total - used) / (items.length - 1)
    let pos = first[key]
    for (const { ui, b } of items) {
      const d = pos - b[key]
      axis === 'x' ? ui.move(d, 0) : ui.move(0, d)
      pos += b[size] + gap
    }
    this.app.editor.update()
    this.commit()
  }

  // ------------------------------------------------------------------ layers

  layerName(ui: IUI): string {
    if (isFlowNode(ui)) return String((labelOf(ui) as any)?.text ?? '').replace(/\n/g, ' ').slice(0, 16) || ui.name || '节点'
    if (ui.name) return ui.name
    if (ui.tag === 'Text') return String((ui as any).text ?? '').slice(0, 16) || '文字'
    if (isImageFill(ui.fill)) return '图片'
    return TAG_NAMES[ui.tag] ?? ui.tag
  }

  getLayers(): LayerNode[] {
    const build = (list: IUI[]): LayerNode[] =>
      [...list].reverse().map((ui) => ({
        id: ui.innerId,
        name: this.layerName(ui),
        visible: ui.visible !== false,
        locked: !!ui.locked,
        tag: isFlowNode(ui) ? 'Flow' : isConnector(ui) ? 'Connector' : isImageFill(ui.fill) ? 'Image' : ui.tag,
        children: isGroupTag(ui.tag) && !isFlowNode(ui) && !isConnector(ui) ? build((ui.children ?? []) as IUI[]) : undefined,
      }))
    return build(this.frame.children as IUI[])
  }

  // ------------------------------------------------------------------ AI helpers

  /** 用 AI 版式替换当前页内容 */
  replaceContent(fill: any, children: IUIInputData[]) {
    this.app.editor.cancel()
    this.frame.clear()
    this.frame.fill = fill
    children.forEach((c) => this.frame.add(UI.one({ editable: true, ...c })))
    this.commit()
  }

  findByUserId(id: string): IUI | undefined {
    const walk = (list: IUI[]): IUI | undefined => {
      for (const ui of list) {
        if (ui.id === id) return ui
        if (ui.children?.length) {
          const r = walk(ui.children as IUI[])
          if (r) return r
        }
      }
    }
    return walk(this.frame.children as IUI[])
  }

  /** 应用 AI 配色：背景 / 大字 / 正文 / 色块 */
  applyPalette(p: Palette) {
    const frameFill = parseFill(this.frame.fill)
    if (frameFill.kind !== 'image') this.frame.fill = p.background
    const texts: IUI[] = [],
      shapes: IUI[] = []
    const walk = (list: IUI[]) =>
      list.forEach((ui) => {
        if (ui.tag === 'Text') texts.push(ui)
        else if (ui.tag === 'Group' || ui.tag === 'Box') walk(ui.children as IUI[])
        else if (!isImageFill(ui.fill)) shapes.push(ui)
      })
    walk(this.frame.children as IUI[])
    const maxSize = Math.max(0, ...texts.map((t) => (t as any).fontSize ?? 0))
    texts.forEach((t) => {
      const fs = (t as any).fontSize ?? 0
      t.fill = fs >= maxSize * 0.8 ? p.primary : fs >= maxSize * 0.5 ? p.secondary : p.text
    })
    const bgLum = luminance(p.background)
    shapes.forEach((s, i) => {
      const color = i % 2 === 0 ? p.accent : p.secondary
      if (s.fill) s.fill = color
      if (s.stroke) s.stroke = Math.abs(luminance(color) - bgLum) > 0.2 ? color : p.primary
    })
    this.commit()
  }

  // ------------------------------------------------------------------ 3D 立体字

  /** 设置 / 取消选中文字的 3D 立体效果（null 取消） */
  setText3D(t: Text3D | null) {
    for (const ui of this.selected.filter((u) => u.tag === 'Text')) {
      const data = { ...((ui as any).data ?? {}) }
      if (t) data.text3d = { ...t }
      else delete data.text3d
      ;(ui as any).data = data
      ;(ui as any).shadow = t ? build3DShadow(t) : undefined
    }
    this.commit()
    this.emit('change')
  }

  /** 按预设添加一段 3D 立体字（字号按画板宽度换算） */
  addText3D(preset: Text3DPreset) {
    const { width: W, height: H } = this.size
    const k = W / 1080
    const fontSize = Math.round(120 * k)
    const t3d = { ...preset.t3d, depth: Math.round(preset.t3d.depth * k * 10) / 10 }
    const width = Math.round(W * 0.84)
    const extra: any = { ...preset.text }
    if (extra.strokeWidth) extra.strokeWidth = Math.max(1, Math.round(extra.strokeWidth * k))
    return this.add({
      tag: 'Text',
      x: Math.round((W - width) / 2),
      y: Math.round(H * 0.4),
      width,
      fontSize,
      textAlign: 'center',
      fontFamily: DEFAULT_FONT,
      lineHeight: { type: 'percent', value: 1.3 },
      ...extra,
      shadow: build3DShadow(t3d),
      data: { text3d: t3d },
    } as IUIInputData)
  }

  // ------------------------------------------------------------------ 流程图

  private flowInfo(ui: IUI) {
    if (isFlowNode(ui)) {
      const shape = shapeOf(ui) as any,
        label = labelOf(ui) as any
      return {
        key: (ui as any).data.flow,
        text: label?.text ?? '',
        fontSize: label?.fontSize ?? 20,
        color: typeof label?.fill === 'string' ? label.fill : '#1f2937',
        fill: shape?.fill,
        stroke: typeof shape?.stroke === 'string' ? shape.stroke : '#334155',
        strokeWidth: shape?.strokeWidth ?? 2,
        labelPos: labelPosOf(ui),
      }
    }
    if (isConnector(ui)) return { ...(ui as any).data.conn }
    return undefined
  }

  /** 屏幕坐标 → 画板坐标 */
  clientToFrame(clientX: number, clientY: number) {
    const rect = (this.app.view as HTMLElement).getBoundingClientRect()
    return this.frame.getInnerPoint({ x: clientX - rect.left, y: clientY - rect.top })
  }

  /** 在画板可见区域中心添加流程图节点 */
  addFlowNode(key: string, at?: { x: number; y: number }) {
    const def = flowNodeData(key, 0, 0)
    const w = (def as any).width,
      h = (def as any).height
    let p = at
    if (!p) {
      const view = this.app.tree.getInnerPoint({ x: (this.app.width ?? 800) / 2, y: (this.app.height ?? 600) / 2 })
      p = { x: view.x - w / 2, y: view.y - h / 2 }
    }
    const ui = this.add(flowNodeData(key, p.x, p.y))
    // 选中一个节点时添加：自动放到它右侧并连线
    return ui
  }

  /** 修改流程图节点（图形填充 / 描边 / 文字） */
  setFlowNodeProps(props: { fill?: any; stroke?: string; strokeWidth?: number; text?: string; fontSize?: number; color?: string }) {
    for (const ui of this.selected.filter(isFlowNode)) {
      const shape = shapeOf(ui) as any,
        label = labelOf(ui) as any
      if (props.fill !== undefined && shape) shape.fill = props.fill
      if (props.stroke !== undefined && shape) shape.stroke = props.stroke
      if (props.strokeWidth !== undefined && shape) shape.strokeWidth = props.strokeWidth
      if (props.text !== undefined && label) label.text = props.text
      if (props.fontSize !== undefined && label) {
        label.fontSize = props.fontSize
        this.flow.layoutLabel(ui)
      }
      if (props.color !== undefined && label) label.fill = props.color
    }
    this.commit()
    this.emit('change')
  }

  private connectFromSide: import('./flow').Side | undefined

  setConnectMode(on: boolean) {
    this.connectMode = on
    this.connectFrom = null
    // 连线模式下不显示选择框，避免选择框挡住对节点的点击
    this.app.editor.cancel()
    if (!on) this.flow.showAnchors(null)
    if (on) this.setHandMode(false)
    this.emit('view')
  }

  private findFlowNode(t: any): IUI | null {
    for (let u = t; u && u !== this.frame; u = u.parent) if (isFlowNode(u)) return u
    return null
  }

  /** 指针下的流程节点：事件目标可能是编辑器的选择框（位于 sky 层），此时直接在画布内容中命中检测 */
  private flowNodeAt(e: PointerEvent): IUI | null {
    const direct = this.findFlowNode(e.target)
    if (direct) return direct
    const hit = (this.app.tree as any).pick?.({ x: e.x, y: e.y })
    return this.findFlowNode(hit?.target)
  }

  private onConnectTap(e: PointerEvent) {
    if (!this.connectMode) return
    const node = this.flowNodeAt(e)
    if (!node) {
      this.connectFrom = null
      this.emit('view')
      return
    }
    // 点在节点边缘附近时吸附到该边的连接点（固定出线 / 入线方向）
    const side = this.flow.nearestSide(node, { x: e.x, y: e.y })
    if (!this.connectFrom || this.connectFrom === node) {
      this.connectFrom = node
      this.connectFromSide = side
    } else {
      this.flow.connect(this.connectFrom, node, { fromSide: this.connectFromSide, toSide: side })
      this.connectFromSide = undefined
      // 每条连线都是「起点 → 终点」两次点击，连完重置，避免误连出反向线
      this.connectFrom = null
    }
    this.emit('view')
  }

  /** 连接选中的节点（按选择顺序依次相连） */
  connectSelected() {
    const nodes = this.selected.filter(isFlowNode)
    for (let i = 0; i < nodes.length - 1; i++) this.flow.connect(nodes[i], nodes[i + 1])
  }

  // ------------------------------------------------------------------ export

  async exportImage(filename: string, format: 'png' | 'jpg' | 'webp', pixelRatio = 2, quality = 0.92) {
    this.app.editor.cancel()
    const opts: any = { pixelRatio, quality }
    // 注意：export 的 fill 会替换画板自身背景，只在画板没有背景时补白底（JPG 不支持透明）
    if (format === 'jpg' && !this.frame.fill) opts.fill = '#ffffff'
    await this.frame.export(`${filename}.${format}`, opts)
  }

  async exportBlob(maxWidth = 360): Promise<Blob> {
    const scale = Math.min(1, maxWidth / (this.frame.width || maxWidth))
    const res: any = await this.frame.export('png', { blob: true, scale })
    return res.data as Blob
  }

  /** 页面缩略图（dataURL） */
  async exportThumb(maxWidth = 160): Promise<string> {
    const scale = Math.min(1, maxWidth / (this.frame.width || maxWidth))
    const res: any = await this.frame.export('jpg', { scale, quality: 0.7, ...(this.frame.fill ? {} : { fill: '#ffffff' }) })
    return res.data as string
  }

  async exportDataURL(pixelRatio = 1): Promise<string> {
    const res: any = await this.frame.export('png', { pixelRatio })
    return res.data as string
  }
}
