<script setup lang="ts">
import { ref, watch } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import { SIZE_PRESETS } from '@/core/types'
import FillEditor from '../FillEditor.vue'

const store = useEditorStore()
const w = ref(store.canvas.width)
const h = ref(store.canvas.height)
const scaleContent = ref(true)

watch(
  () => store.canvas,
  (c) => {
    w.value = c.width
    h.value = c.height
  },
)

function applySize(width = w.value, height = h.value) {
  getEditor().setCanvasSize(width, height, scaleContent.value)
}

const BG_PRESETS = ['#ffffff', '#f5f1ea', '#111827', '#fdf2f8', '#ecfeff', '#fef9c3', '#1e3a8a', '#7f1d1d']
</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">画布尺寸</div>
      <el-select placeholder="常用尺寸" class="w-full" @change="(i: number) => applySize(SIZE_PRESETS[i].width, SIZE_PRESETS[i].height)">
        <el-option v-for="(p, i) in SIZE_PRESETS" :key="p.name" :label="`${p.name}  ${p.width}×${p.height}`" :value="i" />
      </el-select>
      <div class="grid2" style="margin-top: 8px">
        <el-input-number v-model="w" :min="50" :max="8000" :controls="false" class="w-full" @change="applySize()">
          <template #prefix>W</template>
        </el-input-number>
        <el-input-number v-model="h" :min="50" :max="8000" :controls="false" class="w-full" @change="applySize()">
          <template #prefix>H</template>
        </el-input-number>
      </div>
      <el-checkbox v-model="scaleContent" style="margin-top: 6px">调整尺寸时等比缩放内容</el-checkbox>
    </div>
    <div class="panel-section">
      <div class="panel-title">背景</div>
      <div class="bg-presets">
        <span v-for="c in BG_PRESETS" :key="c" :style="{ background: c }" @click="getEditor().setBackground(c)"></span>
      </div>
      <FillEditor :value="store.canvas.fill" @change="(f) => getEditor().setBackground(f ?? '#ffffff')" />
    </div>
    <div class="panel-section">
      <p class="tip">
        提示：点击画布中的元素编辑属性；拖动空白处框选多个元素；按住 Shift 点击多选；
        双击文字直接编辑；拖动时会自动吸附到画布中线、边缘及其他元素。
      </p>
    </div>
  </div>
</template>

<style scoped>
.bg-presets {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
}
.bg-presets span {
  width: 24px;
  height: 24px;
  border-radius: 5px;
  border: 1px solid var(--border);
  cursor: pointer;
}
</style>
