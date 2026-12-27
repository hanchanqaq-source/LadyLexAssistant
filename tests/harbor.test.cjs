const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
require('../web/catalog.js')
require('../web/guide.js')
require('../web/harbor.js')
require('../web/model.js')
const H=Harbor,L=Lex
const time=Date.parse('2026-12-27T17:00:00+08:00')
test('five core slots ignore unknowns, use deterministic ties and allow exclusion and target deficits',()=>{
  const p=H.create()
  assert.equal(H.coreRank(p).length,0)
  p.cores=[30,5,null,5,0];p.targets=[80,9,80,40,0]
  assert.equal(H.coreRank(p)[0].core,'潜艇')
  p.enabled[4]=false
  assert.deepEqual(H.coreRank(p).map(r=>r.core),['巡洋','航母','驱逐'])
  p.mode='target'
  assert.deepEqual(H.coreRank(p).map(r=>r.core),['驱逐','航母','巡洋'])
  p.targets=[20,2,99,1,0]
  assert.equal(H.coreRank(p).length,0)
})
test('all 37 routes include accurate probabilistic rewards, adjusted collection time and eligibility',()=>{
  const p=H.create()
  p.horizon=120;p.interval=120;p.chapter=5;p.resource='快修'
  const list=H.routes(p)
  assert.equal(list[0].id,'5-4')
  assert.equal(list[0].bonus,2)
  assert.equal(list[0].item,'快修')
  assert.equal(list.find(r=>r.id==='1-2').rate,0.5)
  assert.equal(list.find(r=>r.id==='1-2').wait,90)
  assert.equal(list.some(r=>r.id==='10-1'),false)
  p.leaders=[5,null,null,null];p.teams=1
  assert.equal(H.assign(p)[0].id,'1-2')
  p.interval=0
  assert.equal(H.routes(p).find(r=>r.id==='1-2').rate,2)
  p.horizon=2880;p.resource='综合';p.chapter=10
  assert.equal(H.routes(p).length,37)
})
test('optimal multi-team plan avoids assigning duplicate routes, respects leader and known composition',()=>{
  const p=H.create()
  Object.assign(p,{teams:2,leaders:[100,2,null,null],resource:'钢材',horizon:240,interval:0,chapter:10})
  assert.deepEqual(H.assign(p).map(r=>r.id),['9-4','1-2'])
  p.comps[0]='6驱逐'
  assert.equal(H.assign(p)[0].id,'5-4')
  p.comps[1]='1战列'
  assert.equal(H.assign(p).length,1)
  p.comps[1]='';p.teams=4
  const pool=H.assign(p)
  assert.equal(new Set(pool.map(r=>r.id)).size,pool.length)
  assert.ok(pool.every(r=>r.minutes<=240))
  p.resource='自动';p.stocks=[50000,40000,50000,5]
  assert.equal(H.routes(p)[0].id,'9-3')
})
test('uses post-scrub remaining time, honors the exact threshold and favors a fresh substitute',()=>{
  const p=H.create()
  assert.equal(p.natural,30)
  Object.assign(p,{depart:time+5*60000,fast:12,reserve:10,cap:2})
  const r={name:'胡德',at:time,minutes:33,scrub:'done',needed:true}
  p.repairs=[r,{...r,name:'赤城',minutes:35},{...r,name:'吹雪',minutes:61,substitute:true}]
  assert.deepEqual(H.baths(p,time).map(x=>x.recommend),[false,true,false])
  assert.match(H.baths(p,time)[0].reason,/自然/)
  assert.match(H.baths(p,time)[2].reason,/替补/)
  p.natural=32
  assert.ok(H.baths(p,time).every(x=>!x.recommend))
  p.natural=0
  p.depart=time
  assert.equal(H.baths(p,time+9*60000)[0].recommend,true,'a departure due now stays urgent while the ship still needs repair')
  assert.throws(()=>H.read({...p,natural:-1}))
})
test('bath estimates never mark success or spend a bucket, respect real ready time, need and reserve',()=>{
  let p=H.create()
  p.depart=time+20*60000;p.fast=15;p.reserve=10;p.cap=1
  const r={name:'胡德',at:time,minutes:60,needed:false,scrub:'todo'}
  p.repairs=[r,{...r,name:'列克星敦',needed:true},{...r,name:'萨拉托加',needed:true}]
  let rows=H.baths(p,time)
  assert.equal(rows[0].estimate,54);assert.equal(rows[0].remaining,60)
  assert.equal(rows[0].recommend,false)
  assert.ok(rows.every(r=>!r.recommend))
  p.repairs.forEach(v=>v.scrub='done')
  rows=H.baths(p,time)
  assert.equal(rows[0].remaining,54)
  assert.deepEqual(rows.map(r=>r.recommend),[false,true,false])
  assert.equal(p.fast,15)
  p.depart=time+60*60000
  assert.equal(H.baths(p,time).some(v=>v.recommend),false)
  p.depart=time+20*60000;p.reserve=15
  assert.equal(H.baths(p,time).some(v=>v.recommend),false)
  assert.equal(H.baths(p,time+55*60000)[0].remaining,0)
})
test('maps distinguish progress, completion and suppression and allocate only known idle equipment',()=>{
  const s=L.create(),p=s.port
  assert.equal(H.progress(s).next.code,'1-1')
  s.cleared=['1-1'];p.currentMap='3-4';p.boss['3-4']=55
  assert.equal(H.progress(s).next.code,'3-4')
  assert.equal(H.progress(s).count,1)
  p.ships=[{name:'胡德',type:'战巡',level:90,busy:false},{name:'列克星敦',type:'航母',level:90,busy:false},
    {name:'赤城',type:'航母',level:80,busy:false},{name:'海伦娜',type:'轻巡',level:97,busy:true}]
  p.gear={'F-4B':1}
  const plan=H.lineup(p,'3-4')
  assert.equal(plan.ships.length,3)
  assert.equal(plan.ships.flatMap(s=>s.gear).filter(x=>x==='F-4B').length,1)
  assert.ok(plan.warnings.length)
  assert.deepEqual(p.gear,{'F-4B':1})
  assert.equal(plan.ships.some(s=>s.name==='海伦娜'),false)
})
test('profile survives migration, never restores execution authority, malformed values rejected',()=>{
  const s=L.create()
  s.port.cores[3]=54;s.port.depart=time;s.port.daily.mail=true
  const fresh=L.restore(L.backup(s))
  assert.equal(fresh.port.cores[3],54)
  assert.equal(fresh.port.daily.mail,true)
  assert.equal(fresh.exitGame,false)
  const old=JSON.parse(L.backup(s));delete old.data.port
  assert.equal(L.restore(JSON.stringify(old)).port.cores[3],null)
  s.port.cores[2]=-1
  assert.throws(()=>L.restore(L.backup(s)))
})
test('completion checks are scoped by day and uncertain signals are never auto-click authorizations',()=>{
  const s=L.create()
  assert.equal(s.port.daily.mail,false)
  assert.equal(H.stateOf(s,'sign',time),'unknown')
  H.mark(s,'sign','done',time)
  assert.equal(H.stateOf(s,'sign',time),'done')
  assert.equal(H.stateOf(s,'sign',time+24*3600*1000),'unknown')
  H.mark(s,'friend','pending',time)
  assert.equal(H.stateOf(s,'friend',time),'pending')
})
