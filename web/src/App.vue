<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import TopBar from './components/TopBar.vue'
import LeftPanel from './components/LeftPanel.vue'
import CanvasArea from './components/CanvasArea.vue'
import RightPanel from './components/RightPanel.vue'
import PageBar from './components/PageBar.vue'
import { useEditorStore, getEditor } from './stores/editor'
import { bindShortcuts } from './core/shortcuts'
import { uploadFile } from './api'
import { onBeforeUnmount } from 'vue'

const store = useEditorStore()
const unbind = ref<() => void>()

async function onCanvasReady(view: HTMLElement) {
  await store.init(view)
  unbind.value = bindShortcuts(getEditor, {
    save: () => store.save(),
    toggleFullscreen: () => store.toggleCanvasFullscreen(),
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
  unbind.value?.()
  store.destroy()
})
</script>

<template>
  <div class="layout" :class="{ compact: store.compact, narrow: store.narrow, touch: store.touch }">
    <TopBar class="top" />
    <LeftPanel class="left" />
    <main class="center canvas-stage">
      <CanvasArea @ready="onCanvasReady" />
      <PageBar />
    </main>
    <RightPanel class="right" :class="{ drawer: store.compact, open: store.rightOpen }" />
    <!-- 紧凑布局下打开属性抽屉时的遮罩，点击关闭 -->
    <div v-if="store.compact && store.rightOpen" class="drawer-mask" @click="store.rightOpen = false"></div>
  </div>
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
