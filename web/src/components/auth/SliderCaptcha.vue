<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { authApi, type Captcha } from '@/api'

/**
 * 图形滑动验证：背景与拼图缺口由服务端随机生成，缺口位置只保存在服务端。
 * 拖动滑块把拼图块移到缺口处，松手后提交距离和拖动轨迹，通过后得到一次性票据。
 */
const visible = defineModel<boolean>({ required: true })
const emit = defineEmits<{ success: [ticket: string] }>()

const HANDLE = 44
const cap = ref<Captcha | null>(null)
const loading = ref(false)
const loadError = ref('')
const state = ref<'idle' | 'dragging' | 'checking' | 'ok' | 'fail'>('idle')
const msg = ref('')
const offset = ref(0) // 滑块位移（px）

const trackW = computed(() => cap.value?.width ?? 320)
const maxHandle = computed(() => trackW.value - HANDLE)
const maxPiece = computed(() => (cap.value ? cap.value.width - cap.value.pieceSize : 0))
/** 拼图块位置与滑块位置按各自可移动范围等比映射 */
const pieceX = computed(() => (maxHandle.value ? (offset.value / maxHandle.value) * maxPiece.value : 0))

async function load() {
  loading.value = true
  loadError.value = ''
  state.value = 'idle'
  msg.value = ''
  offset.value = 0
  try {
    cap.value = await authApi.captcha()
  } catch (e: any) {
    loadError.value = e.message || '验证码加载失败'
  } finally {
    loading.value = false
  }
}

watch(visible, (v) => v && load(), { immediate: true })

let startX = 0
let startY = 0
let track: number[][] = []

function onDown(e: PointerEvent) {
  if (!cap.value || state.value !== 'idle') return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  state.value = 'dragging'
  startX = e.clientX
  startY = e.clientY
  track = [[0, 0, Math.round(performance.now())]]
}

function onMove(e: PointerEvent) {
  if (state.value !== 'dragging') return
  offset.value = Math.max(0, Math.min(maxHandle.value, e.clientX - startX))
  track.push([Math.round(pieceX.value * 10) / 10, Math.round(e.clientY - startY), Math.round(performance.now())])
  if (track.length > 500) track.splice(1, 1)
}

async function onUp() {
  if (state.value !== 'dragging' || !cap.value) return
  if (offset.value < 4) {
    state.value = 'idle'
    offset.value = 0
    return
  }
  state.value = 'checking'
  try {
    const { ticket } = await authApi.verifyCaptcha(cap.value.id, pieceX.value, track)
    state.value = 'ok'
    msg.value = `验证通过，用时 ${((track[track.length - 1][2] - track[0][2]) / 1000).toFixed(1)} 秒`
    setTimeout(() => {
      visible.value = false
      emit('success', ticket)
    }, 450)
  } catch (e: any) {
    state.value = 'fail'
    msg.value = e.message || '验证未通过'
    // 每张图只能验证一次，失败后自动换一张
    setTimeout(load, 900)
  }
}

const tip = computed(() => {
  if (state.value === 'ok' || state.value === 'fail') return msg.value
  if (state.value === 'checking') return '验证中…'
  return '向右拖动滑块，完成拼图'
})
</script>

<template>
  <el-dialog v-model="visible" width="368px" class="captcha-dialog" :show-close="true" append-to-body align-center destroy-on-close>
    <template #header>
      <div class="cap-head">
        <span>安全验证</span>
        <el-button text circle title="换一张" :disabled="loading || state === 'checking'" @click="load"><el-icon><Refresh /></el-icon></el-button>
      </div>
    </template>

    <div class="stage" :style="{ width: trackW + 'px', height: (cap?.height ?? 160) + 'px' }">
      <template v-if="cap">
        <img class="bg" :src="cap.bg" alt="验证背景" draggable="false" />
        <img
          class="piece"
          :class="{ ok: state === 'ok' }"
          :src="cap.piece"
          alt=""
          draggable="false"
          :style="{ left: pieceX + 'px', top: cap.y + 'px', width: cap.pieceSize + 'px', height: cap.pieceSize + 'px' }"
        />
      </template>
      <div v-if="loading" class="mask"><el-icon class="is-loading" :size="26"><Loading /></el-icon></div>
      <div v-else-if="loadError" class="mask err">
        {{ loadError }}
        <el-button size="small" @click="load">重试</el-button>
      </div>
      <transition name="fade">
        <div v-if="state === 'ok' || state === 'fail'" class="result" :class="state">
          <el-icon><CircleCheckFilled v-if="state === 'ok'" /><CircleCloseFilled v-else /></el-icon>
          {{ msg }}
        </div>
      </transition>
    </div>

    <div class="slider" :class="state" :style="{ width: trackW + 'px' }">
      <div class="fill" :style="{ width: offset + HANDLE / 2 + 'px' }"></div>
      <span class="hint" :style="{ opacity: offset > 10 ? 0 : 1 }">{{ tip }}</span>
      <div
        class="handle"
        :style="{ transform: `translateX(${offset}px)`, transition: state === 'dragging' ? 'none' : undefined }"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <el-icon :size="18">
          <Check v-if="state === 'ok'" />
          <Close v-else-if="state === 'fail'" />
          <Loading v-else-if="state === 'checking'" class="is-loading" />
          <DArrowRight v-else />
        </el-icon>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
.cap-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 600;
  font-size: 16px;
  padding-right: 28px;
}
.stage {
  position: relative;
  margin: 0 auto;
  border-radius: 10px;
  overflow: hidden;
  background: var(--hover);
  user-select: none;
}
.bg {
  display: block;
  width: 100%;
  height: 100%;
}
.piece {
  position: absolute;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
  pointer-events: none;
}
.piece.ok {
  filter: drop-shadow(0 0 6px rgba(34, 197, 94, 0.9));
}
.mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.55);
  color: var(--muted);
  backdrop-filter: blur(2px);
}
html.dark .mask {
  background: rgba(0, 0, 0, 0.4);
}
.mask.err {
  color: #ef4444;
  font-size: 13px;
}
.result {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  font-size: 13px;
  color: #fff;
}
.result.ok {
  background: rgba(22, 163, 74, 0.85);
}
.result.fail {
  background: rgba(220, 38, 38, 0.85);
}
.slider {
  position: relative;
  height: 44px;
  margin: 14px auto 4px;
  border-radius: 22px;
  background: var(--hover);
  border: 1px solid var(--border);
  overflow: hidden;
  user-select: none;
}
.fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  background: rgba(79, 124, 255, 0.16);
}
.slider.ok .fill {
  background: rgba(34, 197, 94, 0.18);
}
.slider.fail .fill {
  background: rgba(239, 68, 68, 0.16);
}
.hint {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-left: 30px;
  font-size: 13px;
  color: var(--muted);
  transition: opacity 0.15s;
  pointer-events: none;
}
.handle {
  position: absolute;
  left: 0;
  top: 0;
  width: 44px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 22px;
  background: linear-gradient(135deg, #60a5fa, #4f7cff 55%, #2f5bea);
  color: #fff;
  cursor: grab;
  touch-action: none;
  box-shadow: 0 4px 12px rgba(79, 124, 255, 0.4);
  transition: transform 0.3s ease;
}
.handle:active {
  cursor: grabbing;
}
.slider.ok .handle {
  background: #22c55e;
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.4);
}
.slider.fail .handle {
  background: #ef4444;
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4);
  animation: shake 0.35s;
}
@keyframes shake {
  25% {
    margin-left: -4px;
  }
  75% {
    margin-left: 4px;
  }
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
