<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { adminRequest } from '../api/request'
import type { PageResult } from '../types'
import type { PosterDoc } from '@platform/core/types'

const DesignPreview = defineAsyncComponent(() => import('../components/DesignPreview.vue'))
const props = defineProps<{ section: 'templates' | 'assets' }>()
interface Resource { id?: string; url?: string; title?: string; thumbnail?: string; owner: string | null; category?: string; ai?: number; created_at: number; data?: PosterDoc }
const rows = ref<Resource[]>([])
const page = ref(1)
const total = ref(0)
const keyword = ref('')
const userId = ref('')
const source = ref('')
const loading = ref(false)
const error = ref('')
const preview = ref<Resource | null>(null)
const previewOpen = ref(false)
async function load() {
  loading.value = true
  error.value = ''
  try {
    const query = new URLSearchParams({ page: String(page.value), page_size: '12', user_id: userId.value.trim() })
    if (props.section === 'templates') query.set('keyword', keyword.value.trim())
    if (props.section === 'assets' && source.value) query.set('ai', source.value)
    const result = await adminRequest<PageResult<Resource>>(`/${props.section}?${query}`)
    rows.value = result.items
    total.value = result.total
  } catch (e) { error.value = e instanceof Error ? e.message : '资源加载失败' }
  finally { loading.value = false }
}
function search() { page.value = 1; load() }
function reset() { keyword.value = ''; userId.value = ''; source.value = ''; search() }
/** 模板也采用真实画板预览；素材直接显示原图，不改写原资源。 */
async function openPreview(row: Resource) {
  try {
    preview.value = props.section === 'templates' ? await adminRequest<Resource>(`/templates/${encodeURIComponent(row.id!)}`) : row
    previewOpen.value = true
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '打开失败') }
}
onMounted(load)
</script>
<template>
  <section class="panel" v-loading="loading"><el-alert title="用户模板与素材只读查看；作品的增删改查请进入用户管理或作品管理。" type="info" :closable="false" />
    <form class="query-form metadata-form" @submit.prevent="search"><div class="query-field"><label for="resource-user">所属用户编号</label><el-input id="resource-user" v-model="userId" placeholder="留空查看全部用户" clearable /></div><div v-if="section === 'templates'" class="query-field"><label for="resource-keyword">模板名称</label><el-input id="resource-keyword" v-model="keyword" clearable /></div><div v-else class="query-field"><label for="resource-source">素材来源</label><el-select id="resource-source" v-model="source" clearable placeholder="全部来源"><el-option label="AI 生成" value="true" /><el-option label="用户上传" value="false" /></el-select></div><div><el-button type="primary" native-type="submit">查询</el-button><el-button @click="reset">重置</el-button></div></form>
    <el-alert v-if="error" :title="error" type="error" :closable="false" /><el-button v-if="error" @click="load">重试</el-button>
    <div class="design-card-grid"><article v-for="row in rows" :key="row.id || row.url" class="design-card"><button class="design-thumbnail" :aria-label="`预览 ${row.title || '素材'}`" @click="openPreview(row)"><img v-if="row.thumbnail || row.url" :src="row.thumbnail || row.url" :alt="row.title || '用户素材'" loading="lazy" /><span v-else class="no-thumbnail">模板<small>点击查看设计效果</small></span></button><div class="design-card-body"><h2>{{ row.title || row.url?.split('/').pop() }}</h2><p>{{ row.owner || '未分配用户' }} · {{ row.category || (row.ai ? 'AI 生成' : '用户上传') }}</p><el-button link type="primary" @click="openPreview(row)">查看效果</el-button></div></article></div>
    <el-empty v-if="!loading && !error && !rows.length" description="暂无符合条件的资源" /><div class="pagination"><span>共 {{ total }} 条</span><el-pagination v-model:current-page="page" :page-size="12" :total="total" layout="prev, pager, next" @current-change="load" /></div>
    <el-dialog v-model="previewOpen" :title="preview?.title || '素材预览'" width="94vw" destroy-on-close top="3vh"><DesignPreview v-if="previewOpen && preview?.data" :document="preview.data" /><img v-else-if="preview?.url" :src="preview.url" alt="用户素材原图" style="display:block;max-width:100%;max-height:75vh;margin:auto" /></el-dialog>
  </section>
</template>
