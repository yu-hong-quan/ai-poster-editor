<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import TopBar from './components/TopBar.vue'
import LeftPanel from './components/LeftPanel.vue'
import CanvasArea from './components/CanvasArea.vue'
import RightPanel from './components/RightPanel.vue'
import PageBar from './components/PageBar.vue'
import StartScreen from './components/StartScreen.vue'
import { useEditorStore, getEditor } from './stores/editor'
import { bindShortcuts } from './core/shortcuts'
import { uploadFile } from './api'
import { onBeforeUnmount, watch } from 'vue'
import LoginPage from './views/LoginPage.vue'
import ShareView from './views/ShareView.vue'
import PresenterView from './views/PresenterView.vue'
import ProductImagesView from './views/ProductImagesView.vue'
import LoginPrompt from './components/auth/LoginPrompt.vue'
import { useAuthStore } from './stores/auth'
import { installGuestGuard } from './composables/guestGuard'
import { reportVisit } from './core/visitor'
import { installTouchDragDrop } from './composables/touchDragDrop'

const store = useEditorStore()
const auth = useAuthStore()
const unbind = ref<() => void>()

auth.init()
reportVisit()
// 平板：长按素材 / 图层即可拖动（模拟 HTML5 拖放）
const uninstallTouchDrag = installTouchDragDrop()
// 未登录：设计页只读，任何操作都会弹出登录提示
const uninstallGuard = installGuestGuard({
  active: () => !auth.loggedIn && auth.route === 'home',
  onBlocked: () => auth.promptLogin(),
  canvasPanAllowed: () => store.handMode,
})

// AI 是否开放与账号有关（内测名单），登录 / 退出后重新读取
watch(
  () => auth.user?.id,
  () => store.ready && store.loadAiConfig(),
)

// 已登录时访问登录 / 注册页，直接回到设计页
watch(
  () => [auth.ready, auth.loggedIn, auth.route] as const,
  ([ready, logged, route]) => {
    if (ready && logged && (route === 'login' || route === 'register')) auth.afterAuth()
  },
)

// 换了账号登录：上一个账号的作品不属于当前账号，切换为新的空白作品
const LAST_USER_KEY = 'huijing-last-user'
watch(
  () => auth.user?.id,
  async (id) => {
    if (!id) return
    let last: string | null = null
    try {
      last = localStorage.getItem(LAST_USER_KEY)
      localStorage.setItem(LAST_USER_KEY, id)
    } catch {
      /* ignore */
    }
    if (last && last !== id && store.ready) await resetDoc()
  },
)

async function resetDoc() {
  await store.backToStart()
}

async function onCanvasReady(view: HTMLElement) {
  await store.init(view)
  unbind.value = bindShortcuts(getEditor, {
    save: () => store.save(),
    toggleFullscreen: () => store.toggleCanvasFullscreen(),
    isActive: () => auth.route === 'home',
    pasteImage: async (file) => {
      try {
        const url = await uploadFile(file, file.name || 'paste.png')
        await getEditor().addImage(url)
      } catch (e: any) {
        ElMessage.error('粘贴图片失败：' + e.message)
      }
    },
  })
}

window.addEventListener('beforeunload', () => store.saveDraft())
onBeforeUnmount(() => {
  uninstallGuard()
  uninstallTouchDrag()
  unbind.value?.()
  store.destroy()
})
</script>

<template>
  <div class="layout" :class="{ compact: store.compact, narrow: store.narrow, touch: store.touch, 'product-mode': auth.route === 'product-images' }">
    <TopBar class="top" />
    <LeftPanel class="left" />
    <main v-show="auth.route !== 'product-images'" class="center canvas-stage">
      <CanvasArea @ready="onCanvasReady" />
      <PageBar />
    </main>
    <RightPanel v-show="auth.route !== 'product-images'" class="right" :class="{ drawer: store.compact, open: store.rightOpen }" />
    <!-- 共享平台导航，切换工具保留产品图表单和当前画布，退出账号时清空缓存。 -->
    <KeepAlive v-if="auth.ready && auth.loggedIn" :max="1">
      <ProductImagesView v-if="auth.route === 'product-images'" :key="auth.user?.id" class="product-content" />
    </KeepAlive>
    <!-- 紧凑布局下打开属性抽屉时的遮罩，点击关闭 -->
    <div v-if="auth.route !== 'product-images' && store.compact && store.rightOpen" class="drawer-mask" @click="store.rightOpen = false"></div>
    <!-- 首次进入：选择要创建的设计类型 -->
    <StartScreen v-if="store.showStart && auth.route !== 'product-images'" />
  </div>
  <!-- 登录 / 注册页覆盖在设计页之上（设计页保持挂载，返回时无需重新初始化画布） -->
  <LoginPage v-if="auth.route === 'login' || auth.route === 'register'" />
  <ShareView v-else-if="auth.route === 'share'" />
  <PresenterView v-else-if="auth.route === 'presenter'" />
  <LoginPrompt />
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: auto 1fr var(--right-w);
  grid-template-rows: 60px 1fr;
  grid-template-areas:
    'top top top'
    'left center right';
  height: 100vh;
  height: 100dvh;
}
/* 紧凑布局（平板 / 小窗口）：右侧面板不占列 */
.layout.compact {
  grid-template-columns: auto 1fr;
  grid-template-areas:
    'top top'
    'left center';
}
.layout.product-mode {
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-areas: 'top top' 'left center';
}
.product-content { grid-area: center; min-height: 0; min-width: 0; }
.right.drawer {
  position: fixed;
  top: 60px;
  right: 0;
  bottom: 0;
  width: min(var(--right-w), 88vw);
  z-index: 40;
  transform: translateX(100%);
  transition: transform 0.22s ease;
  box-shadow: -8px 0 28px var(--shadow);
}
.right.drawer.open {
  transform: none;
}
.drawer-mask {
  position: fixed;
  inset: 60px 0 0 0;
  z-index: 39;
  background: rgba(0, 0, 0, 0.18);
}
.top {
  grid-area: top;
}
.left {
  grid-area: left;
}
/* 全屏时容器需要自己的背景 */
.canvas-stage:fullscreen {
  background: var(--canvas-bg);
}
.center {
  grid-area: center;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.right {
  grid-area: right;
}
</style>
