/**
 * 图标库：Tabler Icons（https://tabler.io/icons，MIT License），约 6500 个图标（线性 + 实心）。
 * 数据来自 npm 包 @iconify-json/tabler，首次打开图标库时按需加载（单独打包，不影响首屏）。
 * 每个图标的多个 SVG 子元素合并为一条 path，加入画布后是可改色、可缩放的矢量图形。
 */
export interface LibIcon {
  /** 英文名，如 heart、user-check */
  name: string
  d: string
  /** true 为实心（填充）图标，false 为线性（描边）图标 */
  fill: boolean
}

let cache: Promise<LibIcon[]> | null = null

const attr = (s: string, k: string) => s.match(new RegExp(`\\s${k}="([^"]*)"`))?.[1]

/** 把 circle / rect / ellipse / line 等转换为 path 数据 */
function shapeToPath(tag: string, s: string): string {
  const n = (k: string) => parseFloat(attr(s, k) ?? '0')
  if (tag === 'path') return attr(s, 'd') ?? ''
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = n('cx'), cy = n('cy')
    const rx = tag === 'circle' ? n('r') : n('rx')
    const ry = tag === 'circle' ? n('r') : n('ry')
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`
  }
  if (tag === 'rect') {
    const x = n('x'), y = n('y'), w = n('width'), h = n('height'), r = Math.min(n('rx'), w / 2, h / 2)
    if (!r) return `M${x} ${y}h${w}v${h}h${-w}z`
    return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
  }
  if (tag === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`
  if (tag === 'polyline' || tag === 'polygon') {
    const pts = (attr(s, 'points') ?? '').trim().split(/[\s,]+/).map(Number)
    let d = ''
    for (let i = 0; i + 1 < pts.length; i += 2) d += `${i ? 'L' : 'M'}${pts[i]} ${pts[i + 1]}`
    return tag === 'polygon' ? d + 'z' : d
  }
  return ''
}

function convert(name: string, body: string): LibIcon | null {
  if (body.includes('<defs') || body.includes('<use')) return null
  const parts: string[] = []
  for (const m of body.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*)\/?>/g)) {
    const d = shapeToPath(m[1], m[2])
    if (d) parts.push(d)
  }
  if (!parts.length) return null
  const stroked = /stroke="currentColor"/.test(body)
  return { name, d: parts.join(''), fill: !stroked }
}

/** 加载全部图标（只解析一次） */
export function loadIconLibrary(): Promise<LibIcon[]> {
  if (!cache) {
    cache = import('@iconify-json/tabler/icons.json').then((mod) => {
      const data = (mod as any).default ?? mod
      const list: LibIcon[] = []
      for (const [name, v] of Object.entries<any>(data.icons)) {
        const icon = convert(name, v.body)
        if (icon) list.push(icon)
      }
      return list
    })
    cache.catch(() => (cache = null))
  }
  return cache
}

/** 常用中文词 → 英文图标关键词，用于中文搜索 */
const CN: Record<string, string[]> = {
  电话: ['phone'], 手机: ['device-mobile'], 邮件: ['mail'], 邮箱: ['mail'], 信封: ['mail'], 消息: ['message'], 聊天: ['message', 'messages'],
  用户: ['user'], 人: ['user'], 团队: ['users'], 朋友: ['friends'], 家: ['home'], 首页: ['home'], 房子: ['home', 'building'], 建筑: ['building'],
  设置: ['settings'], 齿轮: ['settings'], 搜索: ['search'], 放大镜: ['search', 'zoom'], 心: ['heart'], 爱心: ['heart'], 喜欢: ['heart', 'thumb-up'], 点赞: ['thumb-up'],
  星: ['star'], 星星: ['star'], 收藏: ['star', 'bookmark'], 书签: ['bookmark'], 礼物: ['gift'], 购物车: ['shopping-cart'], 购物: ['shopping'], 购物袋: ['shopping-bag'],
  钱: ['cash', 'coin', 'currency'], 金币: ['coin'], 人民币: ['currency-yuan'], 美元: ['currency-dollar'], 钱包: ['wallet'], 信用卡: ['credit-card'], 支付: ['credit-card', 'wallet'],
  日历: ['calendar'], 日期: ['calendar'], 时间: ['clock'], 时钟: ['clock'], 闹钟: ['alarm'], 定位: ['map-pin'], 地点: ['map-pin'], 地图: ['map'], 导航: ['navigation'],
  相机: ['camera'], 照片: ['photo'], 图片: ['photo'], 视频: ['video'], 音乐: ['music'], 麦克风: ['microphone'], 耳机: ['headphones'], 播放: ['player-play'], 暂停: ['player-pause'],
  文件: ['file'], 文档: ['file-text'], 文件夹: ['folder'], 下载: ['download'], 上传: ['upload'], 分享: ['share'], 链接: ['link'], 云: ['cloud'], 锁: ['lock'], 安全: ['shield', 'lock'],
  盾牌: ['shield'], 钥匙: ['key'], 警告: ['alert'], 提示: ['info', 'bulb'], 信息: ['info'], 帮助: ['help'], 问号: ['question', 'help'], 对勾: ['check'], 勾: ['check'], 正确: ['check'],
  关闭: ['x'], 错误: ['x', 'alert'], 加: ['plus'], 减: ['minus'], 箭头: ['arrow'], 向上: ['arrow-up'], 向下: ['arrow-down'], 向左: ['arrow-left'], 向右: ['arrow-right'],
  刷新: ['refresh'], 编辑: ['edit', 'pencil'], 笔: ['pencil', 'pen'], 删除: ['trash'], 垃圾桶: ['trash'], 复制: ['copy'], 剪刀: ['scissors'], 打印: ['printer'],
  灯泡: ['bulb'], 创意: ['bulb'], 火箭: ['rocket'], 增长: ['trending-up', 'chart'], 图表: ['chart'], 柱状图: ['chart-bar'], 饼图: ['chart-pie'], 折线图: ['chart-line'], 数据: ['chart', 'database'],
  数据库: ['database'], 服务器: ['server'], 电脑: ['device-desktop'], 笔记本: ['device-laptop'], 平板: ['device-tablet'], 代码: ['code'], 网络: ['world', 'network'], 地球: ['world'], 无线: ['wifi'],
  蓝牙: ['bluetooth'], 电池: ['battery'], 电源: ['power'], 闪电: ['bolt'], 火: ['flame'], 水: ['droplet'], 太阳: ['sun'], 月亮: ['moon'], 天气: ['cloud', 'sun'], 雨: ['cloud-rain'], 雪: ['snowflake'],
  树: ['tree'], 叶子: ['leaf'], 植物: ['plant'], 花: ['flower'], 动物: ['paw'], 猫: ['cat'], 狗: ['dog'], 鱼: ['fish'], 鸟: ['feather'], 汽车: ['car'], 车: ['car'], 公交: ['bus'],
  飞机: ['plane'], 火车: ['train'], 自行车: ['bike'], 船: ['ship'], 旅行: ['luggage', 'plane'], 酒店: ['building', 'bed'], 床: ['bed'], 餐厅: ['tools-kitchen'], 美食: ['tools-kitchen', 'pizza'],
  咖啡: ['coffee'], 蛋糕: ['cake'], 披萨: ['pizza'], 酒: ['glass', 'beer'], 啤酒: ['beer'], 奖杯: ['trophy'], 奖牌: ['medal'], 皇冠: ['crown'], 旗帜: ['flag'], 目标: ['target'],
  学习: ['school', 'book'], 学校: ['school'], 书: ['book'], 教育: ['school'], 医院: ['building-hospital'], 医疗: ['first-aid-kit', 'stethoscope'], 健康: ['heartbeat'], 运动: ['run', 'ball'],
  足球: ['ball-football'], 篮球: ['ball-basketball'], 游戏: ['device-gamepad'], 工具: ['tool'], 扳手: ['tool'], 锤子: ['hammer'], 工厂: ['building-factory'], 仓库: ['building-warehouse'],
  卡车: ['truck'], 物流: ['truck'], 快递: ['truck', 'package'], 包裹: ['package'], 盒子: ['box'], 标签: ['tag'], 优惠券: ['ticket', 'discount'], 折扣: ['discount'], 票: ['ticket'],
  喇叭: ['speakerphone'], 公告: ['speakerphone'], 铃铛: ['bell'], 通知: ['bell'], 眼睛: ['eye'], 隐藏: ['eye-off'], 笑脸: ['mood-smile'], 表情: ['mood'], 微笑: ['mood-smile'],
  握手: ['heart-handshake'], 合作: ['heart-handshake', 'users'], 品牌: ['brand'], 微信: ['brand-wechat'], 微博: ['brand-weibo'], 抖音: ['brand-tiktok'], 二维码: ['qrcode'], 条形码: ['barcode'],
}

/** 搜索：英文按名称匹配，中文先映射为英文关键词 */
export function searchIcons(list: LibIcon[], q: string, style: 'all' | 'outline' | 'filled' = 'all'): LibIcon[] {
  const byStyle = style === 'all' ? list : list.filter((i) => (style === 'filled' ? i.fill : !i.fill))
  const query = q.trim().toLowerCase()
  if (!query) return byStyle
  if (/[一-龥]/.test(query)) {
    const words = new Set<string>()
    for (const [cn, en] of Object.entries(CN)) if (query.includes(cn) || cn.includes(query)) en.forEach((w) => words.add(w))
    if (!words.size) return []
    // 排序：名称完全一致 > 以关键词开头 > 包含关键词
    const score = (name: string) => {
      let best = 0
      for (const w of words) best = Math.max(best, name === w ? 3 : name.startsWith(w + '-') ? 2 : name.includes(w) ? 1 : 0)
      return best
    }
    return byStyle
      .map((i) => ({ i, s: score(i.name) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.i)
  }
  const tokens = query.split(/\s+/)
  return byStyle.filter((i) => tokens.every((t) => i.name.includes(t)))
}
