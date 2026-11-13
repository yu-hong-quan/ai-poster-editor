<script setup lang="ts">
import { ref, watch } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import type { SwimlaneSpec } from '@/core/swimlane'

/** 泳道属性：方向、标题、泳道名称（增删 / 调整顺序）、标题色、字号 */
const store = useEditorStore()
const spec = ref<SwimlaneSpec | null>(null)
watch(
  () => store.selection?.swimlane,
  (s) => (spec.value = s ? JSON.parse(JSON.stringify(s)) : null),
  { immediate: true, deep: true },
)

let timer = 0
function commit(patch: Partial<SwimlaneSpec>, delay = 300) {
  clearTimeout(timer)
  timer = window.setTimeout(() => getEditor().updateSwimlane(patch), delay)
}

function setLane(i: number, v: string) {
  if (!spec.value) return
  spec.value.lanes[i] = v
  commit({ lanes: spec.value.lanes })
}
function addLane() {
  if (!spec.value) return
  spec.value.lanes.push(`泳道 ${spec.value.lanes.length + 1}`)
  commit({ lanes: spec.value.lanes }, 0)
}
function removeLane(i: number) {
  if (!spec.value || spec.value.lanes.length <= 1) return
  spec.value.lanes.splice(i, 1)
  commit({ lanes: spec.value.lanes }, 0)
}
function moveLane(i: number, d: -1 | 1) {
  if (!spec.value) return
  const j = i + d
  if (j < 0 || j >= spec.value.lanes.length) return
  const l = spec.value.lanes
  ;[l[i], l[j]] = [l[j], l[i]]
  commit({ lanes: l }, 0)
}
</script>

<template>
  <div v-if="spec" class="panel-section">
    <div class="panel-title">泳道</div>
    <div class="row">
      <label>方向</label>
      <el-radio-group :model-value="spec.orientation" @change="(v: any) => commit({ orientation: v }, 0)">
        <el-radio-button value="horizontal">横向</el-radio-button>
        <el-radio-button value="vertical">纵向</el-radio-button>
      </el-radio-group>
    </div>
    <div class="row">
      <label>总标题</label>
      <el-input v-model="spec.title" placeholder="可选，如：请假审批流程" clearable @input="commit({ title: spec!.title })" />
    </div>
    <div class="panel-title sub">
      泳道（{{ spec.lanes.length }}）
      <el-button text size="small" @click="addLane"><el-icon><Plus /></el-icon>&nbsp;添加</el-button>
    </div>
    <div class="lanes">
      <div v-for="(l, i) in spec.lanes" :key="i" class="lane">
        <span class="no">{{ i + 1 }}</span>
        <el-input :model-value="l" size="small" @input="(v: string) => setLane(i, v)" />
        <el-button text size="small" :disabled="i === 0" @click="moveLane(i, -1)"><el-icon><Top /></el-icon></el-button>
        <el-button text size="small" :disabled="i === spec.lanes.length - 1" @click="moveLane(i, 1)"><el-icon><Bottom /></el-icon></el-button>
        <el-button text size="small" :disabled="spec.lanes.length <= 1" @click="removeLane(i)"><el-icon><Delete /></el-icon></el-button>
      </div>
    </div>
    <div class="row mt">
      <label>标题色</label>
      <el-color-picker :model-value="spec.headerColor" @change="(v: any) => v && commit({ headerColor: v }, 0)" />
      <label style="width: auto">字号</label>
      <el-input-number :model-value="spec.fontSize" :min="12" :max="60" controls-position="right" style="width: 110px" @change="(v: any) => commit({ fontSize: v }, 0)" />
    </div>
    <p class="tip">泳道在最底层，把流程节点拖到对应泳道即可；拖动控制点调整大小时按新尺寸重新绘制。</p>
  </div>
</template>

<style scoped>
.panel-title.sub {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.lanes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lane {
  display: flex;
  align-items: center;
  gap: 4px;
}
.lane .el-button + .el-button {
  margin-left: 0;
}
.no {
  width: 18px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}
.mt {
  margin-top: 12px;
}
</style>
