<script setup lang="ts">
import { useEditorStore } from '@/stores/editor'
import { PPT_THEMES, SLIDE_LAYOUTS, getTheme, type SlideLayout } from '@/core/ppt'

const store = useEditorStore()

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
