<script setup lang="ts">
import { computed } from 'vue'
const props = defineProps<{ section: 'ai' | 'system' }>()
const items = computed(() => props.section === 'ai' ? [
  { title: '能力开放与内测名单', current: '平台目前通过 AI_ENABLED 和 AI_BETA_ACCOUNTS 环境变量控制。', next: '增加服务端动态配置与变更审计，保留环境变量作为默认值。' },
  { title: '模型与服务配置', current: '平台已有文本、图片模型和 grsai 服务端配置。', next: '后台展示脱敏配置和可选模型；密钥只在服务端保存，不回传浏览器。' },
  { title: '调用日志与异常排查', current: '现有生图任务缓存在内存，尚无统一持久化调用日志。', next: '建立任务记录，统计能力类型、耗时、结果和错误；不默认记录用户原始内容。' },
  { title: '用量与费用', current: '尚无可靠用量台账、计费与点数流水。', next: '先接入供应商真实用量，再建设配额、限流与点数；费用未知时不估报为真实成本。' },
] : [
  { title: '管理员账号与会话', current: '已实现独立管理员表、8 小时会话、登录限流与退出撤销，普通用户令牌无法访问后台。', next: '通过服务端命令创建管理员；后续增加密码修改、会话管理和多因素认证。' },
  { title: '角色与权限', current: '当前管理员均具有全站管理权限，每个管理接口均校验独立管理会话。', next: '细分运营、审核员、只读分析员角色，补充 RBAC；当前仅分配给可信管理人员。' },
  { title: '操作审计', current: '预览、创建、修改信息、删除与恢复已记录到管理审计表，写操作和审计处于同一事务。', next: '建设日志查询页、保留策略与请求编号；不记录作品正文和密码。' },
  { title: '运行与部署', current: '独立前端复用现有 FastAPI，设计预览复用同仓库平台的渲染内核。', next: '正式部署配置 HTTPS 与 /api、/uploads 同源代理；管理员令牌仅保留在页面内存。' },
])
</script>
<template>
  <section class="panel roadmap"><div class="panel-heading"><div><h2>{{ section === 'ai' ? 'AI 运营能力规划' : '系统能力与后续规划' }}</h2><p>以下为能力现状与后续清单，此页不提供配置写入。</p></div><el-tag type="info">能力说明</el-tag></div>
    <article v-for="item in items" :key="item.title" class="roadmap-item"><h3>{{ item.title }}</h3><div><span>现有能力</span><p>{{ item.current }}</p></div><div><span>建设方向</span><p>{{ item.next }}</p></div></article>
  </section>
</template>
