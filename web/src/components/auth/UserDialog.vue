<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import UserAvatar from './UserAvatar.vue'
import { maskAccount, useAuthStore } from '@/stores/auth'

const visible = defineModel<boolean>({ required: true })
const emit = defineEmits<{ logout: [] }>()
const auth = useAuthStore()

const editing = ref(false)
const nickDraft = ref('')
const savingNick = ref(false)
const uploading = ref(false)
const fileInput = ref<HTMLInputElement>()

const u = computed(() => auth.user)

// 打开时刷新一次（作品数等统计可能已变化）
watch(visible, (v) => {
  if (!v) return
  editing.value = false
  auth.refresh().catch(() => {})
})

function fmt(t?: number | null) {
  if (!t) return '—'
  const d = new Date(t * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function startEdit() {
  nickDraft.value = u.value?.nickname ?? ''
  editing.value = true
}

async function saveNick() {
  const v = nickDraft.value.trim()
  if (!v) return ElMessage.warning('昵称不能为空')
  if (v === u.value?.nickname) return (editing.value = false)
  savingNick.value = true
  try {
    await auth.updateNickname(v)
    editing.value = false
    ElMessage.success('昵称已更新')
  } catch (e: any) {
    ElMessage.error(e.message)
  } finally {
    savingNick.value = false
  }
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return ElMessage.warning('头像只支持 png / jpg / webp / gif')
  if (file.size > 2 * 1024 * 1024) return ElMessage.warning('头像不能超过 2MB')
  uploading.value = true
  try {
    await auth.uploadAvatar(file)
    ElMessage.success('头像已更新')
  } catch (err: any) {
    ElMessage.error(err.message)
  } finally {
    uploading.value = false
  }
}

async function copyId() {
  try {
    await navigator.clipboard.writeText(u.value?.id ?? '')
    ElMessage.success('已复制用户 ID')
  } catch {
    ElMessage.warning('复制失败')
  }
}

async function logout() {
  try {
    await ElMessageBox.confirm('退出后将回到游客模式，只能浏览不能编辑。未保存的修改会丢失。', '退出登录', {
      confirmButtonText: '退出登录',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  visible.value = false
  emit('logout')
}
</script>

<template>
  <el-dialog v-model="visible" width="min(460px, 92vw)" class="user-dialog guest-allow" append-to-body :show-close="true">
    <template v-if="u">
      <div class="cover"></div>
      <div class="head">
        <button class="avatar-btn" title="更换头像" :disabled="uploading" @click="fileInput?.click()">
          <UserAvatar :src="u.avatar" :name="u.nickname" :size="88" />
          <span class="cam"><el-icon v-if="uploading" class="is-loading"><Loading /></el-icon><el-icon v-else><Camera /></el-icon></span>
        </button>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change="onFile" />

        <div v-if="!editing" class="nick">
          <span class="nick-text">{{ u.nickname }}</span>
          <el-button text circle title="修改昵称" @click="startEdit"><el-icon><EditPen /></el-icon></el-button>
        </div>
        <div v-else class="nick-edit">
          <el-input v-model="nickDraft" maxlength="20" show-word-limit placeholder="输入新昵称" autofocus @keyup.enter="saveNick" @keyup.esc="editing = false" />
          <el-button type="primary" :loading="savingNick" @click="saveNick">保存</el-button>
          <el-button @click="editing = false">取消</el-button>
        </div>
        <div class="account">{{ maskAccount(u) }}</div>
      </div>

      <div class="stats">
        <div><b>{{ u.stats.works }}</b><span>作品</span></div>
        <div><b>{{ u.stats.assets }}</b><span>素材</span></div>
        <div><b>{{ u.stats.templates }}</b><span>我的模板</span></div>
      </div>

      <div class="info">
        <div class="row-i">
          <span class="k"><el-icon><Postcard /></el-icon>用户 ID</span>
          <span class="v mono">{{ u.id.slice(0, 12) }}…</span>
          <el-button text size="small" @click="copyId">复制</el-button>
        </div>
        <div v-if="u.phone" class="row-i">
          <span class="k"><el-icon><Iphone /></el-icon>手机号</span>
          <span class="v">{{ maskAccount({ phone: u.phone, email: null }) }}</span>
        </div>
        <div v-if="u.email" class="row-i">
          <span class="k"><el-icon><Message /></el-icon>邮箱</span>
          <span class="v">{{ maskAccount({ phone: null, email: u.email }) }}</span>
        </div>
        <div class="row-i">
          <span class="k"><el-icon><Document /></el-icon>作品构成</span>
          <span class="v">海报 {{ u.stats.worksByType.poster ?? 0 }} · PPT {{ u.stats.worksByType.ppt ?? 0 }} · 流程图 {{ u.stats.worksByType.flowchart ?? 0 }}</span>
        </div>
        <div class="row-i">
          <span class="k"><el-icon><Calendar /></el-icon>注册时间</span>
          <span class="v">{{ fmt(u.created_at) }}</span>
        </div>
        <div class="row-i">
          <span class="k"><el-icon><Clock /></el-icon>本次登录</span>
          <span class="v">{{ fmt(u.last_login_at) }}</span>
        </div>
      </div>

      <p class="tip">点击头像可更换图片（png / jpg / webp / gif，2MB 以内）</p>
      <el-button class="logout" @click="logout"><el-icon><SwitchButton /></el-icon>&nbsp;退出登录</el-button>
    </template>
  </el-dialog>
</template>

<style>
/* 弹窗被传送到 body，头部样式需非 scoped */
.user-dialog {
  overflow: hidden;
}
.user-dialog .el-dialog__header {
  padding: 0;
}
.user-dialog .el-dialog__headerbtn {
  z-index: 2;
}
.user-dialog .el-dialog__headerbtn .el-dialog__close {
  color: rgba(255, 255, 255, 0.85);
}
.user-dialog .el-dialog__headerbtn:hover .el-dialog__close {
  color: #fff;
}
</style>

<style scoped>
.cover {
  height: 92px;
  margin: calc(-1 * var(--el-dialog-padding-primary, 16px)) calc(-1 * var(--el-dialog-padding-primary, 16px)) 0;
  background: linear-gradient(120deg, #0b1533, #2f5bea 60%, #60a5fa);
}
.head {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: -48px;
}
.avatar-btn {
  position: relative;
  padding: 0;
  border: 4px solid var(--panel);
  border-radius: 50%;
  background: var(--panel);
  cursor: pointer;
  line-height: 0;
}
.cam {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 2px solid var(--panel);
  background: var(--primary);
  color: #fff;
  font-size: 14px;
}
.avatar-btn:hover .cam {
  transform: scale(1.1);
}
.nick {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 10px;
}
.nick-text {
  font-size: 20px;
  font-weight: 700;
  color: var(--text);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nick-edit {
  display: flex;
  gap: 8px;
  width: 100%;
  margin-top: 12px;
}
.nick-edit .el-button + .el-button {
  margin-left: 0;
}
.account {
  margin-top: 4px;
  font-size: 13px;
  color: var(--muted);
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin: 20px 0 16px;
  padding: 14px 0;
  border-radius: 12px;
  background: var(--hover);
  text-align: center;
}
.stats div + div {
  border-left: 1px solid var(--border);
}
.stats b {
  display: block;
  font-size: 22px;
  color: var(--text);
}
.stats span {
  font-size: 12px;
  color: var(--muted);
}
.info {
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.row-i {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 14px;
  font-size: 14px;
}
.row-i + .row-i {
  border-top: 1px solid var(--border);
}
.k {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 92px;
  flex-shrink: 0;
  color: var(--label);
}
.k .el-icon {
  color: var(--primary);
}
.v {
  flex: 1;
  min-width: 0;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mono {
  font-family: ui-monospace, Consolas, monospace;
}
.tip {
  margin: 12px 0 14px;
  font-size: 12px;
  color: var(--muted);
  text-align: center;
}
.logout {
  width: 100%;
  color: #ef4444;
}
</style>
