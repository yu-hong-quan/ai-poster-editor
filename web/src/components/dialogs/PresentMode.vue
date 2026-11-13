<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { renderSlides } from '@/core/exporters'

/** 全屏放映：每页预渲染为图片，键盘 / 点击 / 滑动翻页，可开演讲者备注 */
const store = useEditorStore()
const root = ref<HTMLElement>()
const slides = ref<{ src: string; notes: string; name: string }[]>([])
const index = ref(0)
const loading = ref(false)
const showNotes = ref(false)
const current = computed(() => slides.value[index.value])

async function start() {
  loading.value = true
  index.value = store.currentPage
  try {
    // 先进入全屏（需在用户点击后的短时间内调用），再渲染各页
    await nextTick()
    await root.value?.requestFullscreen?.().catch(() => {})
    slides.value = await renderSlides(getEditor(), store.forEachPage, Math.max(window.screen.width, 1280))
  } catch (e: any) {
    ElMessage.error('放映失败：' + e.message)
    store.presenting = false
  } finally {
    loading.value = false
  }
}

function stop() {
  store.presenting = false
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}

const next = () => (index.value = Math.min(slides.value.length - 1, index.value + 1))
const prev = () => (index.value = Math.max(0, index.value - 1))

function onKey(e: KeyboardEvent) {
  if (!store.presenting) return
  e.stopPropagation()
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) (e.preventDefault(), next())
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) (e.preventDefault(), prev())
  else if (e.key === 'Home') index.value = 0
  else if (e.key === 'End') index.value = slides.value.length - 1
  else if (e.key.toLowerCase() === 'n') showNotes.value = !showNotes.value
  else if (e.key === 'Escape') stop()
}

function onFsChange() {
  if (!document.fullscreenElement && store.presenting && !loading.value) stop()
}

// 触摸滑动翻页
let touchX = 0
const onTouchStart = (e: TouchEvent) => (touchX = e.touches[0].clientX)
const onTouchEnd = (e: TouchEvent) => {
  const dx = e.changedTouches[0].clientX - touchX
  if (Math.abs(dx) > 50) dx < 0 ? next() : prev()
}

watch(
  () => store.presenting,
  (on) => {
    if (on) {
      window.addEventListener('keydown', onKey, true)
      document.addEventListener('fullscreenchange', onFsChange)
      start()
    } else {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('fullscreenchange', onFsChange)
      slides.value = []
    }
  },
)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  document.removeEventListener('fullscreenchange', onFsChange)
})
</script>

<template>
  <div v-if="store.presenting" ref="root" class="present guest-allow" @touchstart="onTouchStart" @touchend="onTouchEnd">
    <div v-if="loading" class="loading">正在准备放映…</div>
    <template v-else-if="current">
      <img :src="current.src" class="slide" @click="next" />
      <div class="bar">
        <el-button text @click="prev"><el-icon><ArrowLeft /></el-icon></el-button>
        <span>{{ index + 1 }} / {{ slides.length }}</span>
        <el-button text @click="next"><el-icon><ArrowRight /></el-icon></el-button>
        <el-button text @click="showNotes = !showNotes">备注 (N)</el-button>
        <el-button text @click="stop">退出 (Esc)</el-button>
      </div>
      <div v-if="showNotes" class="notes">{{ current.notes || '（本页没有备注）' }}</div>
    </template>
  </div>
</template>

<style scoped>
.present {
  position: fixed;
  inset: 0;
  z-index: 5000;
  background: #000;
  display: flex;
  align-items: center;
  justify-content: center;
}
.slide {
  max-width: 100vw;
  max-height: 100vh;
  object-fit: contain;
  cursor: pointer;
  user-select: none;
}
.loading {
  color: #ccc;
}
.bar {
  position: fixed;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: 20px;
  background: rgba(30, 30, 30, 0.75);
  color: #eee;
  font-size: 13px;
  opacity: 0.25;
  transition: opacity 0.2s;
}
.bar:hover {
  opacity: 1;
}
.bar .el-button {
  color: #eee;
}
.notes {
  position: fixed;
  left: 50%;
  bottom: 64px;
  transform: translateX(-50%);
  max-width: 70vw;
  padding: 10px 16px;
  border-radius: 8px;
  background: rgba(30, 30, 30, 0.85);
  color: #f1f1f1;
  font-size: 15px;
  line-height: 1.6;
  white-space: pre-wrap;
}
</style>
