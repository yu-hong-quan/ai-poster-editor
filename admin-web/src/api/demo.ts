import type { AdminRecord, Overview, Section } from '../types'

const day = 86400
const now = Math.floor(Date.now() / 1000)
const docTypes = ['poster', 'ppt', 'flowchart'] as const
const categories = ['海报', '演示文稿', '流程图']
const titles = ['秋日咖啡上新', '品牌提案', '订单处理流程', '城市漫游计划', '年度工作汇报', '产品研发流程']

/** 只生成虚构内容，不读取平台数据库或真实个人信息。 */
function records(section: Section): AdminRecord[] {
  return Array.from({ length: 26 }, (_, index) => ({
    id: `${section}-${String(index + 1).padStart(3, '0')}`,
    title: section === 'users' ? `演示用户 ${index + 1}` : section === 'assets' ? `设计素材 ${index + 1}` : `${titles[index % titles.length]} ${index + 1}`,
    owner: `演示用户 ${index % 8 + 1}`,
    category: section === 'users' ? '平台注册用户' : section === 'assets' ? (index % 2 ? '用户上传' : 'AI 生成') : categories[index % 3]!,
    status: section === 'users' ? '已注册' : section === 'templates' ? '个人模板' : section === 'assets' ? '已存储' : index % 3 ? '未分享' : '已分享',
    created_at: now - index * day,
    doc_type: section === 'works' || section === 'templates' ? docTypes[index % 3] : undefined,
    description: '此条为项目初始化使用的虚构演示记录，仅供查看布局、筛选与详情交互。',
  }))
}

/** 异步接口边界便于后续替换为管理 API；页面保留加载与失败状态。 */
export async function listDemoRecords(section: Section): Promise<AdminRecord[]> {
  return records(section)
}

/** 演示图表保持 PV ≥ UV；日期随本机时间滚动，不代表真实访问统计。 */
export async function getDemoOverview(): Promise<Overview> {
  return {
    users: 1286, works: 8432, templates: 326, assets: 2910,
    recent: [132, 168, 145, 213, 187, 256, 298].map((uv, i) => ({
      day: new Date((now - (6 - i) * day) * 1000).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }),
      uv, pv: Math.round(uv * 1.8),
    })),
  }
}
