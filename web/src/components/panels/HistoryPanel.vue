<script setup lang="ts">
import { computed } from 'vue'
import { getEditor, useEditorStore } from '@/stores/editor'

/** 操作记录：列出当前页的每一步操作，点击回到那一步（之后的步骤变灰，可再点回来） */
const store = useEditorStore()

/** 最新的在最上面 */
const items = computed(() =>
  store.historyEntries
    .map((e, i) => ({ ...e, index: i }))
    .reverse(),
)

const pad = (n: number) => String(n).padStart(2, '0')
function fmt(t: number) {
  const d = new Date(t)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
</script>

<template>
  <div class="history">
    <div class="tip">当前页共 {{ Math.max(0, store.historyEntries.length - 1) }} 步操作，点击可回到该步</div>
    <div
      v-for="it in items"
      :key="it.index + '-' + it.time"
      class="item"
      :class="{ active: it.index === store.historyPos, future: it.index > store.historyPos }"
      :title="it.label"
      @click="getEditor().gotoHistory(it.index)"
    >
      <span class="dot" />
      <span class="label">{{ it.label }}</span>
      <span class="time">{{ fmt(it.time) }}</span>
    </div>
  </div>
</template>

<style scoped>
.history {
  padding-bottom: 6px;
}
.tip {
  padding: 10px 14px;
  font-size: 12px;
  color: var(--muted);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  background: var(--panel);
  z-index: 1;
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 14px;
  cursor: pointer;
  font-size: 13px;
}
.item:hover {
  background: var(--hover);
}
.item.active {
  background: var(--active-strong);
  font-weight: 600;
}
.item.future {
  opacity: 0.45;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--muted);
  flex: none;
}
.item.active .dot {
  background: var(--primary);
}
.label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.time {
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
</style>
