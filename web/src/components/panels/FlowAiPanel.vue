<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ApiError, aiApi } from '@/api'
import { getEditor, useEditorStore } from '@/stores/editor'

const store = useEditorStore()
const form = reactive({ description: '', kind: 'flow' as 'flow' | 'industrial', direction: 'auto' as 'auto' | 'TB' | 'LR', replace: true })
const loading = ref(false)
const loadingHint = ref('正在生成…')
const notConfigured = computed(() => store.aiConfig && !store.aiConfig.configured)

const EXAMPLES = {
  flow: ['电商下单到发货的完整流程，包括库存检查、支付失败重试', '软件发布流程：开发、代码评审、测试、灰度、全量', '医院门诊就诊流程'],
  industrial: ['中频炉生产流程', '合成氨工艺：原料气压缩、换热、合成塔反应、冷凝分离、循环', '自来水厂净水工艺：取水泵、混合、絮凝沉淀、过滤、消毒、清水池、送水泵', '锅炉给水系统：除氧器、给水泵、省煤器、汽包，含液位控制回路'],
}

/** 上游渠道抖动时的提示，避免把原始 JSON 错误直接展示给用户 */
function friendlyAiError(e: unknown) {
  const err = e as ApiError
  const msg = String(err?.message || '')
  if (err?.status === 502 || /暂时繁忙|rix_api_error|openai api error|文本接口错误|连接失败/.test(msg)) {
    return 'AI 服务暂时繁忙，请稍后重试'
  }
  return msg || '未知错误'
}

function shouldRetry(e: unknown) {
  const err = e as ApiError
  const msg = String(err?.message || '')
  return err?.status === 502 || /暂时繁忙|rix_api_error|openai api error|文本接口错误|连接失败/.test(msg)
}

async function generate() {
  if (!form.description.trim()) return ElMessage.warning('请描述流程')
  if (form.replace && getEditor().frame.children.length) {
    try {
      await ElMessageBox.confirm('将替换当前页内容（可撤销），继续吗？', 'AI 生成流程图', { type: 'info' })
    } catch {
      return
    }
  }
  loading.value = true
  loadingHint.value = '正在生成节点与连线…'
  const body = { description: form.description, kind: form.kind, direction: form.direction }
  try {
    let spec
    try {
      spec = await aiApi.flowchart(body)
    } catch (e) {
      // 服务端已重试；前端再补一次，覆盖偶发网关 502
      if (!shouldRetry(e)) throw e
      loadingHint.value = '上游繁忙，正在自动重试…'
      await new Promise((r) => setTimeout(r, 1200))
      spec = await aiApi.flowchart(body)
    }
    getEditor().flow.buildFromSpec(spec, { replace: form.replace })
    if (spec.title && store.title.startsWith('未命名')) store.title = spec.title
    ElMessage.success(`已生成 ${spec.nodes.length} 个节点、${spec.edges.length} 条连线`)
  } catch (e: any) {
    ElMessage.error('生成失败：' + friendlyAiError(e))
  } finally {
    loading.value = false
    loadingHint.value = '正在生成…'
  }
}
</script>

<template>
  <div>
    <el-alert v-if="notConfigured" type="warning" :closable="false" show-icon class="alert" title="未配置 grsai Key">
      请在 <code>server/.env</code> 中填写 <code>GRSAI_API_KEY</code> 后重启后端。
    </el-alert>
    <div class="panel-section">
      <div class="panel-title"><span class="ai-title"><el-icon class="sec-icon"><MagicStick /></el-icon>AI 生成流程图</span></div>
      <el-radio-group v-model="form.kind" class="kind">
        <el-radio-button value="flow">业务流程图</el-radio-button>
        <el-radio-button value="industrial">工业工艺流程图</el-radio-button>
      </el-radio-group>
      <el-input v-model="form.description" type="textarea" :rows="5" :placeholder="form.kind === 'flow' ? '描述流程步骤和判断条件…' : '描述工艺流程、主要设备和控制回路…'" />
      <div class="examples">
        <span v-for="e in EXAMPLES[form.kind]" :key="e" class="ex" @click="form.description = e">{{ e }}</span>
      </div>
      <div class="row">
        <label>方向</label>
        <el-radio-group v-model="form.direction">
          <el-radio-button value="auto">自动</el-radio-button>
          <el-radio-button value="TB">从上到下</el-radio-button>
          <el-radio-button value="LR">从左到右</el-radio-button>
        </el-radio-group>
      </div>
      <el-checkbox v-model="form.replace">替换当前页内容</el-checkbox>
      <el-button type="primary" class="w-full gen" :loading="loading" @click="generate">{{ loading ? loadingHint : '生成流程图' }}</el-button>
      <p class="tip">AI 只负责节点和连线关系，位置由自动排版算法（dagre）计算。生成通常几秒到十几秒；若提示繁忙，稍后再点一次即可。</p>
    </div>
  </div>
</template>

<style scoped>
.alert {
  margin: 10px 14px 0;
  width: auto;
}
.kind {
  margin-bottom: 8px;
}
.examples {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0;
}
.ex {
  font-size: 12px;
  color: var(--primary);
  cursor: pointer;
  line-height: 1.4;
}
.ex:hover {
  text-decoration: underline;
}
.gen {
  margin-top: 8px;
}
code {
  background: rgba(0, 0, 0, 0.06);
  padding: 0 4px;
  border-radius: 3px;
}
.ai-title {
  display: inline-flex;
  align-items: center;
}
.sec-icon {
  margin-right: 8px;
  font-size: 17px;
  color: var(--primary);
}
</style>
