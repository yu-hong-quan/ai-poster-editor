import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // 构建资源归入 /admin/，避免后台 JS、字体与平台根目录资源发生路径冲突。
    base: mode === 'development' ? '/' : '/admin/',
    plugins: [vue()],
    // 预览直接复用平台渲染内核，避免另一套渲染器造成效果不一致。
    resolve: {
      alias: { '@platform': fileURLToPath(new URL('../web/src', import.meta.url)), '@': fileURLToPath(new URL('../web/src', import.meta.url)) },
      dedupe: ['vue'],
    },
    server: {
      // 与平台端 5173 隔离，固定端口方便后续联调与部署。
      port: 5174,
      strictPort: true,
      fs: { allow: ['.', '../web'] },
      proxy: {
        '/api': { target: env.API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
        '/uploads': { target: env.API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
      },
    },
  }
})
