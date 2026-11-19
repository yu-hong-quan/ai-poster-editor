<script setup lang="ts">
import { ref } from 'vue'
import { ArrowRight, CircleCheck, Lock, User, View } from '@element-plus/icons-vue'
import { adminApi } from '../api/admin'
import { session } from '../stores/session'
import LoginBrandScene from '../components/LoginBrandScene.vue'
const account = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const year = new Date().getFullYear()
// 开发环境使用根路径，生产后台部署在 /admin/，图标随构建基址解析。
const brandIcon = `${import.meta.env.BASE_URL}icon.svg`
/** 不保存密码或令牌到浏览器持久存储，提交后清除密码输入。 */
async function login() {
  if (loading.value) return
  if (!account.value.trim() || !password.value) { error.value = '请输入管理员账号和密码'; return }
  loading.value = true
  error.value = ''
  try {
    const result = await adminApi.login(account.value.trim(), password.value)
    session.token = result.token
    session.admin = result.admin
    session.demo = false
  } catch (e) { error.value = e instanceof Error ? e.message : '登录失败' }
  finally { loading.value = false; password.value = '' }
}
</script>
<template>
  <div class="admin-login">
    <aside class="login-brand-side" aria-label="绘境管理后台介绍">
      <div class="login-grid" aria-hidden="true"></div>
      <header class="login-brand"><img :src="brandIcon" alt="" width="42" height="42" /><span>绘境</span><span class="login-brand-en">Huijing</span><span class="login-brand-label">管理后台</span></header>
      <div class="login-brand-content">
        <div class="login-headline"><div class="login-brand-title">让每一份创作，<br />都被妥善管理。</div><p>连接创作者与作品，让设计管理井然有序。</p></div>
        <LoginBrandScene />
        <ul class="login-features"><li><el-icon><CircleCheck /></el-icon>用户作品管理</li><li><el-icon><CircleCheck /></el-icon>真实效果预览</li><li><el-icon><CircleCheck /></el-icon>原始设计保护</li></ul>
      </div>
      <div class="login-brand-footer">© {{ year }} 绘境 Huijing<span>为灵感而生，为创作护航。</span></div>
    </aside>

    <main class="login-form-side">
      <div class="login-form-card">
        <div class="login-mobile-brand"><img :src="brandIcon" alt="" width="36" height="36" /><strong>绘境</strong><span>管理后台</span></div>
        <div class="login-entry-label"><span></span>绘境运营工作台</div>
        <h1>欢迎回来</h1><p class="login-subtitle">登录管理后台，照看每一个好设计。</p>
        <div class="login-account-heading"><el-icon><User /></el-icon><span>管理员登录</span></div>
        <el-alert v-if="error" class="login-error" :title="error" type="error" :closable="false" show-icon />
        <form class="login-form" @submit.prevent="login">
          <div class="login-field"><label for="admin-account">管理员账号</label><el-input id="admin-account" v-model="account" placeholder="请输入管理员账号" autocomplete="username" maxlength="100" :disabled="loading" size="large" clearable><template #prefix><el-icon><User /></el-icon></template></el-input></div>
          <div class="login-field"><label for="admin-password">登录密码</label><el-input id="admin-password" v-model="password" placeholder="请输入登录密码" type="password" show-password autocomplete="current-password" maxlength="64" :disabled="loading" size="large"><template #prefix><el-icon><Lock /></el-icon></template></el-input></div>
          <p class="login-account-help">管理员账号由系统负责人分配</p>
          <el-button class="login-submit" type="primary" native-type="submit" :loading="loading">{{ loading ? '正在登录' : '登录管理后台' }}<el-icon v-if="!loading"><ArrowRight /></el-icon></el-button>
          <p class="login-session-note"><el-icon><Lock /></el-icon>独立管理身份，守护用户创作</p>
        </form>
        <div class="login-divider"><span>先了解工作台</span></div>
        <el-button class="login-demo" :disabled="loading" @click="session.demo = true"><el-icon><View /></el-icon>查看后台演示</el-button>
        <p class="login-demo-note">演示环境使用示例数据，可直接体验</p>
      </div>
      <div class="login-form-footer">海报 / 演示文稿 / 流程图<span>统一管理，从容有序</span></div>
    </main>
  </div>
</template>

<style scoped>
/* 沿用平台登录页的深蓝品牌分区；样式限定在登录页，避免影响后台布局。 */
.admin-login { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(420px, 1fr); min-height: 100vh; min-height: 100dvh; background: #fbfcff; }
.login-brand-side { position: relative; overflow: hidden; display: flex; flex-direction: column; padding: 36px clamp(28px, 4vw, 64px) 28px; color: #fff; background: radial-gradient(ellipse at 95% 10%, #486be56b, transparent 50%), radial-gradient(ellipse at 0% 100%, #22d3ee28, transparent 55%), linear-gradient(150deg, #0b1533 0%, #13265f 45%, #2f5bea 100%); }
.login-grid { position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(#ffffff09 1px, transparent 1px), linear-gradient(90deg, #ffffff09 1px, transparent 1px); background-size: 36px 36px; mask-image: radial-gradient(ellipse at 50% 50%, #000, transparent 80%); }
.login-brand { display: flex; align-items: center; gap: 12px; position: relative; flex-wrap: wrap; }
.login-brand>span:first-of-type { font-size: 25px; font-weight: 750; letter-spacing: 4px; }
.login-brand-en { color: #b8c8ed; font-size: 14px; letter-spacing: 1px; }
.login-brand-label { margin-left: auto; font-size: 11px; padding: 6px 10px; border: 1px solid #ffffff30; border-radius: 5px; color: #dae5ff; }
.login-brand-content { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 48px 0 36px; }
.login-brand-title { font-size: clamp(32px, 3.35vw, 49px); line-height: 1.4; font-weight: 750; letter-spacing: 1px; color: #fff; }
.login-headline p { font-size: 14px; color: #c4d3f4; margin-top: 17px; line-height: 1.8; }
.login-features { list-style: none; padding: 0; margin: 30px 0 0; display: flex; gap: 12px 22px; flex-wrap: wrap; color: #e0e9ff; font-size: 12px; }
.login-features li { display: flex; align-items: center; gap: 7px; }
.login-features .el-icon { color: #8bd8fa; font-size: 15px; }
.login-brand-footer { position: relative; display: flex; justify-content: space-between; gap: 12px; color: #b3c5ef; font-size: 10px; line-height: 1.8; }
.login-form-side { min-width: 0; max-width: none; margin: 0; padding: 64px 40px 90px; display: flex; justify-content: center; align-items: center; position: relative; }
.login-form-card { width: 100%; max-width: 360px; }
.login-mobile-brand { display: none; }
.login-entry-label { display: flex; align-items: center; gap: 8px; color: #6a7891; font-size: 12px; margin-bottom: 20px; }
.login-entry-label>span { width: 6px; height: 6px; border-radius: 50%; background: #4f7cff; }
.login-form-card h1 { font-size: 32px; line-height: 1.4; letter-spacing: 1px; color: #182641; font-weight: 750; }
.login-subtitle { font-size: 13px; color: #738098; margin-top: 10px; }
.login-account-heading { display: flex; gap: 8px; align-items: center; margin: 36px 0 25px; padding-bottom: 16px; border-bottom: 1px solid #e7ecf5; color: #315fd8; font-size: 14px; font-weight: 600; }
.login-error { margin-bottom: 20px; }
.login-field+.login-field { margin-top: 22px; }
.login-field label { display: block; font-size: 13px; color: #34425a; margin-bottom: 10px; }
.login-field :deep(.el-input__wrapper) { padding: 3px 14px; min-height: 48px; border-radius: 8px; background: #fff; box-shadow: 0 0 0 1px #dce3ef inset; }
.login-field :deep(.el-input__wrapper.is-focus) { box-shadow: 0 0 0 1px #4f7cff inset, 0 0 0 3px #4f7cff15; }
.login-field :deep(.el-input__prefix) { margin-right: 8px; color: #8a99b2; }
.login-field :deep(.el-input__inner) { font-size: 13px; }
.login-account-help { font-size: 11px; color: #758198; text-align: right; margin: 12px 0 24px; }
.login-submit.el-button { width: 100%; height: 48px; display: flex; gap: 12px; border: 0; border-radius: 8px; background: linear-gradient(110deg, #4f7cff, #2f5bea); box-shadow: 0 6px 16px #2f5bea20; font-size: 14px; font-weight: 600; }
.login-submit:hover { filter: brightness(1.06); }
.login-session-note { display: flex; justify-content: center; align-items: center; gap: 6px; font-size: 11px; color: #7b879d; margin-top: 14px; }
.login-divider { display: flex; align-items: center; gap: 16px; color: #8b97aa; font-size: 11px; margin: 30px 0 20px; }
.login-divider:before,.login-divider:after { content: ''; height: 1px; background: #e7ecf5; flex: 1; }
.login-demo.el-button { width: 100%; height: 44px; gap: 9px; color: #53627c; border: 1px solid #dfe5ef; border-radius: 8px; background: transparent; font-size: 13px; }
.login-demo:hover { color: #315fd8; border-color: #a2baff; background: #f0f4ff; }
.login-demo-note { font-size: 11px; color: #6d7b92; text-align: center; margin-top: 12px; }
.login-form-footer { position: absolute; bottom: 24px; text-align: center; font-size: 10px; color: #7e8aa0; line-height: 1.8; }
.login-form-footer span { margin-left: 14px; }
@media(min-width: 1600px) { .login-form-card { max-width: 400px; } .login-brand-content { max-width: 700px; width: 100%; align-self: center; } }
@media(max-width: 1000px) { .admin-login { grid-template-columns: minmax(0, 1fr) minmax(380px, 1fr); } .login-brand-side { padding: 30px 28px 24px; } .login-brand-en { display: none; } .login-features { gap: 12px; } .login-brand-footer span { display: none; } .login-form-side { padding: 48px 30px 80px; } }
@media(max-width: 760px) { .admin-login { display: block; } .login-brand-side { display: none; } .login-form-side { min-height: 100vh; min-height: 100dvh; padding: 44px 28px 92px; } .login-mobile-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 38px; } .login-mobile-brand strong { font-size: 22px; letter-spacing: 3px; color: #243249; } .login-mobile-brand>span { font-size: 11px; border-left: 1px solid #d8dfec; padding-left: 12px; color: #718098; } .login-entry-label { display: none; } .login-form-card h1 { font-size: 28px; } .login-account-heading { margin-top: 28px; } .login-form-footer span { display: block; margin-left: 0; } .login-field :deep(.el-input__inner) { font-size: 16px; } }
@media(max-height: 720px) and (min-width: 761px) { .login-brand-content { padding: 24px 0; } .login-brand-title { font-size: 34px; } .login-features { margin-top: 18px; } .login-form-side { padding-top: 24px; padding-bottom: 60px; } .login-account-heading { margin: 22px 0 20px; } .login-entry-label { margin-bottom: 12px; } .login-divider { margin: 22px 0 14px; } .login-field+.login-field { margin-top: 18px; } }
</style>
