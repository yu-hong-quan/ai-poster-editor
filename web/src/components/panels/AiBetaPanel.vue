<script setup lang="ts">
import { computed } from 'vue'
import { useEditorStore } from '@/stores/editor'

/** AI 功能未开放时，左侧 AI 标签显示的内测提示 */
const store = useEditorStore()
const message = computed(() => store.aiConfig?.message || 'AI 功能还在内测中，敬请期待！')
const items = computed(() =>
  store.docType === 'ppt'
    ? ['输入主题，一键生成整套演示文稿', '自动排版、配色与配图', '生成演讲备注']
    : store.docType === 'flowchart'
      ? ['用一句话描述流程，自动生成流程图', '支持工业工艺流程图（P&ID）', '自动排版与智能连线']
      : ['一句话生成完整海报：文案、配色、版式、配图', 'AI 文案 / 改写、AI 配色', 'AI 生图：文生图、图生图'],
)
</script>

<template>
  <div class="beta">
    <div class="badge"><el-icon :size="34"><MagicStick /></el-icon></div>
    <el-tag type="primary" effect="light" round size="small" class="tag">内测中</el-tag>
    <h3>{{ message }}</h3>
    <p class="sub">我们正在打磨 AI 设计能力，开放后你将可以：</p>
    <ul>
      <li v-for="t in items" :key="t"><el-icon><CircleCheck /></el-icon>{{ t }}</li>
    </ul>
    <p class="muted foot">现在可以先使用模板、文字、素材和图片自由创作。</p>
  </div>
</template>

<style scoped>
.beta {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 48px 24px 24px;
}
.badge {
  width: 76px;
  height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 24px;
  color: #fff;
  background: linear-gradient(135deg, #60a5fa, #4f7cff 55%, #2f5bea);
  box-shadow: 0 12px 28px rgba(79, 124, 255, 0.35);
  animation: float 4s ease-in-out infinite;
}
@keyframes float {
  50% {
    transform: translateY(-6px);
  }
}
.tag {
  margin-top: 18px;
}
h3 {
  margin: 12px 0 6px;
  font-size: 17px;
  line-height: 1.5;
  color: var(--text);
}
.sub {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--label);
}
ul {
  width: 100%;
  margin: 0;
  padding: 14px 16px;
  list-style: none;
  border-radius: 12px;
  background: var(--hover);
  text-align: left;
}
li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text);
}
li + li {
  margin-top: 8px;
}
li .el-icon {
  margin-top: 3px;
  color: var(--primary);
  flex-shrink: 0;
}
.foot {
  margin: 16px 0 0;
  font-size: 12px;
}
</style>
