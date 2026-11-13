<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getEditor, useEditorStore } from '@/stores/editor'
import { uploadFile } from '@/api'
import { DEFAULT_FONT } from '@/core/editor'
import { linearFill } from '@/core/paint'
import { TEXT_3D_PRESETS, css3DShadow } from '@/core/text3d'

/** 3D 预设卡片的预览底色（让白字 / 浅色字可见） */
const PREVIEW_BG: Record<string, string> = {
  classic: '#fff7ed',
  gold: '#1f2937',
  candy: '#fdf2f8',
  neon: '#0f172a',
  outline: '#e5e7eb',
  long: '#3b82f6',
  retro: '#fee2e2',
  up: '#bfdbfe',
}

const store = useEditorStore()
const fontInput = ref<HTMLInputElement>()
const fontLoading = ref(false)

// 预设文字样式
const styles = [
  { label: '描边大标题', data: { text: '描边标题', fontSize: 120, fontWeight: 'bold', fill: '#ffffff', stroke: '#222222', strokeWidth: 6, strokeAlign: 'outside' } },
  { label: '渐变标题', data: { text: '渐变标题', fontSize: 120, fontWeight: 'bold', fill: linearFill(['#6a5cff', '#ff6fb1'], 0) } },
  { label: '投影标题', data: { text: '投影标题', fontSize: 110, fontWeight: 'bold', fill: '#ffcc00', shadow: { x: 6, y: 6, blur: 0, color: '#222222' } } },
  { label: '宽字距英文', data: { text: 'DESIGN', fontSize: 64, fontWeight: 'bold', fill: '#222222', letterSpacing: 24 } },
  { label: '标签文字', data: { text: '限时优惠', fontSize: 40, fontWeight: 'bold', fill: '#ffffff', padding: [10, 24], boxStyle: { fill: '#ff4d4f', cornerRadius: 30 } } },
  { label: '竖排文字', data: { text: '春风十里', fontSize: 72, fill: '#222222', writingMode: 'vertical-rl', fontFamily: '"Kaiti SC","KaiTi",serif' } },
]

function addStyle(s: (typeof styles)[number]) {
  const ed = getEditor()
  const { width: W } = ed.size
  const scale = W / 1080
  const d: any = { ...s.data, fontSize: Math.round(s.data.fontSize * scale) }
  ed.add({ tag: 'Text', fontFamily: DEFAULT_FONT, ...d, x: Math.round(W * 0.1), y: Math.round(ed.size.height * 0.4), textAlign: 'center' } as any)
}

async function onFont(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!file) return
  fontLoading.value = true
  try {
    const url = await uploadFile(file, file.name, 'font')
    const family = file.name.replace(/\.(ttf|otf|woff2?)$/i, '')
    await store.addFont({ family, url })
    ElMessage.success(`字体「${family}」已加载，可在文字属性中选择`)
  } catch (err: any) {
    ElMessage.error('字体加载失败：' + err.message)
  } finally {
    fontLoading.value = false
  }
}
</script>

<template>
  <div>
    <div class="panel-section">
      <div class="panel-title">添加文字</div>
      <div class="add title" @click="getEditor().addText('title')">添加标题</div>
      <div class="add subtitle" @click="getEditor().addText('subtitle')">添加副标题</div>
      <div class="add body" @click="getEditor().addText('body')">添加正文</div>
    </div>
    <div class="panel-section">
      <div class="panel-title">花字样式</div>
      <div class="grid2">
        <div v-for="s in styles" :key="s.label" class="style-card" @click="addStyle(s)">{{ s.label }}</div>
      </div>
    </div>
    <div class="panel-section">
      <div class="panel-title">3D 立体字 <span class="muted small">选中后可在右侧调厚度、方向、颜色</span></div>
      <div class="grid2">
        <div v-for="p in TEXT_3D_PRESETS" :key="p.key" class="t3d-card" :style="{ background: PREVIEW_BG[p.key] }" :title="p.label" @click="getEditor().addText3D(p)">
          <span class="t3d-text" :style="{ ...p.css, textShadow: css3DShadow(p.t3d, 0.22) }">{{ p.text.text }}</span>
          <span class="t3d-name">{{ p.label }}</span>
        </div>
      </div>
    </div>
    <div class="panel-section">
      <div class="panel-title">自定义字体</div>
      <el-button class="w-full" :loading="fontLoading" @click="fontInput?.click()"><el-icon><Upload /></el-icon>&nbsp;上传字体 (ttf/otf/woff)</el-button>
      <input ref="fontInput" type="file" accept=".ttf,.otf,.woff,.woff2" hidden @change="onFont" />
      <div v-if="store.fonts.length" class="fonts">
        <div v-for="f in store.fonts" :key="f.family" class="font" :style="{ fontFamily: `'${f.family}'` }">{{ f.family }} 字体预览 Aa</div>
      </div>
      <p class="tip">上传的字体会随海报一起保存，打开海报时自动加载。请确认字体版权允许商用。</p>
    </div>
  </div>
</template>

<style scoped>
.add {
  padding: 12px 14px;
  margin-bottom: 8px;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
}
.add:hover {
  background: var(--active-strong);
}
.add.title {
  font-size: 22px;
  font-weight: 700;
}
.add.subtitle {
  font-size: 16px;
}
.add.body {
  font-size: 13px;
}
.style-card {
  padding: 18px 6px;
  text-align: center;
  border-radius: 6px;
  background: var(--hover);
  cursor: pointer;
  font-weight: 600;
}
.style-card:hover {
  background: var(--active-strong);
}
.fonts {
  margin-top: 10px;
}
.font {
  padding: 6px 0;
  font-size: 16px;
  border-bottom: 1px dashed var(--border);
}
.small {
  font-weight: normal;
}
.t3d-card {
  position: relative;
  height: 84px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  overflow: hidden;
  border: 1px solid var(--border);
  transition: transform 0.15s;
}
.t3d-card:hover {
  transform: translateY(-2px);
}
.t3d-text {
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1px;
  margin-top: -14px;
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.t3d-name {
  position: absolute;
  bottom: 4px;
  font-size: 11px;
  color: #475569;
  background: rgba(255, 255, 255, 0.75);
  border-radius: 8px;
  padding: 0 6px;
}
</style>
