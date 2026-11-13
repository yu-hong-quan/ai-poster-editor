<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { shareApi, shareUrl, type ShareInfo } from '@/api'
import { useEditorStore } from '@/stores/editor'

/** 分享作品：开启后任何人都能通过链接只读查看，并可复制为自己的作品 */
const visible = defineModel<boolean>({ required: true })
const store = useEditorStore()
const share = ref<ShareInfo | null>(null)
const loading = ref(false)
const busy = ref(false)

watch(visible, async (v) => {
  if (!v) return
  share.value = null
  if (!store.posterId) return
  loading.value = true
  try {
    share.value = (await shareApi.get(store.posterId)).share
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    loading.value = false
  }
})

async function saveFirst() {
  await store.save()
  if (store.posterId) visible.value = true
}

async function enable() {
  if (!store.posterId) return
  busy.value = true
  try {
    // 分享的是已保存的版本：有未保存的修改时先保存
    if (store.dirty) await store.save()
    share.value = (await shareApi.create(store.posterId)).share
    copy()
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    busy.value = false
  }
}

async function disable() {
  if (!store.posterId) return
  busy.value = true
  try {
    await shareApi.remove(store.posterId)
    share.value = null
    ElMessage.success('已停止分享，原链接失效')
  } finally {
    busy.value = false
  }
}

async function copy() {
  if (!share.value) return
  try {
    await navigator.clipboard.writeText(shareUrl(share.value.token))
    ElMessage.success('链接已复制')
  } catch {
    ElMessage.info('请手动复制链接')
  }
}

function preview() {
  if (share.value) window.open(shareUrl(share.value.token), '_blank')
}
</script>

<template>
  <el-dialog v-model="visible" title="分享作品" width="min(500px, 92vw)" append-to-body>
    <div v-if="!store.posterId" class="empty">
      <el-icon :size="36"><Share /></el-icon>
      <p>作品还没有保存，保存后才能生成分享链接。</p>
      <el-button type="primary" :loading="store.saving" @click="saveFirst">保存并继续</el-button>
    </div>
    <div v-else-if="loading" class="empty"><el-icon class="is-loading" :size="24"><Loading /></el-icon></div>
    <template v-else-if="share">
      <p class="tip">任何拿到链接的人都可以<b>只读查看</b>这个作品，并可复制一份到自己的账号中编辑；不会修改你的原作品。</p>
      <div class="link-row">
        <el-input :model-value="shareUrl(share.token)" readonly />
        <el-button type="primary" @click="copy"><el-icon><CopyDocument /></el-icon>&nbsp;复制</el-button>
      </div>
      <div class="stat">
        <span>已被浏览 {{ share.views }} 次</span>
        <span>分享内容为最近一次保存的版本</span>
      </div>
      <div class="foot">
        <el-button @click="preview"><el-icon><View /></el-icon>&nbsp;预览</el-button>
        <el-button type="danger" plain :loading="busy" @click="disable">停止分享</el-button>
      </div>
    </template>
    <div v-else class="empty">
      <el-icon :size="36"><Share /></el-icon>
      <p>开启后生成一个分享链接，别人可以在线查看这个作品。</p>
      <el-button type="primary" :loading="busy" @click="enable">开启分享并复制链接</el-button>
    </div>
  </el-dialog>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px 0 8px;
  color: var(--muted);
  text-align: center;
}
.empty p {
  margin: 0 0 6px;
  color: var(--label);
}
.tip {
  margin: 0 0 14px;
  line-height: 1.7;
  color: var(--label);
}
.link-row {
  display: flex;
  gap: 8px;
}
.stat {
  display: flex;
  justify-content: space-between;
  margin-top: 10px;
  font-size: 12px;
  color: var(--muted);
}
.foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
.foot .el-button + .el-button {
  margin-left: 0;
}
</style>
