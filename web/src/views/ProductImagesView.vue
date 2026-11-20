<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import BrandLogo from '@/components/BrandLogo.vue'
import ProductReferenceUpload from '@/components/ProductReferenceUpload.vue'
import { useProductImages } from '@/composables/useProductImages'
import { useAuthStore } from '@/stores/auth'
import { getEditor, useEditorStore } from '@/stores/editor'
import type { ProductImageJob } from '@/api/productImages'
import type { ThemeMode } from '@/core/theme'

const auth = useAuthStore()
const editor = useEditorStore()
const { form, prompt, config, configError, usage, jobs, selected, loading, submitting, optimizing, error, historyError, hasMore, ready, active, pending, loadConfig, history, select, optimize, create, reuse } = useProductImages()
const productUploading = ref(false)
const sceneUploading = ref(false)
const opening = ref(false)
const locked = computed(() => submitting.value || !!pending.value || optimizing.value)
const labels = { running: '生成中', succeeded: '已完成', partial: '部分完成', failed: '未完成' }
const themes: Record<ThemeMode, string> = { light: '白天', dark: '黑夜', auto: '跟随系统' }
const date = (value: number) => new Date(value * 1000).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const imageUnits = computed(() => ({ '1K': 1, '2K': 2, '4K': 4 })[form.image_size] * form.count)
const remaining = computed(() => usage.value ? Math.max(0, usage.value.image_limit - usage.value.image_used) : undefined)
const results = computed(() => selected.value?.items.flatMap(item => item.results) || [])

function reuseJob(job: ProductImageJob) {
  if (locked.value) return
  reuse(job)
  ElMessage.success('参数已填入，可调整后重新创作')
}

/** 先载入图片并确认未保存修改，再创建新海报；不会回写当前作品或自动覆盖云端作品。 */
async function useInPoster(url: string) {
  if (opening.value || !editor.ready) return
  opening.value = true
  try {
    if (editor.dirty) {
      try { await ElMessageBox.confirm('当前设计有未保存的修改。创建产品海报将切换画布，请先确认已保存。', '创建产品海报', { confirmButtonText: '继续创建', cancelButtonText: '返回保存', type: 'warning' }) }
      catch { return }
    }
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
      image.onerror = () => reject(new Error('图片读取失败，请刷新结果后重试'))
      image.src = url
    })
    await editor.startWith('poster', size)
    await getEditor().addImage(url, { asBackground: true, select: false })
    editor.title = '产品场景海报'
    editor.dirty = true
    editor.saveDraft()
    auth.go('home')
    ElMessage.success('已创建海报，可继续添加文字和排版')
  } catch (e) { ElMessage.error((e as Error).message) }
  finally { opening.value = false }
}
</script>
<template>
  <section class="product-workspace">
    <header class="workspace-header"><div class="identity"><BrandLogo :size="30" /><strong>绘境</strong><span class="divider"></span><span>AI 产品图</span></div><div class="header-actions"><el-dropdown trigger="click" @command="(value: ThemeMode) => editor.setThemeMode(value)"><el-button text :title="`主题：${themes[editor.themeMode]}`" aria-label="切换主题"><el-icon><Moon v-if="editor.darkMode" /><Sunny v-else /></el-icon></el-button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="(label, mode) in themes" :key="mode" :command="mode">{{ label }}</el-dropdown-item></el-dropdown-menu></template></el-dropdown><el-button @click="auth.go('home')"><el-icon><Back /></el-icon>&nbsp;返回设计</el-button></div></header>
    <div class="workspace-content">
      <div class="page-heading"><div><h1>为产品，找到更好的出场方式。</h1><p>上传产品与场景参考，让同一个产品拥有不同的表达。</p></div><span class="format-note">PNG / JPG / WebP · 单张不超过 20MB</span></div>
      <el-alert v-if="configError" :title="configError" type="error" :closable="false"><el-button text @click="loadConfig">重试加载配置</el-button></el-alert>
      <el-alert v-else-if="config && !ready" :title="!config.enabled ? config.message : 'AI 服务尚未配置，请联系管理员'" type="warning" :closable="false" />
      <div class="workspace-grid">
        <div class="creation">
          <section class="panel references-panel"><h2>参考图片</h2><div class="reference-columns"><ProductReferenceUpload v-model="form.products" title="产品图" description="必填。提供清晰的主体，多角度图片有助于保留产品特征。" :disabled="locked" @uploading="productUploading = $event" /><ProductReferenceUpload v-model="form.scenes" title="场景参考" description="选填。借鉴环境、光线与构图，不复制场景中的其他产品。" :disabled="locked" @uploading="sceneUploading = $event" /></div></section>
          <section class="panel prompt-panel"><div class="section-heading"><h2>创作要求</h2><el-button text type="primary" :loading="optimizing" :disabled="!ready || !prompt.trim() || submitting || !!pending" @click="optimize"><el-icon><MagicStick /></el-icon>&nbsp;优化提示词</el-button></div><el-input v-model="prompt" type="textarea" :rows="7" maxlength="3500" show-word-limit :disabled="locked" placeholder="例如：保留产品的外形和包装，参考场景图中的自然侧光，将产品放在浅色石材台面上，营造简洁、温暖的护肤品摄影氛围。" /><p class="field-note">优化后的提示词可直接修改；优化步骤仅整理文字要求，生图时才会使用参考图片。</p>
            <div class="settings"><label class="model-setting">图片模型<el-select v-model="form.model" :disabled="locked || !ready"><el-option v-for="model in config?.imageModels || []" :key="model" :label="model" :value="model" /></el-select></label><label>画面比例<el-select v-model="form.aspect_ratio" :disabled="locked"><el-option v-for="ratio in ['1:1','3:4','4:3','9:16','16:9']" :key="ratio" :value="ratio" /></el-select></label><label>分辨率<el-select v-model="form.image_size" :disabled="locked"><el-option v-for="size in ['1K','2K','4K']" :key="size" :value="size" /></el-select></label><label>方案数量<el-select v-model="form.count" :disabled="locked"><el-option v-for="n in 4" :key="n" :label="`${n} 个方案`" :value="n" /></el-select></label></div>
            <p v-if="usage" class="quota-note">今日图片额度 {{ remaining }} / {{ usage.image_limit }} 单位 · 本次预计 {{ imageUnits }} 单位 · 每日零点（东八区）重置</p><div class="submit-row"><p>每个方案独立生成并可能计费，耗时取决于模型与分辨率。<br>AI 可能改变包装文字或 Logo，请在使用前核对细节。</p><el-button type="primary" size="large" :loading="submitting" :disabled="!ready || optimizing || productUploading || sceneUploading || (!!active && !pending) || (!pending && (!form.products.length || !prompt.trim() || (remaining !== undefined && remaining < imageUnits)))" @click="create"><el-icon><MagicStick /></el-icon>&nbsp;{{ pending && !submitting ? '确认上次提交' : submitting ? '正在提交' : active ? '正在生成' : '开始创作' }}</el-button></div>
            <el-alert v-if="pending && !submitting" class="feedback" title="上次提交状态未确认。再次点击将使用相同请求编号确认，不会新建一批任务。" type="warning" :closable="false" />
          </section>
        </div>
        <section class="panel result-panel"><div class="section-heading"><h2>生成结果</h2><el-tag v-if="selected" :type="selected.status === 'failed' ? 'danger' : selected.status === 'running' ? 'primary' : 'success'" effect="plain">{{ labels[selected.status] }}</el-tag></div>
          <div v-if="!selected" class="empty-results"><div class="empty-icon"><el-icon><Picture /></el-icon></div><h3>下一张产品图，从这里开始</h3><p>添加产品参考并描述你的想法，<br>生成的方案会出现在这里。</p></div>
          <template v-else><div class="result-meta"><span>{{ date(selected.created_at) }} · {{ selected.options.model }}</span><el-button text type="primary" :disabled="locked" @click="reuseJob(selected)">复用参数</el-button></div><p class="job-prompt">{{ selected.prompt }}</p><div class="result-grid"><article v-for="item in selected.items" :key="item.id" class="result-item"><div class="item-heading"><strong>方案 {{ item.position }}</strong><span>{{ item.status === 'submitting' ? '正在提交' : item.status === 'running' ? '生成中' : item.status === 'failed' ? '未完成' : '已保存到素材' }}</span></div><template v-if="item.status === 'succeeded'"><div v-for="(url, n) in item.results" :key="url" class="result-image"><el-image :src="url" :preview-src-list="results" :initial-index="results.indexOf(url)" fit="contain" preview-teleported><template #error><span>图片读取失败</span></template></el-image><div class="image-actions"><a :href="url" :download="`产品图-方案${item.position}-${n + 1}`">下载图片</a><el-button size="small" type="primary" :loading="opening" @click="useInPoster(url)">用于海报</el-button></div></div></template><div v-else class="item-placeholder"><el-icon v-if="item.status !== 'failed'" class="is-loading"><Loading /></el-icon><el-icon v-else><Warning /></el-icon><p>{{ item.error || (item.status === 'submitting' ? '正在向模型提交创作要求' : '正在生成产品图，可离开页面稍后查看') }}</p><el-progress v-if="item.status === 'running'" :percentage="item.progress" :stroke-width="4" /></div></article></div><p class="field-note">成功结果已自动保存至你的素材库；生成中的任务可刷新页面后继续查看。</p></template>
          <el-alert v-if="error" class="feedback" :title="error" type="error" :closable="false" /><el-button v-if="selected && error" text @click="select(selected)">重新查询当前任务</el-button>
        </section>
      </div>
      <section class="panel history-panel"><div class="section-heading"><div><h2>创作记录</h2><p class="field-note">保留参考图片、提示词和生成结果，随时继续你的创作。</p></div><el-button :loading="loading" @click="history()"><el-icon><Refresh /></el-icon>&nbsp;刷新</el-button></div><el-alert v-if="historyError" :title="historyError" type="error" :closable="false" /><div v-else-if="!jobs.length && !loading" class="history-empty">还没有创作记录，完成第一次生成后会显示在这里。</div><div v-loading="loading" class="history-grid"><button v-for="job in jobs" :key="job.id" class="history-job" :class="{ chosen: selected?.id === job.id }" @click="select(job)"><img v-if="job.items.some(item => item.results.length)" :src="job.items.flatMap(item => item.results)[0]" alt="产品图缩略图" /><span v-else class="history-placeholder"><el-icon><Picture /></el-icon></span><span class="history-text"><strong>{{ job.prompt }}</strong><small>{{ date(job.created_at) }} · {{ job.options.count }} 个方案</small></span><span class="history-status">{{ labels[job.status] }}</span></button></div><el-button v-if="hasMore" :loading="loading" text @click="history(true)">加载更多</el-button></section>
    </div>
  </section>
</template>
<style scoped>
.product-workspace { position: fixed; inset: 0; z-index: 45; overflow: auto; background: var(--bg); color: var(--text); }.workspace-header { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between; min-height: 68px; padding: 12px 32px; background: var(--panel); border-bottom: 1px solid var(--border); }.identity, .header-actions { display: flex; align-items: center; gap: 12px; }.identity strong { font-size: 21px; }.identity > span:last-child { font-size: 14px; color: var(--label); }.divider { width: 1px; height: 20px; background: var(--border); margin: 0 4px; }.workspace-content { max-width: 1480px; padding: 36px 32px 48px; margin: auto; }.page-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 28px; }h1 { font-size: clamp(23px, 2.3vw, 30px); font-weight: 650; letter-spacing: -.5px; margin: 0 0 10px; }.page-heading p { font-size: 14px; color: var(--label); margin: 0; }.format-note { font-size: 12px; color: var(--muted); }.workspace-grid { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 24px; margin-top: 20px; align-items: start; }.creation { display: grid; gap: 20px; }.panel { padding: 24px; background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; min-width: 0; }h2 { font-size: 16px; font-weight: 650; margin: 0; }.reference-columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 24px; margin-top: 22px; }.reference-columns > :last-child { border-left: 1px solid var(--border); padding-left: 24px; }.section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }.field-note { color: var(--label); font-size: 12px; line-height: 1.7; margin: 10px 0 0; }.settings { display: grid; grid-template-columns: minmax(150px,2fr) repeat(3,minmax(75px,1fr)); gap: 12px; margin: 24px 0; }.settings label { display: flex; flex-direction: column; gap: 8px; font-size: 12px; color: var(--label); min-width: 0; }.submit-row { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; padding-top: 20px; border-top: 1px solid var(--border); }.submit-row p { font-size: 12px; color: var(--label); line-height: 1.8; margin: 0; }.result-panel { min-height: 570px; }.empty-results { min-height: 460px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }.empty-icon { display: grid; place-items: center; width: 80px; height: 80px; background: var(--active-bg); color: var(--primary); font-size: 34px; border-radius: 20px; margin-bottom: 16px; }.empty-results h3 { font-size: 16px; font-weight: 500; margin: 8px 0; }.empty-results p { color: var(--label); font-size: 13px; line-height: 1.9; }.result-meta { display: flex; align-items: center; justify-content: space-between; color: var(--label); font-size: 12px; gap: 10px; }.job-prompt { font-size: 12px; line-height: 1.7; color: var(--label); max-height: 80px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0 18px; }.result-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; }.result-item { min-width: 0; border: 1px solid var(--border); border-radius: 9px; overflow: hidden; }.item-heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 12px; font-size: 12px; }.item-heading span { color: var(--label); font-size: 11px; }.result-image .el-image { width: 100%; height: 230px; display: block; background: var(--hover); }.image-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px; }.image-actions a { font-size: 12px; text-decoration: none; color: var(--primary); }.item-placeholder { min-height: 230px; padding: 40px 16px 24px; text-align: center; background: var(--hover); color: var(--label); }.item-placeholder > .el-icon { font-size: 25px; color: var(--primary); }.item-placeholder p { font-size: 12px; line-height: 1.8; }.quota-note { color: var(--primary); font-size: 12px; line-height: 1.7; margin: 0 0 14px; }.feedback { margin-top: 18px; }.history-panel { margin-top: 24px; }.history-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; }.history-job { display: flex; align-items: center; text-align: left; gap: 12px; padding: 10px; border: 1px solid var(--border); background: var(--card-bg); border-radius: 8px; cursor: pointer; color: var(--text); font: inherit; min-width: 0; }.history-job:hover, .history-job.chosen { border-color: var(--primary); background: var(--active-bg); }.history-job img, .history-placeholder { width: 52px; height: 58px; flex-shrink: 0; border-radius: 5px; object-fit: cover; background: var(--hover); }.history-placeholder { display: grid; place-items: center; color: var(--label); font-size: 22px; }.history-text { flex: 1; min-width: 0; }.history-text strong { display: block; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }.history-text small { display: block; color: var(--label); font-size: 11px; margin-top: 8px; }.history-status { color: var(--primary); font-size: 11px; flex-shrink: 0; }.history-empty { padding: 32px 0; color: var(--label); font-size: 13px; text-align: center; }
@media (max-width: 1100px) { .workspace-grid { grid-template-columns: 1fr; }.result-panel { min-height: 320px; }.empty-results { min-height: 260px; }.history-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media (max-width: 600px) { .workspace-header { padding: 12px 16px; }.workspace-content { padding: 24px 16px; }.format-note { display: none; }.panel { padding: 18px; }.reference-columns { grid-template-columns: 1fr; }.reference-columns > :last-child { border-left: 0; padding: 18px 0 0; border-top: 1px solid var(--border); }.settings { grid-template-columns: repeat(2,minmax(0,1fr)); }.history-grid, .result-grid { grid-template-columns: 1fr; }.identity { gap: 8px; }.identity strong { font-size: 18px; }.header-actions { gap: 0; } }
</style>
