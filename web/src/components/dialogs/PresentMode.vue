<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { renderSlides } from '@/core/exporters'
import type { PresentSlide } from '@/core/pptAnim'
import SlideStage from '../present/SlideStage.vue'
import { PRESENT_CHANNEL, type PresentMsg } from '../present/channel'

/**
 * 全屏放映：
 * - 每页预渲染为底图，带进入动画的元素单独成图，点击 / → 依次出现，再点进入下一页；
 * - 页面切换效果（淡入淡出 / 推入 / 缩放 / 覆盖）；
 * - 演讲者视图：在新窗口显示当前页、下一页、备注和计时，可拖到另一块屏幕（双屏放映），两边同步翻页。
 */
const store = useEditorStore()
const root = ref<HTMLElement>()
const slides = ref<PresentSlide[]>([])
const index = ref(0)
const step = ref(0)
/** 返回上一页时直接显示全部动画元素，不重复播放 */
const instant = ref(false)
/** 翻页方向，决定推入 / 覆盖的方向 */
const dir = ref<1 | -1>(1)
const loading = ref(false)
const showNotes = ref(false)
const startedAt = ref(0)
const current = computed(() => slides.value[index.value])
const transitionName = computed(() => `tr-${current.value?.transition ?? 'none'}${dir.value < 0 ? '-back' : ''}`)

let channel: BroadcastChannel | null = null
let presenterWin: Window | null = null

async function start() {
  loading.value = true
  index.value = store.currentPage
  step.value = 0
  startedAt.value = Date.now()
  try {
    // 先进入全屏（需在用户点击后的短时间内调用），再渲染各页
    await nextTick()
    await root.value?.requestFullscreen?.().catch(() => {})
    slides.value = await renderSlides(getEditor(), store.forEachPage, Math.max(window.screen.width, 1280))
    broadcast(true)
  } catch (e: any) {
    ElMessage.error('放映失败：' + e.message)
    store.presenting = false
  } finally {
    loading.value = false
  }
}

function stop() {
  post({ type: 'end' })
  store.presenting = false
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}

function goto(i: number, s = 0, inst = false) {
  if (i < 0 || i >= slides.value.length) return
  dir.value = i >= index.value ? 1 : -1
  instant.value = inst
  index.value = i
  step.value = s
  broadcast()
}

function next() {
  const cur = current.value
  if (!cur) return
  if (step.value < cur.anims.length) {
    instant.value = false
    step.value++
    broadcast()
  } else if (index.value < slides.value.length - 1) goto(index.value + 1)
}

function prev() {
  if (step.value > 0) {
    step.value--
    broadcast()
  } else if (index.value > 0) {
    const p = slides.value[index.value - 1]
    goto(index.value - 1, p.anims.length, true)
  }
}

// ---------------------------------------------------------------- 演讲者视图（双屏）

function post(msg: PresentMsg) {
  channel?.postMessage(msg)
}

/** 把放映状态发给演讲者窗口；full 为 true 时连同全部页面图片一起发送 */
function broadcast(full = false) {
  if (!channel) return
  post({ type: 'state', index: index.value, step: step.value, startedAt: startedAt.value, slides: full ? JSON.parse(JSON.stringify(slides.value)) : undefined })
}

function openPresenter() {
  const url = `${location.origin}${location.pathname}#/presenter`
  presenterWin = window.open(url, 'huijing-presenter', 'width=1200,height=760')
  if (!presenterWin) ElMessage.warning('浏览器拦截了弹出窗口，请允许本站弹窗后重试')
}

function onChannel(e: MessageEvent<PresentMsg>) {
  const m = e.data
  if (m.type === 'hello') broadcast(true)
  else if (m.type === 'next') next()
  else if (m.type === 'prev') prev()
  else if (m.type === 'goto') goto(m.index, 0)
  else if (m.type === 'stop') stop()
}

// ---------------------------------------------------------------- 键盘 / 触摸

function onKey(e: KeyboardEvent) {
  if (!store.presenting) return
  e.stopPropagation()
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) (e.preventDefault(), next())
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) (e.preventDefault(), prev())
  else if (e.key === 'Home') goto(0)
  else if (e.key === 'End') goto(slides.value.length - 1)
  else if (e.key.toLowerCase() === 'n') showNotes.value = !showNotes.value
  else if (e.key.toLowerCase() === 'p') openPresenter()
  else if (e.key === 'Escape') stop()
}

function onFsChange() {
  if (!document.fullscreenElement && store.presenting && !loading.value) stop()
}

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
      channel = new BroadcastChannel(PRESENT_CHANNEL)
      channel.onmessage = onChannel
      start()
    } else {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('fullscreenchange', onFsChange)
      channel?.close()
      channel = null
      slides.value = []
    }
  },
)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  document.removeEventListener('fullscreenchange', onFsChange)
  channel?.close()
})
</script>

<template>
  <div v-if="store.presenting" ref="root" class="present guest-allow" @touchstart="onTouchStart" @touchend="onTouchEnd">
    <div v-if="loading" class="loading">正在准备放映…</div>
    <template v-else-if="current">
      <div class="viewport" @click="next">
        <Transition :name="transitionName" appear>
          <SlideStage :key="index" :slide="current" :step="step" :instant="instant" class="stage" />
        </Transition>
      </div>
      <div class="bar">
        <el-button text @click="prev"><el-icon><ArrowLeft /></el-icon></el-button>
        <span>{{ index + 1 }} / {{ slides.length }}<template v-if="current.anims.length"> · 动画 {{ step }}/{{ current.anims.length }}</template></span>
        <el-button text @click="next"><el-icon><ArrowRight /></el-icon></el-button>
        <el-button text @click="showNotes = !showNotes">备注 (N)</el-button>
        <el-button text @click="openPresenter">演讲者视图 (P)</el-button>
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
.viewport {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  cursor: pointer;
}
.stage {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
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
  z-index: 2;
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
  z-index: 2;
}

/* ---------------- 页面切换效果 ---------------- */
.tr-none-enter-active,
.tr-none-leave-active,
.tr-none-back-enter-active,
.tr-none-back-leave-active {
  transition: none;
}
.tr-fade-enter-active,
.tr-fade-leave-active,
.tr-fade-back-enter-active,
.tr-fade-back-leave-active {
  transition: opacity 0.6s ease;
}
.tr-fade-enter-from,
.tr-fade-leave-to,
.tr-fade-back-enter-from,
.tr-fade-back-leave-to {
  opacity: 0;
}
.tr-slide-enter-active,
.tr-slide-leave-active,
.tr-slide-back-enter-active,
.tr-slide-back-leave-active,
.tr-cover-enter-active,
.tr-cover-back-enter-active,
.tr-zoom-enter-active,
.tr-zoom-leave-active,
.tr-zoom-back-enter-active,
.tr-zoom-back-leave-active {
  transition: transform 0.6s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.6s ease;
}
.tr-cover-leave-active,
.tr-cover-back-leave-active {
  transition: opacity 0.6s;
}
.tr-slide-enter-from {
  transform: translate(50%, -50%);
}
.tr-slide-leave-to {
  transform: translate(-150%, -50%);
}
.tr-slide-back-enter-from {
  transform: translate(-150%, -50%);
}
.tr-slide-back-leave-to {
  transform: translate(50%, -50%);
}
.tr-cover-enter-from {
  transform: translate(50%, -50%);
  z-index: 1;
}
.tr-cover-back-enter-from {
  transform: translate(-150%, -50%);
  z-index: 1;
}
.tr-cover-enter-active,
.tr-cover-back-enter-active {
  z-index: 1;
}
.tr-zoom-enter-from,
.tr-zoom-back-enter-from {
  transform: translate(-50%, -50%) scale(0.6);
  opacity: 0;
}
.tr-zoom-leave-to,
.tr-zoom-back-leave-to {
  transform: translate(-50%, -50%) scale(1.3);
  opacity: 0;
}
</style>
