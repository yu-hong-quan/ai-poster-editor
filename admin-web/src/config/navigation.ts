import { DataAnalysis, User, Picture, Files, FolderOpened, MagicStick, Setting } from '@element-plus/icons-vue'
import type { Section } from '../types'

/** 菜单和地址共用同一份定义，避免标题与页面映射漂移。 */
export const navigation = [
  { key: 'overview', title: '运营概览', subtitle: '从创作到分享，了解绘境的每一步。', icon: DataAnalysis },
  { key: 'users', title: '用户管理', subtitle: '查看平台账号与创作情况。', icon: User },
  { key: 'works', title: '作品管理', subtitle: '统一查看海报、演示文稿与流程图。', icon: Picture },
  { key: 'templates', title: '模板管理', subtitle: '整理设计资源，规划官方模板发布流程。', icon: Files },
  { key: 'assets', title: '素材管理', subtitle: '查看上传素材与 AI 生成资源。', icon: FolderOpened },
  { key: 'ai', title: 'AI 管理', subtitle: '梳理能力开放、内测名单与调用监控。', icon: MagicStick },
  { key: 'system', title: '系统管理', subtitle: '管理员权限、审计与运行配置建设清单。', icon: Setting },
] as const

/** 沿用平台的 hash 地址习惯；未知路径归一到概览。 */
export function readSection(): Section {
  const key = location.hash.replace(/^#\/?/, '')
  return navigation.find(item => item.key === key)?.key || 'overview'
}
