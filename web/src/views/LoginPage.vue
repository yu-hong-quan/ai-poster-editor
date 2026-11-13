<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import BrandLogo from '@/components/BrandLogo.vue'
import SliderCaptcha from '@/components/auth/SliderCaptcha.vue'
import LoginShowcase from '@/components/auth/LoginShowcase.vue'
import { useAuthStore } from '@/stores/auth'
import { ApiError, type AccountType } from '@/api'
import { APP_NAME, APP_NAME_EN } from '@/config/about'
import { statsApi, type SiteStats } from '@/api'
import { formatCount } from '@/core/visitor'

const auth = useAuthStore()
const mode = computed<'login' | 'register'>(() => (auth.route === 'register' ? 'register' : 'login'))
const method = ref<AccountType>('phone')
const formRef = ref<FormInstance>()
const form = reactive({ phone: '', email: '', password: '', confirm: '' })
const submitting = ref(false)
const showCaptcha = ref(false)
const year = new Date().getFullYear()
const stats = ref<SiteStats | null>(null)
statsApi.get().then((s) => (stats.value = s)).catch(() => {})

const PHONE_RE = /^1[3-9]\d{9}$/
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

const rules = computed<FormRules>(() => ({
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: PHONE_RE, message: '请输入正确的 11 位手机号', trigger: 'blur' },
  ],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { pattern: EMAIL_RE, message: '请输入正确的邮箱地址', trigger: 'blur' },
  ],
  password:
    mode.value === 'login'
      ? [{ required: true, message: '请输入密码', trigger: 'blur' }]
      : [
          { required: true, message: '请设置密码', trigger: 'blur' },
          {
            validator: (_: unknown, v: string, cb: (e?: Error) => void) =>
              !v || (v.length >= 8 && v.length <= 32 && /[A-Za-z]/.test(v) && /\d/.test(v)) ? cb() : cb(new Error('8～32 位，需同时包含字母和数字')),
            trigger: 'blur',
          },
        ],
  confirm: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    { validator: (_: unknown, v: string, cb: (e?: Error) => void) => (v === form.password ? cb() : cb(new Error('两次输入的密码不一致'))), trigger: 'blur' },
  ],
}))

/** 密码强度：0~4 */
const strength = computed(() => {
  const p = form.password
  if (!p) return 0
  let s = 0
  if (p.length >= 8) s++
  if (p.length >= 12) s++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++
  return Math.max(1, s)
})
const strengthLabel = computed(() => ['', '弱', '中', '强', '很强'][strength.value])

watch([mode, method], () => {
  form.password = ''
  form.confirm = ''
  formRef.value?.clearValidate()
})

function switchMode(m: 'login' | 'register') {
  auth.go(m)
}

async function submit() {
  if (submitting.value) return
  const fields = [method.value, 'password', ...(mode.value === 'register' ? ['confirm'] : [])]
  try {
    await formRef.value?.validateField(fields)
  } catch {
    return
  }
  showCaptcha.value = true
}

async function onVerified(ticket: string) {
  submitting.value = true
  const account = method.value === 'phone' ? form.phone.trim() : form.email.trim()
  try {
    if (mode.value === 'login') await auth.login(method.value, account, form.password, ticket)
    else await auth.register(method.value, account, form.password, ticket)
    ElMessage.success(mode.value === 'login' ? `欢迎回来，${auth.user?.nickname}` : `注册成功，欢迎你，${auth.user?.nickname}`)
    form.password = form.confirm = ''
    auth.afterAuth()
  } catch (e: any) {
    if (e instanceof ApiError && e.status === 409) {
      ElMessage.warning(e.message)
      switchMode('login')
    } else {
      ElMessage.error(e.message || '操作失败，请稍后重试')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <!-- 左侧品牌区 -->
    <aside class="brand-side">
      <div class="blob b1"></div>
      <div class="blob b2"></div>
      <div class="blob b3"></div>
      <div class="grid-bg"></div>

      <header class="brand">
        <BrandLogo :size="40" />
        <span class="name">{{ APP_NAME }}</span>
        <span class="en">{{ APP_NAME_EN }}</span>
      </header>

      <div class="headline">
        <h1>一句话，<br />让灵感直接成稿</h1>
        <p>AI 设计工作台 · 海报、PPT、流程图一站完成</p>
      </div>

      <!-- 动态插画：AI 输入需求 → 生成海报 / PPT / 流程图 -->
      <LoginShowcase />

      <ul class="features">
        <li><el-icon><CircleCheck /></el-icon>AI 一键生成</li>
        <li><el-icon><CircleCheck /></el-icon>专业级编辑</li>
        <li><el-icon><CircleCheck /></el-icon>多格式导出</li>
      </ul>
      <footer class="copy">
        © {{ year }} {{ APP_NAME }} {{ APP_NAME_EN }}
        <template v-if="stats">
          <span class="dot">·</span>累计访问 {{ formatCount(stats.totalPv) }} 次<span class="dot">·</span>{{ formatCount(stats.users) }} 位创作者
        </template>
      </footer>
    </aside>

    <!-- 右侧表单区 -->
    <main class="form-side">
      <div class="form-card">
        <div class="mobile-brand">
          <BrandLogo :size="44" />
          <span>{{ APP_NAME }}</span>
        </div>

        <h2>{{ mode === 'login' ? '欢迎回来' : '创建你的账号' }}</h2>
        <p class="sub">{{ mode === 'login' ? '登录后即可使用全部设计功能' : '注册后作品自动保存在你的账号下' }}</p>

        <div class="mode-tabs" :class="mode">
          <button type="button" :class="{ on: mode === 'login' }" @click="switchMode('login')">登录</button>
          <button type="button" :class="{ on: mode === 'register' }" @click="switchMode('register')">注册</button>
          <span class="ink"></span>
        </div>

        <div class="method">
          <button type="button" :class="{ on: method === 'phone' }" @click="method = 'phone'"><el-icon><Iphone /></el-icon>手机号</button>
          <button type="button" :class="{ on: method === 'email' }" @click="method = 'email'"><el-icon><Message /></el-icon>邮箱</button>
        </div>

        <el-form ref="formRef" :model="form" :rules="rules" size="large" class="form" @submit.prevent="submit">
          <el-form-item v-if="method === 'phone'" prop="phone">
            <el-input v-model="form.phone" placeholder="请输入手机号" maxlength="11" inputmode="numeric" autocomplete="tel" clearable>
              <template #prefix><span class="area">+86</span></template>
            </el-input>
          </el-form-item>
          <el-form-item v-else prop="email">
            <el-input v-model="form.email" placeholder="请输入邮箱" autocomplete="email" clearable>
              <template #prefix><el-icon><Message /></el-icon></template>
            </el-input>
          </el-form-item>

          <el-form-item prop="password">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              :placeholder="mode === 'login' ? '请输入密码' : '设置密码（8～32 位，含字母和数字）'"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
              maxlength="32"
              @keyup.enter="mode === 'login' && submit()"
            >
              <template #prefix><el-icon><Lock /></el-icon></template>
            </el-input>
          </el-form-item>

          <template v-if="mode === 'register'">
            <div v-if="form.password" class="strength" :class="'s' + strength">
              <i></i><i></i><i></i><i></i>
              <span>密码强度：{{ strengthLabel }}</span>
            </div>
            <el-form-item prop="confirm">
              <el-input v-model="form.confirm" type="password" show-password placeholder="再次输入密码" autocomplete="new-password" maxlength="32" @keyup.enter="submit">
                <template #prefix><el-icon><Lock /></el-icon></template>
              </el-input>
            </el-form-item>
          </template>

          <el-button type="primary" class="submit" :loading="submitting" native-type="submit" @click.prevent="submit">
            {{ mode === 'login' ? '登 录' : '注册并登录' }}
          </el-button>
          <p class="safe"><el-icon><Lock /></el-icon>提交前需完成图形滑动验证，保护你的账号安全</p>
        </el-form>

        <div class="or"><span>或</span></div>
        <el-button class="guest" size="large" @click="auth.browseAsGuest()"><el-icon><View /></el-icon>&nbsp;先逛逛（游客仅可浏览）</el-button>

        <p class="switch">
          <template v-if="mode === 'login'">还没有账号？<a @click="switchMode('register')">立即注册</a></template>
          <template v-else>已有账号？<a @click="switchMode('login')">直接登录</a></template>
        </p>
      </div>
    </main>

    <SliderCaptcha v-model="showCaptcha" @success="onVerified" />
  </div>
</template>

<style scoped>
.login-page {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(420px, 1fr);
  background: var(--bg);
  overflow: auto;
}

/* ---------------- 品牌区 ---------------- */
.brand-side {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 44px 56px 32px;
  color: #fff;
  background: linear-gradient(150deg, #0b1533 0%, #13265f 45%, #2f5bea 100%);
  min-height: 100vh;
  min-height: 100dvh;
}
.blob {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.55;
  animation: drift 16s ease-in-out infinite alternate;
}
.b1 {
  width: 420px;
  height: 420px;
  background: #4f7cff;
  top: -120px;
  right: -80px;
}
.b2 {
  width: 360px;
  height: 360px;
  background: #22d3ee;
  bottom: -140px;
  left: -100px;
  opacity: 0.35;
  animation-delay: -6s;
}
.b3 {
  width: 260px;
  height: 260px;
  background: #a5b4fc;
  top: 45%;
  right: 20%;
  opacity: 0.22;
  animation-delay: -10s;
}
@keyframes drift {
  to {
    transform: translate(40px, 30px) scale(1.12);
  }
}
.grid-bg {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px);
  background-size: 36px 36px;
  mask-image: radial-gradient(ellipse at 50% 40%, #000 30%, transparent 75%);
}
.brand,
.headline,
.features,
.copy {
  position: relative;
}
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}
.brand .name {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: 4px;
}
.brand .en {
  font-size: 14px;
  opacity: 0.6;
  letter-spacing: 1px;
}
.headline {
  margin-top: clamp(32px, 7vh, 80px);
}
.headline h1 {
  margin: 0;
  font-size: clamp(32px, 3.4vw, 48px);
  line-height: 1.25;
  font-weight: 800;
  letter-spacing: 2px;
  background: linear-gradient(90deg, #fff, #c7d6ff);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.headline p {
  margin: 16px 0 0;
  font-size: 16px;
  opacity: 0.72;
  letter-spacing: 1px;
}

.features {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 14px;
  opacity: 0.9;
}
.features li {
  display: flex;
  align-items: center;
  gap: 6px;
}
.features .el-icon {
  color: #7dd3fc;
}
.copy .dot {
  margin: 0 8px;
}
.copy {
  margin-top: 22px;
  font-size: 12px;
  opacity: 0.5;
}

/* ---------------- 表单区 ---------------- */
.form-side {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
}
.form-card {
  width: 100%;
  max-width: 400px;
}
.mobile-brand {
  display: none;
}
h2 {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  color: var(--text);
  letter-spacing: 1px;
}
.sub {
  margin: 8px 0 28px;
  color: var(--muted);
  font-size: 14px;
}
.mode-tabs {
  position: relative;
  display: flex;
  border-bottom: 1px solid var(--border);
  margin-bottom: 20px;
}
.mode-tabs button {
  flex: 1;
  padding: 12px 0;
  border: 0;
  background: none;
  font-size: 16px;
  color: var(--muted);
  cursor: pointer;
  transition: color 0.2s;
}
.mode-tabs button.on {
  color: var(--primary);
  font-weight: 700;
}
.mode-tabs .ink {
  position: absolute;
  bottom: -1px;
  left: 0;
  width: 50%;
  height: 3px;
  border-radius: 2px;
  background: var(--primary);
  transition: transform 0.25s ease;
}
.mode-tabs.register .ink {
  transform: translateX(100%);
}
.method {
  display: flex;
  padding: 4px;
  gap: 4px;
  border-radius: 10px;
  background: var(--hover);
  margin-bottom: 20px;
}
.method button {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 0;
  border: 0;
  border-radius: 8px;
  background: none;
  font-size: 14px;
  color: var(--label);
  cursor: pointer;
  transition: all 0.2s;
}
.method button.on {
  background: var(--panel);
  color: var(--primary);
  font-weight: 600;
  box-shadow: 0 1px 4px var(--shadow);
}
.form :deep(.el-form-item) {
  margin-bottom: 22px;
}
.form :deep(.el-input__wrapper) {
  border-radius: 10px;
  padding: 2px 14px;
}
.area {
  color: var(--text);
  font-weight: 600;
  padding-right: 10px;
  margin-right: 2px;
  border-right: 1px solid var(--border);
}
.strength {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: -10px 0 16px;
  font-size: 12px;
  color: var(--muted);
}
.strength i {
  width: 40px;
  height: 4px;
  border-radius: 2px;
  background: var(--border);
}
.strength span {
  margin-left: 6px;
}
.strength.s1 i:nth-child(-n + 1) {
  background: #ef4444;
}
.strength.s2 i:nth-child(-n + 2) {
  background: #f59e0b;
}
.strength.s3 i:nth-child(-n + 3) {
  background: #22c55e;
}
.strength.s4 i:nth-child(-n + 4) {
  background: #16a34a;
}
.submit {
  width: 100%;
  height: 48px;
  border: 0;
  border-radius: 12px;
  font-size: 16px;
  letter-spacing: 2px;
  background: linear-gradient(90deg, #60a5fa, #4f7cff 50%, #2f5bea);
  box-shadow: 0 10px 24px rgba(79, 124, 255, 0.35);
  transition: transform 0.15s, box-shadow 0.15s;
}
.submit:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 30px rgba(79, 124, 255, 0.45);
}
.safe {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--muted);
}
.or {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 24px 0 16px;
  color: var(--muted);
  font-size: 13px;
}
.or::before,
.or::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--border);
}
.guest {
  width: 100%;
  border-radius: 12px;
}
.switch {
  margin: 22px 0 0;
  text-align: center;
  font-size: 14px;
  color: var(--muted);
}
.switch a {
  color: var(--primary);
  cursor: pointer;
  font-weight: 600;
}
.switch a:hover {
  text-decoration: underline;
}

/* ---------------- 响应式 ---------------- */
@media (max-width: 1100px) {
  .brand-side {
    padding: 36px 36px 28px;
  }
}
@media (max-width: 860px) {
  .login-page {
    grid-template-columns: 1fr;
  }
  .brand-side {
    display: none;
  }
  .form-side {
    align-items: flex-start;
    padding-top: max(40px, 8vh);
  }
  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 28px;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: 4px;
    color: var(--text);
  }
}
</style>
