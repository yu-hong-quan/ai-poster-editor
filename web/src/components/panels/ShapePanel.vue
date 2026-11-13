<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getEditor } from '@/stores/editor'
import { linearFill } from '@/core/paint'
import { EXTRA_SHAPES, NATIVE_SHAPES } from '@/core/shapeLib'
import { ICONS } from '@/core/iconLib'
import { loadIconLibrary, searchIcons, type LibIcon } from '@/core/tablerIcons'
import { DECORATIONS } from '@/core/decorLib'
import { CHART_TYPES } from '@/core/chart'

/** 当前颜色：新加的图形 / 图标都使用它 */
const color = ref('#4f7cff')
const COLORS = ['#4f7cff', '#ff4d4f', '#ff9f1a', '#ffd60a', '#22c55e', '#06b6d4', '#111827', '#ffffff', '#ec4899', '#64748b']

// ---------------- 基础图形（内置 + 原生预设 + 路径图形）
const basic = [
  { key: 'rect', label: '矩形', svg: '<rect x="4" y="8" width="32" height="24" fill="currentColor"/>' },
  { key: 'roundRect', label: '圆角矩形', svg: '<rect x="4" y="8" width="32" height="24" rx="6" fill="currentColor"/>' },
  { key: 'ellipse', label: '圆形', svg: '<circle cx="20" cy="20" r="15" fill="currentColor"/>' },
  { key: 'ring', label: '圆环', svg: '<circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" stroke-width="4"/>' },
  { key: 'triangle', label: '三角形', svg: '<polygon points="20,5 36,34 4,34" fill="currentColor"/>' },
  { key: 'polygon', label: '六边形', svg: '<polygon points="20,4 34,12 34,28 20,36 6,28 6,12" fill="currentColor"/>' },
  { key: 'star', label: '星形', svg: '<polygon points="20,3 25,15 38,15 27,23 31,36 20,28 9,36 13,23 2,15 15,15" fill="currentColor"/>' },
  { key: 'line', label: '直线', svg: '<line x1="4" y1="20" x2="36" y2="20" stroke="currentColor" stroke-width="3"/>' },
  { key: 'dashLine', label: '虚线', svg: '<line x1="4" y1="20" x2="36" y2="20" stroke="currentColor" stroke-width="3" stroke-dasharray="5 4"/>' },
  { key: 'arrow', label: '箭头', svg: '<line x1="4" y1="20" x2="32" y2="20" stroke="currentColor" stroke-width="3"/><polyline points="26,13 34,20 26,27" fill="none" stroke="currentColor" stroke-width="3"/>' },
]
const NATIVE_SVG: Record<string, string> = {
  burst: '<polygon points="20,2 23,10 31,6 28,14 37,15 30,20 37,26 28,26 31,34 23,30 20,38 17,30 9,34 12,26 3,26 10,20 3,15 12,14 9,6 17,10" fill="currentColor"/>',
  seal: '<circle cx="20" cy="20" r="16" fill="currentColor"/><circle cx="20" cy="20" r="11" fill="none" stroke="var(--panel)" stroke-width="1.5"/>',
  pentagon: '<polygon points="20,4 36,16 30,35 10,35 4,16" fill="currentColor"/>',
  octagon: '<polygon points="13,4 27,4 36,13 36,27 27,36 13,36 4,27 4,13" fill="currentColor"/>',
  star4: '<polygon points="20,3 24,16 37,20 24,24 20,37 16,24 3,20 16,16" fill="currentColor"/>',
  pill: '<rect x="3" y="13" width="34" height="14" rx="7" fill="currentColor"/>',
}
/** 路径图形的预览：按 34×34 生成 */
const extraPreview = (s: (typeof EXTRA_SHAPES)[number]) => {
  const w = 34,
    h = Math.min(34, Math.round(w * s.ratio))
  return { d: s.path(w, h), view: `-2 ${-(34 - h) / 2 - 2} 38 38` }
}

function addBasic(key: string) {
  getEditor().addShape(key, color.value)
}

// ---------------- 图标
const iconKeyword = ref('')
const icons = computed(() => (iconKeyword.value ? ICONS.filter((i) => i.label.includes(iconKeyword.value) || i.key.includes(iconKeyword.value)) : ICONS))
const showAllIcons = ref(false)
const iconList = computed(() => (showAllIcons.value || iconKeyword.value ? icons.value : icons.value.slice(0, 30)))
/** 图标默认用深色；当前颜色为白色时也用深色，避免在白底上看不见 */
/** 图标库（Tabler，约 6500 个）：首次切换到「图标库」时加载 */
const iconSource = ref<'common' | 'library'>('common')
const libIcons = ref<LibIcon[]>([])
const libLoading = ref(false)
const libError = ref('')
const libStyle = ref<'all' | 'outline' | 'filled'>('all')
const libPage = ref(1)
const LIB_PAGE = 120
async function openLibrary() {
  iconSource.value = 'library'
  if (libIcons.value.length || libLoading.value) return
  libLoading.value = true
  libError.value = ''
  try {
    libIcons.value = await loadIconLibrary()
  } catch (e: any) {
    libError.value = '图标库加载失败：' + (e?.message ?? e)
  } finally {
    libLoading.value = false
  }
}
const libResult = computed(() => searchIcons(libIcons.value, iconKeyword.value, libStyle.value))
const libShown = computed(() => libResult.value.slice(0, libPage.value * LIB_PAGE))
watch([iconKeyword, libStyle], () => (libPage.value = 1))
function addLibIcon(i: LibIcon) {
  getEditor().addPathIcon({ label: i.name, d: i.d, fill: i.fill }, iconColor.value)
}

const iconColor = computed(() => (color.value.toLowerCase() === '#ffffff' ? '#1f2937' : color.value))

// ---------------- 装饰（单个图形类）
const simpleDecos = [
  { label: '暖色光晕', css: 'radial-gradient(#ffd36e,#ffd36e00 70%)', data: () => ({ tag: 'Ellipse', width: 700, height: 700, fill: { type: 'radial', stops: ['rgba(255,211,110,0.9)', 'rgba(255,211,110,0)'] } }) },
  { label: '冷色光晕', css: 'radial-gradient(#6ec3ff,#6ec3ff00 70%)', data: () => ({ tag: 'Ellipse', width: 700, height: 700, fill: { type: 'radial', stops: ['rgba(110,195,255,0.9)', 'rgba(110,195,255,0)'] } }) },
  { label: '磨砂玻璃卡片', css: 'linear-gradient(135deg,#dfe6ff,#e0f2fe)', data: () => ({ tag: 'Rect', width: 800, height: 500, cornerRadius: 32, fill: 'rgba(255,255,255,0.35)', stroke: 'rgba(255,255,255,0.6)', strokeWidth: 2, backgroundBlur: 20 }) },
  { label: '投影卡片', css: 'linear-gradient(#ffffff,#eceef3)', data: () => ({ tag: 'Rect', width: 800, height: 500, cornerRadius: 24, fill: '#ffffff', shadow: { x: 0, y: 16, blur: 48, color: 'rgba(0,0,0,0.15)' } }) },
  { label: '胶囊底', css: '#111', data: () => ({ tag: 'Rect', width: 420, height: 110, cornerRadius: 55, fill: '#111111' }) },
  { label: '蓝色渐变块', css: 'linear-gradient(135deg,#4f7cff,#22d3ee)', data: () => ({ tag: 'Rect', width: 600, height: 400, cornerRadius: 40, fill: linearFill(['#4f7cff', '#22d3ee'], 45) }) },
]

function addSimpleDeco(d: (typeof simpleDecos)[number]) {
  const ed = getEditor()
  const data: any = d.data()
  const scale = ed.size.width / 1080
  data.width = Math.round(data.width * scale)
  data.height = Math.round(data.height * scale)
  data.x = Math.round((ed.size.width - data.width) / 2)
  data.y = Math.round((ed.size.height - data.height) / 2)
  data.name = d.label
  ed.add(data)
}
</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">
        当前颜色
        <span class="muted small">新加的图形、图标使用此颜色</span>
      </div>
      <div class="colors">
        <span v-for="c in COLORS" :key="c" class="color" :class="{ on: color === c }" :style="{ background: c }" @click="color = c"></span>
        <el-color-picker v-model="color" size="small" />
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">基础图形 <span class="muted small">{{ basic.length + NATIVE_SHAPES.length + EXTRA_SHAPES.length }} 种</span></div>
      <div class="shape-grid" :style="{ color }">
        <div v-for="s in basic" :key="s.key" class="shape" :title="s.label" @click="addBasic(s.key)">
          <svg viewBox="0 0 40 40" width="32" height="32" v-html="s.svg"></svg>
        </div>
        <div v-for="s in NATIVE_SHAPES" :key="s.key" class="shape" :title="s.label" @click="getEditor().addNativeShape(s.key, color)">
          <svg viewBox="0 0 40 40" width="32" height="32" v-html="NATIVE_SVG[s.key]"></svg>
        </div>
        <div v-for="s in EXTRA_SHAPES" :key="s.key" class="shape" :title="s.label" @click="getEditor().addExtraShape(s.key, color)">
          <svg :viewBox="extraPreview(s).view" width="32" height="32">
            <path :d="extraPreview(s).d" :fill="s.stroke ? 'none' : 'currentColor'" :stroke="s.stroke ? 'currentColor' : 'none'" stroke-width="2.5" stroke-linecap="round" />
          </svg>
        </div>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">图表 <span class="muted small">选中后在右侧编辑数据</span></div>
      <div class="chart-row">
        <el-button v-for="c in CHART_TYPES" :key="c.value" size="small" @click="getEditor().addChart(c.value)">{{ c.label }}</el-button>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">图标</div>
      <div class="icon-source">
        <el-radio-group :model-value="iconSource" size="small" @change="(v: any) => (v === 'library' ? openLibrary() : (iconSource = 'common'))">
          <el-radio-button value="common">常用 {{ ICONS.length }}</el-radio-button>
          <el-radio-button value="library">图标库 6500+</el-radio-button>
        </el-radio-group>
        <el-select v-if="iconSource === 'library'" v-model="libStyle" size="small" style="width: 84px">
          <el-option label="全部" value="all" />
          <el-option label="线性" value="outline" />
          <el-option label="实心" value="filled" />
        </el-select>
      </div>
      <el-input v-model="iconKeyword" :placeholder="iconSource === 'library' ? '搜索：中文（电话、礼物）或英文（phone）' : '搜索图标，如：电话、礼物、增长'" clearable class="icon-search">
        <template #prefix><el-icon><Search /></el-icon></template>
      </el-input>

      <template v-if="iconSource === 'common'">
        <div class="icon-grid" :style="{ color: iconColor }">
          <div v-for="i in iconList" :key="i.key" class="icon" :title="i.label" @click="getEditor().addIcon(i.key, iconColor)">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="i.d" /></svg>
            <span>{{ i.label }}</span>
          </div>
        </div>
        <el-button v-if="!iconKeyword && !showAllIcons && icons.length > 30" text type="primary" class="w-full more" @click="showAllIcons = true">展开全部 {{ icons.length }} 个图标</el-button>
        <el-empty v-if="!icons.length" :image-size="50" description="没有匹配的图标，试试「图标库」" />
      </template>

      <template v-else>
        <div v-if="libLoading" class="lib-tip"><el-icon class="is-loading"><Loading /></el-icon>&nbsp;正在加载图标库…</div>
        <div v-else-if="libError" class="lib-tip err">{{ libError }} <el-button text type="primary" @click="openLibrary">重试</el-button></div>
        <template v-else>
          <div class="muted small lib-count">共 {{ libResult.length }} 个{{ iconKeyword ? '匹配' : '' }}图标 · Tabler Icons（MIT）</div>
          <div class="lib-grid" :style="{ color: iconColor }">
            <div v-for="i in libShown" :key="i.name" class="lib-icon" :title="i.name" @click="addLibIcon(i)">
              <svg viewBox="0 0 24 24" width="24" height="24" :fill="i.fill ? 'currentColor' : 'none'" :stroke="i.fill ? 'none' : 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="i.d" /></svg>
            </div>
          </div>
          <el-button v-if="libShown.length < libResult.length" text type="primary" class="w-full more" @click="libPage++">加载更多（还有 {{ libResult.length - libShown.length }} 个）</el-button>
          <el-empty v-if="!libResult.length" :image-size="50" description="没有匹配的图标，试试英文关键词" />
        </template>
      </template>
    </div>

    <div class="panel-section">
      <div class="panel-title">装饰素材 <span class="muted small">{{ simpleDecos.length + DECORATIONS.length }} 种，加入后为一个分组</span></div>
      <div class="grid2">
        <div v-for="d in DECORATIONS" :key="d.key" class="deco" @click="getEditor().addComposite(d)">
          <div class="deco-preview" :style="{ background: d.css }">
            <span v-if="d.preview" class="deco-text" :style="{ color: d.previewColor }">{{ d.preview }}</span>
          </div>
          <span>{{ d.label }}</span>
        </div>
        <div v-for="d in simpleDecos" :key="d.label" class="deco" @click="addSimpleDeco(d)">
          <div class="deco-preview" :style="{ background: d.css }"></div>
          <span>{{ d.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.small {
  font-weight: normal;
}
.colors {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.color {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--border);
  cursor: pointer;
}
.color.on {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
.shape-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
}
.shape {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 46px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
}
.shape:hover {
  background: var(--active-strong);
}
.chart-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chart-row .el-button {
  margin: 0;
}
.icon-source {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.lib-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
  color: var(--muted);
  font-size: 13px;
}
.lib-tip.err {
  color: #ef4444;
}
.lib-count {
  margin: 2px 0 8px;
}
.lib-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
  gap: 6px;
}
.lib-icon {
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--card-bg);
  cursor: pointer;
}
.lib-icon:hover {
  background: var(--hover);
  outline: 1px solid var(--primary);
}
.icon-search {
  margin-bottom: 10px;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 0 6px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
}
.icon span {
  font-size: 11px;
  color: var(--label);
}
.icon:hover {
  background: var(--active-strong);
}
.more {
  margin-top: 6px;
}
.deco {
  cursor: pointer;
  font-size: 12px;
  text-align: center;
  color: var(--label);
}
.deco-preview {
  height: 70px;
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.deco-text {
  font-weight: 800;
  font-size: 20px;
}
.deco:hover .deco-preview {
  border-color: var(--primary);
}
</style>
