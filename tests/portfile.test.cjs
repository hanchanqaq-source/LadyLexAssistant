'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
global.window=global
for(const f of ['catalog','arsenal','guide','harbor','model','reader','portfile'])require('../web/'+f+'.js')
const t=Date.parse('2026-12-28T00:20:00+08:00')
function file(){
 const s=Lex.create(),p=s.port
 s.selected=['build','battle'];s.exitGame=true;p.daily.mail=true;p.cap=9;p.sessionMinutes=480
 s.fleets[1][0].ship='胡德';s.fleets[0][0].ship='赤城';p.fleetSource=['observed','observed','manual','manual']
 p.ships=[{name:'胡德',level:76,lock:'main',busy:false,type:'战巡'}]
 p.gear={'F-4B':4};p.gearLocks={'F-4B':'locked'};p.mounted={'F-4B':2}
 p.pendingGear=[{name:'型号待核',qty:2,lock:'locked'}]
 p.expected={ships:1,gear:6};p.seen={ships:t,gear:t}
 return Lex.backup(s)
}
test('port file imports current prices without changing ownership or overwriting newer readings',()=>{
  const raw=Lex.restore(file()),k='战利品|HJP-12型火箭发射器'
  raw.port.quotes[k]={price:120,left:1,at:t}
  raw.port.observed['quote|'+k]=t
  raw.owned[k]=1
  const s=Lex.create()
  const load=now=>PortFile.preview(s,Lex.backup(raw),now).data
  assert.deepEqual(load(t).port.quotes[k],raw.port.quotes[k])
  assert.equal(load(t).owned[k],undefined)
  assert.equal(load(t+8*86400000).port.quotes[k],undefined)
  s.port.quotes[k]={price:100,at:t+1}
  assert.equal(load(t+1).port.quotes[k].price,100)
  raw.port.quotes[k].left=-1
  assert.throws(()=>load(t))
})
test('shared observations belong to the mounted total, never the spare count',()=>{
  const s=Lex.restore(file())
  s.port.sharedMounts=[{ship:'胡德',name:'F-4B',qty:2}]
  const loaded=PortFile.preview(Lex.create(),Lex.backup(s),t)
  assert.equal(loaded.gear,6)
  assert.deepEqual(loaded.data.port.sharedMounts,s.port.sharedMounts)
  assert.equal(loaded.data.port.ships[0].equipped,undefined)
  assert.deepEqual(PortFile.preview(loaded.data,file(),t).data.port.sharedMounts,[])
})
test('inventory import keeps an existing hold and accepts only explicit, known activities',()=>{
  const src=Lex.restore(file()),dest=Lex.restore(file())
  const preview=()=>PortFile.preview(dest,Lex.backup(src),t).data.port.ships[0]
  dest.port.ships[0].busy=true
  assert.equal(preview().busy,true)
  Object.assign(src.port.ships[0],{busy:true,activity:'远征中'})
  assert.equal(preview().activity,'远征中')
  src.port.ships[0].busy=false
  assert.throws(preview)
  Object.assign(src.port.ships[0],{busy:true,activity:'未知'})
  assert.throws(preview)
})
test('warns before a snapshot hides a protected hull or equipment, lowers a level, or replaces newer readings',()=>{
  const dest=Lex.restore(file()),before=Lex.backup(dest),src=Lex.restore(file())
  assert.deepEqual(PortFile.preview(dest,file(),t).warnings,[])
  src.port.seen.gear=t-60000
  src.port.ships[0].level=13
  src.port.gearLocks['F-4B']='open'
  const check=()=>PortFile.preview(dest,Lex.backup(src),t).warnings.join(' ')
  assert.match(check(),/较新/)
  assert.match(check(),/等级.*胡德/)
  assert.match(check(),/装备.*F-4B/)
  src.port.ships[0].lock='copy'
  assert.match(check(),/锁定舰船.*胡德/)
  assert.equal(Lex.backup(dest),before)
})
test('a new survey retains the actual kit the user confirmed and reports conflicting observations',()=>{
  const s=Lex.restore(file()),src=Lex.restore(file())
  Object.assign(s.port.ships[0],{level:75,verifiedGear:true,keepKit:true,slots:1,equipped:['美国三联14英寸炮']})
  Object.assign(src.port.ships[0],{equipped:['F-4B'],slots:1})
  const before=Lex.backup(s)
  const r=PortFile.preview(s,Lex.backup(src),t)
  assert.equal(r.data.port.ships[0].level,76)
  assert.equal(r.data.port.ships[0].verifiedGear,true)
  assert.equal(r.data.port.ships[0].keepKit,true)
  assert.deepEqual(r.data.port.ships[0].equipped,['美国三联14英寸炮'])
  assert.ok(r.warnings.some(x=>x.includes('保留原装')&&x.includes('胡德')))
  assert.equal(r.delta.kits,1)
  assert.equal(r.delta.levels,1)
  assert.equal(r.delta.added,0)
  assert.equal(Lex.backup(s),before)
  assert.equal(PortFile.preview(Lex.create(),before,t).data.port.ships[0].verifiedGear,false)
})
test('same-name protected copies require an explicit one-to-one association in a full survey',()=>{
  const s=Lex.restore(file()),src=Lex.restore(file())
  for(const port of [s.port,src.port]){
    port.ships.push(...[1,1].map(level=>({name:'胡德',type:'战巡',level,busy:false,lock:'copy'})))
    port.expected.ships=3
  }
  Object.assign(s.port.ships[1],{trainCopy:true,keepKit:true,slots:1,equipped:['美国三联14英寸炮']})
  s.port.ships[2].trainCopy=true
  const raw=Lex.backup(src),before=Lex.backup(s)
  const unresolved=PortFile.preview(s,raw,t)
  assert.deepEqual(unresolved.unresolved.map(x=>x.i),[1,2])
  assert.deepEqual(unresolved.unresolved[0].candidates,[1,2])
  assert.throws(()=>PortFile.preview(s,raw,t,{1:1,2:1}),/重复|同一/)
  assert.throws(()=>PortFile.preview(s,raw,t,{1:0}),/身份|锁定/)
  const resolved=PortFile.preview(s,raw,t,{1:2,2:1})
  assert.equal(resolved.unresolved.length,0)
  assert.equal(resolved.data.port.ships[2].trainCopy,true)
  assert.equal(resolved.data.port.ships[2].keepKit,true)
  assert.ok(!resolved.data.port.ships[1].keepKit)
  assert.equal(Lex.backup(s),before)
})
test('a pre-build reading cannot release reserved blueprints or replace the local reserve',()=>{
 const src=Lex.restore(file()),dest=Lex.create()
 Object.assign(dest.port,{buildReserve:5,buildHeld:3,buildRequestedAt:t,items:{建造图纸:12}})
 src.port.items['建造图纸']=99
 const readAt=at=>{
   src.port.observed['item|建造图纸']=at
   return PortFile.preview(dest,Lex.backup(src),t+900).data.port
 }
 for(const at of [t-1,t]){
   const p=readAt(at)
   assert.equal(p.items['建造图纸'],12)
   assert.equal(p.buildHeld,3)
   assert.equal(p.observed['item|建造图纸'],undefined)
 }
 const p=readAt(t+200)
 assert.equal(p.items['建造图纸'],99)
 assert.equal(p.buildReserve,5)
 assert.equal(p.buildRequestedAt,t)
})
test('only live timers and current attempt counters enter a port file, intent and fast budget stay local',()=>{
  const s=Lex.restore(file()),dest=Lex.create()
  s.port.limits={battle:5,exercise:2}
  s.port.observed={'limit|battle':t,'limit|exercise':t,'repair|大井':t,'repair|海伦娜':t}
  s.port.repairs=['大井','海伦娜'].map((name,i)=>({name,at:t,minutes:i?44:3,scrub:'actual',needed:true}))
  const data=x=>PortFile.preview(dest,Lex.backup(s),x).data.port
  assert.equal(data(t).limits.battle,5)
  assert.equal(data(t).limits.exercise,2)
  assert.deepEqual(data(t+360000).repairs.map(r=>[r.name,r.needed]),[['海伦娜',false]])
  assert.equal(data(t+360000).cap,0)
  assert.deepEqual(data(t+13*3600000).repairs,[])
  assert.equal(data(t+13*3600000).observed['limit|exercise'],undefined)
  assert.equal(data(t+24*3600000).observed['limit|battle'],undefined)
  dest.port.repairs=[{name:'海伦娜',at:t+60000,minutes:8,scrub:'actual',needed:false}]
  assert.equal(data(t+90000).repairs[0].minutes,8)
})
test('a daily core quest carries its enemy with the count, respects manual targets and expires at the task reset',()=>{
 const src=Lex.restore(file()),dest=Lex.create()
 Lex.chooseEnemy(src,'d_enemy0','轻母',t)
 Lex.set(src,'d_enemy0',6,t)
 src.port.observed['task|d_enemy0']=t
 const importAt=at=>PortFile.preview(dest,Lex.backup(src),at).data
 assert.equal(Lex.task(importAt(t),'d_enemy0',t).enemy,'轻母')
 assert.equal(Lex.get(importAt(t),'d_enemy0',t),6)
 assert.equal(Lex.task(importAt(t+3*3600000),'d_enemy0',t+3*3600000).enemy,undefined)
 Lex.chooseEnemy(dest,'d_enemy0','航母',t)
 assert.equal(Lex.task(importAt(t),'d_enemy0',t).enemy,'航母')
 assert.equal(Lex.get(importAt(t),'d_enemy0',t),0)
})
test('a port file only replaces chosen inventory data, preserving user plans, flags and drafts',()=>{
 const s=Lex.create();s.fleets[0][0].ship='大黄蜂';s.port.stocks[0]=123;s.port.ships=[{name:'胡德',level:75,lock:'main',busy:false,type:'战巡',skill:3,verifiedGear:true}]
 const before=Lex.backup(s),a=PortFile.preview(s,file(),t)
 assert.equal(a.ships,1);assert.equal(a.gear,6)
 assert.equal(a.data.port.ships[0].level,76)
 assert.equal(a.data.port.ships[0].skill,3)
 assert.equal(a.data.port.ships[0].verifiedGear,false)
 assert.equal(a.data.port.stocks[0],123)
 assert.deepEqual(a.data.selected,s.selected)
 assert.equal(a.data.fleets[0][0].ship,'大黄蜂')
 assert.equal(a.data.fleets[1][0].ship,'胡德')
 assert.deepEqual(a.data.port.fleetSource,['manual','observed','manual','manual'])
 assert.equal(a.data.port.cap,0);assert.equal(a.data.port.daily.mail,false)
 assert.equal(a.data.port.sessionMinutes,45)
 assert.equal(a.data.exitGame,false)
 assert.equal(Lex.backup(s),before)
 const gear=PortReader.summary(a.data,t).find(v=>v.id==='gear')
 assert.equal(gear.gap,0);assert.equal(gear.state,'partial')
})
test('invalid, incomplete, uncounted or future files cannot wipe any group',()=>{
 for(const change of [p=>p.gearLocks['F-4B']='garbage',p=>p.ships=[],p=>p.expected.gear=1,p=>p.seen.ships=t+86400000,p=>p.expected={},p=>p.mounted['F-4B']=-2,p=>p.fleetSource=[1,2,3,4]]){
   const s=Lex.restore(file());change(s.port)
   assert.throws(()=>PortFile.preview(Lex.create(),Lex.backup(s),t))
 }
})
test('only stamped current quest observations are imported. Progress never regresses',()=>{
 const s=Lex.create(),src=Lex.restore(file())
 for(const [k,n] of [['d_first',1],['d_expedition',1],['x_expedition',4],['d_cook',0]]) {
   Lex.set(src,k,n,t)
   src.port.observed['task|'+k]=t
 }
 delete src.port.observed['task|d_first']
 Lex.set(s,'d_expedition',3,t)
 const v=PortFile.preview(s,Lex.backup(src),t)
 assert.equal(v.tasks,2)
 assert.equal(Lex.get(v.data,'x_expedition',t),4)
 assert.equal(Lex.get(v.data,'d_first',t),0)
 assert.equal(Lex.get(v.data,'d_expedition',t),3)
 assert.equal(Lex.questState(v.data,'d_cook',t).key,'pending')
 const next=PortFile.preview(s,Lex.backup(src),t+4*3600000)
 assert.equal(next.tasks,1)
 assert.equal(Lex.questState(next.data,'d_cook',t+4*3600000).key,'unknown')
})
test('imports verified recent expedition teams and loot, retaining local order and preferences',()=>{
 const src=Lex.restore(file()),p=src.port,local=Lex.create()
 p.chapter=6;p.teams=4;p.leaders=[10,20,30,40]
 p.assigned=[{team:6,id:'1-2'}]
 p.returns=[{team:6,id:'1-2',at:t,great:true,stocks:[0,45,45,0],item:'快修',qty:1}]
 for(const k of ['leader|0','leader|1','leader|2','leader|3','chapter|chapter','bank|战利品','current|current','clear|1-1','disks|磁盘','task|sign','task|slot0'])p.observed[k]=t
 src.bank.战利品=340;src.cleared=['1-1','3-4'];p.currentMap='1-2';p.disks=7
 Lex.set(src,'sign',1,t);Lex.set(src,'slot0',4,t)
 const a=PortFile.preview(local,Lex.backup(src),t).data
 assert.equal(a.port.chapter,6)
 assert.deepEqual(a.port.leaders,p.leaders)
 assert.equal(a.port.teams,4)
 assert.equal(a.port.assigned.length,0)
 assert.deepEqual(a.port.returns,p.returns)
 assert.equal(a.bank.战利品,340);assert.equal(a.port.disks,7)
 assert.deepEqual(a.cleared,['1-1'])
 assert.equal(a.port.currentMap,'1-2')
 assert.equal(Lex.get(a,'slot0',t),4)
 assert.equal(Harbor.stateOf(a,'sign',t),'done')
 assert.equal(PortFile.preview(a,Lex.backup(src),t).data.port.returns.length,1)
 p.returns[0].item='whatever'
 assert.throws(()=>PortFile.preview(a,Lex.backup(src),t))
})
