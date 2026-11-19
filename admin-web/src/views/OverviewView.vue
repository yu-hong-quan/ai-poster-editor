<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getDemoOverview } from '../api/demo'
import type { Overview } from '../types'
import { session } from '../stores/session'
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
  try { data.value = session.demo ? await getDemoOverview() : await adminApi.overview() }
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
          <div class="panel-heading"><div><h2>访问趋势</h2><p>近 7 天 · {{ session.demo ? '演示数据' : '平台真实访问数据' }}</p></div><div class="legend"><span>浏览量</span><span>访客数</span></div></div>
          <div class="chart" role="img" aria-label="近七天浏览量及访客数柱状图，具体数值见下方数据表">
            <div v-for="day in data.recent" :key="day.day" class="chart-column">
              <span class="chart-value">{{ day.pv }}</span><div class="bar-track"><div class="bar pv" :style="{ height: `${day.pv / maxPv * 100}%` }"></div><div class="bar uv" :style="{ height: `${day.uv / maxPv * 100}%` }"></div></div><span>{{ day.day }}</span>
            </div>
          </div>
          <details class="chart-details"><summary>查看趋势数据</summary><table><caption>近七天访问统计</caption><thead><tr><th>日期</th><th>浏览量</th><th>访客数</th></tr></thead><tbody><tr v-for="day in data.recent" :key="day.day"><td>{{ day.day }}</td><td>{{ day.pv }}</td><td>{{ day.uv }}</td></tr></tbody></table></details>
        </section>
        <section class="panel launch-panel"><h2>后台建设进度</h2><p>先建立管理边界，再开放运营能力。</p>
          <div class="milestone"><span class="milestone-dot done"></span><div><strong>前端项目初始化</strong><p>导航、概览、列表及详情预览</p><el-tag size="small" type="success">已完成</el-tag></div></div>
          <div class="milestone"><span class="milestone-dot done"></span><div><strong>用户与作品管理</strong><p>独立登录、设计预览、元信息修改与回收站</p><el-tag size="small" type="success">已实现</el-tag></div></div>
          <div class="milestone"><span class="milestone-dot"></span><div><strong>内容治理与 AI 运营</strong><p>操作审计、模板发布、调用记录</p><el-tag size="small" type="info">待建设</el-tag></div></div>
        </section>
      </div>
      <section class="panel shortcuts"><div><h2>日常运营入口</h2><p>围绕创作者与设计内容开展管理。</p></div><a href="#/users">查看用户</a><a href="#/works">浏览作品</a><a href="#/templates">整理模板</a><a href="#/ai">AI 开放规划</a></section>
    </template>
  </div>
</template>
