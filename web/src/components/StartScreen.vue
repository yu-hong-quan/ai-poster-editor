<script setup lang="ts">
import { ref } from 'vue'
import { DOC_TYPE_LIST } from '@/core/docTypes'
import type { DocType, SizePreset } from '@/core/types'
import { useEditorStore } from '@/stores/editor'
import { useAuthStore } from '@/stores/auth'

/** 开始页：首次进入时选择要创建的设计类型（海报 / PPT / 流程图） */
const store = useEditorStore()
const auth = useAuthStore()
const busy = ref<DocType | null>(null)

const INFO: Record<DocType, { desc: string; color: string; bg: string }> = {
  poster: { desc: '海报、封面、长图、电商主图，上百套模板一键套用', color: '#f97316', bg: 'linear-gradient(135deg, #fff1e6, #ffe0c7)' },
  ppt: { desc: '演示文稿：版式、主题、动画、放映，导出 PPTX', color: '#4f7cff', bg: 'linear-gradient(135deg, #eaf0ff, #d6e2ff)' },
  flowchart: { desc: '流程图、组织架构、工业工艺流程图（P&ID）', color: '#14b8a6', bg: 'linear-gradient(135deg, #e3faf6, #c8f2ea)' },
}

async function start(type: DocType, size?: SizePreset) {
  if (busy.value) return
  busy.value = type
  try {
    await store.startWith(type, size)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="start guest-allow">
    <div class="inner">
      <h1>{{ auth.user?.nickname ? `${auth.user.nickname}，今天想创作什么？` : '今天想创作什么？' }}</h1>
      <p class="sub">选择一种设计类型开始，之后也可以随时通过顶部「新建」切换</p>

      <div class="cards">
        <div v-for="t in DOC_TYPE_LIST" :key="t.type" class="card" :class="{ busy: busy === t.type }" @click="start(t.type)">
          <div class="cover" :style="{ background: INFO[t.type].bg }">
            <span class="icon" :style="{ background: INFO[t.type].color }">
              <el-icon :size="30"><component :is="t.icon" /></el-icon>
            </span>
          </div>
          <div class="body">
            <div class="name">
              {{ t.label }}
              <el-icon v-if="busy === t.type" class="is-loading"><Loading /></el-icon>
              <el-icon v-else class="arrow"><Right /></el-icon>
            </div>
            <div class="desc">{{ INFO[t.type].desc }}</div>
            <div class="presets" @click.stop>
              <span v-for="p in t.presets.slice(0, 4)" :key="p.name" class="chip" :title="`${p.width}×${p.height}`" @click="start(t.type, p)">{{ p.name }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.start {
  position: fixed;
  inset: 60px 0 0 0;
  z-index: 30;
  overflow: auto;
  background: var(--bg);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 8vh 16px 40px;
}
.inner {
  width: min(980px, 100%);
}
h1 {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  color: var(--text);
  text-align: center;
}
.sub {
  margin: 10px 0 36px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 20px;
}
.card {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    border-color 0.18s ease;
}
.card:hover {
  transform: translateY(-4px);
  border-color: var(--primary);
  box-shadow: 0 14px 32px var(--shadow);
}
.card.busy {
  pointer-events: none;
  opacity: 0.7;
}
.cover {
  height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.icon {
  width: 64px;
  height: 64px;
  border-radius: 18px;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.15);
}
.body {
  padding: 16px 18px 18px;
}
.name {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 18px;
  font-weight: 700;
  color: var(--text);
}
.arrow {
  color: var(--muted);
  transition: transform 0.18s ease;
}
.card:hover .arrow {
  color: var(--primary);
  transform: translateX(3px);
}
.desc {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--label);
  min-height: 42px;
}
.presets {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chip {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  color: var(--label);
  background: var(--active-bg);
  border: 1px solid transparent;
  cursor: pointer;
}
.chip:hover {
  color: var(--primary);
  border-color: var(--primary);
}
</style>
