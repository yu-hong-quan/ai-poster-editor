<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import BrandLogo from '@/components/BrandLogo.vue'
import UserAvatar from '@/components/auth/UserAvatar.vue'
import { PosterEditor } from '@/core/editor'
import { loadFonts } from '@/core/fonts'
import { DOC_TYPES } from '@/core/docTypes'
import { shareApi, type SharedPoster } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'

/** 分享预览页（#/s/<token>）：只读查看作品，可复制为自己的作品 */
const auth = useAuthStore()
const store = useEditorStore()
const view = ref<HTMLElement>()
const data = ref<SharedPoster | null>(null)
const error = ref('')
const loading = ref(true)
const page = ref(0)
const copying = ref(false)
let ed: PosterEditor | null = null

const pages = computed(() => data.value?.data.pages ?? [])
const typeLabel = computed(() => (data.value ? DOC_TYPES[data.value.doc_type]?.label ?? '作品' : ''))

function show(i: number) {
  if (!ed || !pages.value[i]) return
  page.value = i
  ed.loadPage(pages.value[i].json)
  // 只读：画布内容不可选中，拖动即平移
  ed.frame.hitChildren = false
  ed.setHandMode(true)
}

async function load(token: string) {
  loading.value = true
  error.value = ''
  data.value = null
  try {
    data.value = await shareApi.view(token)
    document.title = `${data.value.title} - 绘境`
    await loadFonts(data.value.data.fonts ?? [])
    await nextTick()
    if (!ed && view.value) ed = new PosterEditor(view.value)
    show(0)
  } catch (e: any) {
    error.value = e.message || '分享链接已失效'
  } finally {
    loading.value = false
  }
}

function prev() {
  if (page.value > 0) show(page.value - 1)
}
function next() {
  if (page.value < pages.value.length - 1) show(page.value + 1)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev()
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') next()
}

async function copyToMine() {
  if (!auth.loggedIn) {
    auth.returnTo = location.hash
    ElMessage.info('登录后即可复制到你的作品中')
    auth.go('login')
    return
  }
  copying.value = true
  try {
    const rec = await shareApi.copy(auth.shareToken)
    await store.openPoster(rec.id)
    auth.go('home')
    ElMessage.success('已复制到「我的作品」，可以开始编辑了')
  } catch (e: any) {
    ElMessage.error('复制失败：' + e.message)
  } finally {
    copying.value = false
  }
}

function backHome() {
  auth.go('home')
}

onMounted(() => {
  load(auth.shareToken)
  window.addEventListener('keydown', onKey)
})
watch(
  () => auth.shareToken,
  (t) => t && load(t),
)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  ed?.destroy()
  ed = null
  document.title = '绘境'
})
</script>

<template>
  <div class="share-page">
    <header class="bar">
      <div class="brand" title="去绘境创作" @click="backHome">
        <BrandLogo :size="30" />
        <span>绘境</span>
      </div>
      <div v-if="data" class="meta">
        <div class="title">{{ data.title }}</div>
        <div class="sub">
          <UserAvatar :src="data.author_avatar" :name="data.author" :size="18" />
          <span>{{ data.author }} 分享的{{ typeLabel }}</span>
          <span class="dot">·</span>
          <span>浏览 {{ data.views + 1 }} 次</span>
        </div>
      </div>
      <div class="actions">
        <template v-if="pages.length > 1">
          <el-button circle :disabled="page === 0" title="上一页 ←" @click="prev"><el-icon><ArrowLeft /></el-icon></el-button>
          <span class="pager">{{ page + 1 }} / {{ pages.length }}</span>
          <el-button circle :disabled="page === pages.length - 1" title="下一页 →" @click="next"><el-icon><ArrowRight /></el-icon></el-button>
        </template>
        <el-button v-if="data" title="适应窗口" @click="ed?.zoomFit()"><el-icon><FullScreen /></el-icon></el-button>
        <el-button v-if="data" type="primary" :loading="copying" @click="copyToMine"><el-icon><CopyDocument /></el-icon>&nbsp;复制为我的作品</el-button>
      </div>
    </header>

    <main class="stage">
      <div ref="view" class="view"></div>
      <div v-if="loading" class="state"><el-icon class="is-loading" :size="28"><Loading /></el-icon><span>正在打开分享…</span></div>
      <div v-else-if="error" class="state">
        <el-icon :size="40"><Link /></el-icon>
        <b>{{ error }}</b>
        <span>可能是作者已关闭分享，或链接不完整</span>
        <el-button type="primary" @click="backHome">去绘境看看</el-button>
      </div>
    </main>
    <footer v-if="data" class="foot">只读预览 · 拖动画布可平移，滚轮缩放{{ pages.length > 1 ? ' · ← → 翻页' : '' }}</footer>
  </div>
</template>

<style scoped>
.share-page {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  background: var(--canvas-bg);
}
.bar {
  display: flex;
  align-items: center;
  gap: 18px;
  height: 64px;
  padding: 0 20px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 2px;
  color: var(--text);
  cursor: pointer;
}
.meta {
  flex: 1;
  min-width: 0;
}
.title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted);
}
.dot {
  margin: 0 2px;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.actions .el-button + .el-button {
  margin-left: 0;
}
.pager {
  min-width: 56px;
  text-align: center;
  font-size: 13px;
  color: var(--label);
}
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
}
.view {
  position: absolute;
  inset: 0;
}
.state {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: var(--canvas-bg);
  color: var(--muted);
}
.state b {
  font-size: 18px;
  color: var(--text);
}
.foot {
  padding: 8px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  background: var(--panel);
  border-top: 1px solid var(--border);
}
@media (max-width: 700px) {
  .bar {
    height: auto;
    flex-wrap: wrap;
    padding: 10px 12px;
    gap: 10px;
  }
  .brand span {
    display: none;
  }
  .actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
