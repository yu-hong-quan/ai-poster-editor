<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { uploadFile } from '@/api'

/** 复用平台上传；产品和场景各自限制三张，编号顺序就是提交给模型的参考顺序。 */
const images = defineModel<string[]>({ required: true })
defineProps<{ title: string; description: string; disabled?: boolean }>()
const emit = defineEmits<{ uploading: [value: boolean] }>()
const uploading = ref(false)
const input = ref<HTMLInputElement>()
async function upload(event: Event) {
  const files = [...((event.target as HTMLInputElement).files || [])]
  ;(event.target as HTMLInputElement).value = ''
  if (files.length + images.value.length > 3) return ElMessage.warning('每组最多上传 3 张参考图')
  uploading.value = true
  emit('uploading', true)
  try {
    for (const file of files) {
      if (!/\.(png|jpe?g|webp)$/i.test(file.name) || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('请上传 PNG、JPG 或 WebP 图片')
      if (file.size > 20 * 1024 * 1024) throw new Error('单张图片不能超过 20MB')
      const url = await uploadFile(file, file.name)
      images.value = [...images.value, url]
    }
  } catch (error) { ElMessage.error((error as Error).message) }
  finally { uploading.value = false; emit('uploading', false) }
}
</script>
<template>
  <div class="reference-group">
    <div class="label"><strong>{{ title }}</strong><span>{{ images.length }} / 3</span></div>
    <p>{{ description }}</p>
    <div class="references">
      <div v-for="(url, index) in images" :key="url" class="reference">
        <el-image :src="url" :preview-src-list="images" :initial-index="index" fit="cover" preview-teleported /><span class="number">{{ index + 1 }}</span>
        <button :disabled="disabled || uploading" :aria-label="`移除${title}${index + 1}`" @click="images = images.filter((_, i) => i !== index)">×</button>
      </div>
      <button v-if="images.length < 3" class="upload" :disabled="disabled || uploading" @click="input?.click()"><el-icon :class="{ 'is-loading': uploading }"><Loading v-if="uploading" /><Plus v-else /></el-icon><span>{{ uploading ? '上传中' : '添加图片' }}</span></button>
    </div>
    <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden :aria-label="`上传${title}`" :disabled="disabled || uploading" @change="upload" />
  </div>
</template>
<style scoped>
.label { display: flex; justify-content: space-between; align-items: center; font-size: 14px; }.label span, p { color: var(--label); font-size: 12px; }p { margin: 8px 0 14px; line-height: 1.6; }.references { display: flex; flex-wrap: wrap; gap: 10px; }.reference, .upload { position: relative; width: 88px; height: 88px; border-radius: 8px; }.reference { border: 1px solid var(--border); overflow: hidden; }.el-image { width: 100%; height: 100%; }.reference button { position: absolute; top: 3px; right: 3px; width: 21px; height: 21px; border-radius: 50%; border: 0; color: white; background: #0009; cursor: pointer; }.number { position: absolute; bottom: 3px; left: 5px; color: white; background: #0009; border-radius: 3px; padding: 1px 5px; font-size: 11px; pointer-events: none; }.upload { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; border: 1px dashed var(--border-strong); background: var(--hover); color: var(--label); font-size: 12px; cursor: pointer; }.upload .el-icon { font-size: 22px; }.upload:hover { color: var(--primary); border-color: var(--primary); }button:disabled { cursor: wait; opacity: .6; }
</style>
