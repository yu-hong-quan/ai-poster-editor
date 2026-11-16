<script setup lang="ts">
import { ref } from 'vue'
import { useEditorStore } from '@/stores/editor'
import PropertyPanel from './panels/PropertyPanel.vue'
import CanvasPanel from './panels/CanvasPanel.vue'
import LayerPanel from './panels/LayerPanel.vue'
import HistoryPanel from './panels/HistoryPanel.vue'

const store = useEditorStore()
const tab = ref<'props' | 'layers' | 'history'>('props')
defineExpose({ tab })
</script>

<template>
  <aside class="right-panel">
    <div class="tabs guest-allow">
      <div class="tab" :class="{ active: tab === 'props' }" @click="tab = 'props'">属性</div>
      <div class="tab" :class="{ active: tab === 'layers' }" @click="tab = 'layers'">图层</div>
      <div class="tab" :class="{ active: tab === 'history' }" @click="tab = 'history'">记录</div>
      <div v-if="store.compact" class="close" @click="store.rightOpen = false"><el-icon :size="18"><Close /></el-icon></div>
    </div>
    <div class="body scroll-y">
      <template v-if="tab === 'props'">
        <PropertyPanel v-if="store.selection" />
        <CanvasPanel v-else />
      </template>
      <LayerPanel v-else-if="tab === 'layers'" />
      <HistoryPanel v-else />
    </div>
  </aside>
</template>

<style scoped>
.right-panel {
  display: flex;
  flex-direction: column;
  background: var(--panel);
  border-left: 1px solid var(--border);
  min-height: 0;
}
.tabs {
  display: flex;
  border-bottom: 1px solid var(--border);
}
.tab {
  flex: 1;
  text-align: center;
  padding: 14px 0;
  font-size: 15px;
  cursor: pointer;
  color: var(--muted);
  border-bottom: 2px solid transparent;
}
.tab.active {
  color: var(--text);
  font-weight: 600;
  border-bottom-color: var(--primary);
}
.body {
  flex: 1;
  min-height: 0;
}
.close {
  display: flex;
  align-items: center;
  padding: 0 16px;
  color: var(--muted);
  cursor: pointer;
}
</style>
