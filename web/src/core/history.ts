/** 基于快照的撤销/重做栈（每个快照是整张画板的 JSON 字符串） */
export class History {
  private stack: string[] = []
  private index = -1
  constructor(private limit = 80) {}

  reset(snapshot: string) {
    this.stack = [snapshot]
    this.index = 0
  }

  get current(): string | undefined {
    return this.stack[this.index]
  }

  /** 记录新状态；与当前一致则忽略。返回是否真的记录了 */
  push(snapshot: string): boolean {
    if (snapshot === this.current) return false
    this.stack = this.stack.slice(0, this.index + 1)
    this.stack.push(snapshot)
    if (this.stack.length > this.limit) this.stack.shift()
    this.index = this.stack.length - 1
    return true
  }

  /** 用新快照替换当前位置（恢复后序列化可能有细微差异，用它同步而不产生新记录） */
  replaceCurrent(snapshot: string) {
    if (this.index >= 0) this.stack[this.index] = snapshot
  }

  get canUndo() {
    return this.index > 0
  }
  get canRedo() {
    return this.index < this.stack.length - 1
  }

  undo(): string | undefined {
    if (!this.canUndo) return undefined
    return this.stack[--this.index]
  }

  redo(): string | undefined {
    if (!this.canRedo) return undefined
    return this.stack[++this.index]
  }
}
