<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { statsApi, type SiteStats } from '@/api'
import { formatCount } from '@/core/visitor'
import { ElMessage } from 'element-plus'
import BrandLogo from '../BrandLogo.vue'
import { APP_NAME, APP_NAME_EN, APP_SLOGAN, APP_VERSION, CONTACTS, COPYRIGHT_NOTICE, FEATURES } from '@/config/about'

const visible = defineModel<boolean>({ required: true })
/** 只显示已填写的联系方式 */
const contacts = computed(() => CONTACTS.filter((c) => c.value))
const year = new Date().getFullYear()

/** 网站访问统计：打开弹窗时读取 */
const stats = ref<SiteStats | null>(null)
watch(visible, (v) => v && statsApi.get().then((s) => (stats.value = s)).catch(() => {}), { immediate: true })
const maxPv = computed(() => Math.max(1, ...(stats.value?.recent.map((d) => d.pv) ?? [1])))
const tiles = computed(() =>
  stats.value
    ? [
        { label: '累计访问', value: stats.value.totalPv },
        { label: '累计访客', value: stats.value.totalUv },
        { label: '今日访问', value: stats.value.todayPv },
        { label: '注册用户', value: stats.value.users },
      ]
    : [],
)

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择复制')
  }
}
</script>

<template>
  <el-dialog v-model="visible" width="min(800px, 94vw)" top="5vh" class="about-dialog guest-allow" append-to-body>
    <div class="hero">
      <BrandLogo :size="72" />
      <div>
        <div class="name">{{ APP_NAME }} <span class="en">{{ APP_NAME_EN }}</span></div>
        <div class="slogan">{{ APP_SLOGAN }}</div>
        <el-tag size="small" round effect="plain">v{{ APP_VERSION }}</el-tag>
      </div>
    </div>

    <div class="section-title">关于我们</div>
    <p class="intro">
      绘境是一个在线设计工具，让你在浏览器里借助 AI 快速做出海报、演示文稿和流程图（包括工业工艺流程图），
      支持桌面与平板、浅色与黑夜主题，作品可导出图片、PDF 和 PPTX。
    </p>
    <div class="features">
      <div v-for="f in FEATURES" :key="f.title" class="feature">
        <el-icon :size="20"><component :is="f.icon" /></el-icon>
        <div>
          <b>{{ f.title }}</b>
          <div class="muted">{{ f.desc }}</div>
        </div>
      </div>
    </div>

    <template v-if="stats">
      <div class="section-title">网站数据</div>
      <div class="tiles">
        <div v-for="t in tiles" :key="t.label" class="tile">
          <b>{{ formatCount(t.value) }}</b>
          <span>{{ t.label }}</span>
        </div>
      </div>
      <div class="trend" title="近 7 天访问量">
        <div v-for="d in stats.recent" :key="d.day" class="bar-col" :title="`${d.day}：访问 ${d.pv} 次，访客 ${d.uv} 人`">
          <span class="num">{{ d.pv }}</span>
          <i class="bar" :style="{ height: Math.max(3, (d.pv / maxPv) * 56) + 'px' }"></i>
          <span class="day">{{ d.day.slice(5).replace('-', '/') }}</span>
        </div>
      </div>
    </template>

    <template v-if="contacts.length">
    <div class="section-title">联系作者</div>
    <div class="contacts">
      <div v-for="c in contacts" :key="c.label" class="contact">
        <el-icon :size="18"><component :is="c.icon" /></el-icon>
        <span class="c-label">{{ c.label }}</span>
        <a v-if="c.href" :href="c.href" target="_blank" rel="noopener" class="c-value">{{ c.value }}</a>
        <span v-else class="c-value">{{ c.value }}</span>
        <el-button text circle title="复制" @click="copy(c.value)"><el-icon><CopyDocument /></el-icon></el-button>
      </div>
    </div>
    <p class="tip">使用中遇到问题或有功能建议，欢迎发邮件反馈，我们会尽快回复。</p>
    </template>

    <div class="section-title">版权声明</div>
    <ul class="copyright">
      <li v-for="(t, i) in COPYRIGHT_NOTICE" :key="i">{{ t }}</li>
    </ul>

    <div class="footer">
      <span>© {{ year }} {{ APP_NAME }} {{ APP_NAME_EN }}. All rights reserved.</span>
    </div>
  </el-dialog>
</template>

<style scoped>
.hero {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: -10px 0 18px;
}
.hero :deep(svg) {
  filter: drop-shadow(0 6px 16px rgba(79, 124, 255, 0.35));
  flex-shrink: 0;
}
.name {
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 3px;
  color: var(--text);
}
.en {
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 1px;
  color: var(--muted);
}
.slogan {
  color: var(--label);
  margin: 4px 0 8px;
}
.section-title {
  font-weight: 700;
  font-size: 15px;
  margin: 18px 0 10px;
  color: var(--text);
}
.intro {
  margin: 0;
  line-height: 1.8;
  color: var(--label);
}
.features {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 10px;
  margin-top: 12px;
}
.feature {
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--hover);
  color: var(--text);
  line-height: 1.5;
}
.feature .el-icon {
  color: var(--primary);
  margin-top: 2px;
  flex-shrink: 0;
}
.feature .muted {
  font-size: 12px;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.tile {
  padding: 10px 6px;
  border-radius: 10px;
  background: var(--hover);
  text-align: center;
}
.tile b {
  display: block;
  font-size: 20px;
  color: var(--text);
}
.tile span {
  font-size: 12px;
  color: var(--muted);
}
.trend {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 100px;
  margin-top: 10px;
  padding: 8px 10px 4px;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  height: 100%;
}
.bar {
  width: 70%;
  max-width: 28px;
  border-radius: 4px 4px 0 0;
  background: linear-gradient(180deg, #7dd3fc, var(--primary));
}
.bar-col:last-child .bar {
  background: var(--primary);
}
.num {
  font-size: 11px;
  color: var(--label);
}
.day {
  font-size: 11px;
  color: var(--muted);
}
.contacts {
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}
.contact {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  color: var(--text);
}
.contact + .contact {
  border-top: 1px solid var(--border);
}
.contact .el-icon {
  color: var(--primary);
}
.c-label {
  width: 64px;
  color: var(--label);
  flex-shrink: 0;
}
.c-value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
}
a.c-value {
  color: var(--primary);
  text-decoration: none;
}
a.c-value:hover {
  text-decoration: underline;
}
.copyright {
  margin: 0;
  padding: 10px 12px 10px 28px;
  border-radius: 10px;
  background: var(--hover);
  font-size: 12px;
  line-height: 1.8;
  color: var(--label);
}
.copyright li + li {
  margin-top: 4px;
}
.footer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--muted);
}
</style>
