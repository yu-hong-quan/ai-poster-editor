<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { posterApi, type PosterSummary } from '@/api'
import { useEditorStore } from '@/stores/editor'
import { useFolders } from '@/composables/useFolders'

const visible = defineModel<boolean>({ required: true })
const props = defineProps<{ confirmDiscard: () => Promise<boolean> }>()
const store = useEditorStore()
const { folders, total, ungrouped, load: loadFolders, create, rename, remove: removeFolder, nameOf } = useFolders('poster')

const list = ref<PosterSummary[]>([])
const loading = ref(false)
/** 'all' | 'none' | folder id */
const current = ref('all')
const keyword = ref('')
/** 类型筛选 */
const typeFilter = ref<'all' | 'poster' | 'ppt' | 'flowchart'>('all')
const TYPE_LABEL: Record<string, string> = { poster: '海报', ppt: 'PPT', flowchart: '流程图' }

const folderIds = computed(() => new Set(folders.value.map((f) => f.id)))
const shown = computed(() =>
  list.value.filter((p) => {
    const fid = p.folder_id && folderIds.value.has(p.folder_id) ? p.folder_id : null
    if (current.value === 'none' && fid) return false
    if (current.value !== 'all' && current.value !== 'none' && fid !== current.value) return false
    if (typeFilter.value !== 'all' && (p.doc_type ?? 'poster') !== typeFilter.value) return false
    return !keyword.value || p.title.includes(keyword.value)
  }),
)

async function load() {
  loading.value = true
  try {
    ;[list.value] = await Promise.all([posterApi.list(), loadFolders()])
    if (current.value !== 'all' && current.value !== 'none' && !folderIds.value.has(current.value)) current.value = 'all'
  } catch (e: any) {
    ElMessage.error('加载失败：' + e.message)
  } finally {
    loading.value = false
  }
}

watch(visible, (v) => v && load())

async function open(p: PosterSummary) {
  if (p.id !== store.posterId && !(await props.confirmDiscard())) return
  try {
    await store.openPoster(p.id)
    visible.value = false
  } catch (e: any) {
    ElMessage.error('打开失败：' + e.message)
  }
}

async function removePoster(p: PosterSummary) {
  try {
    await ElMessageBox.confirm(`确定删除「${p.title}」？`, '删除作品', { type: 'warning' })
  } catch {
    return
  }
  await posterApi.remove(p.id)
  if (store.posterId === p.id) store.posterId = null
  load()
}

async function moveTo(p: PosterSummary, folderId: string | null) {
  await posterApi.patch(p.id, { folder_id: folderId })
  if (store.posterId === p.id) store.posterFolderId = folderId
  ElMessage.success(`已移动到「${nameOf(folderId)}」`)
  load()
}

async function renamePoster(p: PosterSummary) {
  try {
    const { value } = await ElMessageBox.prompt('名称', '重命名', { inputValue: p.title, inputPattern: /\S/, inputErrorMessage: '不能为空' })
    await posterApi.patch(p.id, { title: value.trim() })
    if (store.posterId === p.id) store.title = value.trim()
    load()
  } catch {
    /* cancel */
  }
}

async function onCommand(cmd: string, p: PosterSummary) {
  if (cmd === 'open') open(p)
  if (cmd === 'rename') renamePoster(p)
  if (cmd === 'delete') removePoster(p)
  if (cmd === 'none') moveTo(p, null)
  if (cmd.startsWith('move:')) moveTo(p, cmd.slice(5))
  if (cmd === 'newFolder') {
    const f = await create()
    if (f) moveTo(p, f.id)
  }
}

async function onFolderCommand(cmd: string, id: string) {
  const f = folders.value.find((x) => x.id === id)
  if (!f) return
  if (cmd === 'rename') await rename(f)
  if (cmd === 'delete' && (await removeFolder(f))) {
    if (current.value === id) current.value = 'all'
    load()
  }
}

async function newFolder() {
  const f = await create()
  if (f) current.value = f.id
}

// 拖拽海报卡片到左侧分组
const dragPoster = ref<PosterSummary | null>(null)
const dropTarget = ref<string | null>(null)
function onDropFolder(target: string) {
  const p = dragPoster.value
  dropTarget.value = null
  dragPoster.value = null
  if (!p) return
  const fid = target === 'none' ? null : target
  if ((p.folder_id ?? null) !== fid) moveTo(p, fid)
}

const fmt = (t: number) => new Date(t * 1000).toLocaleString()
</script>

<template>
  <el-dialog v-model="visible" title="我的作品" width="980px" class="poster-dialog">
    <div class="wrap">
      <aside class="folders">
        <div class="f-item" :class="{ active: current === 'all' }" @click="current = 'all'">
          <el-icon><Files /></el-icon><span class="f-name">全部作品</span><span class="f-count">{{ total }}</span>
        </div>
        <div
          class="f-item"
          :class="{ active: current === 'none', drop: dropTarget === 'none' }"
          @click="current = 'none'"
          @dragover.prevent="dropTarget = 'none'"
          @dragleave="dropTarget = null"
          @drop.prevent="onDropFolder('none')"
        >
          <el-icon><Document /></el-icon><span class="f-name">未分组</span><span class="f-count">{{ ungrouped }}</span>
        </div>
        <div class="f-title">
          <span>分组</span>
          <el-button size="small" text type="primary" @click="newFolder"><el-icon><Plus /></el-icon>新建</el-button>
        </div>
        <div
          v-for="f in folders"
          :key="f.id"
          class="f-item"
          :class="{ active: current === f.id, drop: dropTarget === f.id }"
          @click="current = f.id"
          @dblclick="rename(f)"
          @dragover.prevent="dropTarget = f.id"
          @dragleave="dropTarget = null"
          @drop.prevent="onDropFolder(f.id)"
        >
          <el-icon><component :is="current === f.id ? 'FolderOpened' : 'Folder'" /></el-icon>
          <span class="f-name" :title="f.name">{{ f.name }}</span>
          <span class="f-count">{{ f.count }}</span>
          <el-dropdown trigger="click" class="f-menu" @command="(c: string) => onFolderCommand(c, f.id)" @click.stop>
            <el-icon @click.stop><MoreFilled /></el-icon>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="rename">重命名</el-dropdown-item>
                <el-dropdown-item command="delete">删除分组</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <p v-if="!folders.length" class="tip f-tip">新建分组后，可把作品卡片拖到分组上归类。</p>
      </aside>

      <section class="main">
        <div class="filter-row">
          <el-radio-group v-model="typeFilter" size="small">
            <el-radio-button value="all">全部类型</el-radio-button>
            <el-radio-button value="poster">海报</el-radio-button>
            <el-radio-button value="ppt">PPT</el-radio-button>
            <el-radio-button value="flowchart">流程图</el-radio-button>
          </el-radio-group>
          <el-input v-model="keyword" placeholder="搜索名称" clearable class="search">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </div>
        <div v-loading="loading" class="grid">
          <div
            v-for="p in shown"
            :key="p.id"
            class="card"
            :class="{ current: p.id === store.posterId }"
            draggable="true"
            @dragstart="dragPoster = p"
            @dragend="dragPoster = null"
            @click="open(p)"
          >
            <div class="thumb">
              <img v-if="p.thumbnail" :src="p.thumbnail" draggable="false" />
              <span v-else class="muted">无预览</span>
              <span class="type-badge">{{ TYPE_LABEL[p.doc_type ?? 'poster'] }}</span>
            </div>
            <div class="meta">
              <div class="name">{{ p.title }}</div>
              <div class="muted time">
                <el-icon><Folder /></el-icon> {{ nameOf(p.folder_id) }} · {{ fmt(p.updated_at) }}
              </div>
            </div>
            <el-dropdown class="menu" trigger="click" @command="(c: string) => onCommand(c, p)" @click.stop>
              <el-button circle size="small" @click.stop><el-icon><MoreFilled /></el-icon></el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="open">打开</el-dropdown-item>
                  <el-dropdown-item command="rename">重命名</el-dropdown-item>
                  <el-dropdown-item disabled divided>移动到</el-dropdown-item>
                  <el-dropdown-item v-if="p.folder_id" command="none">　未分组</el-dropdown-item>
                  <el-dropdown-item v-for="f in folders.filter((x) => x.id !== p.folder_id)" :key="f.id" :command="'move:' + f.id">　{{ f.name }}</el-dropdown-item>
                  <el-dropdown-item command="newFolder">　+ 新建分组…</el-dropdown-item>
                  <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
          <el-empty v-if="!loading && !shown.length" class="empty" :description="keyword ? '没有匹配的作品' : '这里还没有作品'" />
        </div>
      </section>
    </div>
  </el-dialog>
</template>

<style scoped>
.wrap {
  display: flex;
  gap: 16px;
  height: 62vh;
}
.folders {
  width: 190px;
  flex-shrink: 0;
  border-right: 1px solid var(--border);
  padding-right: 10px;
  overflow-y: auto;
}
.f-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 0 4px;
  padding-left: 8px;
  font-size: 12px;
  color: var(--muted);
}
.f-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px;
  border-radius: 6px;
  cursor: pointer;
  border: 1px dashed transparent;
}
.f-item:hover {
  background: var(--hover);
}
.f-item.active {
  background: #e8edff;
  color: var(--primary);
}
.f-item.drop {
  border-color: var(--primary);
  background: #dbe4ff;
}
.f-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.f-count {
  font-size: 12px;
  color: var(--muted);
}
.f-menu {
  display: none;
}
.f-item:hover .f-menu {
  display: inline-flex;
}
.f-item:hover .f-count {
  display: none;
}
.f-tip {
  padding: 0 8px;
}
.main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.filter-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.search {
  width: 220px;
}
.thumb {
  position: relative;
}
.type-badge {
  position: absolute;
  left: 6px;
  top: 6px;
  font-size: 11px;
  padding: 0 6px;
  border-radius: 4px;
  color: #fff;
  background: rgba(0, 0, 0, 0.5);
}
.grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  grid-auto-rows: max-content;
  gap: 14px;
  overflow-y: auto;
}
/* 空状态横跨整行并居中，不占用第一个网格单元 */
.empty {
  grid-column: 1 / -1;
  align-self: center;
  justify-self: center;
  margin-top: 8vh;
}
.card {
  position: relative;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition: box-shadow 0.15s;
}
.card:hover {
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
}
.card.current {
  border-color: var(--primary);
}
.thumb {
  height: 190px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hover);
}
.thumb img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.meta {
  padding: 8px 10px;
}
.name {
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.time {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
}
.menu {
  position: absolute;
  top: 6px;
  right: 6px;
  opacity: 0;
}
.card:hover .menu {
  opacity: 1;
}
</style>
