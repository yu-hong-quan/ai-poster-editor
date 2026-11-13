<script setup lang="ts">
import { ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const showNotes = ref(true)

async function rename(i: number) {
  try {
    const { value } = await ElMessageBox.prompt('名称', '重命名', { inputValue: store.pages[i].name })
    if (value) store.renamePage(i, value)
  } catch {
    /* cancel */
  }
}

async function remove(i: number) {
  try {
    await ElMessageBox.confirm(`删除「${store.pages[i].name}」？`, `删除${store.docDef.pageLabel}`, { type: 'warning' })
    store.deletePage(i)
  } catch {
    /* cancel */
  }
}

function onCommand(cmd: string, i: number) {
  if (cmd === 'rename') rename(i)
  if (cmd === 'delete') remove(i)
  if (cmd === 'left') store.movePage(i, i - 1)
  if (cmd === 'right') store.movePage(i, i + 1)
}

/** 缩略图宽高比按画布 */
const thumbStyle = () => {
  const r = store.canvas.width / Math.max(1, store.canvas.height)
  const h = 56
  return { width: Math.round(Math.min(110, h * r)) + 'px', height: h + 'px' }
}
</script>

<template>
  <div class="bottom">
    <!-- PPT 演讲备注 -->
    <div v-if="store.docType === 'ppt'" class="notes" :class="{ collapsed: !showNotes }">
      <div class="notes-head" @click="showNotes = !showNotes">
        <el-icon><component :is="showNotes ? 'ArrowDown' : 'ArrowUp'" /></el-icon> 演讲备注
      </div>
      <el-input
        v-if="showNotes"
        :model-value="store.notes"
        type="textarea"
        :rows="2"
        resize="none"
        placeholder="在这里写这一页的演讲提示，放映时可在演讲者视图中查看，导出 PPTX 时写入备注"
        @update:model-value="store.setNotes"
      />
    </div>

    <div class="page-bar">
      <div class="pages">
        <el-dropdown v-for="(p, i) in store.pages" :key="p.id" trigger="contextmenu" @command="(c: string) => onCommand(c, i)">
          <div class="page guest-allow" :class="{ active: i === store.currentPage }" :title="p.name" @click="store.switchPage(i)" @dblclick="rename(i)">
            <div class="thumb" :style="thumbStyle()">
              <img v-if="store.thumbs[p.id]" :src="store.thumbs[p.id]" />
            </div>
            <div class="pname"><b>{{ i + 1 }}</b> {{ p.name }}</div>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="rename">重命名</el-dropdown-item>
              <el-dropdown-item command="left" :disabled="i === 0">前移</el-dropdown-item>
              <el-dropdown-item command="right" :disabled="i === store.pages.length - 1">后移</el-dropdown-item>
              <el-dropdown-item command="delete" divided :disabled="store.pages.length <= 1">删除</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <div class="add">
          <el-tooltip :content="`新建空白${store.docDef.pageLabel}`"><el-button circle @click="store.addPage(false)"><el-icon><Plus /></el-icon></el-button></el-tooltip>
          <el-tooltip :content="`复制当前${store.docDef.pageLabel}`"><el-button circle @click="store.addPage(true)"><el-icon><CopyDocument /></el-icon></el-button></el-tooltip>
        </div>
      </div>
      <div class="muted info">{{ store.canvas.width }} × {{ store.canvas.height }} px<br />右键缩略图可排序 / 删除</div>
    </div>
  </div>
</template>

<style scoped>
.bottom {
  background: var(--panel);
  border-top: 1px solid var(--border);
}
.notes {
  padding: 4px 12px 6px;
  border-bottom: 1px solid var(--border);
}
.notes-head {
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 4px;
}
.notes.collapsed {
  padding-bottom: 2px;
}
.page-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 92px;
  padding: 0 12px;
  gap: 12px;
}
.pages {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  height: 100%;
  min-width: 0;
}
.page {
  cursor: pointer;
  text-align: center;
  flex-shrink: 0;
}
.thumb {
  border-radius: 4px;
  border: 2px solid var(--border);
  background: var(--card-bg);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.page.active .thumb {
  border-color: var(--primary);
}
.pname {
  font-size: 12px;
  margin-top: 2px;
  max-width: 110px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--label);
}
.page.active .pname {
  color: var(--primary);
}
.add {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}
.add .el-button {
  margin: 0;
}
.info {
  font-size: 12px;
  white-space: nowrap;
  text-align: right;
  line-height: 1.6;
}
</style>
