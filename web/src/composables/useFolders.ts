import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { folderApi, type Folder, type FolderKind } from '@/api'

/** 海报 / 素材 分组的加载与增删改（带交互提示） */
export function useFolders(kind: FolderKind) {
  const folders = ref<Folder[]>([])
  const total = ref(0)
  const ungrouped = ref(0)

  async function load() {
    try {
      const r = await folderApi.list(kind)
      folders.value = r.folders
      total.value = r.total
      ungrouped.value = r.ungrouped
    } catch (e: any) {
      ElMessage.error('加载分组失败：' + e.message)
    }
  }

  async function askName(title: string, value = '') {
    try {
      const { value: v } = await ElMessageBox.prompt('分组名称', title, {
        inputValue: value,
        inputPattern: /^\S.{0,29}$/,
        inputErrorMessage: '1-30 个字符，不能以空格开头',
      })
      return v.trim()
    } catch {
      return null
    }
  }

  async function create(): Promise<Folder | null> {
    const name = await askName('新建分组')
    if (!name) return null
    const f = await folderApi.create(kind, name)
    await load()
    return f
  }

  async function rename(f: Folder) {
    const name = await askName('重命名分组', f.name)
    if (!name || name === f.name) return
    await folderApi.rename(f.id, name)
    await load()
  }

  /** 删除分组，内容移到「未分组」。返回是否删除 */
  async function remove(f: Folder): Promise<boolean> {
    try {
      await ElMessageBox.confirm(`删除分组「${f.name}」？组内 ${f.count} 项会移到「未分组」，不会被删除。`, '删除分组', { type: 'warning' })
    } catch {
      return false
    }
    await folderApi.remove(f.id)
    await load()
    return true
  }

  const nameOf = (id?: string | null) => folders.value.find((f) => f.id === id)?.name ?? '未分组'

  return { folders, total, ungrouped, load, create, rename, remove, nameOf }
}
