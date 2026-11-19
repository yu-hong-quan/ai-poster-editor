<script setup lang="ts">
import { Check, Moon, Sunny, Monitor } from '@element-plus/icons-vue'
import { darkMode, themeMode, type ThemeMode } from '../theme'

/** 图标反映当前实际配色，系统模式仍可在菜单中明确选择。 */
function changeTheme(value: ThemeMode) {
  if (value === 'light' || value === 'dark' || value === 'system') themeMode.value = value
}
</script>
<template>
  <el-dropdown trigger="click" @command="changeTheme">
    <el-button text circle class="theme-trigger" aria-label="切换主题" :title="themeMode === 'system' ? '跟随系统' : darkMode ? '深色主题' : '浅色主题'"><el-icon :size="19"><Moon v-if="darkMode" /><Sunny v-else /></el-icon></el-button>
    <template #dropdown><el-dropdown-menu>
      <el-dropdown-item command="light" :aria-current="themeMode === 'light' ? 'true' : undefined"><el-icon><Sunny /></el-icon>浅色<el-icon v-if="themeMode === 'light'" class="theme-selected"><Check /></el-icon></el-dropdown-item>
      <el-dropdown-item command="dark" :aria-current="themeMode === 'dark' ? 'true' : undefined"><el-icon><Moon /></el-icon>深色<el-icon v-if="themeMode === 'dark'" class="theme-selected"><Check /></el-icon></el-dropdown-item>
      <el-dropdown-item command="system" :aria-current="themeMode === 'system' ? 'true' : undefined"><el-icon><Monitor /></el-icon>跟随系统<el-icon v-if="themeMode === 'system'" class="theme-selected"><Check /></el-icon></el-dropdown-item>
    </el-dropdown-menu></template>
  </el-dropdown>
</template>
<style scoped>
.theme-trigger.el-button { width: 32px; height: 32px; color: var(--text-secondary); }
.theme-selected { margin-left: auto; color: var(--brand); }
</style>
