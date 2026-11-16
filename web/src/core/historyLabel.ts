/**
 * 操作记录的文字说明：比较前后两份画板 JSON，推断这一步做了什么（添加 / 删除 / 移动 / 改颜色…）。
 * 只用于展示，推断不出具体操作时返回笼统的“编辑”。
 */

type Json = Record<string, any>

const TAG_NAMES: Record<string, string> = {
  Text: '文字',
  Image: '图片',
  Rect: '矩形',
  Ellipse: '椭圆',
  Star: '星形',
  Polygon: '多边形',
  Line: '线条',
  Path: '路径',
  Pen: '画笔',
  Group: '分组',
  Box: '容器',
  Frame: '画板',
}

/** 元素在记录里的显示名，如：文字「就差一个旅游搭子」、图片、分组 1 */
export function elementName(j: Json): string {
  if (j.tag === 'Text') {
    const t = String(j.text ?? '').replace(/\s+/g, ' ').trim()
    return t ? `文字「${t.length > 10 ? t.slice(0, 10) + '…' : t}」` : '文字'
  }
  if (j.name && typeof j.name === 'string') return j.name
  return TAG_NAMES[j.tag] ?? '元素'
}

/** 属性 → 操作动词（按优先级排列，命中靠前的优先） */
const KEY_VERBS: [string[], string | ((a: Json, b: Json) => string)][] = [
  [['locked'], (_a, b) => (b.locked ? '锁定' : '解锁')],
  [['visible'], (_a, b) => (b.visible === false ? '隐藏' : '显示')],
  [['text'], '编辑文字'],
  [['name'], '重命名'],
  [['rotation', 'skewX', 'skewY'], '旋转'],
  [['width', 'height', 'scaleX', 'scaleY', 'points', 'path'], '调整大小'],
  [['x', 'y'], '移动'],
  [['fontSize', 'fontFamily', 'fontWeight', 'italic', 'textAlign', 'verticalAlign', 'lineHeight', 'letterSpacing', 'textDecoration', 'textCase'], '修改文字样式'],
  [['fill'], '修改填充'],
  [['stroke', 'strokeWidth', 'dashPattern', 'strokeAlign'], '修改描边'],
  [['opacity'], '修改透明度'],
  [['shadow', 'innerShadow'], '修改阴影'],
  [['blur'], '修改模糊'],
  [['cornerRadius'], '修改圆角'],
  [['url'], '替换图片'],
]

function changedKeys(a: Json, b: Json): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
}

/** 描述同一个元素从 a 变成 b：返回 [动词, 元素名] */
function describeElement(a: Json, b: Json): [string, string] {
  const keys = changedKeys(a, b)
  // 分组内部的改动：定位到具体子元素
  if (keys.length === 1 && keys[0] === 'children' && Array.isArray(a.children) && Array.isArray(b.children)) {
    const inner = describeChildren(a.children, b.children)
    if (inner) return inner
  }
  for (const [ks, verb] of KEY_VERBS) {
    if (keys.some((k) => ks.includes(k))) {
      // 移动和缩放同时发生（拖拽角点）时归为“调整大小”，上面的顺序已保证
      return [typeof verb === 'string' ? verb : verb(a, b), elementName(b)]
    }
  }
  return ['修改', elementName(b)]
}

/** 比较两组子元素，返回 [动词, 对象] ；无变化返回 null */
function describeChildren(prev: Json[], next: Json[]): [string, string] | null {
  const ps = prev.map((c) => JSON.stringify(c))
  const ns = next.map((c) => JSON.stringify(c))

  // 多重集合差：新增 / 移除
  const count = new Map<string, number>()
  ps.forEach((s) => count.set(s, (count.get(s) ?? 0) + 1))
  const added: number[] = []
  ns.forEach((s, i) => {
    const n = count.get(s) ?? 0
    if (n > 0) count.set(s, n - 1)
    else added.push(i)
  })
  const removedSet = new Map(count)
  const removed: number[] = []
  ps.forEach((s, i) => {
    const n = removedSet.get(s) ?? 0
    if (n > 0) {
      removedSet.set(s, n - 1)
      removed.push(i)
    }
  })

  if (!added.length && !removed.length) {
    return ps.join('\u0000') === ns.join('\u0000') ? null : ['调整图层顺序', '']
  }
  const nameOf = (list: Json[], idx: number[]) => (idx.length === 1 ? elementName(list[idx[0]]) : `${idx.length} 个元素`)

  if (added.length && !removed.length) return ['添加', nameOf(next, added)]
  if (removed.length && !added.length) return ['删除', nameOf(prev, removed)]

  // 多个元素 → 一个分组：成组；一个分组 → 多个元素：解散分组
  if (added.length === 1 && removed.length >= 1 && next[added[0]].tag === 'Group' && prev.length - removed.length === next.length - 1) {
    const g = next[added[0]]
    if ((g.children?.length ?? 0) === removed.length && removed.length > 1) return ['成组', elementName(g)]
  }
  if (removed.length === 1 && added.length > 1 && prev[removed[0]].tag === 'Group') return ['解散分组', elementName(prev[removed[0]])]

  // 数量不变：按位置一一对应，视为修改
  if (added.length === removed.length && prev.length === next.length) {
    const pairs = added.map((i) => [prev[i], next[i]] as const).filter(([a, b]) => a && b && a.tag === b.tag)
    if (pairs.length === added.length) {
      const descs = pairs.map(([a, b]) => describeElement(a, b))
      if (descs.length === 1) return descs[0]
      const verbs = new Set(descs.map((d) => d[0]))
      return [verbs.size === 1 ? descs[0][0] : '修改', `${descs.length} 个元素`]
    }
  }
  if (added.length === 1 && removed.length === 1) {
    const a = prev[removed[0]],
      b = next[added[0]]
    if (a.tag !== b.tag) return ['替换', `${elementName(a)} 为 ${elementName(b)}`]
    return describeElement(a, b)
  }
  return ['编辑', `${Math.max(added.length, removed.length)} 个元素`]
}

/** 描述画板从 prev 变为 next 的这一步操作 */
export function describeChange(prev: Json | null, next: Json): string {
  if (!prev) return '编辑'
  const { children: pc = [], ...pf } = prev
  const { children: nc = [], ...nf } = next
  const inner = describeChildren(pc, nc)
  if (inner) return inner[1] ? `${inner[0]} ${inner[1]}` : inner[0]
  const keys = changedKeys(pf, nf)
  if (keys.some((k) => k === 'width' || k === 'height')) return '修改画布尺寸'
  if (keys.some((k) => k === 'fill')) return '修改画布背景'
  return '编辑'
}
