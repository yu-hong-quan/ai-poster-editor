<script setup lang="ts">
import type { PresentSlide } from '@/core/pptAnim'

/**
 * 放映中的一页：底图 + 已出现的动画元素。
 * step 为已出现的动画数量；instant 为 true 时直接显示（返回上一页时不重复播放动画）。
 */
defineProps<{ slide: PresentSlide; step: number; instant?: boolean }>()
</script>

<template>
  <div class="slide-stage" :style="{ '--r': slide.width / slide.height }">
    <img :src="slide.src" class="base" draggable="false" alt="" />
    <template v-for="(a, i) in slide.anims" :key="i">
      <img
        v-if="i < step"
        :src="a.src"
        class="anim"
        :class="instant ? '' : 'fx-' + a.effect"
        :style="{ left: a.x + '%', top: a.y + '%', width: a.w + '%', height: a.h + '%' }"
        draggable="false"
        alt=""
      />
    </template>
  </div>
</template>

<style scoped>
.slide-stage {
  position: relative;
  width: min(100%, calc(var(--avail-h, 100vh) * var(--r)));
  aspect-ratio: var(--r);
  overflow: hidden;
  user-select: none;
}
.base {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.anim {
  position: absolute;
  pointer-events: none;
}
.fx-fade {
  animation: fx-fade 0.6s ease both;
}
.fx-flyUp {
  animation: fx-flyUp 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.fx-flyLeft {
  animation: fx-flyLeft 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.fx-flyRight {
  animation: fx-flyRight 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.fx-zoom {
  animation: fx-zoom 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
}
.fx-wipe {
  animation: fx-wipe 0.7s ease both;
}
@keyframes fx-fade {
  from {
    opacity: 0;
  }
}
@keyframes fx-flyUp {
  from {
    opacity: 0;
    transform: translateY(40%);
  }
}
@keyframes fx-flyLeft {
  from {
    opacity: 0;
    transform: translateX(-40%);
  }
}
@keyframes fx-flyRight {
  from {
    opacity: 0;
    transform: translateX(40%);
  }
}
@keyframes fx-zoom {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}
@keyframes fx-wipe {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
</style>
