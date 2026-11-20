<script setup lang="ts">
import { ref } from 'vue'
import { DOC_TYPE_LIST } from '@/core/docTypes'
import type { DocType, SizePreset } from '@/core/types'
import { useEditorStore } from '@/stores/editor'
import { useAuthStore } from '@/stores/auth'

/** 开始页：首次进入时选择要创建的设计类型（海报 / PPT / 流程图） */
const store = useEditorStore()
const auth = useAuthStore()
const busy = ref<DocType | null>(null)

const INFO: Record<DocType, { desc: string }> = {
  poster: { desc: '让灵感成为海报、封面与品牌视觉。' },
  ppt: { desc: '用清晰的版式，讲好每一个想法。' },
  flowchart: { desc: '梳理流程、连接思路，让复杂变清晰。' },
}

async function start(type: DocType, size?: SizePreset) {
  if (busy.value) return
  busy.value = type
  try {
    await store.startWith(type, size)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <section class="start guest-allow" aria-label="选择创作类型">
    <div class="inner">
      <header class="heading">
        <p class="greeting">{{ auth.user?.nickname ? `${auth.user.nickname}，欢迎回来` : '欢迎来到绘境' }}</p>
        <h1>从一个想法，开始创作。</h1>
        <p class="sub">选择你的画布，把灵感变成看得见的作品。</p>
      </header>
      <div class="cards" :aria-busy="!!busy">
        <article v-for="t in DOC_TYPE_LIST" :key="t.type" class="card" :class="[t.type, { busy: busy === t.type }]">
          <button class="create" :disabled="!!busy" :aria-label="`新建${t.label}`" @click="start(t.type)">
            <!-- 微缩画布仅表达设计类型，不是用户作品，也不参与实际文档创建。 -->
            <div class="cover" aria-hidden="true">
              <template v-if="t.type === 'poster'">
                <div class="poster-back"></div>
                <div class="poster-art"><span class="poster-caption">把日常<br>过成风景</span><div class="sun"></div><div class="hill hill-one"></div><div class="hill hill-two"></div><span class="poster-foot">留住每一刻的美好</span></div>
              </template>
              <template v-else-if="t.type === 'ppt'">
                <div class="slide-back"></div><div class="slide-art"><div class="slide-mark"></div><span class="slide-title">好想法<br>值得被看见</span><div class="slide-lines"></div><div class="chart"><i></i><i></i><i></i><i></i></div><span class="slide-page">01 / 12</span></div>
              </template>
              <svg v-else class="flow-art" viewBox="0 0 300 180" fill="none">
                <path d="M150 44V72M150 108V135M150 72H53V135M150 72H247V135" stroke="#69a99c" stroke-width="2"/>
                <rect x="103" y="12" width="94" height="34" rx="17" fill="#208779"/><text x="150" y="34" fill="white">一个想法</text>
                <path d="M150 64L194 90L150 116L106 90Z" fill="#e2f1e9" stroke="#69a99c"/><text x="150" y="95" fill="#31675d">探索可能</text>
                <rect x="10" y="136" width="86" height="32" rx="7" fill="white" stroke="#8db9ad"/><rect x="107" y="136" width="86" height="32" rx="7" fill="white" stroke="#8db9ad"/><rect x="204" y="136" width="86" height="32" rx="7" fill="white" stroke="#8db9ad"/>
                <g fill="#31675d"><text x="53" y="157">梳理</text><text x="150" y="157">连接</text><text x="247" y="157">实现</text></g>
              </svg>
            </div>
            <div class="intro"><div class="name"><h2>{{ t.label }}</h2><span class="arrow"><el-icon v-if="busy === t.type" class="is-loading"><Loading /></el-icon><el-icon v-else><Right /></el-icon></span></div><p class="desc">{{ INFO[t.type].desc }}</p></div>
          </button>
          <div class="presets"><button v-for="p in t.presets.slice(0, 4)" :key="p.name" class="chip" :disabled="!!busy" :title="`${p.width}×${p.height}`" @click="start(t.type, p)">{{ p.name }}</button></div>
        </article>
      </div>
      <p class="hint"><el-icon><Plus /></el-icon>随时通过顶部「新建」，开启下一次创作</p>
      <button class="ai-entry" @click="auth.loggedIn ? auth.go('product-images') : (auth.returnTo = '/product-images', auth.go('login'))"><span class="ai-symbol"><el-icon><MagicStick /></el-icon></span><span><strong>AI 产品图</strong><small>上传产品与场景参考，探索多套视觉方案</small></span><el-icon><Right /></el-icon></button>
    </div>
  </section>
</template>

<style scoped>
.start { position: fixed; inset: 60px 0 0; z-index: 30; overflow: auto; background: var(--bg); padding: clamp(40px, 7vh, 88px) 32px 40px; }
.inner { max-width: 1080px; margin: auto; }
.heading { margin-bottom: 32px; }
.greeting { color: var(--label); margin: 0 0 12px; font-size: 14px; }
h1 { margin: 0; color: var(--text); font-size: clamp(26px, 3vw, 36px); font-weight: 650; letter-spacing: -1px; line-height: 1.4; }
.sub { color: var(--label); margin: 12px 0 0; font-size: 14px; }
.cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.card { min-width: 0; border: 1px solid var(--border); background: var(--card-bg); border-radius: 16px; overflow: hidden; transition: border-color .2s, box-shadow .2s; }
.card:hover, .card:focus-within { border-color: var(--primary); box-shadow: 0 8px 28px var(--shadow); }
button { font: inherit; }
.create { display: block; width: 100%; padding: 0; background: none; border: 0; text-align: left; color: var(--text); cursor: pointer; }
.create:focus-visible { outline: 2px solid var(--primary); outline-offset: -3px; }
.cover { height: 216px; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; margin: 10px 10px 0; border-radius: 10px; }
.poster .cover { background: #eceee7; }
.ppt .cover { background: #e9edf8; }
.flowchart .cover { background: #e8f1ee; background-image: radial-gradient(#b6cec7 .7px, transparent .7px); background-size: 12px 12px; }
.intro { padding: 22px 22px 0; }
.name { display: flex; align-items: center; justify-content: space-between; }
h2 { margin: 0; font-size: 21px; font-weight: 650; }
.arrow { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--hover); color: var(--label); }
.card:hover .arrow { color: var(--primary); background: var(--active-bg); }
.desc { margin: 9px 0 0; color: var(--label); font-size: 13px; line-height: 1.7; }
.presets { display: flex; flex-wrap: wrap; gap: 7px; padding: 20px 22px 24px; }
.chip { padding: 5px 8px; border: 1px solid var(--border); border-radius: 5px; background: transparent; color: var(--label); font-size: 11px; cursor: pointer; line-height: 1.4; }
.chip:hover, .chip:focus-visible { color: var(--primary); border-color: var(--primary); background: var(--active-bg); }
button:disabled { cursor: wait; opacity: .65; }
.hint { display: flex; align-items: center; justify-content: center; gap: 7px; color: var(--muted); font-size: 12px; margin: 28px 0 0; }
.ai-entry { display: flex; align-items: center; gap: 16px; width: 100%; margin-top: 28px; padding: 20px 24px; border: 1px solid var(--border); border-radius: 12px; background: var(--card-bg); color: var(--text); text-align: left; cursor: pointer; }.ai-entry:hover { border-color: var(--primary); }.ai-entry strong { display: block; font-size: 16px; }.ai-entry small { display: block; margin-top: 5px; color: var(--label); }.ai-entry > .el-icon { margin-left: auto; }.ai-symbol { display: grid; place-items: center; width: 42px; height: 42px; background: var(--active-bg); color: var(--primary); border-radius: 10px; font-size: 22px; }
/* 画布使用固定的作品配色，外围交互区域使用主题变量，以兼容深浅模式。 */
.poster-art { position: relative; width: 120px; height: 172px; background: #f7efda; transform: rotate(7deg); overflow: hidden; box-shadow: 0 8px 16px #223a3026; }
.poster-back { position: absolute; width: 120px; height: 166px; background: #91a793; transform: translate(-35px, 4px) rotate(-12deg); }
.poster-caption { position: absolute; z-index: 2; top: 14px; left: 12px; font-size: 18px; line-height: 1.4; font-weight: 800; color: #25483e; }
.sun { position: absolute; right: 12px; top: 72px; width: 32px; height: 32px; border-radius: 50%; background: #e7a64d; }
.hill { position: absolute; width: 170px; height: 110px; border-radius: 50%; }
.hill-one { background: #9eae87; top: 98px; left: -65px; transform: rotate(25deg); }
.hill-two { background: #365e4e; top: 114px; left: 15px; transform: rotate(-20deg); }
.poster-foot { position: absolute; bottom: 9px; left: 12px; font-size: 6px; color: #fff; letter-spacing: 2px; }
.slide-art { position: relative; width: 228px; height: 142px; background: #fff; border: 1px solid #d8def0; border-radius: 4px; transform: rotate(-5deg); box-shadow: 0 8px 16px #28396b1a; }
.slide-back { position: absolute; width: 224px; height: 138px; background: #bac9ee; border-radius: 4px; transform: translate(7px, 0) rotate(6deg); }
.slide-mark { position: absolute; left: 16px; top: 17px; width: 18px; height: 4px; background: #5b72c5; }
.slide-title { position: absolute; left: 16px; top: 35px; color: #263969; font-size: 18px; font-weight: 750; line-height: 1.5; }
.slide-lines { position: absolute; left: 16px; bottom: 26px; width: 66px; height: 8px; border-top: 2px solid #d2d9eb; border-bottom: 2px solid #d2d9eb; }
.chart { position: absolute; right: 17px; bottom: 30px; display: flex; align-items: flex-end; gap: 6px; height: 72px; }
.chart i { width: 15px; height: 30%; background: #c9d3ef; border-radius: 3px 3px 0 0; }
.chart i:nth-child(2) { height: 55%; background: #a6b7e6; }.chart i:nth-child(3) { height: 72%; background: #839bdb; }.chart i:nth-child(4) { height: 100%; background: #5a77c9; }
.slide-page { position: absolute; bottom: 9px; right: 14px; font-size: 7px; color: #929bb4; }
.flow-art { width: 88%; max-width: 300px; }.flow-art text { font-size: 11px; text-anchor: middle; }
:global(html.dark) .cover { filter: brightness(.8); }
@media (max-width: 850px) { .cards { gap: 14px; }.intro { padding: 18px 14px 0; }.presets { padding: 16px 14px 20px; }.cover { height: 190px; }.slide-art, .slide-back { scale: .8; }.desc { min-height: 44px; } }
@media (max-width: 640px) { .start { padding: 32px 20px; }.cards { grid-template-columns: 1fr; max-width: 400px; margin: auto; }.heading { margin-bottom: 24px; }.cover { height: 195px; }.desc { min-height: 0; }.hint { line-height: 1.8; text-align: center; } }
@media (prefers-reduced-motion: reduce) { .card { transition: none; } }
</style>
