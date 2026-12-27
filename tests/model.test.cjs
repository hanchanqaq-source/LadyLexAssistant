const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
require('../web/catalog.js')
require('../web/guide.js')
require('../web/harbor.js')
require('../web/model.js')
const L=global.Lex
const evening='2026-12-27T21:24:00+08:00'
const day='2026-12-28T00:01:00+08:00'
const reset='2026-12-28T03:00:00+08:00'
test('single tasks distinguish unknown from confirmed zero and multi-step goals use plain language',()=>{
  const s=L.create(),state=id=>L.questState(s,id,evening)
  assert.equal(state('d_first').label,'未识别')
  assert.equal(state('d_boss').label,'前置未完成')
  L.set(s,'d_first',0,evening)
  assert.equal(state('d_first').label,'未完成')
  assert.equal(L.questState(L.restore(L.backup(s)),'d_first',evening).label,'未完成')
  L.set(s,'d_first',1,evening)
  assert.equal(state('d_first').label,'已完成')
  assert.equal(state('d_boss').label,'未识别')
  L.set(s,'d_wins',2,evening)
  assert.equal(state('d_wins').label,'进行中')
  assert.equal(state('d_wins').detail,'已做 2 次，还差 8 次')
  assert.equal(L.questState(s,'d_first',reset).label,'未识别')
  assert.equal(L.questState(s,'d_wins',reset).label,'前置未完成')
})
test('China game calendar separates three rounds, battle reset and weekly tasks',()=>{
  assert.equal(L.clock(evening).slot,2)
  assert.equal(L.clock(day).slot,0)
  assert.equal(L.clock('2026-12-28T04:00:00Z').slot,1)
  assert.equal(L.clock(day).day,'2026-12-27')
  assert.equal(L.clock(reset).day,'2026-12-28')
  assert.equal(L.clock(day).week,'2026-12-21')
  assert.equal(L.clock(reset).week,'2026-12-28')
  const s=L.create()
  for(const id of ['battle','slot2','d_first','w_wins','x_build']) L.set(s,id,1,evening)
  assert.equal(L.get(s,'d_first',day),1)
  assert.equal(L.get(s,'w_wins',day),1)
  assert.equal(L.get(s,'battle',day),0)
  assert.equal(L.get(s,'slot2',day),0)
  assert.equal(L.get(s,'w_wins',reset),0)
  assert.equal(L.get(s,'x_build',reset),1)
})
test('Christmas has four quests, no repeatable farm, and expires at the CN boundary',()=>{
  assert.equal(L.events(evening).length,4)
  assert.equal(L.events(evening).reduce((n,t)=>n+(t.loot||0),0),37)
  assert.equal(L.events('2026-12-31T15:59:59Z').length,4)
  assert.equal(L.events('2026-12-31T16:00:00Z').length,0)
  assert.equal(L.events('2026-12-23T09:00:00Z').length,0)
  assert.equal(L.farming(evening),false)
  assert.equal(L.farming('2026-12-15T12:00:00Z'),true)
})
test('side weeklies start after their daily prerequisite and stay available across days',()=>{
  for(const [kind,metric] of Object.entries({exercise:'exerciseWin',expedition:'expedition',build:'build',
    cook:'cook',develop:'develop',enhance:'enhance'})){
    const s=L.create(),w='w_'+kind,d='d_'+kind
    const pre=L.task(s,d).prev
    if(pre)L.set(s,pre,L.task(s,pre).max,reset)
    L.record(s,metric,L.task(s,d).max,reset)
    assert.equal(L.get(s,w,reset),0,'first completion must not also count for '+w)
    assert.equal(L.done(s,d,reset),true)
    assert.equal(L.ready(s,L.task(s,w),reset),true)
    const tomorrow='2026-12-29T09:00:00+08:00'
    const imported=L.restore(L.backup(s))
    assert.equal(L.get(imported,d,tomorrow),0)
    L.record(imported,metric,1,tomorrow)
    assert.equal(L.get(imported,w,tomorrow),1,w)
    const next='2027-01-04T03:00:00+08:00'
    assert.equal(L.ready(imported,L.task(imported,w),next),false,w)
    assert.equal(L.get(imported,w,next),0)
  }
})
test('weekly side quests respect Monday rollover and an explicit correction',()=>{
  const s=L.create()
  L.set(s,'d_cook',1,'2026-12-28T02:30:00+08:00')
  const w=L.task(s,'w_cook')
  assert.equal(L.ready(s,w,reset),false)
  L.set(s,'w_cook',2,reset)
  assert.equal(L.ready(s,w,reset),true)
  L.record(s,'cook',1,reset)
  assert.equal(L.get(s,w.id,reset),3)
  assert.equal(L.get(s,'x_cook',reset),1)
  assert.equal(L.ready(s,L.task(s,'w_expedition'),reset),false)
})
test('one manual log updates active overlapping goals, never the next stage retroactively',()=>{
  const s=L.create()
  L.record(s,'win',1,evening)
  assert.equal(L.get(s,'d_first',evening),1)
  assert.equal(L.get(s,'w_wins',evening),1)
  assert.equal(L.get(s,'d_wins',evening),0)
  L.record(s,'expedition',3,evening)
  assert.equal(L.get(s,'x_expedition',evening),3)
  assert.equal(L.get(s,'d_expedition',evening),3)
  L.record(s,'exerciseWin',2,evening)
  assert.equal(L.get(s,'slot2',evening),2)
  assert.equal(L.get(s,'d_exercise',evening),1)
  assert.equal(L.get(s,'d_exercise2',evening),0)
  L.record(s,'exerciseWin',3,evening)
  assert.equal(L.get(s,'d_exercise2',evening),3)
  L.record(s,'kill战列',9,evening)
  assert.equal(L.get(s,'x_bb',evening),9)
  assert.equal(L.get(s,'w_sinks',evening),0)
  L.set(s,'w_wins',20,evening)
  L.record(s,'kill战列',2,evening)
  assert.equal(L.get(s,'w_sinks',evening),2)
  assert.equal(L.get(s,'x_bb',evening),11)
  L.set(s,'x_bb',999,evening)
  assert.equal(L.get(s,'x_bb',evening),25)
})
test('find boss-only ships, enemies by node, equipped random-box ships separately',()=>{
  assert.match(L.findShips('赤城').find(r=>r.code==='3-4').tier,/BOSS点S/)
  assert.ok(L.findShips('列克星敦（cv-2）').some(r=>r.code==='3-4'))
  assert.ok(L.enemy('战列').some(r=>r.code==='7-2' && r.node==='A' && r.min===1))
  assert.equal(L.enemy('战列').some(r=>r.code==='3-4' && r.node==='A'),false)
  assert.ok(L.chestGear('MK6').some(r=>r.stages.includes('E6')))
  assert.ok(L.chestGear('早春').some(r=>r.stages.includes('E5')))
  assert.equal(L.chestGear('测试无掉落').length,0)
})
test('planned loot respects prices, limits, owned items, shortages and different currencies',()=>{
  const s=L.create()
  s.bank['战利品']=37
  s.wish={'战利品|F-4B':4,'战利品|阿尔法反潜武器':1}
  assert.equal(L.budget(s,'战利品').cost,190)
  assert.equal(L.budget(s,'战利品').short,153)
  s.owned['战利品|F-4B']=1
  assert.equal(L.budget(s,'战利品').short,23)
  assert.equal(L.budget(s,'功勋').cost,0)
  assert.ok(L.recommend(s,'反潜').some(row=>row[2]==='阿尔法反潜武器'))
  assert.equal(L.recommend(s,'制空').some(row=>row[2]==='F-4B'),false)
})
test('per-hour expedition returns not inflated by long routes or great successes',()=>{
  const rows=L.expeditions(30,'钢材')
  assert.ok(rows.every(row=>row.minutes<=30 && row.yield>0))
  assert.equal(rows.find(r=>r.id==='1-3').rate,60)
})
test('measured efficiency includes zero-yield sessions and handles no observed drops',()=>{
  let rows=L.compare([{code:'7-4',drops:0,minutes:10,fuel:30,ammo:10},
    {code:'7-4',drops:2,minutes:10,fuel:50,ammo:20},
    {code:'9-2',drops:0,minutes:4,fuel:5,ammo:5}])
  assert.equal(rows[0].perHour,6)
  assert.equal(rows[0].perDrop,55)
  assert.equal(rows[1].perDrop,null)
})
test('import rejects unsafe or invalid content and never imports a run authorization',()=>{
  const s=L.create()
  s.config.map.code='3-4';s.config.map.count=4
  s.selected=['map'];s.exitGame=true;s.bank['战利品']=128
  const back=L.restore(L.backup(s))
  assert.equal(back.config.map.count,4)
  assert.equal(back.bank['战利品'],128)
  assert.equal(back.exitGame,false)
  assert.throws(()=>L.restore('{}'))
  const corrupted=JSON.parse(L.backup(s));corrupted.data.config.map.count=300
  assert.throws(()=>L.restore(JSON.stringify(corrupted)))
  assert.throws(()=>L.restore('{"version":1,"data":{"__proto__":{"polluted":true}}}'))
  assert.equal({}.polluted,undefined)
})
test('plan sends bounded whitelist with explicit exit state only',()=>{
  let s=L.create()
  s.selected=['exercise','map','repair','claim']
  s.config.map.code='3-4'
  const body=L.plan(s)
  assert.equal(body.exitGame,false)
  assert.deepEqual(body.items.map(it=>it.kind),['exercise','map','repair','claim'])
  assert.equal(body.items[1].count,1)
  s.config.map.code='10-1'
  assert.throws(()=>L.plan(s))
})
