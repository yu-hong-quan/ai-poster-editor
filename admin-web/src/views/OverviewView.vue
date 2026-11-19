<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Overview } from '../types'
import { adminApi } from '../api/admin'

const data = ref<Overview | null>(null)
const loading = ref(true)
const error = ref('')
const metrics = computed(() => data.value ? [
  { label: '平台注册用户', value: data.value.users, note: '账号与创作情况', href: 'users' },
  { label: '云端作品', value: data.value.works, note: '海报 / PPT / 流程图', href: 'works' },
  { label: '已保存模板', value: data.value.templates, note: '用户个人模板', href: 'templates' },
  { label: '设计素材', value: data.value.assets, note: '用户上传与 AI 生成', href: 'assets' },
] : [])
const maxPv = computed(() => Math.max(1, ...data.value?.recent.map(day => day.pv) || []))

/** 数据源替换时保留失败反馈，避免接口异常被展示成全零业务数据。 */
async function load() {
  loading.value = true
  error.value = ''
  try { data.value = await adminApi.overview() }
  catch { error.value = '概览加载失败，请重试' }
  finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <div v-loading="loading">
    <el-result v-if="error" icon="error" :title="error"><template #extra><el-button @click="load">重试</el-button></template></el-result>
    <template v-else-if="data">
      <div class="metric-grid">
        <a v-for="(metric, index) in metrics" :key="metric.label" :href="`#/${metric.href}`" class="metric" :class="`metric-${index}`">
          <div>{{ metric.label }}<span class="metric-arrow">↗</span></div><strong>{{ metric.value.toLocaleString('zh-CN') }}</strong><small>{{ metric.note }}</small>
        </a>
      </div>
      <div class="overview-grid">
        <section class="panel trend-panel">
          <div class="panel-heading"><div><h2>访问趋势</h2><p>近 7 天</p></div><div class="legend"><span>浏览量</span><span>访客数</span></div></div>
          <div class="chart" role="img" aria-label="近七天浏览量及访客数柱状图，具体数值见下方数据表">
            <div v-for="day in data.recent" :key="day.day" class="chart-column">
              <span class="chart-value">{{ day.pv }}</span><div class="bar-track"><div class="bar pv" :style="{ height: `${day.pv / maxPv * 100}%` }"></div><div class="bar uv" :style="{ height: `${day.uv / maxPv * 100}%` }"></div></div><span>{{ day.day.slice(-5).replace('-', '/') }}</span>
            </div>
          </div>
          <details class="chart-details"><summary>查看趋势数据</summary><table><caption>近七天访问统计</caption><thead><tr><th>日期</th><th>浏览量</th><th>访客数</th></tr></thead><tbody><tr v-for="day in data.recent" :key="day.day"><td>{{ day.day }}</td><td>{{ day.pv }}</td><td>{{ day.uv }}</td></tr></tbody></table></details>
        </section>
      </div>
    </template>
  </div>
</template>
