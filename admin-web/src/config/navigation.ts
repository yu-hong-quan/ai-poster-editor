import { DataAnalysis, User, Picture, Files, FolderOpened, Menu, UserFilled, Avatar, Key, Setting } from '@element-plus/icons-vue'
import type { Section } from '../types'

/** 页面组件为固定白名单，菜单仅控制名称、层级、排序与可见性，不执行服务端下发的脚本。 */
export const pages = {
  overview: { title: '运营概览', subtitle: '了解平台的用户、设计和访问情况。', permission: 'dashboard:read' },
  users: { title: '用户管理', subtitle: '查看平台账号与创作情况。', permission: 'users:read' },
  works: { title: '作品管理', subtitle: '统一查看海报、演示文稿与流程图。', permission: 'works:read' },
  templates: { title: '模板管理', subtitle: '查看用户保存的设计模板。', permission: 'templates:read' },
  assets: { title: '素材管理', subtitle: '查看上传素材与 AI 生成资源。', permission: 'assets:read' },
  menus: { title: '菜单管理', subtitle: '维护后台导航层级、顺序和访问权限。', permission: 'system:menus:read' },
  admins: { title: '后台用户管理', subtitle: '管理后台账号、登录状态和角色分配。', permission: 'system:admins:read' },
  roles: { title: '角色管理', subtitle: '按职责组织角色并分配操作权限。', permission: 'system:roles:read' },
  permissions: { title: '权限管理', subtitle: '维护页面与业务操作的权限定义。', permission: 'system:permissions:read' },
} as const
const icons = { DataAnalysis, User, Picture, Files, FolderOpened, Menu, UserFilled, Avatar, Key, Setting }
export function menuIcon(name: string) { return icons[name as keyof typeof icons] || Menu }
export function readSection(): Section {
  const key = location.hash.replace(/^#\/?/, '')
  return Object.hasOwn(pages, key) ? key as Section : 'overview'
}
