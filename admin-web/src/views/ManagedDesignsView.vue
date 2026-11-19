<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminApi } from '../api/admin'
import { hasPermission } from '../stores/session'
import type { Folder, ManagedPoster, ManagedUser, TrashPoster } from '../api/admin'

const DesignPreview = defineAsyncComponent(() => import('../components/DesignPreview.vue'))
const props = defineProps<{ section: 'users' | 'works' }>()
const view = ref<'users' | 'works' | 'trash'>(props.section === 'users' ? 'users' : 'works')
const users = ref<ManagedUser[]>([])
const userOptions = ref<ManagedUser[]>([])
const works = ref<ManagedPoster[]>([])
const trash = ref<TrashPoster[]>([])
const userId = ref('')
const userName = ref('')
const keyword = ref('')
const docType = ref('')
const total = ref(0)
const page = ref(1)
const pageSize = ref(12)
const loading = ref(false)
const error = ref('')
const preview = ref<ManagedPoster | null>(null)
const previewOpen = ref(false)
const previewLoading = ref(false)
const formOpen = ref(false)
const formBusy = ref(false)
const editing = ref<ManagedPoster | null>(null)
const form = ref({ title: '', user_id: '', doc_type: 'poster', folder_id: null as string | null })
const folders = ref<Folder[]>([])
const typeLabels = { poster: '海报', ppt: '演示文稿', flowchart: '流程图' }
const formTitle = computed(() => editing.value ? '修改作品信息' : '为用户新增空白作品')

/** 每次只请求当前页，切换筛选、用户和回收站均重置分页。 */
async function load() {
  loading.value = true
  error.value = ''
  const query = new URLSearchParams({ page: String(page.value), page_size: String(pageSize.value), keyword: keyword.value.trim(), user_id: userId.value, doc_type: docType.value || '' })
  try {
    if (view.value === 'users') { const result = await adminApi.users(query); users.value = result.items; total.value = result.total }
    else if (view.value === 'trash') { const result = await adminApi.trash(query); trash.value = result.items; total.value = result.total }
    else { const result = await adminApi.posters(query); works.value = result.items; total.value = result.total }
  } catch (e) { error.value = e instanceof Error ? e.message : '数据加载失败' }
  finally { loading.value = false }
}
function search() { page.value = 1; load() }
function reset() { keyword.value = ''; docType.value = ''; search() }
function selectUser(user: ManagedUser) { userId.value = user.id; userName.value = user.nickname; view.value = 'works'; reset() }
function allUsers() { userId.value = ''; userName.value = ''; view.value = props.section === 'users' ? 'users' : 'works'; reset() }
function switchTrash() { view.value = view.value === 'trash' ? 'works' : 'trash'; reset() }
function time(value: number | null) { return value ? new Date(value * 1000).toLocaleString('zh-CN', { hour12: false }) : '暂无记录' }
function message(e: unknown) { ElMessage.error(e instanceof Error ? e.message : '操作失败，请重试') }

/** 点击效果预览才请求正文，列表只传输缩略图和元信息。 */
async function showPreview(record: ManagedPoster) {
  previewLoading.value = true
  try { preview.value = await adminApi.poster(record.id); previewOpen.value = true }
  catch (e) { message(e) }
  finally { previewLoading.value = false }
}
async function findUsers(query = '') {
  try { userOptions.value = (await adminApi.users(new URLSearchParams({ keyword: query, page_size: '50' }))).items }
  catch (e) { message(e) }
}
async function loadFolders() {
  folders.value = []
  form.value.folder_id = null
  if (form.value.user_id) folders.value = await adminApi.folders(form.value.user_id)
}
async function openForm(record?: ManagedPoster) {
  formBusy.value = true
  try {
    editing.value = record || null
    form.value = { title: record?.title || '', user_id: record?.user_id || userId.value, doc_type: record?.doc_type || 'poster', folder_id: record?.folder_id || null }
    await findUsers()
    if (form.value.user_id && !userOptions.value.some(user => user.id === form.value.user_id)) {
      userOptions.value.push({ id: form.value.user_id, nickname: record?.owner || userName.value || form.value.user_id, works: 0, phone: null, email: null, created_at: 0, last_login_at: null })
    }
    folders.value = form.value.user_id ? await adminApi.folders(form.value.user_id) : []
    formOpen.value = true
  } catch (e) { message(e) }
  finally { formBusy.value = false }
}
async function userChanged() { try { await loadFolders() } catch (e) { message(e) } }
async function save() {
  if (!form.value.title.trim() || !form.value.user_id) { ElMessage.warning('请填写名称并选择所属用户'); return }
  formBusy.value = true
  try {
    if (editing.value) await adminApi.update(editing.value.id, { title: form.value.title.trim(), folder_id: form.value.folder_id, updated_at: editing.value.updated_at })
    else await adminApi.create({ ...form.value, title: form.value.title.trim() })
    formOpen.value = false
    ElMessage.success(editing.value ? '作品信息已更新，设计内容保持原样' : '空白作品已创建')
    await load()
  } catch (e) { message(e) }
  finally { formBusy.value = false }
}
async function remove(record: ManagedPoster) {
  try {
    const result = await ElMessageBox.prompt(`将“${record.title}”移入回收站并撤销分享。原设计可恢复，素材不会删除。请填写删除原因：`, '删除作品', {
      confirmButtonText: '移入回收站', cancelButtonText: '取消', inputValidator: value => (value?.trim().length || 0) >= 2 || '请填写至少两个字的原因', type: 'warning',
    })
    await adminApi.remove(record, result.value.trim())
    ElMessage.success('已移入回收站')
    if (works.value.length === 1 && page.value > 1) page.value--
    await load()
  } catch (e) { if (e !== 'cancel' && e !== 'close') message(e) }
}
async function restore(record: TrashPoster) {
  try {
    await ElMessageBox.confirm(`恢复“${record.title}”到原用户。为避免重新公开，原分享链接保持撤销。`, '恢复作品', { confirmButtonText: '恢复', cancelButtonText: '取消' })
    await adminApi.restore(record.id)
    ElMessage.success('作品已恢复')
    if (trash.value.length === 1 && page.value > 1) page.value--
    await load()
  } catch (e) { if (e !== 'cancel' && e !== 'close') message(e) }
}
onMounted(load)
</script>

<template>
  <section class="panel managed-designs" v-loading="loading || previewLoading">
    <div class="designs-toolbar"><div><el-button v-if="userId || view === 'trash'" @click="allUsers">返回{{ section === 'users' ? '用户列表' : '全部作品' }}</el-button><strong v-if="userId">{{ userName }} 的设计</strong><strong v-else>{{ view === 'users' ? '平台用户' : view === 'trash' ? '作品回收站' : '全部用户的设计' }}</strong></div><div><el-button v-if="view !== 'users'" @click="switchTrash">{{ view === 'trash' ? '返回作品' : '回收站' }}</el-button><el-button v-if="view !== 'trash' && hasPermission('works:create') && hasPermission('users:read')" type="primary" :loading="formBusy" @click="openForm()">新增空白作品</el-button></div></div>
    <form v-if="view !== 'trash'" class="query-form" @submit.prevent="search"><div class="query-field"><label for="managed-keyword">{{ view === 'users' ? '用户昵称 / 编号' : '作品名称' }}</label><el-input id="managed-keyword" v-model="keyword" clearable /></div><div v-if="view === 'works'" class="query-field"><label for="managed-type">设计类型</label><el-select id="managed-type" v-model="docType" clearable placeholder="全部类型"><el-option v-for="(label, value) in typeLabels" :key="value" :label="label" :value="value" /></el-select></div><div class="query-actions"><el-button type="primary" native-type="submit">查询</el-button><el-button @click="reset">重置</el-button></div></form>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon /><el-button v-if="error" @click="load">重试</el-button>
    <el-table v-if="view === 'users'" :data="users" row-key="id"><el-table-column prop="nickname" label="昵称" min-width="150" /><el-table-column label="账号（脱敏）" min-width="190"><template #default="{ row }">{{ row.phone || row.email || '未填写' }}</template></el-table-column><el-table-column prop="works" label="设计数量" width="110" /><el-table-column label="注册时间" min-width="180"><template #default="{ row }">{{ time(row.created_at) }}</template></el-table-column><el-table-column v-if="hasPermission('works:read')" label="操作" width="150" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="selectUser(row)">查看全部设计</el-button></template></el-table-column><template #empty><el-empty description="暂无符合条件的用户" /></template></el-table>
    <template v-else-if="view === 'works'"><div class="design-card-grid"><article v-for="record in works" :key="record.id" class="design-card"><button class="design-thumbnail" :aria-label="`预览 ${record.title}`" @click="showPreview(record)"><img v-if="record.thumbnail" :src="record.thumbnail" :alt="record.title" loading="lazy" /><span v-else class="no-thumbnail">{{ typeLabels[record.doc_type] }}<small>点击查看实际设计效果</small></span><span class="preview-label">查看效果</span></button><div class="design-card-body"><h2>{{ record.title }}</h2><p>{{ record.owner || '未分配用户' }} · {{ typeLabels[record.doc_type] }}</p><p>{{ record.folder_name || '未分组' }} · {{ time(record.updated_at) }}</p><div class="design-card-actions"><el-button link type="primary" @click="showPreview(record)">预览</el-button><el-button v-if="hasPermission('works:update')" link type="primary" @click="openForm(record)">修改信息</el-button><el-button v-if="hasPermission('works:delete')" link type="danger" @click="remove(record)">删除</el-button></div></div></article></div><el-empty v-if="!works.length && !loading && !error" description="该范围下暂无作品" /></template>
    <el-table v-else :data="trash" row-key="id"><el-table-column prop="title" label="作品名称" min-width="180" /><el-table-column prop="owner" label="原用户" min-width="120" /><el-table-column label="删除时间" min-width="180"><template #default="{ row }">{{ time(row.deleted_at) }}</template></el-table-column><el-table-column label="操作" width="90"><template #default="{ row }"><el-button v-if="hasPermission('works:restore')" link type="primary" @click="restore(row)">恢复</el-button></template></el-table-column><template #empty><el-empty description="回收站为空" /></template></el-table>
    <div class="pagination"><span>共 {{ total }} 条</span><el-pagination v-model:current-page="page" :page-size="pageSize" :total="total" layout="prev, pager, next" @current-change="load" /></div>
    <el-dialog v-model="formOpen" :title="formTitle" width="min(540px, 94vw)" :close-on-click-modal="false"><el-alert :title="editing ? '仅修改名称与分组，不会修改用户的设计内容。' : '在指定用户账号下新增空白作品，不影响已有设计。'" type="info" :closable="false" /><el-form label-position="top" class="metadata-form" @submit.prevent="save"><el-form-item label="所属用户" required><el-select v-model="form.user_id" filterable remote :remote-method="findUsers" :disabled="!!editing" placeholder="搜索用户昵称" @change="userChanged"><el-option v-for="user in userOptions" :key="user.id" :label="user.nickname" :value="user.id" /></el-select></el-form-item><el-form-item label="作品名称" required><el-input v-model="form.title" maxlength="100" show-word-limit /></el-form-item><el-form-item v-if="!editing" label="设计类型"><el-select v-model="form.doc_type"><el-option v-for="(label, value) in typeLabels" :key="value" :label="label" :value="value" /></el-select></el-form-item><el-form-item label="所属分组"><el-select v-model="form.folder_id" clearable placeholder="未分组" @clear="form.folder_id = null"><el-option v-for="folder in folders" :key="folder.id" :label="folder.name" :value="folder.id" /></el-select></el-form-item></el-form><template #footer><el-button :disabled="formBusy" @click="formOpen = false">取消</el-button><el-button type="primary" :loading="formBusy" @click="save">保存</el-button></template></el-dialog>
    <el-dialog v-model="previewOpen" :title="preview?.title || '设计效果'" width="94vw" destroy-on-close top="3vh"><DesignPreview v-if="preview?.data && previewOpen" :document="preview.data" :key="preview.id" /></el-dialog>
  </section>
</template>
