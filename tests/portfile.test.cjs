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
