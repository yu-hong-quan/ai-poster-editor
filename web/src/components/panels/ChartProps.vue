<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import { CHART_COLORS, CHART_TYPES, type ChartSpec } from '@/core/chart'

/** 图表属性：类型、标题、数据表格（行 = 分类，列 = 系列）、显示选项 */
const store = useEditorStore()
const spec = ref<ChartSpec | null>(null)
watch(
  () => store.selection?.chart,
  (c) => (spec.value = c ? JSON.parse(JSON.stringify(c)) : null),
  { immediate: true, deep: true },
)
const pie = computed(() => spec.value?.type === 'pie' || spec.value?.type === 'donut')

let timer = 0
/** 输入时防抖提交，避免每个字符都生成一条撤销记录 */
function commit(patch: Partial<ChartSpec>, delay = 300) {
  clearTimeout(timer)
  timer = window.setTimeout(() => getEditor().updateChart(patch), delay)
}
const commitNow = (patch: Partial<ChartSpec>) => commit(patch, 0)

function setValue(si: number, li: number, v: number | undefined) {
  if (!spec.value) return
  spec.value.series[si].values[li] = Number(v) || 0
  commit({ series: spec.value.series })
}
function setLabel(li: number, v: string) {
  if (!spec.value) return
  spec.value.labels[li] = v
  commit({ labels: spec.value.labels })
}
function addRow() {
  if (!spec.value) return
  const s = spec.value
  s.labels.push(pie.value ? `项目 ${s.labels.length + 1}` : `第 ${s.labels.length + 1} 项`)
  s.series.forEach((x) => x.values.push(0))
  commitNow({ labels: s.labels, series: s.series })
}
function removeRow(li: number) {
  if (!spec.value || spec.value.labels.length <= 1) return
  const s = spec.value
  s.labels.splice(li, 1)
  s.series.forEach((x) => x.values.splice(li, 1))
  commitNow({ labels: s.labels, series: s.series })
}
function addSeries() {
  if (!spec.value || spec.value.series.length >= 4) return
  const s = spec.value
  s.series.push({ name: `系列 ${s.series.length + 1}`, values: s.labels.map(() => 0), color: CHART_COLORS[s.series.length % CHART_COLORS.length] })
  commitNow({ series: s.series })
}
function removeSeries(si: number) {
  if (!spec.value || spec.value.series.length <= 1) return
  spec.value.series.splice(si, 1)
  commitNow({ series: spec.value.series })
}
</script>

<template>
  <div v-if="spec" class="panel-section chart-props">
    <div class="panel-title">图表</div>
    <div class="row">
      <label>类型</label>
      <el-select :model-value="spec.type" style="flex: 1" @change="(v: any) => commitNow({ type: v })">
        <el-option v-for="t in CHART_TYPES" :key="t.value" :label="t.label" :value="t.value" />
      </el-select>
    </div>
    <div class="row">
      <label>标题</label>
      <el-input v-model="spec.title" placeholder="留空则不显示" clearable @input="commit({ title: spec!.title })" />
    </div>

    <div class="panel-title sub">
      数据
      <span>
        <el-button text size="small" @click="addRow"><el-icon><Plus /></el-icon>&nbsp;行</el-button>
        <el-button v-if="!pie" text size="small" :disabled="spec.series.length >= 4" @click="addSeries"><el-icon><Plus /></el-icon>&nbsp;系列</el-button>
      </span>
    </div>
    <div class="table-wrap">
      <table class="data">
        <thead>
          <tr>
            <th class="lab">{{ pie ? '项目' : '分类' }}</th>
            <th v-for="(s, si) in pie ? spec.series.slice(0, 1) : spec.series" :key="si">
              <div class="series-head">
                <el-color-picker v-if="!pie" v-model="s.color" size="small" @change="commitNow({ series: spec!.series })" />
                <input v-model="s.name" class="cell name" @input="commit({ series: spec!.series })" />
                <el-icon v-if="!pie && spec.series.length > 1" class="del" title="删除系列" @click="removeSeries(si)"><Close /></el-icon>
              </div>
            </th>
            <th class="op"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, li) in spec.labels" :key="li">
            <td class="lab"><input :value="l" class="cell" @input="setLabel(li, ($event.target as HTMLInputElement).value)" /></td>
            <td v-for="(s, si) in pie ? spec.series.slice(0, 1) : spec.series" :key="si">
              <input type="number" :value="s.values[li]" class="cell num" @input="setValue(si, li, ($event.target as HTMLInputElement).valueAsNumber)" />
            </td>
            <td class="op"><el-icon v-if="spec.labels.length > 1" class="del" title="删除该行" @click="removeRow(li)"><Delete /></el-icon></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="checks">
      <el-checkbox :model-value="spec.showValues" @change="(v: any) => commitNow({ showValues: v })">{{ pie ? '显示百分比' : '显示数值' }}</el-checkbox>
      <el-checkbox :model-value="spec.showLegend" @change="(v: any) => commitNow({ showLegend: v })">图例</el-checkbox>
      <el-checkbox v-if="!pie" :model-value="spec.showGrid" @change="(v: any) => commitNow({ showGrid: v })">网格线</el-checkbox>
    </div>
    <div class="row">
      <label>字号</label>
      <el-slider :model-value="spec.fontSize" :min="10" :max="48" style="flex: 1" @change="(v: any) => commitNow({ fontSize: v })" />
    </div>
    <div class="row">
      <label>文字色</label>
      <el-color-picker :model-value="spec.textColor" @change="(v: any) => v && commitNow({ textColor: v })" />
    </div>
    <p class="tip">拖动控制点调整大小时会按新尺寸重新绘制；导出 PPTX 时为可编辑的原生图表。</p>
  </div>
</template>

<style scoped>
.panel-title.sub {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
}
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
}
.data {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.data th,
.data td {
  padding: 3px 4px;
  border-bottom: 1px solid var(--border);
}
.data tr:last-child td {
  border-bottom: 0;
}
.data th {
  background: var(--hover);
  font-weight: 500;
  color: var(--label);
  text-align: left;
}
.lab {
  min-width: 70px;
}
.op {
  width: 22px;
}
.series-head {
  display: flex;
  align-items: center;
  gap: 2px;
}
.cell {
  width: 100%;
  min-width: 48px;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  font: inherit;
}
.cell:hover,
.cell:focus {
  border-color: var(--border);
  background: var(--panel);
  outline: none;
}
.cell.num {
  text-align: right;
}
.cell.name {
  font-weight: 600;
}
.del {
  cursor: pointer;
  color: var(--muted);
}
.del:hover {
  color: #ef4444;
}
.checks {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 12px 0 6px;
}
.checks .el-checkbox {
  margin-right: 0;
}
</style>
