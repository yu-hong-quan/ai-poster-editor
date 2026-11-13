<script setup lang="ts">
import { getEditor } from '@/stores/editor'
import { linearFill } from '@/core/paint'

const shapes = [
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

const colors = ['#4f7cff', '#ff4d4f', '#ffb020', '#22c55e', '#111827', '#ffffff', '#a855f7', '#ec4899']

// 装饰素材：由基础图形组合
const decos = [
  { label: '渐变色块', css: 'linear-gradient(135deg,#6a5cff,#ff6fb1)', data: () => ({ tag: 'Rect', width: 600, height: 400, cornerRadius: 40, fill: linearFill(['#6a5cff', '#ff6fb1'], 45) }) },
  { label: '暖色光晕', css: 'radial-gradient(#ffd36e,#ffd36e00 70%)', data: () => ({ tag: 'Ellipse', width: 700, height: 700, fill: { type: 'radial', stops: ['rgba(255,211,110,0.9)', 'rgba(255,211,110,0)'] } }) },
  { label: '冷色光晕', css: 'radial-gradient(#6ec3ff,#6ec3ff00 70%)', data: () => ({ tag: 'Ellipse', width: 700, height: 700, fill: { type: 'radial', stops: ['rgba(110,195,255,0.9)', 'rgba(110,195,255,0)'] } }) },
  { label: '磨砂玻璃卡片', css: 'linear-gradient(135deg,#dfe6ff,#f8e4ff)', data: () => ({ tag: 'Rect', width: 800, height: 500, cornerRadius: 32, fill: 'rgba(255,255,255,0.35)', stroke: 'rgba(255,255,255,0.6)', strokeWidth: 2, backgroundBlur: 20 }) },
  { label: '胶囊按钮', css: '#111', data: () => ({ tag: 'Rect', width: 420, height: 110, cornerRadius: 55, fill: '#111111' }) },
  { label: '投影卡片', css: 'linear-gradient(#ffffff,#eceef3)', data: () => ({ tag: 'Rect', width: 800, height: 500, cornerRadius: 24, fill: '#ffffff', shadow: { x: 0, y: 16, blur: 48, color: 'rgba(0,0,0,0.15)' } }) },
]

function addShape(key: string, color?: string) {
  getEditor().addShape(key, color)
}

function addDeco(d: (typeof decos)[number]) {
  const ed = getEditor()
  const data: any = d.data()
  const scale = ed.size.width / 1080
  data.width = Math.round(data.width * scale)
  data.height = Math.round(data.height * scale)
  data.x = Math.round((ed.size.width - data.width) / 2)
  data.y = Math.round((ed.size.height - data.height) / 2)
  ed.add(data)
}

</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">基础图形</div>
      <div class="shape-grid">
        <div v-for="s in shapes" :key="s.key" class="shape" :title="s.label" @click="addShape(s.key)">
          <svg viewBox="0 0 40 40" width="34" height="34" v-html="s.svg"></svg>
        </div>
      </div>
      <div class="panel-title" style="margin-top: 14px">快速配色添加矩形</div>
      <div class="colors">
        <span v-for="c in colors" :key="c" class="color" :style="{ background: c }" @click="addShape('roundRect', c)"></span>
      </div>
    </div>
    <div class="panel-section">
      <div class="panel-title">装饰素材</div>
      <div class="grid2">
        <div v-for="d in decos" :key="d.label" class="deco" @click="addDeco(d)">
          <div class="deco-preview" :style="{ background: d.css }"></div>
          <span>{{ d.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shape-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.shape {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 48px;
  border-radius: 6px;
  color: var(--label);
  background: var(--hover);
  cursor: pointer;
}
.shape:hover {
  color: var(--primary);
  background: var(--active-strong);
}
.colors {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.color {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  border: 1px solid var(--border);
  cursor: pointer;
}
.deco {
  cursor: pointer;
  font-size: 12px;
  text-align: center;
}
.deco-preview {
  height: 70px;
  border-radius: 8px;
  border: 1px solid var(--border);
  margin-bottom: 4px;
}
.deco:hover .deco-preview {
  border-color: var(--primary);
}
</style>
