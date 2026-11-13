<script setup lang="ts">
import { watch } from 'vue'
import { useEditorStore } from '@/stores/editor'
import TemplatePanel from './panels/TemplatePanel.vue'
import TextPanel from './panels/TextPanel.vue'
import ShapePanel from './panels/ShapePanel.vue'
import ImagePanel from './panels/ImagePanel.vue'
import AiPanel from './panels/AiPanel.vue'
import PptAiPanel from './panels/PptAiPanel.vue'
import FlowAiPanel from './panels/FlowAiPanel.vue'
import PptPanel from './panels/PptPanel.vue'
import FlowPanel from './panels/FlowPanel.vue'

const store = useEditorStore()

function toggle(key: string) {
  store.leftTab = store.leftTab === key ? '' : key
}

// 切换文档类型时，若当前标签在新类型中不存在则切到第二个标签
watch(
  () => store.docType,
  () => {
    if (store.leftTab && !store.docDef.tabs.some((t) => t.key === store.leftTab)) store.leftTab = store.docDef.tabs[1].key
  },
)
</script>

<template>
  <aside class="left-panel">
    <nav class="tabs">
      <div v-for="t in store.docDef.tabs" :key="t.key" class="tab" :class="{ active: store.leftTab === t.key, ai: t.key === 'ai' }" @click="toggle(t.key)">
        <el-icon :size="22"><component :is="t.icon" /></el-icon>
        <span>{{ t.label }}</span>
      </div>
    </nav>
    <section v-show="store.leftTab" class="content scroll-y" :class="{ floating: store.compact }">
      <template v-if="store.leftTab === 'ai'">
        <AiPanel v-if="store.docType === 'poster'" />
        <PptAiPanel v-else-if="store.docType === 'ppt'" />
        <FlowAiPanel v-else />
      </template>
      <PptPanel v-if="store.leftTab === 'slides'" />
      <FlowPanel v-if="store.leftTab === 'flow'" />
      <TemplatePanel v-if="store.leftTab === 'templates'" />
      <TextPanel v-show="store.leftTab === 'text'" />
      <ShapePanel v-show="store.leftTab === 'shapes'" />
      <ImagePanel v-if="store.leftTab === 'images'" />
    </section>
  </aside>
</template>

<style scoped>
.left-panel {
  position: relative;
  display: flex;
  background: var(--panel);
  border-right: 1px solid var(--border);
  min-height: 0;
}
.tabs {
  width: 76px;
  border-right: 1px solid var(--border);
  padding-top: 6px;
}
.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 0;
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
}
.tab:hover {
  color: var(--text);
}
.tab.active {
  color: var(--primary);
  background: var(--active-bg);
}
.content {
  width: var(--left-w);
}
/* 紧凑布局：面板浮在画布上，不挤压画布 */
.content.floating {
  position: absolute;
  left: 100%;
  top: 0;
  bottom: 0;
  z-index: 35;
  width: min(var(--left-w), 80vw);
  background: var(--panel);
  border-right: 1px solid var(--border);
  box-shadow: 8px 0 28px var(--shadow);
}
</style>
