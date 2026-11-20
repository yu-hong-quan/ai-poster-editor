<script setup lang="ts">
import { ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { useAuthStore } from '@/stores/auth'
import UserAvatar from './auth/UserAvatar.vue'
import UserDialog from './auth/UserDialog.vue'
import TemplatePanel from './panels/TemplatePanel.vue'
import TextPanel from './panels/TextPanel.vue'
import ShapePanel from './panels/ShapePanel.vue'
import ImagePanel from './panels/ImagePanel.vue'
import AiPanel from './panels/AiPanel.vue'
import AiBetaPanel from './panels/AiBetaPanel.vue'
import PptAiPanel from './panels/PptAiPanel.vue'
import FlowAiPanel from './panels/FlowAiPanel.vue'
import PptPanel from './panels/PptPanel.vue'
import FlowPanel from './panels/FlowPanel.vue'

const store = useEditorStore()
const auth = useAuthStore()
const showUser = ref(false)

function openUser() {
  if (auth.loggedIn) showUser.value = true
  else auth.go('login')
}

/** 退出登录：跳转登录页，并换成空白作品（避免继续显示上一个账号的作品） */
async function onLogout() {
  await auth.logout()
  await store.backToStart()
}

function toggle(key: string) {
  if (auth.route === 'product-images') {
    auth.go('home')
    store.showStart = false
    store.leftTab = key
    return
  }
  store.leftTab = store.leftTab === key ? '' : key
}

/** 在平台内切换产品图工作区，保留当前画布；游客登录后回到该入口。 */
function openProductStudio() {
  if (auth.loggedIn) auth.go('product-images')
  else {
    auth.returnTo = '/product-images'
    auth.go('login')
  }
}

// 切换文档类型时，若当前标签在新类型中不存在则切到第二个标签
watch(
  () => store.docType,
  () => {
    if (store.leftTab && !store.docDef.tabs.some((t) => t.key === store.leftTab)) store.leftTab = store.docDef.tabs[1].key
  },
)
</script>

<template>
  <aside class="left-panel">
    <nav class="tabs">
      <template v-for="t in store.docDef.tabs" :key="t.key">
      <div class="tab guest-allow" :class="{ active: auth.route !== 'product-images' && store.leftTab === t.key, ai: t.key === 'ai' }" @click="toggle(t.key)">
        <el-icon :size="22"><component :is="t.icon" /></el-icon>
        <span>{{ t.label }}</span>
      </div>
      <button v-if="t.key === 'ai'" class="tab product-entry guest-allow" :class="{ active: auth.route === 'product-images' }" :aria-current="auth.route === 'product-images' ? 'page' : undefined" title="产品图工作台" aria-label="产品图工作台" @click="openProductStudio">
        <el-icon :size="22"><Camera /></el-icon><span>产品图</span>
      </button>
      </template>
      <!-- 用户入口：已登录显示头像（点击查看资料），未登录显示「登录」 -->
      <div class="user-entry guest-allow" :title="auth.loggedIn ? `${auth.user?.nickname}（点击查看个人信息）` : '登录 / 注册'" @click="openUser">
        <UserAvatar v-if="auth.loggedIn" :src="auth.user?.avatar" :name="auth.user?.nickname" :size="38" />
        <span v-else class="guest-avatar"><el-icon :size="20"><User /></el-icon></span>
        <span class="user-label">{{ auth.loggedIn ? auth.user?.nickname : '登录' }}</span>
      </div>
    </nav>
    <UserDialog v-model="showUser" @logout="onLogout" />
    <!-- 切换账号后重新挂载面板，重新加载该账号的模板 / 素材 -->
    <section v-show="store.leftTab && auth.route !== 'product-images'" :key="auth.user?.id ?? 'guest'" class="content scroll-y" :class="{ floating: store.compact }">
      <template v-if="store.leftTab === 'ai'">
        <AiBetaPanel v-if="!store.aiEnabled" />
        <AiPanel v-else-if="store.docType === 'poster'" />
        <PptAiPanel v-else-if="store.docType === 'ppt'" />
        <FlowAiPanel v-else />
      </template>
      <PptPanel v-if="store.leftTab === 'slides'" />
      <FlowPanel v-if="store.leftTab === 'flow'" />
      <TemplatePanel v-if="store.leftTab === 'templates'" />
      <TextPanel v-show="store.leftTab === 'text'" />
      <ShapePanel v-show="store.leftTab === 'shapes'" />
      <ImagePanel v-if="store.leftTab === 'images'" />
    </section>
  </aside>
</template>

<style scoped>
.left-panel {
  position: relative;
  display: flex;
  background: var(--panel);
  border-right: 1px solid var(--border);
  min-height: 0;
}
.tabs {
  width: 76px;
  border-right: 1px solid var(--border);
  padding-top: 6px;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}
.user-entry {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 4px 16px;
  cursor: pointer;
  border-top: 1px solid var(--border);
}
.user-entry:hover .user-label {
  color: var(--primary);
}
.user-entry:hover :deep(.avatar),
.user-entry:hover .guest-avatar {
  box-shadow: 0 0 0 3px var(--active-bg);
}
.guest-avatar {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--hover);
  color: var(--muted);
  border: 1px dashed var(--border);
}
.user-label {
  max-width: 68px;
  font-size: 12px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 0;
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
}
.tab:hover {
  color: var(--text);
}
.product-entry {
  width: 100%;
  flex-shrink: 0;
  border: 0;
  background: transparent;
  font-family: inherit;
}
.product-entry:hover,
.product-entry:focus-visible {
  color: var(--primary);
  background: var(--active-bg);
}
.product-entry:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: -2px;
}
.tab.active {
  color: var(--primary);
  background: var(--active-bg);
}
.content {
  width: var(--left-w);
}
/* 紧凑布局：面板浮在画布上，不挤压画布 */
.content.floating {
  position: absolute;
  left: 100%;
  top: 0;
  bottom: 0;
  z-index: 35;
  width: min(var(--left-w), 80vw);
  background: var(--panel);
  border-right: 1px solid var(--border);
  box-shadow: 8px 0 28px var(--shadow);
}
</style>
