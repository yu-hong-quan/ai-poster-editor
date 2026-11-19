<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { ArrowRight, Fold, Refresh } from '@element-plus/icons-vue'
import { navigation, readSection } from './config/navigation'
import OverviewView from './views/OverviewView.vue'
import RecordsView from './views/RecordsView.vue'
import RoadmapView from './views/RoadmapView.vue'
import type { Section } from './types'
import { session } from './stores/session'
import { adminApi } from './api/admin'
import LoginView from './views/LoginView.vue'
import ManagedDesignsView from './views/ManagedDesignsView.vue'
import ResourcesView from './views/ResourcesView.vue'
import { ElMessage } from 'element-plus'

const section = ref<Section>(readSection())
const brandIcon = `${import.meta.env.BASE_URL}icon.svg`
const collapsed = ref(false)
const revision = ref(0)
const current = computed(() => navigation.find(item => item.key === section.value)!)
const syncRoute = () => { section.value = readSection() }
window.addEventListener('hashchange', syncRoute)
onUnmounted(() => window.removeEventListener('hashchange', syncRoute))
/** 真实退出撤销服务端会话；失败时不假装已经注销。 */
async function logout() {
  try {
    if (session.token) await adminApi.logout()
    session.token = ''; session.admin = null; session.demo = false
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '退出失败') }
}
</script>

<template>
  <LoginView v-if="!session.token && !session.demo" />
  <div v-else class="app-shell" :class="{ collapsed }">
    <aside class="sidebar">
      <a class="brand" href="#/overview" aria-label="绘境管理后台首页">
        <img :src="brandIcon" alt="" width="36" height="36" />
        <div class="brand-name">绘境<span>管理后台</span></div>
      </a>
      <div class="nav-caption">工作空间</div>
      <nav aria-label="后台主导航">
        <a v-for="item in navigation" :key="item.key" :href="`#/${item.key}`" class="nav-link"
          :class="{ active: section === item.key }" :aria-current="section === item.key ? 'page' : undefined" :title="item.title">
          <el-icon :size="19"><component :is="item.icon" /></el-icon><span>{{ item.title }}</span>
        </a>
      </nav>
      <div class="sidebar-note"><span class="status-dot"></span><span>项目初始化 · v0.1.0</span></div>
    </aside>

    <div class="workspace">
      <header class="topbar">
        <el-button text circle :aria-label="collapsed ? '展开侧栏' : '收起侧栏'" :aria-expanded="!collapsed" @click="collapsed = !collapsed"><el-icon :size="20"><Fold /></el-icon></el-button>
        <div class="breadcrumb">绘境管理后台<el-icon><ArrowRight /></el-icon><span>{{ current.title }}</span></div>
        <div class="topbar-right"><el-tag :type="session.demo ? 'warning' : 'success'" effect="plain">{{ session.demo ? '演示环境' : '真实数据' }}</el-tag><span class="viewer-name">{{ session.admin?.account || '访客预览' }}</span><el-button text @click="logout">{{ session.demo ? '返回登录' : '退出' }}</el-button></div>
      </header>
      <main id="main-content">
        <div class="page-heading"><div><h1>{{ current.title }}</h1><p>{{ current.subtitle }}</p></div>
          <el-button :icon="Refresh" @click="revision++">刷新</el-button>
        </div>
        <el-alert class="demo-alert" :title="session.demo ? '当前为虚构演示数据。请登录管理后台使用真实用户和作品管理。' : '用户作品效果只读预览；修改仅限名称和分组，删除可通过回收站恢复。'" :type="session.demo ? 'warning' : 'info'" show-icon :closable="false" />
        <OverviewView v-if="section === 'overview'" :key="`overview-${revision}`" />
        <RoadmapView v-else-if="section === 'ai' || section === 'system'" :key="section" :section="section" />
        <ManagedDesignsView v-else-if="!session.demo && (section === 'users' || section === 'works')" :key="`${section}-${revision}`" :section="section" />
        <ResourcesView v-else-if="!session.demo && (section === 'templates' || section === 'assets')" :key="`${section}-${revision}`" :section="section" />
        <RecordsView v-else :key="`${section}-${revision}`" :section="section" />
        <footer>绘境 Huijing · 让每一个好想法，成为好设计。<span>后台前端初始化</span></footer>
      </main>
    </div>
  </div>
</template>
