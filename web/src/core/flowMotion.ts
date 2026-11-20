/** 连线动画持久化参数；运行时偏移和播放位置不写入作品及撤销历史。 */
export interface FlowMotion {
  enabled: boolean
  direction: 'forward' | 'reverse'
  speed: 'slow' | 'normal' | 'fast'
  color: string
}
export const DEFAULT_FLOW_MOTION: FlowMotion = { enabled: false, direction: 'forward', speed: 'normal', color: '#38bdf8' }

/** 兼容旧作品和不完整导入，避免非法参数导致动画异常或无限快循环。 */
export function normalizeFlowMotion(value?: Partial<FlowMotion> | null): FlowMotion {
  return {
    enabled: value?.enabled === true,
    direction: value?.direction === 'reverse' ? 'reverse' : 'forward',
    speed: value?.speed === 'slow' || value?.speed === 'fast' ? value.speed : 'normal',
    color: typeof value?.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : DEFAULT_FLOW_MOTION.color,
  }
}

/** 移动一个虚线周期后无缝循环，正向始终按连线起点到终点流动。 */
export function flowMotionTiming(value: FlowMotion, cycle: number) {
  return { offset: cycle * (value.direction === 'reverse' ? 1 : -1), duration: { slow: 1.6, normal: .8, fast: .4 }[value.speed] }
}
