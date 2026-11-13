<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 登录页品牌区的动态插画：AI 输入框逐字输入需求 → 对应的海报 / PPT / 流程图卡片被“生成”并高亮，
 * 循环播放。纯 CSS + 少量计时器，无图片资源。
 */
const PROMPTS = ['帮我做一张夏日音乐节海报', '生成 8 页年度工作汇报 PPT', '画一个请假审批流程图']
const W = 600
const H = 440

const wrap = ref<HTMLElement>()
const scale = ref(1)
const active = ref(0)
const typed = ref('')
const generating = ref(false)
const done = ref(false)

let ro: ResizeObserver | null = null
let timers: number[] = []
const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms))

function play(i: number) {
  active.value = i
  typed.value = ''
  generating.value = false
  done.value = false
  const text = PROMPTS[i]
  text.split('').forEach((_, k) => later(() => (typed.value = text.slice(0, k + 1)), 300 + k * 90))
  const t = 300 + text.length * 90
  later(() => (generating.value = true), t + 250)
  later(() => {
    generating.value = false
    done.value = true
  }, t + 1300)
  later(() => play((i + 1) % PROMPTS.length), t + 3600)
}

onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    const { width, height } = e.contentRect
    scale.value = Math.max(0.5, Math.min(width / W, height / H, 1.3))
  })
  if (wrap.value) ro.observe(wrap.value)
  // 系统开启“减少动态效果”时只静态展示第一组
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typed.value = PROMPTS[0]
    done.value = true
  } else play(0)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  timers.forEach(clearTimeout)
  timers = []
})
</script>

<template>
  <div ref="wrap" class="showcase-wrap" aria-hidden="true">
    <div class="stage" :style="{ width: W + 'px', height: H + 'px', transform: `translate(-50%, -50%) scale(${scale})` }">
      <!-- AI 输入框 -->
      <div class="prompt">
        <span class="spark"><el-icon><MagicStick /></el-icon></span>
        <span class="text">{{ typed }}<i class="caret"></i></span>
        <span class="go" :class="{ busy: generating }">
          <el-icon v-if="generating" class="is-loading"><Loading /></el-icon>
          <template v-else>生成</template>
        </span>
      </div>

      <!-- 海报 -->
      <div class="card poster" :class="{ on: active === 0, pop: active === 0 && done }">
        <div class="sky">
          <div class="sun"></div>
          <svg class="waves" viewBox="0 0 200 80" preserveAspectRatio="none">
            <path d="M0 40 Q25 25 50 40 T100 40 T150 40 T200 40 V80 H0Z" fill="rgba(255,255,255,0.25)" />
            <path d="M0 55 Q25 42 50 55 T100 55 T150 55 T200 55 V80 H0Z" fill="rgba(255,255,255,0.35)" />
          </svg>
          <span class="note n1">♪</span>
          <span class="note n2">♫</span>
        </div>
        <div class="p-body">
          <div class="big">SUMMER</div>
          <div class="cn">夏日音乐节</div>
          <div class="meta">08.20 · 海边草坪</div>
          <div class="ticket">立即购票</div>
        </div>
        <template v-if="active === 0 && done">
          <i class="h tl"></i><i class="h tr"></i><i class="h bl"></i><i class="h br"></i>
        </template>
      </div>

      <!-- PPT -->
      <div class="card slide" :class="{ on: active === 1, pop: active === 1 && done }">
        <div class="s-head">
          <span class="s-dot"></span>
          <b>2026 年度工作汇报</b>
          <span class="s-page">03 / 08</span>
        </div>
        <div class="kpis">
          <div><b>+32%</b><span>营收增长</span></div>
          <div><b>860</b><span>新增客户</span></div>
          <div><b>96%</b><span>满意度</span></div>
        </div>
        <div class="chart" :class="{ grow: active === 1 && done }">
          <i style="--h: 38%; --d: 0s"></i>
          <i style="--h: 56%; --d: 0.08s"></i>
          <i style="--h: 47%; --d: 0.16s"></i>
          <i style="--h: 72%; --d: 0.24s"></i>
          <i style="--h: 64%; --d: 0.32s"></i>
          <i style="--h: 92%; --d: 0.4s"></i>
        </div>
      </div>

      <!-- 流程图 -->
      <div class="card flow" :class="{ on: active === 2, pop: active === 2 && done }">
        <svg viewBox="0 0 300 120" class="f-svg">
          <defs>
            <marker id="lg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 0 L10 5 L0 10z" fill="#a5c1ff" />
            </marker>
          </defs>
          <path class="pipe" d="M78 60 H110" marker-end="url(#lg-arrow)" />
          <path class="pipe" d="M190 60 H222" marker-end="url(#lg-arrow)" />
          <path class="pipe dim" d="M150 88 V108 H40 V84" marker-end="url(#lg-arrow)" />
        </svg>
        <div class="node start">提交申请</div>
        <div class="node diamond"><span>审批?</span></div>
        <div class="node end">完成</div>
        <span class="f-label">驳回</span>
      </div>

      <!-- 调色板 -->
      <div class="palette">
        <i style="background: #ff7a59"></i>
        <i style="background: #ffd166"></i>
        <i style="background: #4f7cff"></i>
        <i style="background: #22d3ee"></i>
        <i style="background: #a78bfa"></i>
      </div>

      <!-- 生成完成提示 -->
      <transition name="toast">
        <div v-if="done" :key="active" class="toast"><el-icon><CircleCheckFilled /></el-icon>已生成 3 套方案</div>
      </transition>

      <!-- 鼠标指针 -->
      <svg class="cursor" :class="'at' + active" viewBox="0 0 24 24" width="26" height="26">
        <path d="M4 2 L4 20 L9 15 L12.5 22 L15.5 20.6 L12 13.8 L19 13.8 Z" fill="#fff" stroke="#1e2a55" stroke-width="1.4" stroke-linejoin="round" />
      </svg>

      <!-- 星光 -->
      <i class="star s1"></i><i class="star s2"></i><i class="star s3"></i><i class="star s4"></i><i class="star s5"></i>
    </div>
  </div>
</template>

<style scoped>
.showcase-wrap {
  position: relative;
  flex: 1;
  min-height: 280px;
  margin: 24px 0 18px;
}
.stage {
  position: absolute;
  left: 50%;
  top: 50%;
  transform-origin: center;
  font-family: inherit;
}

/* ---------- AI 输入框 ---------- */
.prompt {
  position: absolute;
  left: 40px;
  top: 0;
  width: 400px;
  height: 52px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px 0 10px;
  border-radius: 26px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 16px 40px rgba(5, 12, 40, 0.45);
  z-index: 5;
}
.spark {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(135deg, #60a5fa, #4f7cff 55%, #2f5bea);
  font-size: 18px;
}
.text {
  flex: 1;
  min-width: 0;
  color: #1e2a55;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
}
.caret {
  display: inline-block;
  width: 2px;
  height: 17px;
  margin-left: 2px;
  vertical-align: -3px;
  background: #4f7cff;
  animation: blink 1s steps(1) infinite;
}
@keyframes blink {
  50% {
    opacity: 0;
  }
}
.go {
  min-width: 64px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(90deg, #60a5fa, #2f5bea);
  transition: transform 0.2s;
}
.go.busy {
  transform: scale(0.94);
}

/* ---------- 卡片通用 ---------- */
.card {
  position: absolute;
  border-radius: 16px;
  overflow: visible;
  transition: transform 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2), box-shadow 0.5s, opacity 0.5s, filter 0.5s;
  box-shadow: 0 18px 44px rgba(5, 12, 40, 0.4);
  opacity: 0.55;
  filter: saturate(0.7);
  animation: float 7s ease-in-out infinite;
}
.card.on {
  opacity: 1;
  filter: none;
  box-shadow: 0 24px 60px rgba(5, 12, 40, 0.55), 0 0 0 2px rgba(125, 211, 252, 0.7);
}
.card.pop {
  animation: pop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.3), float 7s ease-in-out 0.6s infinite;
}
@keyframes float {
  50% {
    translate: 0 -8px;
  }
}
@keyframes pop {
  0% {
    transform: scale(0.92);
  }
  60% {
    transform: scale(1.04);
  }
  100% {
    transform: scale(1);
  }
}

/* ---------- 海报 ---------- */
.poster {
  left: 20px;
  top: 92px;
  width: 196px;
  height: 300px;
  background: linear-gradient(180deg, #ffb35c 0%, #ff6b8b 48%, #6a3cff 100%);
  border-radius: 14px;
  overflow: hidden;
  animation-delay: -1s;
}
.sky {
  position: relative;
  height: 150px;
}
.sun {
  position: absolute;
  left: 50%;
  top: 34px;
  width: 70px;
  height: 70px;
  margin-left: -35px;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 38%, #fff6d6, #ffd166 55%, #ff9f43);
  box-shadow: 0 0 40px rgba(255, 209, 102, 0.9);
  animation: sun 4s ease-in-out infinite;
}
@keyframes sun {
  50% {
    transform: translateY(6px);
  }
}
.waves {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 60px;
}
.note {
  position: absolute;
  color: rgba(255, 255, 255, 0.85);
  font-size: 18px;
  animation: note 3s ease-in-out infinite;
}
.n1 {
  left: 22px;
  top: 30px;
}
.n2 {
  right: 24px;
  top: 56px;
  animation-delay: -1.5s;
}
@keyframes note {
  50% {
    transform: translateY(-10px) rotate(-10deg);
    opacity: 0.4;
  }
}
.p-body {
  text-align: center;
  color: #fff;
}
.big {
  font-size: 34px;
  font-weight: 900;
  letter-spacing: 3px;
  line-height: 1;
  text-shadow: 0 3px 0 rgba(106, 60, 255, 0.6);
}
.cn {
  margin-top: 8px;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 4px;
}
.meta {
  margin-top: 6px;
  font-size: 11px;
  opacity: 0.85;
  letter-spacing: 1px;
}
.ticket {
  display: inline-block;
  margin-top: 14px;
  padding: 6px 18px;
  border-radius: 14px;
  background: #fff;
  color: #6a3cff;
  font-size: 12px;
  font-weight: 700;
}
/* 编辑器选中框 */
.poster.on.pop::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 2px solid #7dd3fc;
  border-radius: 14px;
  pointer-events: none;
}
.h {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: #fff;
  border: 2px solid #4f7cff;
  z-index: 2;
}
.tl {
  left: -1px;
  top: -1px;
}
.tr {
  right: -1px;
  top: -1px;
}
.bl {
  left: -1px;
  bottom: -1px;
}
.br {
  right: -1px;
  bottom: -1px;
}

/* ---------- PPT ---------- */
.slide {
  left: 244px;
  top: 82px;
  width: 330px;
  height: 196px;
  padding: 16px 18px;
  background: linear-gradient(160deg, #ffffff, #eef3ff);
  color: #1e2a55;
  animation-delay: -3s;
}
.s-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}
.s-dot {
  width: 6px;
  height: 18px;
  border-radius: 3px;
  background: #4f7cff;
}
.s-page {
  margin-left: auto;
  font-size: 11px;
  color: #8a94b8;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin: 12px 0 10px;
}
.kpis div {
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(79, 124, 255, 0.08);
}
.kpis b {
  display: block;
  font-size: 16px;
  color: #2f5bea;
}
.kpis span {
  font-size: 10px;
  color: #6b7699;
}
.chart {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  height: 66px;
  padding: 0 4px;
  border-bottom: 1px solid #d5ddf3;
}
.chart i {
  flex: 1;
  height: var(--h);
  border-radius: 4px 4px 0 0;
  background: linear-gradient(180deg, #7dd3fc, #4f7cff);
  transform-origin: bottom;
}
.chart.grow i {
  animation: grow 0.7s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
  animation-delay: var(--d);
}
@keyframes grow {
  from {
    transform: scaleY(0);
  }
}

/* ---------- 流程图 ---------- */
.flow {
  left: 262px;
  top: 300px;
  width: 300px;
  height: 124px;
  background: rgba(20, 34, 84, 0.85);
  border: 1px solid rgba(165, 193, 255, 0.35);
  backdrop-filter: blur(10px);
  animation-delay: -5s;
}
.f-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.pipe {
  fill: none;
  stroke: #a5c1ff;
  stroke-width: 2;
  stroke-dasharray: 5 5;
  animation: flow 0.8s linear infinite;
}
.pipe.dim {
  stroke: rgba(165, 193, 255, 0.45);
}
@keyframes flow {
  to {
    stroke-dashoffset: -10;
  }
}
.node {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: #1e2a55;
}
.start {
  left: 12px;
  top: 44px;
  width: 66px;
  height: 32px;
  border-radius: 16px;
  background: #e0e9ff;
}
.diamond {
  left: 120px;
  top: 30px;
  width: 60px;
  height: 60px;
}
.diamond::before {
  content: '';
  position: absolute;
  inset: 9px;
  transform: rotate(45deg);
  border-radius: 6px;
  background: #7dd3fc;
}
.diamond span {
  position: relative;
}
.end {
  right: 12px;
  top: 44px;
  width: 66px;
  height: 32px;
  border-radius: 8px;
  background: #a5b4fc;
}
.f-label {
  position: absolute;
  left: 82px;
  top: 98px;
  font-size: 10px;
  color: #a5c1ff;
}

/* ---------- 装饰 ---------- */
.palette {
  position: absolute;
  right: 0;
  top: 8px;
  display: flex;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.25);
  backdrop-filter: blur(8px);
  animation: float 6s ease-in-out infinite;
  animation-delay: -2s;
}
.palette i {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.8);
}
.toast {
  position: absolute;
  left: 30px;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.96);
  color: #16a34a;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 12px 30px rgba(5, 12, 40, 0.4);
  z-index: 6;
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.35s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
.cursor {
  position: absolute;
  z-index: 7;
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35));
  transition: left 1.2s cubic-bezier(0.5, 0, 0.2, 1), top 1.2s cubic-bezier(0.5, 0, 0.2, 1);
}
.cursor.at0 {
  left: 180px;
  top: 340px;
}
.cursor.at1 {
  left: 520px;
  top: 236px;
}
.cursor.at2 {
  left: 420px;
  top: 390px;
}
.star {
  position: absolute;
  width: 10px;
  height: 10px;
  background: #fff;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
  animation: twinkle 2.6s ease-in-out infinite;
}
.s1 {
  left: 230px;
  top: 70px;
}
.s2 {
  left: 8px;
  top: 70px;
  animation-delay: -0.8s;
  transform: scale(0.7);
}
.s3 {
  left: 585px;
  top: 300px;
  animation-delay: -1.4s;
}
.s4 {
  left: 236px;
  top: 410px;
  animation-delay: -2s;
  transform: scale(0.6);
}
.s5 {
  left: 470px;
  top: 64px;
  animation-delay: -0.4s;
  transform: scale(0.8);
}
@keyframes twinkle {
  0%,
  100% {
    opacity: 0.2;
    scale: 0.6;
  }
  50% {
    opacity: 1;
    scale: 1.1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .card,
  .palette,
  .star,
  .pipe,
  .sun,
  .note {
    animation: none !important;
  }
}
</style>
