<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import SlideStage from '@/components/present/SlideStage.vue'
import { PRESENT_CHANNEL, type PresentMsg } from '@/components/present/channel'
import type { PresentSlide } from '@/core/pptAnim'

/**
 * 演讲者视图（#/presenter，由放映窗口打开）：当前页 + 下一页 + 备注 + 计时。
 * 双屏放映：放映窗口全屏到投影 / 外接屏，本窗口留在自己的屏幕上。
 */
const slides = ref<PresentSlide[]>([])
const index = ref(0)
const step = ref(0)
const startedAt = ref(0)
const ended = ref(false)
const now = ref(Date.now())
const fontSize = ref(20)

const current = computed(() => slides.value[index.value])
const nextSlide = computed(() => slides.value[index.value + 1])
const elapsed = computed(() => {
  if (!startedAt.value) return '00:00'
  const s = Math.max(0, Math.floor((now.value - startedAt.value) / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`
})
const clock = computed(() => new Date(now.value).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }))

let channel: BroadcastChannel | null = null
let timer = 0
const send = (m: PresentMsg) => channel?.postMessage(m)

function onMsg(e: MessageEvent<PresentMsg>) {
  const m = e.data
  if (m.type === 'state') {
    if (m.slides) slides.value = m.slides
    index.value = m.index
    step.value = m.step
    startedAt.value = m.startedAt
    ended.value = false
  } else if (m.type === 'end') ended.value = true
}

function onKey(e: KeyboardEvent) {
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) (e.preventDefault(), send({ type: 'next' }))
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) (e.preventDefault(), send({ type: 'prev' }))
}

onMounted(() => {
  document.title = '演讲者视图 - 绘境'
  channel = new BroadcastChannel(PRESENT_CHANNEL)
  channel.onmessage = onMsg
  send({ type: 'hello' })
  timer = window.setInterval(() => (now.value = Date.now()), 1000)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  channel?.close()
  clearInterval(timer)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="presenter">
    <div v-if="!slides.length || ended" class="waiting">
      <el-icon :size="36"><Monitor /></el-icon>
      <b>{{ ended ? '放映已结束' : '等待放映开始…' }}</b>
      <span>请在绘境中点击「放映」，并在放映时按 P 或点「演讲者视图」</span>
    </div>
    <template v-else>
      <header class="top">
        <div class="timer"><el-icon><Timer /></el-icon>{{ elapsed }}</div>
        <div class="clock">{{ clock }}</div>
        <div class="count">第 {{ index + 1 }} / {{ slides.length }} 页<template v-if="current?.anims.length"> · 动画 {{ step }}/{{ current.anims.length }}</template></div>
        <el-button size="small" @click="startedAt = Date.now()">重新计时</el-button>
        <el-button size="small" type="danger" plain @click="send({ type: 'stop' })">结束放映</el-button>
      </header>
      <main class="body">
        <section class="cur">
          <div class="label">当前</div>
          <div class="frame" style="--avail-h: 52vh"><SlideStage v-if="current" :slide="current" :step="step" instant /></div>
          <div class="ctrl">
            <el-button size="large" @click="send({ type: 'prev' })"><el-icon><ArrowLeft /></el-icon>&nbsp;上一步</el-button>
            <el-button size="large" type="primary" @click="send({ type: 'next' })">下一步&nbsp;<el-icon><ArrowRight /></el-icon></el-button>
          </div>
        </section>
        <aside class="side">
          <div class="label">下一页</div>
          <div class="frame small" style="--avail-h: 24vh">
            <SlideStage v-if="nextSlide" :slide="nextSlide" :step="nextSlide.anims.length" instant />
            <div v-else class="end">最后一页</div>
          </div>
          <div class="label notes-label">
            备注
            <span class="font">
              <el-button text size="small" @click="fontSize = Math.max(14, fontSize - 2)">A-</el-button>
              <el-button text size="small" @click="fontSize = Math.min(40, fontSize + 2)">A+</el-button>
            </span>
          </div>
          <div class="notes" :style="{ fontSize: fontSize + 'px' }">{{ current?.notes || '（本页没有备注）' }}</div>
        </aside>
      </main>
      <footer class="strip">
        <div v-for="(s, i) in slides" :key="i" class="thumb" :class="{ on: i === index }" @click="send({ type: 'goto', index: i })">
          <img :src="s.src" alt="" />
          <span>{{ i + 1 }}</span>
        </div>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.presenter {
  position: fixed;
  inset: 0;
  z-index: 6000;
  display: flex;
  flex-direction: column;
  background: #111318;
  color: #e5e7eb;
}
.waiting {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #9ca3af;
}
.waiting b {
  font-size: 20px;
  color: #f3f4f6;
}
.top {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 12px 20px;
  border-bottom: 1px solid #262a33;
}
.timer {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #fbbf24;
}
.clock {
  font-size: 18px;
  color: #9ca3af;
}
.count {
  flex: 1;
  font-size: 15px;
}
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 20px;
  padding: 16px 20px;
}
.cur,
.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.label {
  margin-bottom: 8px;
  font-size: 13px;
  color: #9ca3af;
}
.frame {
  display: flex;
  justify-content: center;
  background: #000;
  border-radius: 8px;
  overflow: hidden;
}
.frame.small {
  min-height: 120px;
  align-items: center;
}
.end {
  padding: 40px;
  color: #6b7280;
}
.ctrl {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 14px;
}
.notes-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
}
.font .el-button {
  color: #9ca3af;
}
.notes {
  flex: 1;
  overflow: auto;
  padding: 14px 16px;
  border-radius: 8px;
  background: #1b1e25;
  line-height: 1.7;
  white-space: pre-wrap;
}
.strip {
  display: flex;
  gap: 10px;
  padding: 10px 20px 14px;
  overflow-x: auto;
  border-top: 1px solid #262a33;
}
.thumb {
  position: relative;
  flex-shrink: 0;
  height: 64px;
  border: 2px solid transparent;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
}
.thumb.on {
  border-color: #60a5fa;
}
.thumb img {
  height: 100%;
  display: block;
}
.thumb span {
  position: absolute;
  left: 4px;
  bottom: 2px;
  font-size: 11px;
  color: #fff;
  text-shadow: 0 1px 2px #000;
}
</style>
