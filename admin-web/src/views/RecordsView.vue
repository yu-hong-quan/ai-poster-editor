<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { listDemoRecords } from '../api/demo'
import type { AdminRecord, Section } from '../types'

const props = defineProps<{ section: Section }>()
const records = ref<AdminRecord[]>([])
const loading = ref(true)
const error = ref('')
const keyword = ref('')
const category = ref('')
const applied = ref({ keyword: '', category: '' })
const page = ref(1)
const pageSize = ref(10)
const selected = ref<AdminRecord | null>(null)
const drawerOpen = ref(false)
const categories = computed(() => [...new Set(records.value.map(item => item.category))])
const filtered = computed(() => records.value.filter(item =>
  (!applied.value.category || item.category === applied.value.category) &&
  `${item.id} ${item.title} ${item.owner}`.toLowerCase().includes(applied.value.keyword.toLowerCase()),
))
const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const titleLabel = computed(() => props.section === 'users' ? '用户昵称' : props.section === 'assets' ? '素材名称' : props.section === 'templates' ? '模板名称' : '作品名称')

/** 查询和重置都回到第一页，避免筛选后停留在已不存在的页码。 */
function search() { applied.value = { keyword: keyword.value.trim(), category: category.value }; page.value = 1 }
function reset() { keyword.value = ''; category.value = ''; search() }
function showDetail(record: AdminRecord) { selected.value = record; drawerOpen.value = true }
/** 后端沿用 Unix 秒时间戳，展示时统一转换，避免误当作毫秒。 */
function formatTime(value: number) { return new Date(value * 1000).toLocaleString('zh-CN', { hour12: false }) }
async function load() {
  loading.value = true
  error.value = ''
  try { records.value = await listDemoRecords(props.section) }
  catch { error.value = '列表加载失败，请重试' }
  finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <section class="panel records-panel">
    <form class="query-form" @submit.prevent="search">
      <div class="query-field"><label for="keyword">关键词</label><el-input id="keyword" v-model="keyword" placeholder="搜索名称、编号或创建者" clearable :prefix-icon="Search" /></div>
      <div class="query-field"><label for="category">分类</label><el-select id="category" v-model="category" placeholder="全部分类" clearable><el-option v-for="item in categories" :key="item" :label="item" :value="item" /></el-select></div>
      <div class="query-actions"><el-button type="primary" native-type="submit">查询</el-button><el-button @click="reset">重置</el-button></div>
    </form>
    <div class="table-toolbar"><h2>数据列表 <span>{{ filtered.length }} 条</span></h2><el-tag type="info" effect="plain">只读演示</el-tag></div>
    <el-result v-if="error" icon="error" :title="error"><template #extra><el-button @click="load">重试</el-button></template></el-result>
    <el-table v-else v-loading="loading" :data="visible" row-key="id" stripe>
      <el-table-column prop="id" label="编号" min-width="140" />
      <el-table-column :label="titleLabel" min-width="210"><template #default="{ row }"><el-button link type="primary" @click="showDetail(row)">{{ row.title }}</el-button></template></el-table-column>
      <el-table-column v-if="section !== 'users'" prop="owner" label="创建者" min-width="130" />
      <el-table-column prop="category" label="分类" min-width="130" />
      <el-table-column label="状态" min-width="110"><template #default="{ row }"><el-tag type="info" effect="light">{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column label="创建时间" min-width="185"><template #default="{ row }">{{ formatTime(row.created_at) }}</template></el-table-column>
      <el-table-column label="操作" width="90" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="showDetail(row)">详情</el-button></template></el-table-column>
      <template #empty><el-empty description="没有符合条件的数据，请调整筛选条件" /></template>
    </el-table>
    <div class="pagination"><span>当前展示虚构数据</span><el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[10, 20, 50]" :total="filtered.length" layout="total, sizes, prev, pager, next" @size-change="page = 1" /></div>
    <el-drawer v-model="drawerOpen" title="记录详情" size="min(520px, 100vw)">
      <template v-if="selected"><el-alert title="虚构演示记录，不对应真实平台数据" type="info" :closable="false" /><el-descriptions :column="1" border class="detail-list"><el-descriptions-item label="编号">{{ selected.id }}</el-descriptions-item><el-descriptions-item :label="titleLabel">{{ selected.title }}</el-descriptions-item><el-descriptions-item label="创建者">{{ selected.owner }}</el-descriptions-item><el-descriptions-item label="分类">{{ selected.category }}</el-descriptions-item><el-descriptions-item label="状态">{{ selected.status }}</el-descriptions-item><el-descriptions-item label="创建时间">{{ formatTime(selected.created_at) }}</el-descriptions-item><el-descriptions-item label="说明">{{ selected.description }}</el-descriptions-item></el-descriptions></template>
    </el-drawer>
  </section>
</template>
