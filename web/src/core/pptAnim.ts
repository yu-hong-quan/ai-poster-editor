/**
 * PPT 放映效果：
 * - 元素进入动画：保存在元素的 data.anim = { effect, order }，放映时按 order 依次点击出现；
 * - 页面切换效果：保存在画板（Frame）的 data.transition。
 * 这些信息随作品 JSON 一起保存；导出 PPTX 时不包含（pptxgenjs 不支持动画）。
 */
export type AnimEffect = 'fade' | 'flyUp' | 'flyLeft' | 'flyRight' | 'zoom' | 'wipe'
export type TransitionEffect = 'none' | 'fade' | 'slide' | 'zoom' | 'cover'

export const ANIM_EFFECTS: { value: AnimEffect; label: string }[] = [
  { value: 'fade', label: '淡入' },
  { value: 'flyUp', label: '从下方飞入' },
  { value: 'flyLeft', label: '从左侧飞入' },
  { value: 'flyRight', label: '从右侧飞入' },
  { value: 'zoom', label: '缩放' },
  { value: 'wipe', label: '擦除' },
]

export const TRANSITIONS: { value: TransitionEffect; label: string }[] = [
  { value: 'none', label: '无' },
  { value: 'fade', label: '淡入淡出' },
  { value: 'slide', label: '推入' },
  { value: 'zoom', label: '缩放' },
  { value: 'cover', label: '覆盖' },
]

export interface ElementAnim {
  effect: AnimEffect
  order: number
}

/** 放映用的一页：底图（不含动画元素）+ 依次出现的动画元素图片（位置为百分比） */
export interface PresentSlide {
  src: string
  name: string
  notes: string
  width: number
  height: number
  transition: TransitionEffect
  anims: { src: string; effect: AnimEffect; x: number; y: number; w: number; h: number }[]
}
