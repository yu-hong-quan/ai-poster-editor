<script setup lang="ts">
/** 绘境 logo：蓝色渐变底 + 画框 + 笔触与墨点（与 public/icon.svg 一致） */
withDefaults(defineProps<{ size?: number }>(), { size: 30 })
// 同页多个实例时渐变 id 不能冲突
const uid = Math.random().toString(36).slice(2, 8)
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 512 512" role="img" aria-label="绘境">
    <defs>
      <linearGradient :id="'hj-bg-' + uid" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#60a5fa" />
        <stop offset="0.5" stop-color="#4f7cff" />
        <stop offset="1" stop-color="#2f5bea" />
      </linearGradient>
      <linearGradient :id="'hj-st-' + uid" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="#ffffff" stop-opacity="0.75" />
        <stop offset="1" stop-color="#ffffff" />
      </linearGradient>
    </defs>
    <rect width="512" height="512" rx="116" :fill="`url(#hj-bg-${uid})`" />
    <rect x="112" y="112" width="288" height="288" rx="60" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="26" />
    <path d="M152 356 C 200 350 236 322 262 282 C 290 238 316 196 352 172" fill="none" :stroke="`url(#hj-st-${uid})`" stroke-width="42" stroke-linecap="round" />
    <circle cx="366" cy="160" r="34" fill="#ffffff" />
  </svg>
</template>
