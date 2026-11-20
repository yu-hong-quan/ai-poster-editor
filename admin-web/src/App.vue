<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowRight, Fold, Refresh } from '@element-plus/icons-vue'
import { pages, readSection } from './config/navigation'
import OverviewView from './views/OverviewView.vue'
import { clearSession, hasPermission, restoreSession, session } from './stores/session'
import { adminApi } from './api/admin'
import LoginView from './views/LoginView.vue'
import ManagedDesignsView from './views/ManagedDesignsView.vue'
import ResourcesView from './views/ResourcesView.vue'
import SystemManagementView from './views/SystemManagementView.vue'
import ThemeSwitch from './components/ThemeSwitch.vue'
import AdminNavigation from './components/AdminNavigation.vue'
import { ElMessage } from 'element-plus'

const section = ref(readSection())
const brandIcon = `${import.meta.env.BASE_URL}icon.svg`
const collapsed = ref(false)
const revision = ref(0)
const current = computed(() => ({ ...pages[section.value], title: session.admin?.menus.find(item => item.route === section.value)?.name || pages[section.value].title }))
const visibleMenus = computed(() => session.admin?.menus || [])
const canVisit = computed(() => hasPermission(current.value.permission) && visibleMenus.value.some(item => item.route === section.value))
const syncRoute = () => { section.value = readSection() }
onMounted(() => { void restoreSession(adminApi.me) })
window.addEventListener('hashchange', syncRoute)
onUnmounted(() => window.removeEventListener('hashchange', syncRoute))
/** 登录或更新自身授权后回到可访问页面，手动越权地址仍显示无权限。 */
function goAvailable() {
  const menu = visibleMenus.value.find(item => item.route)
  if (menu?.route) { location.hash = `/${menu.route}`; section.value = menu.route }
}
watch(() => session.admin, () => { if (session.admin && !canVisit.value) goAvailable() })
async function logout() {
  try { await adminApi.logout(); clearSession() }
  catch (e) { ElMessage.error(e instanceof Error ? e.message : '退出失败') }
}
</script>

<template>
  <div v-if="!session.ready" class="session-state" role="status"><el-icon class="is-loading" :size="26"><Refresh /></el-icon><p>正在恢复登录状态…</p></div>
  <div v-else-if="session.token && !session.admin" class="session-state"><el-result icon="error" title="暂时无法验证登录状态" :sub-title="session.restoreError"><template #extra><el-button type="primary" @click="restoreSession(adminApi.me)">重试</el-button><el-button @click="clearSession">重新登录</el-button></template></el-result></div>
  <LoginView v-else-if="!session.token" />
  <div v-else class="app-shell" :class="{ collapsed }">
    <aside class="sidebar"><a class="brand" href="#/overview" aria-label="绘境管理后台首页"><img :src="brandIcon" alt="" width="36" height="36" /><div class="brand-name">绘境<span>管理后台</span></div></a><div class="nav-caption">工作空间</div><nav aria-label="后台主导航"><AdminNavigation :items="visibleMenus" :section="section" :collapsed="collapsed" /></nav></aside>
    <div class="workspace">
      <header class="topbar"><el-button text circle :aria-label="collapsed ? '展开侧栏' : '收起侧栏'" :aria-expanded="!collapsed" @click="collapsed = !collapsed"><el-icon :size="20"><Fold /></el-icon></el-button><div class="breadcrumb">绘境管理后台<el-icon><ArrowRight /></el-icon><span>{{ current.title }}</span></div><div class="topbar-right"><ThemeSwitch /><span class="viewer-name">{{ session.admin?.nickname || session.admin?.account }}</span><el-button text @click="logout">退出</el-button></div></header>
      <main id="main-content"><div class="page-heading"><div><h1>{{ current.title }}</h1><p>{{ current.subtitle }}</p></div><el-button :icon="Refresh" @click="revision++">刷新</el-button></div>
        <el-result v-if="!canVisit" icon="warning" title="暂无访问权限" sub-title="请联系管理员分配相应角色和菜单权限。"><template #extra><el-button v-if="visibleMenus.some(item => item.route)" @click="goAvailable">返回可访问页面</el-button></template></el-result>
        <OverviewView v-else-if="section === 'overview'" :key="`overview-${revision}`" />
        <ManagedDesignsView v-else-if="section === 'users' || section === 'works'" :key="`${section}-${revision}`" :section="section" />
        <ResourcesView v-else-if="section === 'templates' || section === 'assets'" :key="`${section}-${revision}`" :section="section" />
        <SystemManagementView v-else :key="`${section}-${revision}`" :section="section" />
        <footer>绘境 Huijing · 让每一个好想法，成为好设计。</footer>
      </main>
    </div>
  </div>
</template>
