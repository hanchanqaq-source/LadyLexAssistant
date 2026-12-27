const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader','day','fitting','sortie'])require('../web/'+name+'.js')
const T=Sortie,L=Lex
const t=Date.parse('2026-12-27T17:00:00+08:00')
const during=Date.parse('2026-12-17T17:00:00+08:00')
const add=(code,drops,minutes,fuel=100)=>({code,drops,minutes,fuel,ammo:50,date:'2026-12-17'})
test('only time spent waiting is added to a rotation and repair fuel is counted once',()=>{
  const s=L.create()
  s.cleared=['7-4','8-5']
  s.sessions=[0,1,2].flatMap(i=>[
    {...add('7-4',4,10,90),wait:i?0:30,repairFuel:240,steel:250,alum:30},
    add('8-5',3,10,110)
  ])
  const restored=L.restore(L.backup(s)),ranking=T.rank(restored)
  assert.equal(ranking.best.code,'8-5')
  assert.equal(T.rank(restored,'cost').best.code,'8-5')
  const row=ranking.rows.find(r=>r.code==='7-4')
  assert.equal(row.wait,30)
  assert.equal(row.minutes,60)
  assert.equal(row.perHour,12)
  assert.equal(row.perDrop,95)
  assert.equal(row.steel,750)
  assert.equal(row.alum,90)
  assert.equal(ranking.best.wait,0)
  s.sessions[0].wait=-1
  assert.throws(()=>L.restore(L.backup(s)))
  s.sessions=[1,2,3].map(()=>({...add('7-4',3,1),wait:60}))
  assert.equal(T.rank(s).best,null)
})
test('progress separates current chapter, selected map, first clear, suppression and unknown entry',()=>{
  const s=L.create()
  assert.equal(T.front(s).code,'')
  s.cleared=['1-1','1-2','3-4']
  s.port.currentMap='4-3';s.port.boss['4-3']=60
  assert.deepEqual(T.front(s),{code:'4-3',done:3,all:44,percent:60,source:'当前海域'})
  s.port.suppressed=['4-3']
  assert.equal(T.front(s).done,3)
  s.cleared.push('4-3');assert.equal(T.front(s).code,'4-4')
  assert.equal(T.front(s).percent,null)
  s.port.currentMap='10-1';assert.equal(T.front(s).code,'10-1')
  s.cleared=CATALOG.maps.map(m=>m.code)
  assert.equal(T.front(s).code,'')
})
test('efficiency includes zero drops, separates scarce observations, ignores locked maps unless push requested',()=>{
  const s=L.create()
  s.cleared=['1-4','7-4','8-5','9-2']
  s.sessions=[add('1-4',22,10),add('8-5',4,10,5),add('7-4',5,10,1000),add('7-4',4,10,1000),add('7-4',0,10,1000),add('8-5',2,10,5),add('8-5',2,10,5),add('9-2',50,1)]
  assert.equal(T.rank(s).best.code,'7-4')
  assert.equal(T.rank(s).best.perHour,18)
  assert.equal(T.rank(s,'cost').best.code,'8-5')
  assert.ok(T.rank(s).rows.every(x=>x.code!=='1-4'))
  s.cleared=['8-5']
  assert.equal(T.rank(s).best.code,'8-5')
  assert.equal(T.rank(s,'rate',true).best.code,'7-4')
  assert.equal(T.rank(s,'rate',true).best.open,false)
  s.sessions=[]
  assert.equal(T.rank(s).best,null)
  assert.equal(T.rank(s).rows[0].code,'8-5')
})
test('bounded fleet rotation never infers health and refuses closed windows or uncleared maps',()=>{
  const s=L.create()
  const cfg={code:'8-5',nodes:2,count:3,formation:'单纵阵',detour:false,teams:[1,3],allowWait:false,logged:0}
  assert.throws(()=>T.rotation(s,cfg,t),/开放/)
  assert.throws(()=>T.rotation(s,cfg,during),/通关/)
  s.cleared=['8-5'];assert.throws(()=>T.rotation(s,cfg,during),/编队/)
  s.fleets[0][0].ship='U-81';s.fleets[2][0].ship='U-47'
  assert.throws(()=>T.rotation(s,cfg,during),/主力/)
  s.port.ships=[{name:'U-81',type:'潜艇',level:100,busy:false,lock:'main'},{name:'U-47',type:'潜艇',level:96,busy:false,lock:'main'}]
  const plan=T.rotation(s,cfg,during)
  assert.deepEqual(plan.rotation.fleets,[1,3])
  assert.equal(plan.items[0].count,3)
  assert.equal(plan.rotation.startAt,0)
  assert.throws(()=>T.rotation(s,{...cfg,nodes:1},during))
  assert.throws(()=>T.rotation(s,{...cfg,logged:50},during))
  s.port.repairs=[{name:'U-81',minutes:10,at:during,needed:true,scrub:'actual'}]
  assert.deepEqual(T.rotation(s,cfg,during).rotation.fleets,[3])
  s.port.repairs[0].name='Ｕ８１'
  assert.deepEqual(T.rotation(s,cfg,during).rotation.fleets,[3])
  assert.equal(T.readiness(s,1,during+600000).startAt,0)
  s.port.repairs.push({name:'U-47',minutes:120,at:during,needed:true,scrub:'actual'})
  assert.throws(()=>T.rotation(s,cfg,during),/休整/)
  assert.equal(T.rotation(s,{...cfg,allowWait:true},during).rotation.startAt,during+600000)
  s.port.repairs[0].scrub='todo'
  assert.throws(()=>T.rotation(s,{...cfg,allowWait:true},during),/休整/)
  s.port.sessionMinutes=240
  assert.throws(()=>T.rotation(s,cfg,during),/休整/)
  const longer=T.rotation(s,{...cfg,allowWait:true},during)
  assert.equal(longer.sessionMinutes,240)
  assert.deepEqual(longer.rotation.fleets,[3])
  assert.equal(longer.rotation.startAt,during+120*60000)
  assert.throws(()=>T.rotation(s,{...cfg,teams:[1,1]},during))
})
test('a confirmed new event needs a real end, expires at midnight cutoff and does not leak consent through backups',()=>{
  const s=L.create()
  s.port.lootEnd=t+600000
  assert.equal(T.windowEnd(s,t),t+600000)
  assert.equal(T.windowEnd(s,t+600001),0)
  assert.equal(L.restore(L.backup(s)).port.lootEnd,0)
  assert.equal(T.windowEnd(s,during),Date.parse('2026-12-18T00:00:00+08:00'))
})
