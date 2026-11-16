/**
 * 增量撤销 / 重做栈。
 *
 * 只完整保存“当前”快照（整张画板的 JSON 字符串），历史中的每一步只记录与相邻状态的差异：
 * 一次编辑通常只改动 JSON 中很小的一段，用“公共前缀 + 公共后缀”求出中间被替换的片段即可，
 * 内存占用从「步数 × 整页大小」降到「整页大小 + 每步改动量」。
 */
export interface Patch {
  /** 起始位置 */
  s: number
  /** 删除的字符数 */
  d: number
  /** 插入的文本 */
  t: string
}

/** 求从 a 变为 b 的补丁 */
export function diffText(a: string, b: string): Patch {
  const max = Math.min(a.length, b.length)
  let p = 0
  while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++
  let q = 0
  while (q < max - p && a.charCodeAt(a.length - 1 - q) === b.charCodeAt(b.length - 1 - q)) q++
  return { s: p, d: a.length - p - q, t: b.slice(p, b.length - q) }
}

export function applyPatch(a: string, p: Patch): string {
  return a.slice(0, p.s) + p.t + a.slice(p.s + p.d)
}

interface Step {
  /** 上一状态 → 本状态 */
  fwd: Patch
  /** 本状态 → 上一状态 */
  back: Patch
  /** 操作说明（如“移动 文字「标题」”） */
  label: string
  /** 操作时间 */
  time: number
}

/** 操作记录中的一项（index 0 为最早保留的状态） */
export interface HistoryEntry {
  label: string
  time: number
}

export class History {
  private steps: Step[] = []
  /** 已应用的步数（0 = 最早保留的状态） */
  private pos = 0
  private cur: string | undefined
  /** 最早保留状态的说明 / 时间 */
  private base: HistoryEntry = { label: '打开', time: Date.now() }
  constructor(private limit = 200) {}

  reset(snapshot: string, label = '打开') {
    this.steps = []
    this.pos = 0
    this.cur = snapshot
    this.base = { label, time: Date.now() }
  }

  get current(): string | undefined {
    return this.cur
  }

  /** 记录新状态；与当前一致则忽略。返回是否真的记录了 */
  push(snapshot: string, label = '编辑'): boolean {
    if (this.cur === undefined) {
      this.reset(snapshot)
      return true
    }
    if (snapshot === this.cur) return false
    this.steps.length = this.pos
    this.steps.push({ fwd: diffText(this.cur, snapshot), back: diffText(snapshot, this.cur), label, time: Date.now() })
    this.pos++
    if (this.steps.length > this.limit) {
      const first = this.steps.shift()!
      this.base = { label: first.label, time: first.time }
      this.pos--
    }
    this.cur = snapshot
    return true
  }

  /** 用新快照替换当前状态（恢复后序列化可能有细微差异），同时修正相邻两步的补丁 */
  replaceCurrent(snapshot: string) {
    if (this.cur === undefined || snapshot === this.cur) {
      this.cur = snapshot
      return
    }
    const old = this.cur
    if (this.pos > 0) {
      const prev = applyPatch(old, this.steps[this.pos - 1].back)
      this.steps[this.pos - 1] = { ...this.steps[this.pos - 1], fwd: diffText(prev, snapshot), back: diffText(snapshot, prev) }
    }
    if (this.pos < this.steps.length) {
      const next = applyPatch(old, this.steps[this.pos].fwd)
      this.steps[this.pos] = { ...this.steps[this.pos], fwd: diffText(snapshot, next), back: diffText(next, snapshot) }
    }
    this.cur = snapshot
  }

  get canUndo() {
    return this.pos > 0
  }
  get canRedo() {
    return this.pos < this.steps.length
  }

  undo(): string | undefined {
    if (!this.canUndo || this.cur === undefined) return undefined
    this.cur = applyPatch(this.cur, this.steps[--this.pos].back)
    return this.cur
  }

  redo(): string | undefined {
    if (!this.canRedo || this.cur === undefined) return undefined
    this.cur = applyPatch(this.cur, this.steps[this.pos++].fwd)
    return this.cur
  }

  /** 当前所处的位置（0 = 最早保留的状态，与 entries 下标对应） */
  get position() {
    return this.pos
  }

  /** 全部操作记录：[最早状态, 第 1 步, 第 2 步, ...]，position 之后的为可重做的步骤 */
  get entries(): HistoryEntry[] {
    return [this.base, ...this.steps.map((s) => ({ label: s.label, time: s.time }))]
  }

  /** 跳到第 index 项记录对应的状态 */
  goto(index: number): string | undefined {
    if (this.cur === undefined) return undefined
    const to = Math.max(0, Math.min(this.steps.length, index))
    if (to === this.pos) return undefined
    while (this.pos > to) this.cur = applyPatch(this.cur, this.steps[--this.pos].back)
    while (this.pos < to) this.cur = applyPatch(this.cur, this.steps[this.pos++].fwd)
    return this.cur
  }

  /** 历史占用的字符数（当前快照 + 全部补丁），用于调试 / 统计 */
  get size() {
    return (this.cur?.length ?? 0) + this.steps.reduce((n, s) => n + s.fwd.t.length + s.back.t.length + 24, 0)
  }
}
