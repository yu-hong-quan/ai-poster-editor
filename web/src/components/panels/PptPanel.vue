<script setup lang="ts">
import { computed, ref } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'
import { PPT_THEMES, SLIDE_LAYOUTS, getTheme, type SlideLayout } from '@/core/ppt'
import { ANIM_EFFECTS, TRANSITIONS } from '@/core/pptAnim'
import { CHART_TYPES } from '@/core/chart'

const store = useEditorStore()

/** 画布内容变化（layers 刷新）或切页时重新读取 */
const transition = computed(() => (store.layers, store.currentPage, store.ready ? getEditor().transition : 'none'))
const animations = computed(() => (store.layers, store.currentPage, store.ready ? getEditor().getAnimations() : []))
/** 默认对全部页面生效；勾选「仅本页」时只改当前页 */
const onlyThisPage = ref(false)
function setTransition(v: string) {
  if (onlyThisPage.value) getEditor().setTransition(v)
  else store.applyTransitionToAll(v)
}
const effectLabel = (v: string) => ANIM_EFFECTS.find((a) => a.value === v)?.label ?? v
const hasPageNumber = computed(() => store.master.some((m: any) => m.data?.pageNumber))

const CHART_ICON: Record<string, string> = { bar: 'Histogram', hbar: 'Operation', line: 'TrendCharts', pie: 'PieChart', donut: 'PieChart' }

/** 版式缩略示意（纯 CSS 线框） */
const SKETCH: Record<SlideLayout, string[]> = {
  cover: ['bar', 'big', 'mid', 'small'],
  section: ['num', 'big', 'small'],
  content: ['title', 'line', 'line', 'line'],
  twoColumn: ['title', 'cols2'],
  imageText: ['title', 'imgtext'],
  threePoints: ['title', 'cols3'],
  quote: ['quote', 'mid', 'small'],
  ending: ['big', 'small'],
  blank: [],
}
</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">添加幻灯片 <span class="muted small">插入到当前页之后</span></div>
      <div class="layouts">
        <div v-for="l in SLIDE_LAYOUTS" :key="l.key" class="layout" @click="store.addSlide(l.key)">
          <div class="sketch" :class="{ alt: l.alt }" :style="l.alt ? { background: getTheme(store.pptTheme).preview } : {}">
            <i v-for="(b, i) in SKETCH[l.key]" :key="i" :class="b"></i>
          </div>
          <span>{{ l.label }}</span>
        </div>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">插入图表 <span class="muted small">选中后在右侧编辑数据</span></div>
      <div class="charts">
        <div v-for="c in CHART_TYPES" :key="c.value" class="chart-btn" @click="getEditor().addChart(c.value)">
          <el-icon :size="22"><component :is="CHART_ICON[c.value]" /></el-icon>
          <span>{{ c.label }}</span>
        </div>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">切换效果 <span class="muted small">放映翻页时播放</span></div>
      <div class="row">
        <el-select :model-value="transition" style="flex: 1" @change="setTransition">
          <el-option v-for="t in TRANSITIONS" :key="t.value" :label="t.label" :value="t.value" />
        </el-select>
        <el-checkbox v-model="onlyThisPage">仅本页</el-checkbox>
      </div>
      <p class="tip">默认应用到全部页面；勾选「仅本页」可单独设置当前页（进入这一页时播放）。</p>
    </div>

    <div class="panel-section">
      <div class="panel-title">本页动画 <span class="muted small">{{ animations.length ? `${animations.length} 个，按顺序出现` : '' }}</span></div>
      <div v-if="animations.length" class="anim-list">
        <div v-for="(a, i) in animations" :key="a.id" class="anim-item" @click="getEditor().selectById(a.id)">
          <span class="no">{{ i + 1 }}</span>
          <span class="nm">{{ a.name }}</span>
          <el-tag size="small" effect="plain">{{ effectLabel(a.effect) }}</el-tag>
          <el-button text size="small" :disabled="i === 0" title="提前" @click.stop="getEditor().moveAnimation(a.id, -1)"><el-icon><Top /></el-icon></el-button>
          <el-button text size="small" :disabled="i === animations.length - 1" title="推后" @click.stop="getEditor().moveAnimation(a.id, 1)"><el-icon><Bottom /></el-icon></el-button>
        </div>
      </div>
      <p v-else class="tip">选中画布上的元素，在右侧属性面板「动画」中设置进入效果，放映时会依次点击出现。</p>
      <div class="anim-quick">
        <el-dropdown trigger="click" @command="(v: string) => getEditor().animateAll(v)">
          <el-button size="small"><el-icon><MagicStick /></el-icon>&nbsp;一键添加本页动画</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-for="a in ANIM_EFFECTS" :key="a.value" :command="a.value">{{ a.label }}</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button v-if="animations.length" size="small" @click="getEditor().clearAnimations()">清除本页动画</el-button>
      </div>
    </div>

    <div class="panel-section">
      <div class="panel-title">母版 <span class="muted small">{{ store.master.length ? `${store.master.length} 个元素，每页显示` : '每一页都显示的元素' }}</span></div>
      <div class="master-btns">
        <el-button @click="store.setMasterFromSelection()"><el-icon><Files /></el-icon>&nbsp;选中元素设为母版</el-button>
        <el-button :disabled="hasPageNumber" @click="store.addPageNumber()"><el-icon><Tickets /></el-icon>&nbsp;添加页码</el-button>
        <el-button :disabled="!store.master.length" @click="store.updateMasterFromPage()"><el-icon><Refresh /></el-icon>&nbsp;用本页更新母版</el-button>
        <el-button :disabled="!store.master.length" @click="store.clearMaster()"><el-icon><Delete /></el-icon>&nbsp;清除母版</el-button>
      </div>
      <p class="tip">适合 Logo、页脚、页码。母版元素默认锁定；要修改时在「图层」中解锁并编辑，再点「用本页更新母版」同步到所有页。新增的幻灯片会自动带上母版，页码自动重排。</p>
    </div>

    <div class="panel-section">
      <div class="panel-title">主题 <span class="muted small">应用到全部幻灯片</span></div>
      <div class="themes">
        <div v-for="t in PPT_THEMES" :key="t.id" class="theme" :class="{ active: store.pptTheme === t.id }" @click="store.applyPptTheme(t.id)">
          <div class="swatch" :style="{ background: t.preview }">
            <span :style="{ background: t.accent }"></span>
            <span :style="{ background: t.accent2 }"></span>
          </div>
          <div class="tname">{{ t.name }}</div>
        </div>
      </div>
      <p class="tip">切换主题只改颜色和字体，文字内容与位置保持不变。版式中的「图片占位」可在「图片」面板选中后点「替换选中图片」。</p>
    </div>
  </div>
</template>

<style scoped>
.charts {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.chart-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 0;
  border-radius: 8px;
  background: var(--card-bg);
  color: var(--primary);
  font-size: 12px;
  cursor: pointer;
}
.chart-btn span {
  color: var(--label);
}
.chart-btn:hover {
  background: var(--hover);
}
.anim-list {
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.anim-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 10px;
  font-size: 13px;
  cursor: pointer;
}
.anim-item + .anim-item {
  border-top: 1px solid var(--border);
}
.anim-item:hover {
  background: var(--hover);
}
.anim-item .no {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--primary);
  color: #fff;
  font-size: 11px;
}
.anim-item .nm {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.anim-item .el-button + .el-button {
  margin-left: 0;
}
.anim-quick {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.anim-quick .el-button {
  margin: 0;
}
.master-btns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.master-btns .el-button {
  margin: 0;
}
.small {
  font-weight: normal;
}
.layouts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.layout {
  cursor: pointer;
  font-size: 12px;
  text-align: center;
}
.sketch {
  aspect-ratio: 16 / 9;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--card-bg);
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 4px;
  transition: border-color 0.15s;
}
.layout:hover .sketch {
  border-color: var(--primary);
}
.sketch i {
  display: block;
  background: var(--sketch);
  border-radius: 2px;
  height: 5px;
}
.sketch.alt i {
  background: rgba(255, 255, 255, 0.75);
}
.sketch .title {
  width: 55%;
  height: 7px;
  background: var(--sketch-strong);
}
.sketch .line {
  width: 80%;
}
.sketch .bar {
  width: 4px;
  height: 22px;
  position: absolute;
  display: none;
}
.sketch .big {
  width: 70%;
  height: 10px;
  margin-top: 8px;
}
.sketch .mid {
  width: 50%;
}
.sketch .small {
  width: 30%;
  margin-top: auto;
}
.sketch .num {
  width: 18%;
  height: 12px;
  margin-top: 4px;
}
.sketch .quote {
  width: 10%;
  height: 10px;
  margin: 0 auto;
}
.sketch .cols2,
.sketch .cols3,
.sketch .imgtext {
  flex: 1;
  background: none !important;
  display: grid;
  gap: 4px;
}
.sketch .cols2 {
  grid-template-columns: 1fr 1fr;
  background-image: linear-gradient(90deg, var(--sketch) 48%, transparent 48%, transparent 52%, var(--sketch) 52%) !important;
}
.sketch .cols3 {
  background-image: linear-gradient(90deg, var(--sketch) 31%, transparent 31%, transparent 34.5%, var(--sketch) 34.5%, var(--sketch) 65.5%, transparent 65.5%, transparent 69%, var(--sketch) 69%) !important;
}
.sketch .imgtext {
  background-image: linear-gradient(90deg, transparent 52%, var(--sketch) 52%) !important;
}
.themes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.theme {
  cursor: pointer;
  border-radius: 8px;
  padding: 4px;
  border: 2px solid transparent;
}
.theme.active {
  border-color: var(--primary);
}
.swatch {
  height: 56px;
  border-radius: 6px;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 6px;
}
.swatch span {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.8);
}
.tname {
  font-size: 12px;
  text-align: center;
  margin-top: 4px;
}
</style>
