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
  <div class="layout">
    <TopBar class="top" />
    <LeftPanel class="left" />
    <main class="center canvas-stage">
      <CanvasArea @ready="onCanvasReady" />
      <PageBar />
    </main>
    <RightPanel class="right" />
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
