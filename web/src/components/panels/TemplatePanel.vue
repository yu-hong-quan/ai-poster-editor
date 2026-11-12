<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { BUILTIN_TEMPLATES, templateToDoc, type BuiltinTemplate } from '@/core/templates'
import { templateApi, type TemplateRecord } from '@/api'
import { useEditorStore } from '@/stores/editor'
import type { PosterDoc } from '@/core/types'

const store = useEditorStore()
const mine = ref<TemplateRecord[]>([])
const category = ref('全部')
const myCategory = ref('全部')

const categories = computed(() => ['全部', ...new Set(BUILTIN_TEMPLATES.map((t) => t.category))])
const builtins = computed(() => BUILTIN_TEMPLATES.filter((t) => category.value === '全部' || t.category === category.value))

/** 我的模板分类（按出现顺序）及数量 */
/** 只显示当前文档类型的模板 */
const mineOfType = computed(() => mine.value.filter((t) => (t.doc_type ?? 'poster') === store.docType))
const myCategories = computed(() => {
  const map = new Map<string, number>()
  mineOfType.value.forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + 1))
  return [...map.entries()].map(([name, count]) => ({ name, count }))
})
const myFiltered = computed(() => mineOfType.value.filter((t) => myCategory.value === '全部' || t.category === myCategory.value))

async function load() {
  try {
    mine.value = await templateApi.list()
    if (myCategory.value !== '全部' && !mine.value.some((t) => t.category === myCategory.value)) myCategory.value = '全部'
  } catch {
    /* 后端未启动时只显示内置模板 */
  }
}
onMounted(load)
watch(() => store.templatesVersion, load)

async function apply(doc: PosterDoc, name: string) {
  if (store.dirty) {
    try {
      await ElMessageBox.confirm('使用模板会替换当前海报内容（未保存的修改将丢失），继续吗？', '使用模板', { type: 'warning' })
    } catch {
      return
    }
  }
  await store.loadDoc(JSON.parse(JSON.stringify(doc)), { title: name, posterId: null })
  ElMessage.success(`已套用模板「${name}」`)
}

const useBuiltin = (t: BuiltinTemplate) => apply(templateToDoc(t), t.title)
const useMine = (t: TemplateRecord) => apply(t.data, t.title)

// ---------------- 我的模板管理
async function prompt(title: string, value: string, label = '名称') {
  try {
    const { value: v } = await ElMessageBox.prompt(label, title, { inputValue: value, inputPattern: /\S/, inputErrorMessage: '不能为空' })
    return v.trim()
  } catch {
    return null
  }
}

async function onTemplateCommand(cmd: string, t: TemplateRecord) {
  try {
    if (cmd === 'rename') {
      const v = await prompt('重命名模板', t.title)
      if (v && v !== t.title) await templateApi.patch(t.id, { title: v })
    } else if (cmd === 'newCategory') {
      const v = await prompt('移动到新分类', '', '分类名称')
      if (v) await templateApi.patch(t.id, { category: v })
    } else if (cmd.startsWith('move:')) {
      await templateApi.patch(t.id, { category: cmd.slice(5) })
    } else if (cmd === 'delete') {
      await ElMessageBox.confirm(`删除模板「${t.title}」？`, '提示', { type: 'warning' })
      await templateApi.remove(t.id)
    }
    await load()
  } catch (e: any) {
    if (e !== 'cancel' && e !== 'close') ElMessage.error(e?.message ?? String(e))
  }
}

async function renameCategory(name: string) {
  const v = await prompt('重命名分类', name, '分类名称')
  if (!v || v === name) return
  try {
    await templateApi.renameCategory(name, v)
    if (myCategory.value === name) myCategory.value = v
    await load()
  } catch (e: any) {
    ElMessage.error(e.message)
  }
}

async function dissolveCategory(name: string) {
  try {
    await ElMessageBox.confirm(`解散分类「${name}」？其中的模板会移到「我的模板」分类，不会被删除。`, '解散分类', { type: 'warning' })
    await templateApi.renameCategory(name, '我的模板')
    myCategory.value = '全部'
    await load()
  } catch {
    /* cancel */
  }
}
</script>

<template>
  <div>
    <div v-if="mineOfType.length" class="panel-section">
      <div class="panel-title">
        <span>我的模板 <span class="muted">({{ mineOfType.length }})</span></span>
        <el-dropdown v-if="myCategory !== '全部'" trigger="click" @command="(c: string) => (c === 'rename' ? renameCategory(myCategory) : dissolveCategory(myCategory))">
          <el-button size="small" text>管理分类 <el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="rename">重命名「{{ myCategory }}」</el-dropdown-item>
              <el-dropdown-item command="dissolve" :disabled="myCategory === '我的模板'">解散该分类</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
      <div class="cats">
        <el-check-tag :checked="myCategory === '全部'" @change="myCategory = '全部'">全部</el-check-tag>
        <el-check-tag v-for="c in myCategories" :key="c.name" :checked="myCategory === c.name" @change="myCategory = c.name" @dblclick="renameCategory(c.name)">
          {{ c.name }} <span class="cnt">{{ c.count }}</span>
        </el-check-tag>
      </div>
      <div class="tpl-grid">
        <div v-for="t in myFiltered" :key="t.id" class="tpl" @click="useMine(t)">
          <div class="tpl-thumb"><img v-if="t.thumbnail" :src="t.thumbnail" /><span v-else class="muted">无预览</span></div>
          <div class="tpl-name">{{ t.title }}</div>
          <div class="muted tpl-cat">{{ t.category }}</div>
          <el-dropdown class="tpl-menu" trigger="click" @command="(c: string) => onTemplateCommand(c, t)" @click.stop>
            <el-icon class="menu-icon" @click.stop><MoreFilled /></el-icon>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="rename">重命名</el-dropdown-item>
                <el-dropdown-item disabled divided>移动到分类</el-dropdown-item>
                <el-dropdown-item v-for="c in myCategories.filter((x) => x.name !== t.category)" :key="c.name" :command="'move:' + c.name">　{{ c.name }}</el-dropdown-item>
                <el-dropdown-item command="newCategory">　+ 新分类…</el-dropdown-item>
                <el-dropdown-item command="delete" divided>删除</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </div>
    </div>
    <div v-if="store.docType !== 'poster'" class="panel-section">
      <el-empty v-if="!mineOfType.length" :image-size="60" description="还没有保存过模板" />
      <p class="tip">
        {{ store.docType === 'ppt' ? '内置版式和主题在左侧「版式」面板。' : '内置示例（审批流程、污水处理、精馏工段等）在左侧「图形」面板底部。' }}
        可通过「文件 → 保存为模板」把当前设计保存为{{ store.docDef.label }}模板。
      </p>
    </div>
    <div v-if="store.docType === 'poster'" class="panel-section">
      <div class="panel-title">内置模板</div>
      <div class="cats">
        <el-check-tag v-for="c in categories" :key="c" :checked="category === c" @change="category = c">{{ c }}</el-check-tag>
      </div>
      <div class="tpl-grid">
        <div v-for="t in builtins" :key="t.id" class="tpl" @click="useBuiltin(t)">
          <div class="tpl-thumb" :style="{ background: t.preview, aspectRatio: `${t.width}/${t.height}` }">
            <span class="tpl-label">{{ t.title }}</span>
          </div>
          <div class="tpl-name">{{ t.title }} <span class="muted">{{ t.width }}×{{ t.height }}</span></div>
        </div>
      </div>
      <p class="tip">在「文件 → 保存为模板」时可以选择或新建分类；双击分类标签可重命名。</p>
    </div>
  </div>
</template>

<style scoped>
.cats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.cnt {
  font-size: 11px;
  opacity: 0.6;
  margin-left: 2px;
}
.tpl-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  align-items: start;
}
.tpl {
  position: relative;
  cursor: pointer;
}
.tpl-thumb {
  border-radius: 6px;
  overflow: hidden;
  max-height: 220px;
  min-height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--hover);
  border: 1px solid var(--border);
  transition: transform 0.15s;
}
.tpl:hover .tpl-thumb {
  transform: translateY(-2px);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}
.tpl-thumb img {
  width: 100%;
  display: block;
}
.tpl-label {
  color: #fff;
  font-weight: 700;
  font-size: 14px;
  padding: 3px 10px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.35);
}
.tpl-name {
  font-size: 12px;
  margin-top: 4px;
}
.tpl-cat {
  font-size: 11px;
}
.tpl-menu {
  position: absolute;
  top: 4px;
  right: 4px;
  opacity: 0;
}
.tpl:hover .tpl-menu {
  opacity: 1;
}
.menu-icon {
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  border-radius: 4px;
  padding: 3px;
  width: 22px;
  height: 22px;
}
</style>
