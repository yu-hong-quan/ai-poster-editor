<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { aiApi } from '@/api'
import { getEditor, useEditorStore } from '@/stores/editor'
import { PPT_THEMES } from '@/core/ppt'
import { imageFill } from '@/core/paint'
import type { SlideContent } from '@/core/ppt'

const store = useEditorStore()
const form = reactive({ topic: '', pages: 10, audience: '', style: '专业清晰', withImages: false })
const step = ref('')
const progress = ref(0)
const notConfigured = computed(() => store.aiConfig && !store.aiConfig.configured)

async function generate() {
  if (!form.topic.trim()) return ElMessage.warning('请输入演示主题')
  try {
    await ElMessageBox.confirm('AI 生成会替换当前所有幻灯片（可通过「我的作品」保存后再生成），继续吗？', '生成 PPT', { type: 'info' })
  } catch {
    return
  }
  try {
    step.value = '正在撰写大纲与内容…'
    const res = await aiApi.ppt({ topic: form.topic, pages: form.pages, audience: form.audience, style: form.style })
    store.loadAiSlides(res.slides, res.title, !form.withImages)
    if (form.withImages) {
      await fillImages(res.slides)
      await store.refreshAllThumbs()
    }
    ElMessage.success(`已生成 ${res.slides.length} 页幻灯片`)
  } catch (e: any) {
    ElMessage.error('生成失败：' + e.message)
  } finally {
    step.value = ''
  }
}

/** 为「图文」版式生成配图，依次填入各页的图片占位 */
async function fillImages(slides: SlideContent[]) {
  const list = slides.map((s, i) => ({ i, prompt: s.imagePrompt })).filter((x) => !!x.prompt)
  for (let n = 0; n < list.length; n++) {
    const { i, prompt } = list[n]
    step.value = `正在生成配图 ${n + 1}/${list.length}…`
    progress.value = 0
    try {
      const urls = await aiApi.generateImage({ prompt: prompt!, aspectRatio: '4:3', model: store.aiConfig?.imageModel }, (p) => (progress.value = p))
      if (!urls[0]) continue
      store.switchPage(i)
      await new Promise((r) => setTimeout(r, 150))
      const slot = (getEditor().frame.children as any[]).find((c) => c.data?.role === 'image')
      if (slot) {
        slot.fill = imageFill(urls[0], 'cover')
        slot.dashPattern = undefined
        slot.strokeWidth = 0
        getEditor().commit()
      }
    } catch (e: any) {
      ElMessage.warning(`第 ${i + 1} 页配图失败：${e.message}`)
    }
  }
  store.switchPage(0)
}
</script>

<template>
  <div class="ai">
    <el-alert v-if="notConfigured" type="warning" :closable="false" show-icon class="alert" title="未配置 grsai Key">
      请在 <code>server/.env</code> 中填写 <code>GRSAI_API_KEY</code> 后重启后端。
    </el-alert>
    <div class="panel-section">
      <div class="panel-title"><span class="ai-title"><el-icon class="sec-icon"><MagicStick /></el-icon>AI 生成整套 PPT</span></div>
      <el-input v-model="form.topic" type="textarea" :rows="4" placeholder="主题与要点，例如：2026 年度部门工作总结，包含业绩回顾、重点项目、问题与改进、明年计划" />
      <div class="row mt">
        <label>页数</label>
        <el-input-number v-model="form.pages" :min="3" :max="30" controls-position="right" />
      </div>
      <div class="row">
        <label>受众</label>
        <el-input v-model="form.audience" placeholder="如：公司管理层 / 大学生" />
      </div>
      <div class="row">
        <label>风格</label>
        <el-select v-model="form.style" filterable allow-create class="w-full">
          <el-option v-for="s in ['专业清晰', '简洁有力', '生动有趣', '学术严谨', '激励人心', '数据驱动']" :key="s" :label="s" :value="s" />
        </el-select>
      </div>
      <div class="row">
        <label>主题</label>
        <el-select :model-value="store.pptTheme" class="w-full" @change="(v: string) => (store.pptTheme = v)">
          <el-option v-for="t in PPT_THEMES" :key="t.id" :label="t.name" :value="t.id" />
        </el-select>
      </div>
      <el-checkbox v-model="form.withImages">为「图文」页生成 AI 配图（较慢）</el-checkbox>
      <el-button type="primary" class="w-full gen" :loading="!!step" @click="generate">{{ step || '生成 PPT' }}</el-button>
      <el-progress v-if="step.includes('配图')" :percentage="progress" :stroke-width="6" class="mt" />
      <p class="tip">AI 会生成封面、章节、要点、对比、三点并列、图文、引用、结束页等版式，并为每页写好演讲备注（显示在画布下方）。</p>
    </div>
  </div>
</template>

<style scoped>
.alert {
  margin: 10px 14px 0;
  width: auto;
}
.mt {
  margin-top: 8px;
}
.gen {
  margin-top: 8px;
}
code {
  background: rgba(0, 0, 0, 0.06);
  padding: 0 4px;
  border-radius: 3px;
}
.ai-title {
  display: inline-flex;
  align-items: center;
}
.sec-icon {
  margin-right: 8px;
  font-size: 17px;
  color: var(--primary);
}
</style>
