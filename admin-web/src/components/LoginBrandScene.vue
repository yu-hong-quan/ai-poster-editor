<script setup lang="ts">
import { CircleCheckFilled, Files, FolderOpened, Picture, User } from '@element-plus/icons-vue'
</script>

<template>
  <!-- 品牌插画仅表达用户与设计的管理关系，全部为静态示意，不展示实际运营指标。 -->
  <div class="brand-scene" aria-hidden="true">
    <div class="scene-window">
      <div class="scene-titlebar"><div class="scene-dots"><i></i><i></i><i></i></div><span>创作者的设计空间</span><span class="scene-window-mark">绘境</span></div>
      <div class="scene-content">
        <div class="scene-nav"><span class="scene-nav-user"><el-icon><User /></el-icon></span><el-icon class="scene-nav-active"><Picture /></el-icon><el-icon><Files /></el-icon><el-icon><FolderOpened /></el-icon><span class="scene-nav-line"></span></div>
        <div class="scene-workspace"><div class="scene-workspace-heading"><span>用户作品</span><span>海报 / PPT / 流程图</span></div>
          <div class="scene-designs">
            <div class="scene-poster"><div class="scene-poster-top">城市漫游计划</div><div class="scene-poster-title">去发现<br />生活的另一面</div><div class="scene-poster-art"><span></span><i></i><b></b></div><div class="scene-poster-bottom">带上好奇心，即刻出发</div><span class="scene-selection s1"></span><span class="scene-selection s2"></span><span class="scene-selection s3"></span><span class="scene-selection s4"></span></div>
            <div class="scene-secondary"><div class="scene-slide"><div class="scene-slide-title">品牌提案<span>演示文稿</span></div><div class="scene-slide-rule"></div><div class="scene-slide-bars"><i></i><i></i><i></i><i></i><i></i></div><div class="scene-slide-footer"><i></i><span>让好想法清晰呈现</span></div></div><div class="scene-flow"><span class="scene-flow-title">创作流程</span><div class="scene-flow-nodes"><i>灵感</i><span></span><i>设计</i><span></span><i>成稿</i></div></div></div>
          </div>
          <div class="scene-caption"><span class="scene-avatar">绘</span><span>每一份灵感，都有自己的归属</span><el-icon><CircleCheckFilled /></el-icon></div>
        </div>
      </div>
    </div>
    <div class="scene-protection"><span><el-icon><CircleCheckFilled /></el-icon></span><div><strong>看见设计，守护创作</strong><small>只读预览 · 保留原始设计</small></div></div>
  </div>
</template>

<style scoped>
.brand-scene { position: relative; margin-top: 34px; padding: 0 0 24px; width: 100%; max-width: 580px; }
.scene-window { border: 1px solid #ffffff35; background: #f5f8ff; border-radius: 12px; box-shadow: 0 24px 56px #07143540; overflow: hidden; color: #334567; }
.scene-titlebar { height: 34px; display: flex; align-items: center; gap: 13px; border-bottom: 1px solid #e1e8f5; padding: 0 14px; background: #edf2fc; font-size: 9px; color: #7485a7; }
.scene-dots { display: flex; gap: 4px; }
.scene-dots i { width: 5px; height: 5px; border-radius: 50%; background: #c0cde5; }
.scene-dots i:first-child { background: #9db5ed; }
.scene-window-mark { margin-left: auto; font-size: 10px; letter-spacing: 2px; }
.scene-content { display: grid; grid-template-columns: 42px minmax(0, 1fr); }
.scene-nav { display: flex; flex-direction: column; align-items: center; gap: 24px; padding: 16px 0; border-right: 1px solid #e5ebf7; background: #fff; color: #95a2ba; font-size: 14px; }
.scene-nav-user { display: grid; place-items: center; width: 23px; height: 23px; border-radius: 7px; color: #4f7cff; background: #edf2ff; }
.scene-nav-active { color: #4f7cff; }
.scene-nav-line { width: 14px; height: 2px; background: #d1dbed; margin-top: auto; }
.scene-workspace { min-width: 0; padding: 16px 18px 14px; }
.scene-workspace-heading { display: flex; gap: 8px; justify-content: space-between; align-items: center; margin-bottom: 14px; font-weight: 600; font-size: 11px; }
.scene-workspace-heading>span+span { font-weight: 400; color: #8a99b2; font-size: 8px; }
.scene-designs { display: grid; grid-template-columns: 1fr 1.15fr; gap: 15px; }
.scene-poster { position: relative; min-height: 209px; padding: 15px; background: #dce9e3; border: 1px solid #7e9de9; outline: 3px solid #4f7cff0c; overflow: visible; }
.scene-poster-top { font-size: 7px; color: #42615d; letter-spacing: 2px; }
.scene-poster-title { position: relative; z-index: 1; font-size: clamp(15px, 1.65vw, 24px); font-weight: 750; line-height: 1.45; color: #254d4a; margin-top: 12px; }
.scene-poster-art { height: 69px; margin: 6px -15px 0; position: relative; overflow: hidden; }
.scene-poster-art span { position: absolute; width: 45px; height: 45px; border-radius: 50%; background: #efc975; right: 20px; top: 0; }
.scene-poster-art i { position: absolute; width: 115%; height: 90px; border-radius: 50%; background: #8cb3a5; left: -45%; top: 29px; transform: rotate(-25deg); }
.scene-poster-art b { position: absolute; width: 130%; height: 110px; border-radius: 50%; background: #4e8273; right: -45%; top: 40px; transform: rotate(15deg); }
.scene-poster-bottom { font-size: 7px; color: #42615d; margin-top: 7px; letter-spacing: 1px; }
.scene-selection { position: absolute; width: 5px; height: 5px; background: white; border: 1px solid #7395e7; }
.s1 { top: -3px; left: -3px; }.s2 { top: -3px; right: -3px; }.s3 { bottom: -3px; left: -3px; }.s4 { bottom: -3px; right: -3px; }
.scene-secondary { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.scene-slide { padding: 14px; border-radius: 5px; border: 1px solid #e5eaf4; background: #fff; flex: 1; }
.scene-slide-title { font-size: 12px; font-weight: 650; color: #2e4876; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.scene-slide-title>span { font-size: 7px; color: #99a6bf; font-weight: 400; }
.scene-slide-rule { width: 20px; height: 2px; background: #6386e9; margin-top: 7px; }
.scene-slide-bars { height: 46px; display: flex; gap: 10px; align-items: flex-end; margin-top: 12px; border-bottom: 1px solid #edf0f8; }
.scene-slide-bars i { flex: 1; background: #b9cbfa; border-radius: 2px 2px 0 0; height: 42%; }
.scene-slide-bars i:nth-child(2) { height: 64%; }.scene-slide-bars i:nth-child(3) { height: 55%; }.scene-slide-bars i:nth-child(4) { height: 85%; background: #7296f0; }.scene-slide-bars i:nth-child(5) { height: 100%; background: #4f7cff; }
.scene-slide-footer { display: flex; align-items: center; gap: 5px; margin-top: 9px; font-size: 6px; color: #8a99b2; }
.scene-slide-footer>i { width: 4px; height: 4px; background: #7296f0; border-radius: 50%; }
.scene-flow { border: 1px solid #e5eaf4; border-radius: 5px; background: #fff; padding: 12px; }
.scene-flow-title { font-size: 9px; color: #607394; }
.scene-flow-nodes { display: flex; align-items: center; margin-top: 10px; }
.scene-flow-nodes i { font-style: normal; font-size: 7px; border: 1px solid #ccd9f8; border-radius: 3px; color: #5272b8; background: #f3f6ff; padding: 5px 7px; }
.scene-flow-nodes span { height: 1px; flex: 1; min-width: 4px; background: #b8c9ee; }
.scene-caption { display: flex; align-items: center; gap: 7px; font-size: 8px; color: #8593ac; margin-top: 15px; }
.scene-avatar { width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center; color: #6b88cd; background: #e4ebfa; font-size: 7px; }
.scene-caption>.el-icon { margin-left: auto; color: #81a5a0; }
.scene-protection { position: absolute; right: -10px; bottom: 0; background: #fff; box-shadow: 0 10px 30px #0c215533; border: 1px solid #e3eaf7; padding: 13px 18px; display: flex; align-items: center; gap: 12px; border-radius: 9px; }
.scene-protection>span { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: #edf7f4; color: #489483; font-size: 19px; }
.scene-protection strong { display: block; font-size: 11px; font-weight: 600; color: #344e70; }
.scene-protection small { display: block; font-size: 9px; margin-top: 5px; color: #8291aa; }
@media(max-width: 1100px) { .scene-workspace { padding: 14px 12px; }.scene-designs { gap: 10px; }.scene-poster { padding: 12px; min-height: 200px; }.scene-poster-title { font-size: 18px; }.scene-slide { padding: 10px; }.scene-slide-title>span { display: none; }.scene-flow { padding: 9px; }.scene-flow-nodes i { padding: 5px; }.scene-protection { right: -5px; } }
@media(max-height: 720px) and (min-width: 761px) { .brand-scene { margin-top: 20px; }.scene-poster { min-height: 180px; }.scene-poster-art { height: 50px; }.scene-nav { gap: 20px; }.scene-workspace { padding-top: 12px; padding-bottom: 10px; }.scene-workspace-heading { margin-bottom: 10px; }.scene-caption { margin-top: 10px; } }
</style>
