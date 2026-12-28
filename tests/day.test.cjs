const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader','day'])require('../web/'+name+'.js')
const D=DayPlan,H=Harbor,L=Lex,R=PortReader
const t=Date.parse('2026-12-27T17:00:00+08:00')
test('legacy jobs cannot silently bypass a submarine filter or a wish-list recipe',()=>{
  const s=L.create()
  s.port.items['建造图纸']=10
  s.selected=['exercise','build','expedition']
  s.port.skipSubs=true;s.port.pursue=true
  const safe=D.legacy(s,t)
  assert.deepEqual(safe.state.selected,['expedition'])
  assert.deepEqual(D.request(s,t,true).items.map(v=>v.kind),['expedition'])
  assert.equal(safe.skip.length,2)
  assert.deepEqual(s.selected,['exercise','build','expedition'])
  s.port.skipSubs=false;s.port.pursue=false
  assert.deepEqual(D.request(s,t,true).items.map(v=>v.kind),['expedition','exercise','build'])
})
const capture=(s,raw,now=t)=>R.merge(s,R.read(raw).filter(r=>r.checked),now)
test('midnight sign-in and three o’clock tasks do not reset each other',()=>{
  const s=L.create();s.port.daily.sign=true
  const midnight=Date.parse('2026-12-28T00:00:00+08:00')
  H.mark(s,'sign','done',midnight-1000)
  L.set(s,'d_first',1,midnight-1000)
  assert.deepEqual(D.collection(s,midnight),['sign'])
  assert.equal(L.get(s,'d_first',midnight),1)
  H.mark(s,'sign','done',midnight+2000)
  assert.deepEqual(D.collection(s,midnight+3*3600000),[])
  assert.equal(L.get(s,'d_first',midnight+3*3600000),0)
})
test('a local construction request cannot repeat on another press, even when an event is selected',()=>{
  const s=L.create();s.selected=['build','claim'];s.port.special=['x_build']
  s.port.items['建造图纸']=3;s.config.build.count=3
  assert.deepEqual(D.prepare(s,t).state.selected,['claim'])
  s.config.build.count=1
  const plan=D.request(s,t,true)
  assert.equal(plan.items[0].kind,'build')
  D.consume(s,plan,t)
  assert.ok(!L.done(s,'d_build',t))
  assert.deepEqual(D.prepare(s,t).state.selected,['claim'])
  assert.deepEqual(D.prepare(L.restore(L.backup(s)),t).state.selected,['claim'])
  s.port.repeatBuild=true
  assert.deepEqual(D.prepare(s,t).state.selected,['build','claim'])
  D.consume(s,plan,t)
  assert.equal(s.port.repeatBuild,false)
  assert.deepEqual(D.prepare(s,t+86400000).state.selected,['claim'])
  const updated=capture(s,'舰船蓝图6',t+86400000)
  assert.deepEqual(D.prepare(updated,t+86400000).state.selected,['build','claim'])
})
test('blueprint reserve survives retries, skipped runs, stale imports and a new day',()=>{
  const s=L.create()
  s.selected=['build','repair']
  assert.deepEqual(D.prepare(s,t).state.selected,['repair'])
  assert.match(D.prepare(s,t).skip[0],/库存/)
  const fresh=capture(s,'舰船蓝图13',t)
  fresh.port.buildReserve=5
  fresh.config.build.count=4
  assert.deepEqual(D.blueprints(fresh),{stock:13,held:0,available:8,reserve:5})
  const p=D.request(fresh,t,true)
  assert.equal(p.buildReserve,5)
  assert.equal(D.request(fresh,t,false).buildReserve,undefined)
  assert.equal(p.items.find(x=>x.kind==='build').count,4)
  D.consume(fresh,p,t+50)
  assert.equal(D.blueprints(fresh).held,4)
  fresh.port.repeatBuild=true
  const again=D.request(fresh,t+100,true)
  D.consume(fresh,again,t+120)
  const copy=L.restore(L.backup(fresh))
  copy.port.repeatBuild=true
  assert.deepEqual(D.blueprints(copy),{stock:13,held:8,available:0,reserve:5})
  assert.deepEqual(D.prepare(copy,t+180).state.selected,['repair'])
  assert.deepEqual(D.prepare(copy,t+86400000).state.selected,['repair'])
  const newRecord=capture(copy,'舰船蓝图11',t+220)
  assert.deepEqual(D.blueprints(newRecord),{stock:11,held:0,available:6,reserve:5})
  assert.deepEqual(D.prepare(newRecord,t+240).state.selected,['build','repair'])
  for(const invalid of [-1,0,1.4,10000000])assert.throws(()=>H.read({...copy.port,buildReserve:invalid}))
})
test('only maps and decisive battles carry a user duration, never routine tasks',()=>{
  const s=L.create()
  assert.equal(D.request(s,t,true).sessionMinutes,undefined)
  s.port.sessionMinutes=240
  assert.equal(D.request(s,t,true).sessionMinutes,undefined)
  s.selected=['map']
  const plan=D.request(s,t,true)
  assert.equal(plan.sessionMinutes,240)
  assert.equal(plan.fastBudget,undefined)
  assert.equal(D.request(s,t,false).sessionMinutes,undefined)
  assert.deepEqual(plan.items,L.plan(s).items)
})
test('collection requires a native review, supports inbox only and never opts back into a done reward',()=>{
  const s=capture(L.create(),'已签到\n邮件未领取')
  s.port.daily.mail=true;s.port.daily.sign=true
  assert.equal(D.request(s,t).collect,undefined)
  assert.deepEqual(D.request(s,t,true).collect,['mail'])
  s.selected=[];s.exitGame=true
  assert.deepEqual(D.request(s,t,true),{items:[],collect:['mail'],exitGame:false})
  H.mark(s,'mail','done',t)
  assert.throws(()=>D.request(s,t,true))
  assert.deepEqual(D.request(s,t+86400000,true).collect,['sign','mail'])
})
test('busy slots skip only for the current exercise period, battle caps reset at midnight',()=>{
  const s=capture(L.create(),'演习剩余次数0\n战役剩余次数2')
  s.selected=['exercise','battle','claim'];s.config.battle.count=7
  const first=D.prepare(s,t)
  assert.deepEqual(first.state.selected,['battle','claim'])
  assert.equal(first.state.config.battle.count,2)
  assert.equal(s.config.battle.count,7)
  assert.equal(D.prepare(s,t+3600000).state.selected.length,3)
  assert.equal(D.prepare(s,t+8*3600000).state.config.battle.count,7)
  L.set(s,'battle',8,t)
  assert.deepEqual(D.prepare(s,t).state.selected,['claim'])
})
test('build is skipped on verified completion, special objectives and manual repeats are separately requested',()=>{
  const s=L.create()
  s.port.items['建造图纸']=6
  s.selected=['build','claim'];L.set(s,'d_build',1,t)
  assert.deepEqual(D.prepare(s,t).state.selected,['claim'])
  s.port.special=['x_build']
  assert.deepEqual(D.prepare(s,t).state.selected,['build','claim'])
  L.set(s,'x_build',12,t)
  assert.deepEqual(D.prepare(s,t).state.selected,['claim'])
  s.port.repeatBuild=true
  assert.deepEqual(D.prepare(s,t).state.selected,['build','claim'])
})
test('fast repair is explicitly bounded, invalidated on launch, fresh and only for decisive mode',()=>{
  const s=capture(L.create(),'快速修理工具12')
  s.selected=['decisive']
  assert.equal(D.request(s,t).fastBudget,0)
  s.port.cap=3;s.port.reserve=10
  assert.equal(D.request(s,t).fastBudget,2)
  assert.equal(D.request(s,t+1800001).fastBudget,0)
  D.consume(s,D.request(s,t))
  assert.equal(D.request(s,t).fastBudget,0)
  s.selected=['repair'];assert.equal(D.request(s,t).fastBudget,undefined)
})
test('one-click setup uses only freshly covered resources and cores, never enables an opt-in or an unchecked expense',()=>{
  const s=L.create()
  assert.ok(!D.suggest(s,t).selected.includes('battle'))
  const x=capture(s,'航母核心3\n驱逐核心33\n巡洋核心16\n潜艇核心6\n战列核心5\n邮件未领取')
  const plan=D.suggest(x,t)
  assert.ok(plan.selected.includes('battle'))
  assert.equal(plan.core,'航母')
  assert.ok(!plan.selected.includes('build'))
  assert.deepEqual(D.prepare(x,t).checks,[])
  x.port.daily.mail=true
  assert.equal(D.prepare(x,t).checks[0].state,'pending')
  assert.equal(D.prepare(x,t+86400000).checks[0].state,'unknown')
  assert.ok(!D.suggest(x,t+86400000).selected.includes('battle'))
})
