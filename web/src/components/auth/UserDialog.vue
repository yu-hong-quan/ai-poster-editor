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

function fmtDate(t?: number | null) {
  return fmt(t).slice(0, 10)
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
      <!-- 头部：浅色渐变卡片，头像在左，昵称 / 账号 / 注册时间在右 -->
      <div class="hero">
        <div class="hero-bg" aria-hidden="true"><i class="b1"></i><i class="b2"></i></div>
        <button class="avatar-btn" title="更换头像" :disabled="uploading" @click="fileInput?.click()">
          <UserAvatar :src="u.avatar" :name="u.nickname" :size="76" />
          <span class="cam"><el-icon v-if="uploading" class="is-loading"><Loading /></el-icon><el-icon v-else><Camera /></el-icon></span>
        </button>
        <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change="onFile" />

        <div class="who">
          <div v-if="!editing" class="nick">
            <span class="nick-text" :title="u.nickname">{{ u.nickname }}</span>
            <el-button text circle size="small" title="修改昵称" @click="startEdit"><el-icon><EditPen /></el-icon></el-button>
          </div>
          <div v-else class="nick-edit">
            <el-input v-model="nickDraft" maxlength="20" show-word-limit placeholder="输入新昵称" autofocus @keyup.enter="saveNick" @keyup.esc="editing = false" />
            <el-button type="primary" :loading="savingNick" @click="saveNick">保存</el-button>
            <el-button @click="editing = false">取消</el-button>
          </div>
          <div class="account"><el-icon><component :is="u.phone ? 'Iphone' : 'Message'" /></el-icon>{{ maskAccount(u) }}</div>
          <div class="since">{{ fmtDate(u.created_at) }} 加入绘境</div>
        </div>
      </div>

      <div class="stats">
        <div class="stat"><span class="ico c1"><el-icon><Picture /></el-icon></span><b>{{ u.stats.works }}</b><span class="lbl">作品</span></div>
        <div class="stat"><span class="ico c2"><el-icon><FolderOpened /></el-icon></span><b>{{ u.stats.assets }}</b><span class="lbl">素材</span></div>
        <div class="stat"><span class="ico c3"><el-icon><Collection /></el-icon></span><b>{{ u.stats.templates }}</b><span class="lbl">我的模板</span></div>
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
.user-dialog .el-dialog__header {
  padding: 0;
  height: 0;
}
.user-dialog .el-dialog__headerbtn {
  z-index: 3;
}
</style>

<style scoped>
.hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 22px 20px;
  margin-top: 22px;
  border-radius: 16px;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(79, 124, 255, 0.12), rgba(96, 165, 250, 0.06) 55%, rgba(34, 211, 238, 0.08));
  border: 1px solid rgba(79, 124, 255, 0.16);
}
/* 装饰：两团柔和的光晕 + 点阵 */
.hero-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(rgba(79, 124, 255, 0.18) 1px, transparent 1px);
  background-size: 14px 14px;
  mask-image: linear-gradient(90deg, transparent 35%, #000 100%);
}
.hero-bg i {
  position: absolute;
  border-radius: 50%;
  filter: blur(26px);
}
.hero-bg .b1 {
  width: 140px;
  height: 140px;
  right: -30px;
  top: -50px;
  background: rgba(79, 124, 255, 0.35);
}
.hero-bg .b2 {
  width: 110px;
  height: 110px;
  right: 90px;
  bottom: -60px;
  background: rgba(34, 211, 238, 0.28);
}
.avatar-btn {
  position: relative;
  flex-shrink: 0;
  padding: 0;
  border: 3px solid var(--panel);
  border-radius: 50%;
  background: var(--panel);
  cursor: pointer;
  line-height: 0;
  box-shadow: 0 8px 22px rgba(79, 124, 255, 0.22);
  transition: transform 0.2s;
}
.avatar-btn:hover {
  transform: translateY(-2px);
}
.cam {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 2px solid var(--panel);
  background: var(--primary);
  color: #fff;
  font-size: 13px;
}
.who {
  position: relative;
  flex: 1;
  min-width: 0;
}
.nick {
  display: flex;
  align-items: center;
  gap: 2px;
}
.nick-text {
  font-size: 20px;
  font-weight: 700;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 6px;
  font-size: 13px;
  color: var(--label);
}
.account .el-icon {
  color: var(--primary);
}
.since {
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted);
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin: 14px 0 16px;
}
.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 12px 0 10px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--panel);
}
.stat b {
  font-size: 22px;
  line-height: 1.2;
  color: var(--text);
}
.stat .lbl {
  font-size: 12px;
  color: var(--muted);
}
.ico {
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  margin-bottom: 4px;
  font-size: 16px;
}
.ico.c1 {
  color: #4f7cff;
  background: rgba(79, 124, 255, 0.12);
}
.ico.c2 {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.14);
}
.ico.c3 {
  color: #10b981;
  background: rgba(16, 185, 129, 0.14);
}
.nick-edit {
  display: flex;
  gap: 6px;
  width: 100%;
}
.nick-edit .el-button + .el-button {
  margin-left: 0;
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
