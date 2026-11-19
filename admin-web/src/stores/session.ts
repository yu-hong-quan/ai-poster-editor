import { reactive } from 'vue'

/** 管理令牌只在内存保存，刷新后重新登录；演示入口与真实会话明确区分。 */
export const session = reactive({ token: '', admin: null as { id: string; account: string } | null, demo: false })
