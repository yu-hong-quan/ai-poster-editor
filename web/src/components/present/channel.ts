import type { PresentSlide } from '@/core/pptAnim'

/** 放映窗口与演讲者视图窗口之间的同步通道（同源窗口间的 BroadcastChannel） */
export const PRESENT_CHANNEL = 'huijing-present'

export type PresentMsg =
  /** 放映 → 演讲者：当前状态；slides 只在首次 / 演讲者窗口刚打开时发送 */
  | { type: 'state'; index: number; step: number; startedAt: number; slides?: PresentSlide[] }
  | { type: 'end' }
  /** 演讲者 → 放映 */
  | { type: 'hello' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goto'; index: number }
  | { type: 'stop' }
