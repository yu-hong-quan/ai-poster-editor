<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { assetApi, listUploads, uploadFile, type Asset } from '@/api'
import { useFolders } from '@/composables/useFolders'

const store = useEditorStore()
const { folders, total, ungrouped, load: loadFolders, create, rename, remove, nameOf } = useFolders('asset')

const input = ref<HTMLInputElement>()
const uploading = ref(false)
const images = ref<Asset[]>([])
const loading = ref(false)
/** 'all' | 'none' | folder id */
const folder = ref('all')
const aiOnly = ref(false)

// 批量管理
const managing = ref(false)
const picked = ref(new Set<string>())

const currentFolder = computed(() => folders.value.find((f) => f.id === folder.value))
const folderLabel = computed(() =>
  folder.value === 'all' ? `全部图片 (${total.value})` : folder.value === 'none' ? `未分组 (${ungrouped.value})` : `${currentFolder.value?.name ?? ''} (${currentFolder.value?.count ?? 0})`,
)

async function load() {
  loading.value = true
  try {
    await loadFolders()
    if (folder.value !== 'all' && folder.value !== 'none' && !currentFolder.value) folder.value = 'all'
    images.value = await listUploads(folder.value, aiOnly.value)
    picked.value = new Set([...picked.value].filter((u) => images.value.some((i) => i.url === u)))
  } catch {
    /* 后端未启动 */
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch([folder, aiOnly], load)

async function onFiles(e: Event) {
  const files = [...((e.target as HTMLInputElement).files ?? [])]
  ;(e.target as HTMLInputElement).value = ''
  if (!files.length) return
  uploading.value = true
  // 选中具体分组时上传到该分组
  const target = currentFolder.value?.id ?? null
  try {
    for (const f of files) {
      const url = await uploadFile(f, f.name, '', target)
      await getEditor().addImage(url)
    }
    load()
  } catch (err: any) {
    ElMessage.error('上传失败：' + err.message)
  } finally {
    uploading.value = false
  }
}

function onImageClick(img: Asset) {
  if (managing.value) return togglePick(img.url)
  getEditor().addImage(img.url)
}
function asBg(url: string) {
  getEditor().addImage(url, { asBackground: true })
}
function replace(url: string) {
  if (!getEditor().replaceSelectedImage(url)) ElMessage.warning('请先选中一个元素')
}
function onDragStart(e: DragEvent, url: string) {
  e.dataTransfer?.setData('text/poster-image', url)
}

// ---------------- 分组 / 批量
function togglePick(url: string) {
  const s = new Set(picked.value)
  s.has(url) ? s.delete(url) : s.add(url)
  picked.value = s
}
function toggleManage() {
  managing.value = !managing.value
  picked.value = new Set()
}
function pickAll() {
  picked.value = picked.value.size === images.value.length ? new Set() : new Set(images.value.map((i) => i.url))
}

async function moveUrls(urls: string[], target: string | null) {
  if (!urls.length) return
  await assetApi.move(urls, target)
  ElMessage.success(`已移动 ${urls.length} 张到「${nameOf(target)}」`)
  picked.value = new Set()
  load()
}

async function onMoveCommand(cmd: string, urls: string[]) {
  if (cmd === 'none') return moveUrls(urls, null)
  if (cmd === 'new') {
    const f = await create()
    if (f) moveUrls(urls, f.id)
    return
  }
  moveUrls(urls, cmd)
}

async function deleteUrls(urls: string[]) {
  if (!urls.length) return
  try {
    await ElMessageBox.confirm(`删除 ${urls.length} 张图片？已经使用这些图片的海报将无法显示它们，此操作不可恢复。`, '删除图片', {
      type: 'warning',
      confirmButtonText: '删除',
    })
  } catch {
    return
  }
  await assetApi.remove(urls)
  picked.value = new Set()
  load()
}

async function onFolderCommand(cmd: string) {
  if (cmd === 'new') {
    const f = await create()
    if (f) folder.value = f.id
  } else if (cmd === 'rename' && currentFolder.value) {
    await rename(currentFolder.value)
  } else if (cmd === 'delete' && currentFolder.value) {
    if (await remove(currentFolder.value)) folder.value = 'all'
  }
}

// 拖图片到分组标签上归类
const dropFolder = ref<string | null>(null)
function onDropToFolder(e: DragEvent, target: string) {
  dropFolder.value = null
  const url = e.dataTransfer?.getData('text/poster-image')
  if (!url) return
  const urls = managing.value && picked.value.has(url) ? [...picked.value] : [url]
  moveUrls(urls, target === 'none' ? null : target)
}
</script>

<template>
  <div>
    <div class="panel-section">
      <el-button type="primary" class="w-full" :loading="uploading" @click="input?.click()">
        <el-icon><Upload /></el-icon>&nbsp;上传图片{{ currentFolder ? `到「${currentFolder.name}」` : '' }}
      </el-button>
      <input ref="input" type="file" accept="image/*" multiple hidden @change="onFiles" />
      <p class="tip">支持拖拽图片到画布、Ctrl+V 粘贴截图。拉伸图片边框即为裁剪，可在右侧切换填充模式。</p>
    </div>

    <div class="panel-section">
      <!-- 分组选择 -->
      <div class="folder-bar">
        <el-select v-model="folder" class="folder-select" :placeholder="folderLabel">
          <template #label>{{ folderLabel }}</template>
          <el-option value="all" :label="`全部图片 (${total})`" />
          <el-option value="none" :label="`未分组 (${ungrouped})`" />
          <el-option v-for="f in folders" :key="f.id" :value="f.id" :label="`${f.name} (${f.count})`">
            <el-icon style="vertical-align: -2px"><Folder /></el-icon> {{ f.name }} <span class="muted">({{ f.count }})</span>
          </el-option>
        </el-select>
        <el-dropdown trigger="click" @command="onFolderCommand">
          <el-button><el-icon><FolderAdd /></el-icon></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="new">新建分组</el-dropdown-item>
              <el-dropdown-item command="rename" :disabled="!currentFolder">重命名当前分组</el-dropdown-item>
              <el-dropdown-item command="delete" :disabled="!currentFolder">删除当前分组</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>

      <!-- 拖放归类目标 -->
      <div v-if="folders.length" class="drop-tags">
        <span
          v-for="f in [{ id: 'none', name: '未分组' }, ...folders]"
          :key="f.id"
          class="drop-tag"
          :class="{ on: dropFolder === f.id, active: folder === f.id }"
          @click="folder = f.id"
          @dragover.prevent="dropFolder = f.id"
          @dragleave="dropFolder = null"
          @drop.prevent="onDropToFolder($event, f.id)"
        >
          {{ f.name }}
        </span>
      </div>

      <div class="filter-bar">
        <el-checkbox v-model="aiOnly" size="small">只看 AI 生成</el-checkbox>
        <el-button size="small" text :type="managing ? 'primary' : ''" @click="toggleManage">{{ managing ? '完成' : '批量管理' }}</el-button>
      </div>

      <div v-if="managing" class="batch-bar">
        <el-button size="small" text @click="pickAll">{{ picked.size === images.length && images.length ? '取消全选' : '全选' }}</el-button>
        <span class="muted">已选 {{ picked.size }}</span>
        <el-dropdown trigger="click" :disabled="!picked.size" @command="(c: string) => onMoveCommand(c, [...picked])">
          <el-button size="small" :disabled="!picked.size">移动到</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="none">未分组</el-dropdown-item>
              <el-dropdown-item v-for="f in folders" :key="f.id" :command="f.id">{{ f.name }}</el-dropdown-item>
              <el-dropdown-item command="new" divided>+ 新建分组…</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button size="small" type="danger" plain :disabled="!picked.size" @click="deleteUrls([...picked])">删除</el-button>
      </div>

      <div v-loading="loading" class="img-grid">
        <div
          v-for="img in images"
          :key="img.url"
          class="img"
          :class="{ picked: picked.has(img.url) }"
          draggable="true"
          @dragstart="onDragStart($event, img.url)"
          @click="onImageClick(img)"
        >
          <img :src="img.url" loading="lazy" draggable="false" />
          <span v-if="img.ai" class="ai-badge">AI</span>
          <span v-if="managing" class="check"><el-icon v-if="picked.has(img.url)"><Check /></el-icon></span>
          <div v-else class="ops" @click.stop>
            <el-tooltip content="设为背景"><el-icon @click="asBg(img.url)"><PictureFilled /></el-icon></el-tooltip>
            <el-tooltip v-if="store.selection" content="替换选中图片"><el-icon @click="replace(img.url)"><Switch /></el-icon></el-tooltip>
            <el-dropdown trigger="click" @command="(c: string) => (c === 'delete' ? deleteUrls([img.url]) : onMoveCommand(c, [img.url]))">
              <el-icon><MoreFilled /></el-icon>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item disabled>移动到（当前：{{ nameOf(img.folder_id) }}）</el-dropdown-item>
                  <el-dropdown-item v-if="img.folder_id" command="none">未分组</el-dropdown-item>
                  <el-dropdown-item v-for="f in folders.filter((x) => x.id !== img.folder_id)" :key="f.id" :command="f.id">{{ f.name }}</el-dropdown-item>
                  <el-dropdown-item command="new">+ 新建分组…</el-dropdown-item>
                  <el-dropdown-item command="delete" divided>删除图片</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </div>
      </div>
      <el-empty v-if="!loading && !images.length" :image-size="60" description="这里还没有图片" />
      <p v-if="folders.length" class="tip">把图片拖到上方分组标签上即可归类；批量管理模式下会移动全部已选图片。</p>
    </div>
  </div>
</template>

<style scoped>
.folder-bar {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}
.folder-select {
  flex: 1;
}
.drop-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.drop-tag {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 10px;
  border: 1px dashed var(--border);
  cursor: pointer;
  color: #5b6475;
}
.drop-tag.active {
  border-style: solid;
  border-color: var(--primary);
  color: var(--primary);
}
.drop-tag.on {
  background: #dbe4ff;
  border-color: var(--primary);
}
.filter-bar,
.batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.batch-bar {
  gap: 6px;
  justify-content: flex-start;
  padding: 6px 8px;
  background: var(--hover);
  border-radius: 6px;
}
.batch-bar .el-button {
  margin: 0;
}
.batch-bar .muted {
  flex: 1;
  font-size: 12px;
}
.img-grid {
  columns: 2;
  column-gap: 8px;
  min-height: 60px;
}
.img {
  position: relative;
  break-inside: avoid;
  margin-bottom: 8px;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
  background: var(--hover);
  outline: 2px solid transparent;
}
.img.picked {
  outline-color: var(--primary);
}
.img img {
  width: 100%;
  display: block;
}
.ai-badge {
  position: absolute;
  left: 4px;
  top: 4px;
  font-size: 10px;
  color: #fff;
  background: linear-gradient(90deg, #6a5cff, #b45cff);
  border-radius: 4px;
  padding: 0 4px;
}
.check {
  position: absolute;
  right: 4px;
  top: 4px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}
.img.picked .check {
  background: var(--primary);
}
.ops {
  position: absolute;
  right: 4px;
  bottom: 4px;
  display: none;
  gap: 4px;
}
.ops .el-icon {
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  border-radius: 4px;
  padding: 4px;
  width: 22px;
  height: 22px;
}
.img:hover .ops {
  display: flex;
}
</style>
