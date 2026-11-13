<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { DOC_TYPE_LIST, DOC_TYPES } from '@/core/docTypes'
import type { DocType } from '@/core/types'
import { useEditorStore } from '@/stores/editor'

const visible = defineModel<boolean>({ required: true })
const store = useEditorStore()
const type = ref<DocType>('poster')
const width = ref(1080)
const height = ref(1920)

const presets = computed(() => DOC_TYPES[type.value].presets)

function pickType(t: DocType) {
  type.value = t
  const p = DOC_TYPES[t].presets[0]
  width.value = p.width
  height.value = p.height
}

watch(visible, (v) => v && pickType(store.docType))

/** 预设缩略框：按比例缩放到 90×56 以内 */
const thumbSize = (w: number, h: number) => {
  const k = Math.min(90 / w, 56 / h)
  return { width: Math.round(w * k) + 'px', height: Math.round(h * k) + 'px' }
}

function pick(w: number, h: number) {
  width.value = w
  height.value = h
}

const DESC: Record<DocType, string> = {
  poster: '海报、封面、长图、电商图',
  ppt: '演示文稿：版式、主题、放映、导出 PPTX',
  flowchart: '流程图、工业工艺流程图（P&ID）',
}

async function create() {
  await store.newDoc(type.value, width.value, height.value)
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" title="新建设计" width="620px">
    <div class="types">
      <div v-for="t in DOC_TYPE_LIST" :key="t.type" class="type" :class="{ active: type === t.type }" @click="pickType(t.type)">
        <el-icon :size="26"><component :is="t.icon" /></el-icon>
        <div class="tname">{{ t.label }}</div>
        <div class="muted tdesc">{{ DESC[t.type] }}</div>
      </div>
    </div>
    <div class="presets">
      <div
        v-for="p in presets"
        :key="p.name"
        class="preset"
        :class="{ active: p.width === width && p.height === height }"
        @click="pick(p.width, p.height)"
      >
        <div class="shape-box"><div class="shape" :style="thumbSize(p.width, p.height)"></div></div>
        <div class="pname">{{ p.name }}</div>
        <div class="muted psize">{{ p.width }}×{{ p.height }}</div>
      </div>
    </div>
    <div class="custom">
      自定义：
      <el-input-number v-model="width" :min="50" :max="10000" controls-position="right" /> ×
      <el-input-number v-model="height" :min="50" :max="10000" controls-position="right" /> px
    </div>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="create">创建{{ DOC_TYPES[type].label }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.types {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 16px;
}
.type {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px 12px;
  cursor: pointer;
  text-align: center;
  color: var(--label);
}
.type.active {
  border-color: var(--primary);
  background: var(--active-bg);
  color: var(--primary);
}
.tname {
  font-weight: 600;
  font-size: 15px;
  margin-top: 6px;
  color: var(--text);
}
.tdesc {
  font-size: 12px;
  margin-top: 2px;
}
.presets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
.preset {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px;
  cursor: pointer;
  text-align: center;
}
.preset.active {
  border-color: var(--primary);
  background: var(--active-bg);
}
.shape-box {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 6px;
}
.shape {
  border: 2px solid var(--border-strong);
  border-radius: 3px;
}
.pname {
  font-size: 12px;
}
.psize {
  font-size: 11px;
}
.custom {
  margin-top: 16px;
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
