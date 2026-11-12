<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { templateApi } from '@/api'
import { useEditorStore } from '@/stores/editor'

const visible = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [] }>()
const store = useEditorStore()

const name = ref('')
const category = ref('我的模板')
const categories = ref<string[]>([])
const saving = ref(false)

watch(visible, async (v) => {
  if (!v) return
  name.value = store.title
  try {
    const list = await templateApi.list()
    categories.value = [...new Set(['我的模板', ...list.map((t) => t.category)])]
  } catch {
    categories.value = ['我的模板']
  }
})

async function save() {
  if (!name.value.trim()) return ElMessage.warning('请输入模板名称')
  if (!category.value.trim()) return ElMessage.warning('请选择或输入分类')
  saving.value = true
  try {
    await store.saveAsTemplate(name.value.trim(), category.value.trim())
    visible.value = false
    emit('saved')
  } catch (e: any) {
    ElMessage.error('保存模板失败：' + e.message)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" title="保存为模板" width="400px">
    <el-form label-width="60px" @submit.prevent>
      <el-form-item label="名称">
        <el-input v-model="name" maxlength="40" />
      </el-form-item>
      <el-form-item label="分类">
        <el-select v-model="category" filterable allow-create default-first-option class="w-full" placeholder="选择或输入新分类">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
      </el-form-item>
    </el-form>
    <p class="tip">输入不存在的分类名会自动新建分类。</p>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>
