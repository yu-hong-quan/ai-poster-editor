<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { PosterEditor } from '@platform/core/editor'
import { loadFonts } from '@platform/core/fonts'
import type { PosterDoc } from '@platform/core/types'

const props = defineProps<{ document: PosterDoc }>()
const view = ref<HTMLElement>()
const index = ref(0)
const error = ref('')
const loading = ref(true)
const resourceError = ref(false)
let editor: PosterEditor | null = null
let disposed = false

/** 字体等次级资源仍可能遇到网络或版本变更，提供可见反馈而不是空白画布。 */
function showError(value: unknown) {
  const message = value instanceof Error ? value.message : '作品渲染失败'
  resourceError.value = /dynamically imported module|module script|loading chunk/i.test(message)
  error.value = resourceError.value ? '预览资源加载失败，请重新加载页面后重试' : message
}
function reloadPage() { window.location.reload() }

/** 复用原平台真实画板与流程图恢复逻辑，既不创建公开分享，也不保存作品。 */
function show(page: number) {
  const data = props.document.pages?.[page]
  if (!editor || !data) return
  try {
    error.value = ''
    index.value = page
    // Vue 响应式对象不能直接 structuredClone，JSON 文档按序列化副本载入，绝不回写源数据。
    editor.loadPage(JSON.parse(JSON.stringify(data.json)))
    editor.frame.hitChildren = false
    editor.setHandMode(true)
  } catch (e) { showError(e) }
}
onMounted(async () => {
  try {
    if (!props.document.pages?.length) throw new Error('此作品没有可预览的页面')
    await loadFonts(props.document.fonts || [])
    if (disposed) return
    await nextTick()
    if (disposed || !view.value) return
    editor = new PosterEditor(view.value)
    show(0)
    await editor.ensureWebFonts()
  } catch (e) { showError(e) }
  finally { loading.value = false }
})
onBeforeUnmount(() => { disposed = true; editor?.destroy(); editor = null })
</script>
<template>
  <div class="design-preview"><div class="preview-toolbar"><span>只读预览 · 拖动平移，滚轮缩放</span><div><el-button :disabled="index === 0 || loading" @click="show(index - 1)">上一页</el-button><span>{{ index + 1 }} / {{ document.pages?.length || 0 }}</span><el-button :disabled="index >= (document.pages?.length || 0) - 1 || loading" @click="show(index + 1)">下一页</el-button><el-button @click="editor?.zoomFit()">适应窗口</el-button></div></div><div v-loading="loading" class="preview-stage"><div ref="view" class="preview-canvas"></div><el-result v-if="error" class="preview-error" icon="error" :title="error"><template v-if="resourceError" #extra><el-button type="primary" @click="reloadPage">重新加载页面</el-button></template></el-result></div></div>
</template>

<style scoped>
.preview-error { position: absolute; inset: 0; background: var(--surface); }
</style>
