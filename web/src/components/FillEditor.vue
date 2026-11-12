<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { buildFill, parseFill, type FillState } from '@/core/paint'
import { uploadFile } from '@/api'

const props = withDefaults(defineProps<{ value: any; allowImage?: boolean; allowNone?: boolean }>(), { allowImage: true, allowNone: true })
const emit = defineEmits<{ change: [fill: any] }>()

const state = ref<FillState>(parseFill(props.value))
watch(
  () => props.value,
  (v) => (state.value = parseFill(v)),
  { deep: true },
)

const PRESET = ['#000000', '#ffffff', '#ff4d4f', '#ff9f1a', '#ffd60a', '#22c55e', '#06b6d4', '#4f7cff', '#7c3aed', '#ec4899', '#64748b', 'rgba(0,0,0,0.5)']

function update(patch: Partial<FillState> = {}) {
  state.value = { ...state.value, ...patch }
  if (state.value.kind === 'image' && !state.value.url) return
  emit('change', buildFill(state.value))
}

function setKind(kind: FillState['kind']) {
  if (kind === 'image' && !state.value.url) {
    pickImage()
    return
  }
  update({ kind })
}

const fileInput = ref<HTMLInputElement>()
function pickImage() {
  fileInput.value?.click()
}
async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  try {
    const url = await uploadFile(f, f.name)
    update({ kind: 'image', url })
  } catch (err: any) {
    ElMessage.error('上传失败：' + err.message)
  }
}

function setStop(i: number, c: string | null) {
  const colors = [...state.value.colors]
  colors[i] = c ?? 'rgba(0,0,0,0)'
  update({ colors })
}
function addStop() {
  update({ colors: [...state.value.colors, state.value.colors[state.value.colors.length - 1]] })
}
function removeStop(i: number) {
  if (state.value.colors.length <= 2) return
  update({ colors: state.value.colors.filter((_, j) => j !== i) })
}

const ALIGNS = [
  ['top-left', '左上'],
  ['top', '上'],
  ['top-right', '右上'],
  ['left', '左'],
  ['center', '中'],
  ['right', '右'],
  ['bottom-left', '左下'],
  ['bottom', '下'],
  ['bottom-right', '右下'],
]
</script>

<template>
  <div class="fill-editor">
    <el-radio-group :model-value="state.kind" size="small" class="kinds" @change="(k: any) => setKind(k)">
      <el-radio-button v-if="allowNone" value="none">无</el-radio-button>
      <el-radio-button value="solid">纯色</el-radio-button>
      <el-radio-button value="linear">线性</el-radio-button>
      <el-radio-button value="radial">径向</el-radio-button>
      <el-radio-button v-if="allowImage" value="image">图片</el-radio-button>
    </el-radio-group>

    <div v-if="state.kind === 'solid'" class="row">
      <el-color-picker :model-value="state.color" show-alpha :predefine="PRESET" @change="(c: any) => update({ color: c ?? '#000000' })" />
      <el-input :model-value="state.color" @change="(c: string) => update({ color: c })" />
    </div>

    <template v-if="state.kind === 'linear' || state.kind === 'radial'">
      <div class="gradient-bar" :style="{ background: `linear-gradient(90deg, ${state.colors.join(',')})` }"></div>
      <div class="stops">
        <div v-for="(c, i) in state.colors" :key="i" class="stop">
          <el-color-picker :model-value="c" show-alpha :predefine="PRESET" @change="(v: any) => setStop(i, v)" />
          <el-icon v-if="state.colors.length > 2" class="rm" @click="removeStop(i)"><Close /></el-icon>
        </div>
        <el-button size="small" circle @click="addStop"><el-icon><Plus /></el-icon></el-button>
      </div>
      <div v-if="state.kind === 'linear'" class="row">
        <label>角度</label>
        <el-slider :model-value="state.angle" :min="0" :max="359" style="flex: 1" @change="(v: any) => update({ angle: v })" />
        <span class="muted angle">{{ state.angle }}°</span>
      </div>
    </template>

    <template v-if="state.kind === 'image'">
      <div class="img-row">
        <img v-if="state.url" :src="state.url" class="img-prev" />
        <el-button size="small" @click="pickImage">替换图片</el-button>
      </div>
      <div class="row">
        <label>填充</label>
        <el-select :model-value="state.mode" @change="(m: any) => update({ mode: m })">
          <el-option label="裁剪填满 (cover)" value="cover" />
          <el-option label="完整适应 (fit)" value="fit" />
          <el-option label="拉伸 (stretch)" value="stretch" />
          <el-option label="平铺 (repeat)" value="repeat" />
        </el-select>
      </div>
      <div v-if="state.mode === 'cover' || state.mode === 'fit'" class="row">
        <label>焦点</label>
        <div class="align-grid">
          <span v-for="[v, t] in ALIGNS" :key="v" :class="{ on: state.align === v }" :title="t" @click="update({ align: v })"></span>
        </div>
      </div>
    </template>
    <input ref="fileInput" type="file" accept="image/*" hidden @change="onFile" />
  </div>
</template>

<style scoped>
.kinds {
  margin-bottom: 8px;
}
.gradient-bar {
  height: 14px;
  border-radius: 4px;
  border: 1px solid var(--border);
  margin-bottom: 6px;
}
.stops {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-bottom: 8px;
}
.stop {
  position: relative;
}
.stop .rm {
  position: absolute;
  top: -5px;
  right: -5px;
  font-size: 10px;
  background: #fff;
  border-radius: 50%;
  border: 1px solid var(--border);
  cursor: pointer;
  display: none;
}
.stop:hover .rm {
  display: block;
}
.angle {
  width: 34px;
  text-align: right;
}
.img-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.img-prev {
  width: 64px;
  height: 48px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--border);
}
.align-grid {
  display: grid;
  grid-template-columns: repeat(3, 14px);
  gap: 3px;
}
.align-grid span {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  background: #e3e6ec;
  cursor: pointer;
}
.align-grid span.on {
  background: var(--primary);
}
</style>
