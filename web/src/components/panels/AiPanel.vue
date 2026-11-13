<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { aiApi, type CopyVariant, type Palette } from '@/api'
import { getEditor, useEditorStore } from '@/stores/editor'
import { AI_IMAGE_SLOT, buildFromAiLayout, buildFromCopy } from '@/core/aiLayout'
import { imageFill, luminance, parseFill } from '@/core/paint'

const store = useEditorStore()
const active = ref(['poster'])

const STYLES = ['现代简约', '科技未来', '国潮复古', '清新自然', '高端奢华', '活泼卡通', '极简文艺', '商务专业', '赛博朋克', '日系小清新']
const RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '21:9']

const imageModels = computed(() => store.aiConfig?.imageModels ?? [])
const notConfigured = computed(() => store.aiConfig && !store.aiConfig.configured)

/** 选出与给定宽高最接近的模型支持比例 */
function nearestRatio(w: number, h: number) {
  const target = w / h
  let best = '1:1',
    diff = Infinity
  for (const r of RATIOS) {
    const [a, b] = r.split(':').map(Number)
    const d = Math.abs(Math.log(a / b / target))
    if (d < diff) (diff = d), (best = r)
  }
  return best
}

// ============================ 一键生成海报 ============================
const poster = reactive({ topic: '', style: '现代简约', withImage: true, model: '', size: '1K' })
const posterStep = ref('')
const posterProgress = ref(0)

async function generatePoster() {
  if (!poster.topic.trim()) return ElMessage.warning('请描述海报主题')
  const ed = getEditor()
  if (ed.frame.children.length) {
    try {
      await ElMessageBox.confirm('AI 生成会替换当前页面的内容（可撤销），继续吗？', '一键生成', { type: 'info' })
    } catch {
      return
    }
  }
  const { width, height } = ed.size
  try {
    posterStep.value = '正在构思文案与版式…'
    const layout = await aiApi.layout({ topic: poster.topic, style: poster.style, width, height, withImage: poster.withImage })
    const { fill, children } = buildFromAiLayout(layout, width, height)
    ed.replaceContent(fill, children)

    if (poster.withImage && layout.imagePrompt) {
      const slot = ed.findByUserId(AI_IMAGE_SLOT)
      if (slot) {
        posterStep.value = '正在生成配图（约 20-60 秒）…'
        posterProgress.value = 0
        const urls = await aiApi.generateImage(
          {
            prompt: layout.imagePrompt + (poster.style ? `, ${poster.style} style` : ''),
            model: poster.model,
            aspectRatio: nearestRatio(slot.width ?? width, slot.height ?? height),
            imageSize: poster.size,
          },
          (p) => (posterProgress.value = p),
        )
        // 页面可能已切换或元素被删除，重新查找
        const target = getEditor().findByUserId(AI_IMAGE_SLOT)
        if (urls[0] && target) {
          target.fill = imageFill(urls[0], 'cover') as any
          target.opacity = Math.max(target.opacity ?? 1, 0.9)
          getEditor().commit()
        }
      }
    }
    ElMessage.success('海报已生成，可以继续编辑细节')
  } catch (e: any) {
    ElMessage.error('生成失败：' + e.message)
  } finally {
    posterStep.value = ''
  }
}

// ============================ 文案 ============================
const copy = reactive({ topic: '', style: '', loading: false, variants: [] as CopyVariant[] })

async function generateCopy() {
  const topic = copy.topic.trim() || poster.topic.trim()
  if (!topic) return ElMessage.warning('请输入主题')
  copy.loading = true
  try {
    copy.variants = (await aiApi.copywriting(topic, copy.style)).variants
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    copy.loading = false
  }
}

function useLine(text: string, preset: 'title' | 'subtitle' | 'body') {
  if (!text) return
  const ed = getEditor()
  if (store.selection?.isText) {
    ed.setProps({ text })
  } else {
    ed.addText(preset, text)
  }
}

function useVariant(v: CopyVariant) {
  const ed = getEditor()
  const bg = parseFill(ed.frame.fill)
  const base = bg.kind === 'solid' ? bg.color : bg.kind === 'linear' || bg.kind === 'radial' ? bg.colors[0] : '#ffffff'
  const dark = luminance(base) < 0.45
  const items = buildFromCopy(v, ed.size.width, ed.size.height, dark ? '#ffffff' : '#222222')
  const added = items.map((d) => ed.add(d, { select: false }))
  ed.select(added)
}

// ============================ 生图 ============================
const gen = reactive({ prompt: '', model: '', ratio: 'canvas', size: '1K', useRef: false, optimizing: false })
// 默认图片模型（需在 poster / gen 都声明之后再注册 immediate watch）
watch(
  () => store.aiConfig,
  (c) => {
    if (c && !poster.model) poster.model = c.imageModel
    if (c && !gen.model) gen.model = c.imageModel
  },
  { immediate: true },
)
const tasks = ref<{ id: number; prompt: string; progress: number; status: 'running' | 'done' | 'error'; urls: string[]; error?: string }[]>([])
let taskSeq = 0

const selectedImageUrl = computed(() => {
  const sel = store.selection
  if (!sel?.isImage) return ''
  return parseFill(sel.props.fill).url
})

async function optimizePrompt() {
  if (!gen.prompt.trim()) return
  gen.optimizing = true
  try {
    gen.prompt = (await aiApi.imagePrompt(gen.prompt)).prompt || gen.prompt
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    gen.optimizing = false
  }
}

async function generateImage() {
  if (!gen.prompt.trim()) return ElMessage.warning('请输入画面描述')
  const { width, height } = getEditor().size
  const task = reactive({ id: ++taskSeq, prompt: gen.prompt, progress: 0, status: 'running' as const, urls: [] as string[], error: '' })
  tasks.value.unshift(task as any)
  try {
    const urls = await aiApi.generateImage(
      {
        prompt: gen.prompt,
        model: gen.model,
        aspectRatio: gen.ratio === 'canvas' ? nearestRatio(width, height) : gen.ratio,
        imageSize: gen.size,
        images: gen.useRef && selectedImageUrl.value ? [selectedImageUrl.value] : [],
      },
      (p) => (task.progress = p),
    )
    ;(task as any).status = 'done'
    task.urls = urls
  } catch (e: any) {
    ;(task as any).status = 'error'
    task.error = e.message
  }
}

function replaceSelected(url: string) {
  if (!getEditor().replaceSelectedImage(url)) ElMessage.warning('请先选中一个元素')
}

// ============================ 配色 ============================
const pal = reactive({ topic: '', loading: false, list: [] as Palette[] })

async function generatePalette() {
  const topic = pal.topic.trim() || poster.topic.trim()
  if (!topic) return ElMessage.warning('请输入主题或情绪，例如「秋日咖啡」')
  pal.loading = true
  try {
    pal.list = (await aiApi.palette(topic)).palettes
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    pal.loading = false
  }
}
</script>

<template>
  <div class="ai-panel">
    <el-alert v-if="notConfigured" type="warning" :closable="false" show-icon class="alert">
      <template #title>未配置 grsai Key</template>
      请在 <code>server/.env</code> 中填写 <code>GRSAI_API_KEY</code> 后重启后端。
    </el-alert>

    <el-collapse v-model="active">
      <!-- 一键生成 -->
      <el-collapse-item name="poster">
        <template #title><span class="sec-title"><el-icon class="sec-icon"><MagicStick /></el-icon>一键生成海报</span></template>
        <el-input v-model="poster.topic" type="textarea" :rows="3" placeholder="描述你的海报，例如：周末咖啡店新品拿铁买一送一，温暖秋日氛围" />
        <div class="row mt">
          <label>风格</label>
          <el-select v-model="poster.style" filterable allow-create class="w-full">
            <el-option v-for="s in STYLES" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <div class="row">
          <label>配图</label>
          <el-switch v-model="poster.withImage" />
          <el-select v-if="poster.withImage" v-model="poster.model" style="flex: 1">
            <el-option v-for="m in imageModels" :key="m" :label="m" :value="m" />
          </el-select>
          <el-select v-if="poster.withImage" v-model="poster.size" style="width: 64px">
            <el-option v-for="s in ['1K', '2K', '4K']" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <el-button type="primary" class="w-full gen-btn" :loading="!!posterStep" @click="generatePoster">
          {{ posterStep || '生成海报' }}
        </el-button>
        <el-progress v-if="posterStep.includes('配图')" :percentage="posterProgress" :stroke-width="6" class="mt" />
        <p class="tip">会根据当前画布尺寸生成文案、配色和排版；配图生成完成后自动填入。所有结果都可以继续编辑或撤销。</p>
      </el-collapse-item>

      <!-- 文案 -->
      <el-collapse-item name="copy">
        <template #title><span class="sec-title"><el-icon class="sec-icon"><EditPen /></el-icon>AI 文案</span></template>
        <el-input v-model="copy.topic" placeholder="主题，例如：618 手机大促" />
        <div class="row mt">
          <el-input v-model="copy.style" placeholder="语气 / 风格（可选）" />
          <el-button type="primary" :loading="copy.loading" @click="generateCopy">生成</el-button>
        </div>
        <div v-for="(v, i) in copy.variants" :key="i" class="variant">
          <div class="v-line title" @click="useLine(v.title, 'title')">{{ v.title }}</div>
          <div class="v-line sub" @click="useLine(v.subtitle, 'subtitle')">{{ v.subtitle }}</div>
          <div class="v-line body" @click="useLine(v.body, 'body')">{{ v.body }}</div>
          <div class="v-line sub" @click="useLine(v.slogan, 'subtitle')">{{ v.slogan }}</div>
          <div class="tags">
            <el-tag v-if="v.cta" type="danger" @click="useLine(v.cta, 'subtitle')">{{ v.cta }}</el-tag>
            <el-tag v-for="t in v.tags" :key="t" @click="useLine(t, 'body')">{{ t }}</el-tag>
          </div>
          <el-button text type="primary" @click="useVariant(v)">整套添加到画布</el-button>
        </div>
        <p v-if="copy.variants.length" class="tip">点击任意一行：选中文字时替换内容，否则新建文字。</p>
      </el-collapse-item>

      <!-- 生图 -->
      <el-collapse-item name="image">
        <template #title><span class="sec-title"><el-icon class="sec-icon"><Picture /></el-icon>AI 生图</span></template>
        <el-input v-model="gen.prompt" type="textarea" :rows="4" placeholder="描述画面，例如：一杯冒着热气的拿铁，木质桌面，窗外秋日暖阳，胶片质感" />
        <div class="row mt">
          <el-button :loading="gen.optimizing" @click="optimizePrompt"><el-icon><MagicStick /></el-icon>&nbsp;优化提示词</el-button>
        </div>
        <div class="row">
          <label>模型</label>
          <el-select v-model="gen.model" class="w-full">
            <el-option v-for="m in imageModels" :key="m" :label="m" :value="m" />
          </el-select>
        </div>
        <div class="row">
          <label>比例</label>
          <el-select v-model="gen.ratio" style="flex: 1">
            <el-option label="匹配画布" value="canvas" />
            <el-option label="自动" value="auto" />
            <el-option v-for="r in RATIOS" :key="r" :label="r" :value="r" />
          </el-select>
          <el-select v-model="gen.size" style="width: 64px">
            <el-option v-for="s in ['1K', '2K', '4K']" :key="s" :label="s" :value="s" />
          </el-select>
        </div>
        <div class="row">
          <el-checkbox v-model="gen.useRef" :disabled="!selectedImageUrl">用选中图片作参考图（图生图）</el-checkbox>
        </div>
        <el-button type="primary" class="w-full" @click="generateImage">生成图片</el-button>

        <div v-for="t in tasks" :key="t.id" class="task">
          <div class="task-prompt" :title="t.prompt">{{ t.prompt }}</div>
          <el-progress v-if="t.status === 'running'" :percentage="t.progress" :stroke-width="6" :indeterminate="!t.progress" />
          <div v-else-if="t.status === 'error'" class="err">{{ t.error }}</div>
          <div v-else class="results">
            <div v-for="u in t.urls" :key="u" class="result">
              <img :src="u" @click="getEditor().addImage(u)" />
              <div class="r-ops">
                <el-button @click="getEditor().addImage(u)">添加</el-button>
                <el-button @click="getEditor().addImage(u, { asBackground: true })">设为背景</el-button>
                <el-button :disabled="!store.selection" @click="replaceSelected(u)">替换选中</el-button>
              </div>
            </div>
          </div>
        </div>
      </el-collapse-item>

      <!-- 配色 -->
      <el-collapse-item name="palette">
        <template #title><span class="sec-title"><el-icon class="sec-icon"><Brush /></el-icon>AI 配色</span></template>
        <div class="row">
          <el-input v-model="pal.topic" placeholder="主题/情绪，例如：清爽夏日" />
          <el-button type="primary" :loading="pal.loading" @click="generatePalette">生成</el-button>
        </div>
        <div v-for="p in pal.list" :key="p.name" class="palette" @click="getEditor().applyPalette(p)">
          <div class="swatches">
            <span v-for="c in [p.background, p.primary, p.secondary, p.accent, p.text]" :key="c" :style="{ background: c }"></span>
          </div>
          <div class="p-name">{{ p.name }}</div>
        </div>
        <p v-if="pal.list.length" class="tip">点击配色方案即可应用到当前页面（背景、标题、正文、色块）。</p>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

<style scoped>
.ai-panel {
  padding: 4px 14px 14px;
}
.alert {
  margin: 10px 0;
}
.sec-icon {
  margin-right: 8px;
  font-size: 17px;
  color: var(--primary);
  vertical-align: -3px;
}
.sec-title {
  font-weight: 600;
  font-size: 13px;
}
.mt {
  margin-top: 8px;
}
.gen-btn {
  margin-top: 4px;
}
.variant {
  margin-top: 10px;
  padding: 10px;
  border-radius: 8px;
  background: var(--hover);
}
.v-line {
  cursor: pointer;
  border-radius: 4px;
  padding: 2px 4px;
}
.v-line:empty {
  display: none;
}
.v-line:hover {
  background: var(--drop-bg);
}
.v-line.title {
  font-size: 16px;
  font-weight: 700;
}
.v-line.sub {
  color: var(--label);
}
.v-line.body {
  font-size: 12px;
  color: var(--label);
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 6px 0 2px;
}
.tags .el-tag {
  cursor: pointer;
}
.task {
  margin-top: 12px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
}
.task-prompt {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-bottom: 6px;
}
.err {
  color: #f56c6c;
  font-size: 12px;
}
.result img {
  width: 100%;
  border-radius: 6px;
  cursor: pointer;
  display: block;
}
.r-ops {
  display: flex;
  gap: 4px;
  margin-top: 6px;
}
.r-ops .el-button {
  flex: 1;
  margin: 0;
  padding: 0 4px;
}
.palette {
  margin-top: 10px;
  cursor: pointer;
  border-radius: 8px;
  padding: 6px;
  border: 1px solid transparent;
}
.palette:hover {
  border-color: var(--primary);
}
.swatches {
  display: flex;
  height: 32px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--border);
}
.swatches span {
  flex: 1;
}
.p-name {
  font-size: 12px;
  margin-top: 4px;
}
code {
  background: rgba(0, 0, 0, 0.06);
  padding: 0 4px;
  border-radius: 3px;
}
</style>
