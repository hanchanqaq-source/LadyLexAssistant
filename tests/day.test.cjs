const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader','day'])require('../web/'+name+'.js')
const D=DayPlan,H=Harbor,L=Lex,R=PortReader
const t=Date.parse('2026-12-27T17:00:00+08:00')
const capture=(s,raw,now=t)=>R.merge(s,R.read(raw).filter(r=>r.checked),now)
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
