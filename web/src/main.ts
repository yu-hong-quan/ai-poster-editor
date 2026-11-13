import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import * as Icons from '@element-plus/icons-vue'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import './style.css'
import App from './App.vue'
import { applyTheme, getThemeMode } from './core/theme'

// 挂载前应用主题，避免闪白
applyTheme(getThemeMode())

const app = createApp(App)
for (const [name, comp] of Object.entries(Icons)) app.component(name, comp)
app.use(createPinia()).use(ElementPlus, { locale: zhCn, size: matchMedia('(pointer: coarse)').matches ? 'large' : 'default' }).mount('#app')
