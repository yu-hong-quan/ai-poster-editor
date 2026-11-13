<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { exportPdf, exportPptx } from '@/core/exporters'

const visible = defineModel<boolean>({ required: true })
const store = useEditorStore()

type Format = 'png' | 'jpg' | 'webp' | 'pdf' | 'pptx'
const format = ref<Format>('png')
const ratio = ref(2)
const quality = ref(0.92)
const scope = ref<'current' | 'all'>('current')
const pptxMode = ref<'editable' | 'image'>('editable')
const busy = ref(false)

const isImage = computed(() => ['png', 'jpg', 'webp'].includes(format.value))
const outSize = computed(() => `${store.canvas.width * ratio.value} × ${store.canvas.height * ratio.value}px`)

watch(visible, (v) => {
  if (v) format.value = store.docType === 'ppt' ? 'pptx' : 'png'
})

async function doExport() {
  busy.value = true
  const base = store.title || 'design'
  const ed = getEditor()
  try {
    if (format.value === 'pdf') {
      await exportPdf(ed, store.forEachPage, base, ratio.value)
    } else if (format.value === 'pptx') {
      await exportPptx(ed, store.forEachPage, base, pptxMode.value)
    } else if (scope.value === 'current' || store.pages.length === 1) {
      await ed.ensureWebFonts()
      await ed.exportImage(base, format.value as 'png', ratio.value, quality.value)
    } else {
      await store.forEachPage(async (i, name) => {
        await ed.exportImage(`${base}-${i + 1}-${name}`, format.value as 'png', ratio.value, quality.value)
      })
    }
    ElMessage.success('导出完成')
    visible.value = false
  } catch (e: any) {
    ElMessage.error('导出失败：' + e.message)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <el-dialog v-model="visible" title="导出" width="460px">
    <el-form label-width="72px">
      <el-form-item label="格式">
        <el-radio-group v-model="format">
          <el-radio-button value="png">PNG</el-radio-button>
          <el-radio-button value="jpg">JPG</el-radio-button>
          <el-radio-button value="webp">WEBP</el-radio-button>
          <el-radio-button value="pdf">PDF</el-radio-button>
          <el-radio-button value="pptx">PPTX</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="format !== 'pptx'" label="清晰度">
        <el-radio-group v-model="ratio">
          <el-radio-button :value="1">1x</el-radio-button>
          <el-radio-button :value="2">2x</el-radio-button>
          <el-radio-button :value="3">3x</el-radio-button>
        </el-radio-group>
        <span class="muted" style="margin-left: 10px">{{ outSize }}</span>
      </el-form-item>
      <el-form-item v-if="format === 'jpg' || format === 'webp'" label="质量">
        <el-slider v-model="quality" :min="0.5" :max="1" :step="0.01" style="width: 220px" />
      </el-form-item>
      <el-form-item v-if="isImage && store.pages.length > 1" label="范围">
        <el-radio-group v-model="scope">
          <el-radio value="current">当前页</el-radio>
          <el-radio value="all">全部 {{ store.pages.length }} 页（逐张下载）</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="format === 'pptx'" label="方式">
        <el-radio-group v-model="pptxMode">
          <el-radio value="editable">可编辑（文字/形状为原生对象）</el-radio>
          <el-radio value="image">整页图片（视觉完全一致）</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>
    <p v-if="format === 'pdf'" class="tip">PDF 包含全部 {{ store.pages.length }} 页，每页尺寸与画布一致。</p>
    <p v-if="format === 'pptx'" class="tip">
      包含全部 {{ store.pages.length }} 页和演讲备注。可编辑模式下，文字、纯色矩形/椭圆转为 PowerPoint 原生对象，图片、渐变、流程图等以图片形式保留在原位置。
    </p>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="busy" @click="doExport">导出</el-button>
    </template>
  </el-dialog>
</template>
