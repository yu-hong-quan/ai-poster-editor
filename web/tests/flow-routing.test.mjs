/** 使用真实路由器验证分支、回路和手动拐点，不依赖渲染像素或模拟算法。 */
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'
const source = readFileSync(new URL('../src/core/flowRouting.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } })
const { routeFlowEdges, stableConnectorSnapshot } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
const box = (id, x, y) => ({ id, x, y, width: 150, height: 80 })
const edge = (key, from, to, fromSide = 'right', toSide = 'left', extra = {}) => ({ key, from, to, fromSide, toSide, ...extra })
function overlap(a, b) {
  let shared = 0
  for (let i=1;i<a.length;i++) for(let j=1;j<b.length;j++) {
    const p=a[i-1],q=a[i],r=b[j-1],s=b[j]
    const h=Math.abs(p.y-q.y)<.01,oh=Math.abs(r.y-s.y)<.01
    if(h!==oh || Math.abs(h?p.y-r.y:p.x-r.x)>.01)continue
    shared+=Math.max(0,Math.min(Math.max(h?p.x:p.y,h?q.x:q.y),Math.max(h?r.x:r.y,h?s.x:s.y))-Math.max(Math.min(h?p.x:p.y,h?q.x:q.y),Math.min(h?r.x:r.y,h?s.x:s.y)))
  }
  return shared
}
test('同边分支和汇入端口分开，不共用长线段',()=>{
  const nodes=[box('a',60,180),box('b',430,60),box('c',430,300),box('d',820,180)]
  const edges=[edge('ab','a','b'),edge('ac','a','c'),edge('bd','b','d'),edge('cd','c','d')]
  const routes=routeFlowEdges(nodes,edges)
  assert.notEqual(routes.get('ab').fromPercent,routes.get('ac').fromPercent)
  assert.notEqual(routes.get('bd').toPercent,routes.get('cd').toPercent)
  const values=[...routes.values()]
  for(let i=0;i<values.length;i++)for(let j=i+1;j<values.length;j++)assert.equal(overlap(values[i].points,values[j].points),0)
})
test('支付判断的入线和两条回线不共享同一个顶部连接点',()=>{
  const nodes=[box('pay',440,100),box('decision',620,540),box('paid',1040,250),box('retry',1040,60)]
  const edges=[edge('in','pay','decision','bottom','top'),edge('yes','decision','paid','top','bottom'),edge('no','decision','retry','top','bottom'),edge('back','retry','pay','left','right')]
  const routes=routeFlowEdges(nodes,edges)
  assert.equal(new Set([routes.get('in').toPercent,routes.get('yes').fromPercent,routes.get('no').fromPercent]).size,3)
  assert.equal(overlap(routes.get('yes').points,routes.get('no').points),0)
  assert.equal(overlap(routes.get('in').points,routes.get('yes').points),0)
})
test('中间节点成为障碍，连线从节点外绕过',()=>{
  const nodes=[box('a',50,150),box('middle',350,150),box('b',700,150)]
  const route=routeFlowEdges(nodes,[edge('ab','a','b')]).get('ab').points
  assert(route.some(p=>p.y<136 || p.y>244))
})
test('菱形的分支连接点位于斜边，不在矩形包围盒上悬空',()=>{
  const n={...box('a',60,100),shape:'decision'}
  const routes=routeFlowEdges([n,box('b',450,0),box('c',450,260)],[edge('ab','a','b'),edge('ac','a','c')])
  for(const route of routes.values()) {
    const p=route.points[0]
    const expected=n.x+n.width/2+n.width/2*(1-Math.abs((p.y-n.y-n.height/2)/(n.height/2)))+2
    assert(Math.abs(p.x-expected)<.001)
  }
})
test('输入顺序变化不改变结果，手动拐点仍位于路径上',()=>{
  const nodes=[box('a',40,100),box('b',500,100),box('c',500,350)]
  const edges=[edge('ab','a','b','right','left',{bend:{x:330,y:40}}),edge('ac','a','c')]
  const normal=routeFlowEdges(nodes,edges),reversed=routeFlowEdges(nodes,[...edges].reverse())
  assert.deepEqual([...normal],[...reversed])
  const points=normal.get('ab').points
  assert(points.some((p,i)=>{const q=points[i+1];return q && ((p.y===40&&q.y===40&&330>=Math.min(p.x,q.x)&&330<=Math.max(p.x,q.x))||(p.x===330&&q.x===330&&40>=Math.min(p.y,q.y)&&40<=Math.max(p.y,q.y)))}))
})
test('平移缩放造成的浮点噪声不能使等价通道跳线',()=>{
  const nodes=[box('a',60,180),box('b',430,60),box('c',430,300),box('d',820,180)]
  const edges=[edge('ab','a','b'),edge('ac','a','c'),edge('bd','b','d'),edge('cd','c','d')]
  const baseline=[...routeFlowEdges(nodes,edges)]
  for(const epsilon of [1e-12,1e-10,1e-8,1e-6]) {
    const drift=nodes.map((n,i)=>({...n,x:n.x+(i%2?epsilon:-epsilon),y:n.y+(i%2?-epsilon:epsilon),width:n.width+epsilon}))
    assert.deepEqual([...routeFlowEdges(drift,edges)],baseline)
  }
})
test('派生路径和标签坐标去除噪声，不改动用户文案及连线参数',()=>{
  const data={conn:{strokeWidth:2.12345678,bend:{x:31.12345678,y:40}}}
  const source={x:1e-12,path:[1,30.00000000001,40,2,80,40],children:[{x:50.00000000001,y:60.00000000001,text:'1e-12 订单金额 2.12345678'}],data}
  const snapshot=stableConnectorSnapshot(source)
  assert.equal(snapshot.x,0)
  assert.deepEqual(snapshot.path,[1,30,40,2,80,40])
  assert.equal(snapshot.children[0].x,50)
  assert.equal(snapshot.children[0].text,'1e-12 订单金额 2.12345678')
  assert.deepEqual(snapshot.data,data)
  assert.equal(stableConnectorSnapshot({path:'M 30.00000000001 40 L 80 40'}).path,'M 30 40 L 80 40')
})
