/** 用独立模块实例模拟页面刷新，执行真实会话源码，避免测试重写一份登录逻辑。 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

let instance = 0
const key = 'huijing-admin-token'
const profile = (account = '管理员') => ({ id: account, account, nickname: account, is_superuser: false, permissions: ['works:read'], menus: [] })
class Storage {
  values = new Map()
  getItem(name) { return this.values.get(name) || null }
  setItem(name, value) { this.values.set(name, value) }
  removeItem(name) { this.values.delete(name) }
}

async function moduleUrl(file, imports = {}) {
  const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8')
  let compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  const replacements = { vue: import.meta.resolve('vue'), ...imports }
  for (const [name, url] of Object.entries(replacements)) {
    compiled = compiled.replaceAll(`from '${name}'`, `from '${url}'`).replaceAll(`from "${name}"`, `from '${url}'`)
  }
  return `data:text/javascript;base64,${Buffer.from(`${compiled}\n// 实例 ${++instance}`).toString('base64')}`
}
async function setup(context, storage = new Storage()) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage })
  context.after(() => { if (original) Object.defineProperty(globalThis, 'sessionStorage', original); else delete globalThis.sessionStorage })
  const url = await moduleUrl('stores/session.ts')
  return { storage, url, store: await import(url) }
}
function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

test('登录后刷新保留令牌，身份和授权必须重新验证', async context => {
  const { storage, store } = await setup(context)
  store.setSession('first-session-token', profile('旧权限'))
  assert.equal(storage.getItem(key), 'first-session-token')
  assert.equal(storage.values.size, 1)
  const refreshed = await import(await moduleUrl('stores/session.ts'))
  assert.equal(refreshed.session.token, 'first-session-token')
  assert.equal(refreshed.session.admin, null)
  assert.equal(refreshed.session.ready, false)
  await refreshed.restoreSession(async () => profile('重新验证的身份'))
  assert.equal(refreshed.session.admin.account, '重新验证的身份')
  assert.equal(refreshed.session.ready, true)
})

test('无令牌启动不请求身份接口', async context => {
  const { store } = await setup(context)
  await store.restoreSession(() => { throw new Error('不应调用') })
  assert.equal(store.session.ready, true)
  assert.equal(store.session.admin, null)
})

test('退出后内存与页签令牌一起清除，刷新不能恢复旧会话', async context => {
  const { storage, store } = await setup(context)
  store.setSession('active-token', profile())
  store.clearSession()
  assert.equal(store.session.token, '')
  assert.equal(store.session.admin, null)
  assert.equal(storage.getItem(key), null)
  const refreshed = await import(await moduleUrl('stores/session.ts'))
  assert.equal(refreshed.session.token, '')
})

test('临时网络错误不清除令牌，重试后恢复登录', async context => {
  const storage = new Storage()
  storage.setItem(key, 'network-token')
  const { store } = await setup(context, storage)
  await store.restoreSession(async () => { throw new Error('网络暂时不可用') })
  assert.equal(store.session.token, 'network-token')
  assert.equal(store.session.admin, null)
  assert.equal(store.session.restoreError, '网络暂时不可用')
  assert.equal(store.session.ready, true)
  await store.restoreSession(async () => profile())
  assert.ok(store.session.admin)
  assert.equal(store.session.restoreError, '')
})

test('同步验证失败后仍可重试，不保留已经完成的恢复任务', async context => {
  const storage = new Storage()
  storage.setItem(key, 'sync-token')
  const { store } = await setup(context, storage)
  await store.restoreSession(() => { throw new Error('同步错误') })
  await store.restoreSession(async () => profile())
  assert.ok(store.session.admin)
})

test('恢复请求合并，校验完成前不进入后台', async context => {
  const storage = new Storage()
  storage.setItem(key, 'checking-token')
  const { store } = await setup(context, storage)
  const pending = deferred()
  let count = 0
  const load = () => { count++; return pending.promise }
  const first = store.restoreSession(load)
  const second = store.restoreSession(load)
  assert.equal(first, second)
  assert.equal(store.session.ready, false)
  await Promise.resolve()
  assert.equal(count, 1)
  pending.resolve(profile())
  await first
  assert.equal(store.session.ready, true)
})

test('退出之后，迟到的验证响应不能恢复已注销身份', async context => {
  const { store } = await setup(context)
  store.setSession('old-token', profile())
  const pending = deferred()
  const restore = store.restoreSession(() => pending.promise)
  store.clearSession()
  pending.resolve(profile('旧管理员'))
  await restore
  assert.equal(store.session.token, '')
  assert.equal(store.session.admin, null)
})

test('旧验证响应不能覆盖刚完成的新登录', async context => {
  const { store, storage } = await setup(context)
  store.setSession('old-token', profile('旧账号'))
  const pending = deferred()
  const restore = store.restoreSession(() => pending.promise)
  store.setSession('new-token', profile('新账号'))
  pending.resolve(profile('迟到的旧身份'))
  await restore
  assert.equal(store.session.admin.account, '新账号')
  assert.equal(storage.getItem(key), 'new-token')
  assert.equal(store.session.ready, true)
})

test('存储受限时仍可在当前页面登录与退出', async context => {
  const unavailable = { getItem() { throw new Error('受限') }, setItem() { throw new Error('受限') }, removeItem() { throw new Error('受限') } }
  const { store } = await setup(context, unavailable)
  store.setSession('memory-token', profile())
  assert.ok(store.session.admin)
  store.clearSession()
  assert.equal(store.session.token, '')
})

test('服务端 401 清除持久令牌，刷新后不会重复携带失效会话', async context => {
  const { store, storage, url } = await setup(context)
  const originalFetch = globalThis.fetch
  context.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async () => new Response('{}', { status: 401 })
  const request = await import(await moduleUrl('api/request.ts', { '../stores/session': url }))
  store.setSession('expired-token', profile())
  await assert.rejects(request.adminRequest('/auth/me'), /会话已失效/)
  assert.equal(storage.getItem(key), null)
  assert.equal(store.session.token, '')
})

test('旧业务请求的 401 不得清除新的登录会话', async context => {
  const { store, storage, url } = await setup(context)
  const originalFetch = globalThis.fetch
  context.after(() => { globalThis.fetch = originalFetch })
  const pending = deferred()
  globalThis.fetch = () => pending.promise
  const request = await import(await moduleUrl('api/request.ts', { '../stores/session': url }))
  store.setSession('old-token', profile('旧账号'))
  const result = request.adminRequest('/posters')
  const rejected = assert.rejects(result, /会话已失效/)
  store.setSession('new-token', profile('新账号'))
  pending.resolve(new Response('{}', { status: 401 }))
  await rejected
  assert.equal(store.session.admin.account, '新账号')
  assert.equal(storage.getItem(key), 'new-token')
})
