<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

/** 游客执行操作时的提示框 */
const auth = useAuthStore()

function go(r: 'login' | 'register') {
  auth.promptVisible = false
  auth.go(r)
}
</script>

<template>
  <el-dialog v-model="auth.promptVisible" width="min(400px, 90vw)" class="login-prompt guest-allow" append-to-body align-center :show-close="true">
    <div class="body">
      <div class="icon"><el-icon :size="30"><Lock /></el-icon></div>
      <h3>登录后即可使用</h3>
      <p>{{ auth.promptReason || '游客模式下只能浏览。登录或注册后，就可以编辑、使用 AI、保存和导出作品。' }}</p>
      <el-button type="primary" size="large" class="btn" @click="go('login')">去登录</el-button>
      <el-button size="large" class="btn" @click="go('register')">注册新账号</el-button>
      <a class="later" @click="auth.promptVisible = false">先看看</a>
    </div>
  </el-dialog>
</template>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 0 8px 4px;
}
.icon {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20px;
  color: #fff;
  background: linear-gradient(135deg, #60a5fa, #4f7cff 55%, #2f5bea);
  box-shadow: 0 10px 24px rgba(79, 124, 255, 0.35);
  margin-top: -8px;
}
h3 {
  margin: 18px 0 8px;
  font-size: 20px;
  color: var(--text);
}
p {
  margin: 0 0 22px;
  line-height: 1.7;
  color: var(--label);
  font-size: 14px;
}
.btn {
  width: 100%;
  margin: 0 0 10px !important;
  border-radius: 10px;
}
.later {
  margin-top: 4px;
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
}
.later:hover {
  color: var(--primary);
}
</style>
