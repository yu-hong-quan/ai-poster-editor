<script setup lang="ts">
import { computed } from 'vue'

/** 用户头像：有图片显示图片，否则显示昵称首字 + 按昵称生成的固定配色 */
const props = withDefaults(defineProps<{ src?: string | null; name?: string; size?: number }>(), { size: 36, name: '' })

const COLORS = ['#4f7cff', '#22a06b', '#f97316', '#e11d48', '#0ea5e9', '#8b5cf6', '#14b8a6', '#d97706']
const bg = computed(() => {
  let h = 0
  for (const ch of props.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
})
const initial = computed(() => (props.name.trim()[0] ?? '').toUpperCase())
/** 系统默认昵称「绘境用户1234」显示为「用户 / 1234」两行，而不是首字「绘」 */
const defaultName = computed(() => /^绘境用户(\d+)$/.exec(props.name.trim()))
</script>

<template>
  <span class="avatar" :style="{ width: size + 'px', height: size + 'px', fontSize: size * 0.42 + 'px', background: src ? 'transparent' : bg }">
    <img v-if="src" :src="src" alt="头像" draggable="false" />
    <span v-else-if="defaultName" class="default-name" :style="{ fontSize: size * 0.24 + 'px' }">
      <span>用户</span><span>{{ defaultName[1] }}</span>
    </span>
    <template v-else-if="initial">{{ initial }}</template>
    <el-icon v-else :size="size * 0.5"><UserFilled /></el-icon>
  </span>
</template>

<style scoped>
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  color: #fff;
  font-weight: 700;
  user-select: none;
}
.default-name {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.15;
  letter-spacing: 0;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
