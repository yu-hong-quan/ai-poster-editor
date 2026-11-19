<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import type { MenuItem, Section } from '../types'
import { menuIcon } from '../config/navigation'
const props = withDefaults(defineProps<{ items: MenuItem[]; section: Section; parentId?: string | null; collapsed?: boolean }>(), { parentId: null, collapsed: false })
const closed = ref<string[]>([])
const items = computed(() => props.items.filter(item => item.parent_id === props.parentId))
function toggle(id: string) { closed.value = closed.value.includes(id) ? closed.value.filter(item => item !== id) : [...closed.value, id] }
</script>
<template>
  <ul class="admin-nav-tree">
    <li v-for="item in items" :key="item.id">
      <a v-if="item.route" :href="`#/${item.route}`" class="nav-link" :class="{ active: section === item.route }" :aria-current="section === item.route ? 'page' : undefined" :title="item.name"><el-icon :size="19"><component :is="menuIcon(item.icon)" /></el-icon><span>{{ item.name }}</span></a>
      <template v-else><button v-if="!collapsed" class="nav-link nav-group" :aria-label="item.name" :aria-expanded="!closed.includes(item.id)" @click="toggle(item.id)"><el-icon :size="19"><component :is="menuIcon(item.icon)" /></el-icon><span>{{ item.name }}</span><el-icon class="group-arrow" :class="{ closed: closed.includes(item.id) }"><ArrowDown /></el-icon></button><AdminNavigation v-if="collapsed || !closed.includes(item.id)" :items="props.items" :section="section" :parent-id="item.id" :collapsed="collapsed" /></template>
    </li>
  </ul>
</template>
