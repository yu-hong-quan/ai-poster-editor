<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules, type TreeInstance } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { systemApi } from '../api/system'
import type { SystemCatalog, SystemKind, SystemRecord } from '../api/system'
import { adminApi } from '../api/admin'
import { hasPermission, session } from '../stores/session'

const props = defineProps<{ section: SystemKind }>()
const names = { menus: '菜单', admins: '后台用户', roles: '角色', permissions: '权限' }
const keyword = ref('')
const status = ref('')
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const rows = ref<SystemRecord[]>([])
const catalog = ref<SystemCatalog>({ roles: [], permissions: [], menus: [], routes: [], icons: [] })
const loading = ref(false)
const error = ref('')
const dialogOpen = ref(false)
const saving = ref(false)
const editing = ref<SystemRecord | null>(null)
const formRef = ref<FormInstance>()
const permissionTree = ref<TreeInstance>()
const form = reactive({ account: '', nickname: '', password: '', name: '', code: '', module: '', description: '', status: 'active', role_ids: [] as string[], permission_ids: [] as string[], parent_id: null as string | null, route: null as string | null, permission_code: '', icon: 'Menu', sort_order: 0, directory: false })
const canWrite = computed(() => hasPermission(`system:${props.section}:write`) && (props.section !== 'permissions' || session.admin?.is_superuser))
const rules = computed<FormRules>(() => ({
  account: [{ required: true, whitespace: true, message: '请输入账号', trigger: 'blur' }, { min: 3, max: 100, message: '账号需为 3～100 位', trigger: 'blur' }],
  name: [{ required: true, whitespace: true, message: '请输入名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入编码', trigger: 'blur' }, { pattern: /^[A-Za-z][A-Za-z0-9:_-]+$/, message: '以字母开头，只使用字母、数字、冒号、下划线或横线', trigger: 'blur' }],
  module: [{ required: true, whitespace: true, message: '请输入所属模块', trigger: 'blur' }],
  password: [{ validator: (_rule, value: string, callback) => {
    if ((!editing.value && !value) || (value && (value.length < 8 || value.length > 32 || !/[A-Za-z]/.test(value) || !/\d/.test(value)))) callback(new Error('密码需为 8～32 位，包含字母和数字'))
    else callback()
  }, trigger: 'blur' }],
}))
const tableRows = computed(() => {
  if (props.section !== 'menus') return rows.value
  const lookup = new Map(rows.value.map(row => [row.id, { ...row, children: [] as SystemRecord[] }]))
  const roots: SystemRecord[] = []
  for (const row of lookup.values()) {
    const parent = row.parent_id ? lookup.get(row.parent_id) : undefined
    if (parent) parent.children.push(row)
    else roots.push(row)
  }
  return roots
})
const treeData = computed(() => {
  const groups = new Map<string, { id: string; label: string; children: { id: string; label: string; disabled: boolean }[] }>()
  for (const item of catalog.value.permissions) {
    const module = item.module || '其他'
    if (!groups.has(module)) groups.set(module, { id: `group:${module}`, label: module, children: [] })
    groups.get(module)!.children.push({ id: item.id, label: `${item.name}（${item.code}）${item.status === 'disabled' ? ' · 已停用' : ''}`, disabled: !hasPermission(item.code!) })
  }
  return [...groups.values()]
})
const parentMenus = computed(() => catalog.value.menus.filter(menu => !menu.route && menu.id !== editing.value?.id))
function roleNames(ids: string[] = []) { return ids.map(id => catalog.value.roles.find(role => role.id === id)?.name || id).join('、') || '未分配' }
function menuName(id?: string | null) { return catalog.value.menus.find(menu => menu.id === id)?.name || '顶级菜单' }
function report(e: unknown) { ElMessage.error(e instanceof Error ? e.message : '操作失败，请重试') }

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [result, options] = await Promise.all([systemApi.list(props.section, new URLSearchParams({ keyword: keyword.value.trim(), status: status.value || '', page: String(page.value), page_size: String(pageSize.value) })), systemApi.catalog()])
    rows.value = result.items
    total.value = result.total
    catalog.value = options
  } catch (e) { error.value = e instanceof Error ? e.message : '加载失败，请重试' }
  finally { loading.value = false }
}
function search() { page.value = 1; load() }
function reset() { keyword.value = ''; status.value = ''; search() }
function changeRoute() { form.permission_code = catalog.value.routes.find(item => item.route === form.route)?.permission_code || '' }
function changeDirectory() { form.route = null; form.permission_code = '' }
function mayDelete(row: SystemRecord) { return canWrite.value && !row.builtin && row.id !== session.admin?.id }

/** 新增与编辑都显式重置表单，避免残留密码、旧授权或菜单归属。 */
async function openForm(row?: SystemRecord) {
  editing.value = row || null
  Object.assign(form, { account: row?.account || '', nickname: row?.nickname || '', password: '', name: row?.name || '', code: row?.code || '', module: row?.module || '', description: row?.description || '', status: row?.status || 'active', role_ids: [...row?.role_ids || []], permission_ids: [...row?.permission_ids || []], parent_id: row?.parent_id || null, route: row?.route || null, permission_code: row?.permission_code || '', icon: row?.icon || 'Menu', sort_order: row?.sort_order || 0, directory: !!row && !row.route })
  dialogOpen.value = true
  await nextTick()
  formRef.value?.clearValidate()
  permissionTree.value?.setCheckedKeys(form.permission_ids)
}
async function save() {
  if (saving.value || !await formRef.value?.validate().catch(() => false)) return
  if (props.section === 'menus' && !form.directory && !form.route) { ElMessage.warning('请选择菜单页面'); return }
  saving.value = true
  try {
    let payload: Record<string, unknown>
    if (props.section === 'admins') payload = { account: form.account.trim(), nickname: form.nickname.trim(), password: form.password, status: form.status, role_ids: form.role_ids }
    else if (props.section === 'roles') payload = { name: form.name.trim(), code: form.code, description: form.description, status: form.status, permission_ids: (permissionTree.value?.getCheckedKeys() || []).filter(id => catalog.value.permissions.some(item => item.id === id)) }
    else if (props.section === 'permissions') payload = { name: form.name.trim(), code: form.code, module: form.module.trim(), description: form.description, status: form.status }
    else payload = { name: form.name.trim(), parent_id: form.parent_id || null, route: form.directory ? null : form.route, permission_code: form.directory ? '' : form.permission_code, icon: form.icon, sort_order: form.sort_order, status: form.status }
    await systemApi.save(props.section, editing.value?.id || null, payload)
    dialogOpen.value = false
    if (props.section === 'admins' && editing.value?.id === session.admin?.id && form.password) {
      session.token = ''; session.admin = null; ElMessage.success('密码已更新，请重新登录'); return
    }
    form.password = ''
    session.admin = await adminApi.me()
    ElMessage.success('保存成功')
    await load()
  } catch (e) { report(e) }
  finally { saving.value = false }
}
async function remove(row: SystemRecord) {
  try {
    await ElMessageBox.confirm(`确定删除${names[props.section]}“${row.name || row.account}”吗？`, `删除${names[props.section]}`, { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    await systemApi.remove(props.section, row.id)
    if (rows.value.length === 1 && page.value > 1) page.value--
    session.admin = await adminApi.me()
    ElMessage.success('删除成功')
    await load()
  } catch (e) { if (e !== 'cancel' && e !== 'close') report(e) }
}
onMounted(load)
</script>

<template>
  <section class="panel system-management" v-loading="loading">
    <form class="query-form" @submit.prevent="search"><div class="query-field"><label for="system-keyword">{{ section === 'admins' ? '账号 / 昵称' : '名称 / 编码' }}</label><el-input id="system-keyword" v-model="keyword" clearable /></div><div class="query-field"><label for="system-status">状态</label><el-select id="system-status" v-model="status" clearable placeholder="全部状态"><el-option label="启用" value="active" /><el-option label="停用" value="disabled" /></el-select></div><div class="query-actions"><el-button type="primary" native-type="submit">查询</el-button><el-button @click="reset">重置</el-button></div></form>
    <div class="table-toolbar"><h2>{{ names[section] }}列表 <span>{{ total }} 条</span></h2><el-button v-if="canWrite" type="primary" :icon="Plus" @click="openForm()">新增{{ names[section] }}</el-button></div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" /><el-button v-if="error" @click="load">重试</el-button>
    <el-table :data="tableRows" row-key="id" default-expand-all :tree-props="{ children: 'children' }">
      <el-table-column v-if="section === 'admins'" prop="account" label="账号" min-width="160" /><el-table-column :prop="section === 'admins' ? 'nickname' : 'name'" :label="section === 'admins' ? '昵称' : '名称'" min-width="160" />
      <el-table-column v-if="section === 'admins'" label="角色" min-width="200"><template #default="{ row }"><el-tag v-if="row.is_superuser" size="small">超级管理员</el-tag><span v-else>{{ roleNames(row.role_ids) }}</span></template></el-table-column>
      <el-table-column v-if="section === 'roles' || section === 'permissions'" prop="code" label="编码" min-width="200" />
      <el-table-column v-if="section === 'roles'" label="权限数量" width="110"><template #default="{ row }">{{ row.permission_ids.length }}</template></el-table-column>
      <el-table-column v-if="section === 'permissions'" prop="module" label="所属模块" min-width="120" />
      <el-table-column v-if="section === 'menus'" label="类型" width="90"><template #default="{ row }">{{ row.route ? '页面' : '目录' }}</template></el-table-column>
      <el-table-column v-if="section === 'menus'" label="父级" min-width="120"><template #default="{ row }">{{ menuName(row.parent_id) }}</template></el-table-column><el-table-column v-if="section === 'menus'" prop="route" label="页面标识" min-width="140" /><el-table-column v-if="section === 'menus'" prop="sort_order" label="排序" width="80" />
      <el-table-column label="状态" width="100"><template #default="{ row }"><el-tag :type="row.status === 'active' ? 'success' : 'info'">{{ row.status === 'active' ? '启用' : '停用' }}</el-tag></template></el-table-column>
      <el-table-column v-if="section === 'permissions'" label="来源" width="100"><template #default="{ row }">{{ row.builtin ? '系统内置' : '自定义' }}</template></el-table-column><el-table-column v-if="section === 'roles' || section === 'permissions'" prop="description" label="说明" min-width="180" show-overflow-tooltip />
      <el-table-column v-if="canWrite" label="操作" width="150" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="openForm(row)">编辑</el-button><el-button v-if="mayDelete(row)" link type="danger" @click="remove(row)">删除</el-button></template></el-table-column><template #empty><el-empty description="暂无符合条件的数据" /></template>
    </el-table>
    <div class="pagination"><span>共 {{ total }} 条</span><el-pagination v-model:current-page="page" v-model:page-size="pageSize" :page-sizes="[20, 50, 100]" :total="total" layout="sizes, prev, pager, next" @current-change="load" @size-change="search" /></div>
    <el-dialog v-model="dialogOpen" :title="`${editing ? '编辑' : '新增'}${names[section]}`" width="min(680px, 94vw)" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @closed="form.password = ''">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="system-form" @submit.prevent="save">
        <template v-if="section === 'admins'"><el-form-item label="账号" prop="account"><el-input v-model="form.account" maxlength="100" autocomplete="off" /></el-form-item><el-form-item label="昵称" prop="nickname"><el-input v-model="form.nickname" maxlength="40" /></el-form-item><el-form-item :label="editing ? '重设密码（留空保持不变）' : '登录密码'" prop="password"><el-input v-model="form.password" type="password" show-password autocomplete="new-password" maxlength="32" /></el-form-item><el-form-item v-if="!editing?.is_superuser" label="角色分配"><el-select v-model="form.role_ids" multiple filterable placeholder="选择角色"><el-option v-for="role in catalog.roles" :key="role.id" :label="`${role.name}${role.status === 'disabled' ? '（已停用）' : ''}`" :value="role.id" /></el-select></el-form-item></template>
        <template v-else><el-form-item label="名称" prop="name"><el-input v-model="form.name" maxlength="50" /></el-form-item><el-form-item v-if="section !== 'menus'" label="编码" prop="code"><el-input v-model="form.code" :disabled="!!editing" maxlength="100" /></el-form-item><el-form-item v-if="section === 'permissions'" label="所属模块" prop="module"><el-input v-model="form.module" maxlength="50" /></el-form-item></template>
        <template v-if="section === 'menus'"><el-form-item label="菜单类型"><el-radio-group v-model="form.directory" :disabled="!!editing?.builtin" @change="changeDirectory"><el-radio :value="true">目录</el-radio><el-radio :value="false">页面</el-radio></el-radio-group></el-form-item><el-form-item label="父级目录"><el-select v-model="form.parent_id" clearable placeholder="顶级菜单"><el-option v-for="menu in parentMenus" :key="menu.id" :label="menu.name" :value="menu.id" /></el-select></el-form-item><el-form-item v-if="!form.directory" label="页面" required><el-select v-model="form.route" :disabled="!!editing?.builtin" @change="changeRoute"><el-option v-for="route in catalog.routes" :key="route.route" :label="route.name" :value="route.route" /></el-select></el-form-item><el-form-item v-if="!form.directory" label="访问权限"><el-input :model-value="form.permission_code" disabled /></el-form-item><el-form-item label="图标"><el-select v-model="form.icon"><el-option v-for="icon in catalog.icons" :key="icon" :label="icon" :value="icon" /></el-select></el-form-item><el-form-item label="排序"><el-input-number v-model="form.sort_order" :min="0" :max="100000" /></el-form-item></template>
        <el-form-item label="状态"><el-radio-group v-model="form.status"><el-radio value="active">启用</el-radio><el-radio value="disabled">停用</el-radio></el-radio-group></el-form-item>
        <el-form-item v-if="section === 'roles'" label="权限分配"><el-tree ref="permissionTree" class="permission-tree" :data="treeData" node-key="id" show-checkbox default-expand-all :props="{ label: 'label', children: 'children', disabled: 'disabled' }" /></el-form-item>
        <el-form-item v-if="section === 'roles' || section === 'permissions'" label="说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="300" show-word-limit /></el-form-item>
      </el-form><template #footer><el-button :disabled="saving" @click="dialogOpen = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
    </el-dialog>
  </section>
</template>
