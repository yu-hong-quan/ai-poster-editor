<script setup lang="ts">
import { ref, watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import { useFolders } from '@/composables/useFolders'

const visible = defineModel<boolean>({ required: true })
const store = useEditorStore()
const { folders, load, create } = useFolders('poster')

const title = ref('')
const folderId = ref<string>('')

watch(visible, (v) => {
  if (!v) return
  title.value = store.title
  folderId.value = store.posterFolderId ?? ''
  load()
})

async function newFolder() {
  const f = await create()
  if (f) folderId.value = f.id
}

async function confirm() {
  visible.value = false
  await store.save({ title: title.value.trim() || store.docDef.defaultTitle, folderId: folderId.value || null })
}
</script>

<template>
  <el-dialog v-model="visible" title="保存作品" width="400px">
    <el-form label-width="60px" @submit.prevent="confirm">
      <el-form-item label="名称">
        <el-input v-model="title" maxlength="60" autofocus />
      </el-form-item>
      <el-form-item label="分组">
        <div class="row" style="width: 100%; margin: 0">
          <el-select v-model="folderId" style="flex: 1">
            <el-option label="未分组" value="" />
            <el-option v-for="f in folders" :key="f.id" :label="f.name" :value="f.id" />
          </el-select>
          <el-button @click="newFolder"><el-icon><FolderAdd /></el-icon></el-button>
        </div>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="confirm">保存</el-button>
    </template>
  </el-dialog>
</template>
