const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const moduleName of ['catalog','guide','harbor','model','reader','day','fitting','sortie'])require('../web/'+moduleName+'.js')
const H=Harbor,L=Lex,D=DayPlan,T=Sortie,C=CATALOG
const t=Date.parse('2026-12-27T17:00:00+08:00')
test('7-4 route hints use one completed trip, never previous loops or unlocks',()=>{
  const record=(trail,code='7-4',n=trail.split('→').length)=>'2026-12-27 16:55:00 · '+code+'已结束，尚未通关 · 战斗 '+n+' 场 · 推测战斗点 '+trail
  const s={runs:[record('B→E→D→E→D')],port:H.create(),cleared:[]}
  const saved=JSON.stringify(s)
  assert.match(T.recent(s,t).trace,/B→E→D→E→D.*同次.*两场.*D/)
  assert.equal(JSON.stringify(s),saved)
  s.runs.unshift(record('B→E→D'))
  assert.match(T.recent(s,t).trace,/本次.*1.*D/)
  assert.doesNotMatch(T.recent(s,t).trace,/两场/)
  s.runs.unshift(record('A→C→D→K→J'))
  assert.match(T.recent(s,t).trace,/G→L/)
  s.runs.unshift(record('B→?→M','2-6'))
  assert.match(T.recent(s,t).trace,/B→待核对→M/)
  assert.doesNotMatch(T.recent(s,t).trace,/G→L/)
  for(const suspect of [record('B→D→D','7-4',4),record('D→D','8-1'),record('D→<img>'),record('D→Z'),record('?→?')]){
    assert.equal(T.recent({runs:[suspect]},t).trace,undefined)
  }
})
test('last trip and estimated bath finish are local hints only, with rollover and stale result protection',()=>{
  const trip='2026-12-27 23:30:00 · 2-5已结束，尚未通关 · 战斗 5 场 · 燃料耗尽，已回港 · 尝试迂回 1 次'
  const bath='2026-12-27 23:50:00 · 已安排自然入浴，最早约25分钟结束，未使用快修'
  const now=Date.parse('2026-12-27T23:53:00+08:00')
  const s={runs:[bath,trip],cleared:[],port:H.create()}
  const before=JSON.stringify(s)
  assert.deepEqual(T.recent(s,now),{trip:'2-5 · 未通关 · 5 场 · 迂回尝试 1 次 · 燃料耗尽',bath:'浴场最早约明天 00:15 结束'})
  assert.equal(T.recent(s,now+30*60000).bath,'预计已到出浴时间，请核对舰况')
  assert.equal(JSON.stringify(s),before)
  assert.deepEqual(T.recent(s,now+25*3600000),{trip:'',bath:''})
  s.runs.unshift('2026-12-27 23:51:00 · 没有待入浴舰船，未使用快修')
  assert.equal(T.recent(s,now).bath,'浴场最早约明天 00:15 结束')
  s.runs.unshift('2026-12-27 23:52:00 · 2-5已核实通关，回到母港 · 战斗 3 场 · 尝试迂回 2 次')
  assert.equal(T.recent(s,now).trip,'2-5 · 已通关 · 3 场 · 迂回尝试 2 次')
  const combined='2026-12-27 23:51:00 · 日常 · 已回到母港｜已检查6页，已安排自然入浴（最早约 2026-12-28 00:15 结束），已领任务奖励2项'
  s.runs=[combined,trip]
  assert.equal(T.recent(s,now).bath,'浴场最早约明天 00:15 结束')
  assert.equal(T.recent(s,now+25*60000).bath,'预计已到出浴时间，请核对舰况')
  for(const invalid of ['2026-12-32 00:15','2026-12-28 00:xx','2026-12-31 00:15','2026-12-27 19:00']){
    s.runs=[combined.replace('2026-12-28 00:15',invalid)]
    assert.equal(T.recent(s,now).bath,'')
  }
  s.runs=[combined.replace('（最早约 2026-12-28 00:15 结束）',''),bath]
  assert.equal(T.recent(s,now).bath,'')
  s.runs=[trip+'<b>',bath.replace('25分钟','99999分钟'),bath.replace('12-27','12-29')]
  assert.deepEqual(T.recent(s,now),{trip:'',bath:''})
})
test('a later glance at a different bath timer cannot postpone a scheduled ship check',()=>{
  const early='2026-12-26 10:22:14 · 日常 · 中断｜已检查6页，已安排自然入浴（最早约 2026-12-26 10:43 结束），已续派'
  const later='2026-12-26 10:25:16 · 日常 · 已回港｜浴场还有舰船（最早约 2026-12-26 11:18 结束）'
  const trip='2026-12-26 10:21:00 · 2-5已结束，尚未通关 · 战斗 2 场'
  const s={runs:[later,trip,early]}
  const now=Date.parse('2026-12-26T10:28:00+08:00')
  assert.equal(T.recent(s,now).bath,'浴场最早约10:43 结束')
  assert.equal(T.recent(s,now+16*60000).bath,'预计已到出浴时间，请核对舰况')
  s.runs.unshift(later.replace('10:25:16','10:45:03'))
  assert.equal(T.recent(s,now+18*60000).bath,'浴场最早约11:18 结束')
  s.runs=[later,'2026-12-26 10:22:14 · 已安排自然入浴，最早约14分钟结束，未使用快修']
  assert.equal(T.recent(s,now).bath,'浴场最早约10:36 结束')
})
test('a fresh clearance opens the next gap in the atlas without changing the pinned main route or farming map',()=>{
  const s=L.create()
  s.port.currentMap='7-4'
  s.runs=['2026-12-27 16:50:00 · 2-5已核实通关，回到母港 · 战斗 4 场 · 尝试迂回 3 次']
  assert.equal(T.afterClear(s,'',t),'')
  s.cleared=C.maps.filter(m=>m.code!=='2-6'&&C.maps.indexOf(m)<C.maps.findIndex(v=>v.code==='7-4')).map(m=>m.code)
  const before=JSON.stringify(s)
  assert.equal(T.afterClear(s,'',t),'2-6')
  assert.equal(T.afterClear(s,'2-5',t),'2-6')
  assert.equal(T.afterClear(s,'2-6',t),'')
  assert.equal(T.afterClear(s,'',t+86400000),'')
  assert.equal(JSON.stringify(s),before)
  s.cleared.push('2-6')
  assert.equal(T.afterClear(s,'2-6',t),'7-4')
  s.cleared=C.maps.map(m=>m.code)
  assert.equal(T.afterClear(s,'2-6',t),'2-6')
})
test('sortie selects equipped locked members, keeps unknown readings separate and rejects stale or blocked teams',()=>{
  const s={port:H.create(),cleared:[],fleets:Array.from({length:4},()=>Array.from({length:6},()=>({ship:''})))}
  for(let j=0;j<6;j++){
    const v={name:'测试舰'+j,type:'航母',level:87,lock:'main',slots:4,busy:false,equipped:['烈风','烈风','F4U-7','F4U-7']}
    s.fleets[2][j].ship=v.name;s.port.ships.push(v)
    Fitting.observeMounts(s.port,v,2,j,['烈风',null,'F4U-7','F4U-7'],t)
  }
  const read=()=>T.crews(s,'2-5',t)
  assert.equal(read()[0].team,3)
  assert.equal(read()[0].ready,true)
  assert.equal(read()[0].seen,18)
  assert.equal(read()[0].matched,0)
  for(let i=0;i<6;i++)Fitting.observeMounts(s.port,s.port.ships[i],2,i,['烈风',null,'F4U-7','F4U-7'],t,true)
  assert.equal(read()[0].matched,6,'count only additional slots covered by a complete loadout check')
  assert.equal(read()[0].seen,18)
  Fitting.observeMounts(s.port,s.port.ships[0],2,0,['烈风',null,'F4U-7','F4U-7'],t)
  assert.equal(read()[0].matched,5,'a new unverified scan replaces prior evidence')
  assert.equal(read()[0].expected,24)
  assert.equal(T.crews(s,'2-5',t+3600001)[0].ready,false)
  const v=s.port.ships[0]
  v.busy=true;assert.equal(read().some(c=>c.ready),false);v.busy=false
  s.port.repairs=[{name:v.name,at:t,minutes:20,needed:true,substitute:false,scrub:'actual'}]
  assert.equal(read().some(c=>c.ready),false)
  s.port.repairs=[]
  v.lock='copy';assert.equal(read().some(c=>c.ready),false);v.lock='main'
  v.sighting.gear[1]='海毒牙';assert.equal(read().some(c=>c.ready),false)
  v.sighting.gear[1]=null
  assert.equal(T.crews(s,'2-6',t).some(c=>c.ready),false)
  s.cleared.push('2-5')
  assert.equal(read().some(c=>c.ready),false)
})
test('the third fleet can be prepared without taking a ship from the other three',()=>{
  const s=L.create(),p=s.port
  p.ships=[]
  p.fleetSource.fill('observed')
  const give=(name,type,level=90,gear)=>{
    gear=gear||({战列:['德国双联406毫米炮','德国双联406毫米炮'],战巡:['德国双联406毫米炮','德国双联406毫米炮'],驱逐:['通用鱼雷','改良型声纳'],航母:['烈风','天河']})[type]
    p.ships.push({name,type,level,slots:gear.length,equipped:gear,lock:'main',refit:'none',busy:false})
  }
  for(let j=0;j<4;j++)for(let i=0;i<6;i++){
    const n='示例'+j+'号'+i
    s.fleets[j][i].ship=n
    give(n,j===0&&i===0?'战巡':j===2&&[1,3].includes(i)?'航母':'重巡',96,['烈风','天河'])
  }
  give('替补甲','战巡')
  give('替补乙','战列')
  give('替补丙','战列')
  give('替补丁','驱逐',85,['改良型声纳','刺猬弹深弹投射器'])
  const old=JSON.stringify(s)
  const a=T.assemble(s,'2-6',t)
  assert.equal(a.fleet,3)
  assert.deepEqual(a.roster.map(v=>v.name),['替补甲','示例2号1','替补乙','示例2号3','替补丁','替补丙'])
  assert.equal(JSON.stringify(s),old)
  const spare=L.create()
  Object.assign(spare,JSON.parse(old))
  for(const v of spare.port.ships)if(v.type==='重巡')v.equipped=['英国双联8英寸炮','英国双联8英寸炮']
  spare.port.ships.push({name:'替补航母',type:'航母',level:90,slots:2,equipped:['烈风','天河'],lock:'main',refit:'none',busy:false})
  const swap=T.cover(spare,'2-5',1,t)
  assert.equal(swap.roster[1].name,'替补航母')
  assert.equal(swap.roster.filter((q,j)=>q.name!==swap.before[j].name).length,1)
  assert.equal(T.cover(spare,'2-5',7,t),null)
  const substitute=spare.port.ships.at(-1)
  for(const [name,level,busy,lock] of [['替补二',82,false,'main'],['修理中',100,true,'main'],['副本',105,false,'copy']]){
    spare.port.ships.push({...substitute,name,level,busy,lock})
  }
  assert.deepEqual(Array.from(T.reliefs(spare,'2-5',1,t),p=>p.roster[1].name),['替补航母','替补二'])
  const snapshot=JSON.stringify(spare)
  const rotated=JSON.parse(snapshot)
  const note={regroup:true,kind:'team',team:3,preflight:'2-5',
    ships:swap.roster.map((v,position)=>({...v,position})),
    resting:[{...swap.before[1],position:1,hp:'42/53'}]}
  for(const bad of [{regroup:false},{team:1},{resting:[{...note.resting[0],hp:'53/53'}]},
    {resting:[{...note.resting[0],hp:'?'}]},{resting:[{...note.resting[0],name:'副本'}]},
    {resting:[{...note.resting[0],position:4}]},{resting:note.resting.concat(note.resting)}]){
    assert.deepEqual(T.observeRelieved(rotated,{...note,...bad},t),[])
    assert.equal(T.unavailable(rotated,t).length,0)
  }
  assert.deepEqual(T.observeRelieved(rotated,note,t),[swap.before[1].name])
  assert.equal(JSON.stringify(rotated),snapshot,'fresh damage only affects live suggestions')
  rotated.fleets[2][1].ship='替补航母'
  assert.equal(T.cover(rotated,'2-5',1,t+1000).roster[1].name,'替补二')
  assert.equal(T.cover(rotated,'2-5',1,t+15*60000).roster[1].name,swap.before[1].name)
  const occupied='替补暂不可用 · 替补航母 · 修理中'
  for(const invalid of [occupied+'待核对','上次 '+occupied,occupied.replace('替补航母','副本'),occupied.replace('修理中','未知')])
    assert.equal(T.observeBusy(spare,invalid,t),false)
  assert.equal(T.observeBusy(spare,occupied,t),true)
  assert.equal(T.cover(spare,'2-5',1,t).roster[1].name,'替补二')
  assert.deepEqual(Array.from(T.unavailable(spare,t)),['替补航母（修理中）'])
  assert.equal(T.unavailable(JSON.parse(snapshot),t).length,0,'imported history cannot exclude ships')
  assert.equal(JSON.stringify(spare),snapshot,'only affects the live recommendation')
  assert.equal(T.cover(spare,'2-5',1,t+15*60000).roster[1].name,'替补航母')
  const storage=new Map(),local={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  const live=()=>JSON.parse(snapshot)
  const first=live()
  T.connectHolds(first,local,t)
  assert.equal(T.observeBusy(first,occupied,t),true)
  assert.equal(storage.size,1)
  const raw=[...storage.values()][0]
  assert(!raw.includes('equipped')&&!raw.includes('fleets')&&!raw.includes('hp'))
  first.port=live().port
  assert.equal(T.cover(first,'2-5',1,t+10).roster[1].name,'替补二','updating unrelated port data must not erase the hold')
  const resumed=live()
  T.connectHolds(resumed,local,t+120000)
  assert.equal(T.cover(resumed,'2-5',1,t+120000).roster[1].name,'替补二','resume remaining time without resetting it')
  assert.equal(T.nextReview(resumed,t+120000),13)
  assert.equal(T.cover(resumed,'2-5',1,t+900000).roster[1].name,'替补航母','original expiry applies')
  assert.equal(storage.size,0)
  const damage=live()
  T.connectHolds(damage,local,t)
  assert.deepEqual(T.observeRelieved(damage,note,t),[swap.before[1].name])
  const renewed=live()
  T.connectHolds(renewed,local,t+60000)
  assert.match(T.unavailable(renewed,t+60000)[0],/换下时耐久未满/)
  T.clearHolds(renewed)
  assert.equal(T.unavailable(renewed,t+60000).length,0)
  assert.equal(storage.size,0)
  for(const bad of ['{','{}','[null]',raw.replace('修理中','已毕业'),raw.replace('替补航母','副本')]){
    const clean=live()
    T.connectHolds(clean,{...local,getItem:()=>bad},t+1000)
    assert.deepEqual(T.unavailable(clean,t+1000),[])
  }
  for(const conflict of ['copy','level','duplicate','future','stale']){
    const clean=live(),ship=clean.port.ships.find(v=>v.name==='替补航母')
    if(conflict==='copy')ship.lock='copy'
    if(conflict==='level')ship.level++
    if(conflict==='duplicate')clean.port.ships.push({...ship})
    const at=conflict==='future'?t-1:conflict==='stale'?t+900000:t
    T.connectHolds(clean,{...local,getItem:()=>raw},at)
    assert.deepEqual(T.unavailable(clean,at),[],conflict)
  }
  const broken=live()
  T.connectHolds(broken,{getItem(){throw Error('unavailable')},setItem(){throw Error('full')}},t)
  assert.equal(T.observeBusy(broken,occupied,t),true)
  assert.equal(T.cover(broken,'2-5',1,t+10).roster[1].name,'替补二')
  assert.equal(T.reliefs(spare,'2-6',1,t).length,0,'route needs a different flagship')
  spare.port.ships.splice(-3)
  assert.equal(T.surface(spare,'2-5',t),null,'keep two carriers')
  const lead=JSON.parse(JSON.stringify(spare))
  const bc=lead.port.ships.find(v=>v.name==='替补甲')
  assert.equal(T.lead(lead,'2-5',t),null,'a pair of guns is not enough for the new flagship')
  Object.assign(bc,{slots:4,equipped:['德国双联406毫米炮','德国双联406毫米炮','德国双联406毫米炮','91式穿甲弹']})
  const head=T.lead(lead,'2-5',t)
  assert.equal(head.roster[0].type,'战巡')
  assert.equal(head.roster[0].name,bc.name)
  assert.equal(head.roster.filter((r,i)=>r.name!==head.before[i].name).length,1)
  assert.equal(T.lead(lead,'2-6',t),null)
  bc.busy=true
  assert.equal(T.lead(lead,'2-5',t),null)
  const mixed=JSON.parse(JSON.stringify(spare))
  const third=mixed.port.ships.filter(v=>v.name.startsWith('示例2号'))
  for(const i of [1,3])Object.assign(third[i],{slots:3,equipped:['烈风','烈风','天河']})
  Object.assign(third[2],{type:'航母',equipped:['烈风','天河']})
  const gun={...substitute,name:'备用战列',type:'战列',slots:4,equipped:['德国双联406毫米炮','德国双联406毫米炮','德国双联406毫米炮','91式穿甲弹']}
  mixed.port.ships.push(gun)
  const backup=JSON.stringify(mixed)
  const surface=T.surface(mixed,'2-5',t)
  assert.equal(surface.fleet,3)
  assert.equal(surface.roster[2].name,gun.name)
  assert.equal(surface.roster.filter((r,i)=>r.name!==surface.before[i].name).length,1)
  assert.equal(JSON.stringify(mixed),backup)
  assert.equal(T.surface(mixed,'2-6',t),null)
  for(const bad of [{busy:true},{level:74},{lock:'copy'},{equipped:Array(4).fill('德国双联406毫米炮')},{equipped:['91式穿甲弹','91式穿甲弹','91式穿甲弹','91式穿甲弹']}]){
    const copy=JSON.parse(backup)
    Object.assign(copy.port.ships.at(-1),bad)
    assert.equal(T.surface(copy,'2-5',t),null)
  }
  mixed.fleets[0][1].ship=gun.name
  assert.equal(T.surface(mixed,'2-5',t),null,'leave the other three fleets alone')
  const oldSet=JSON.parse(old)
  oldSet.fleets[2].forEach((slot,i)=>slot.ship=a.roster[i].name)
  oldSet.port.ships.push({...substitute})
  assert.equal(T.cover(oldSet,'2-6',1,t).roster[1].name,'替补航母')
  assert.equal(T.cover(oldSet,'7-4',1,t).roster[1].name,'替补航母')
  assert.equal(T.cover(oldSet,'7-5',1,t).roster[1].name,'替补航母')
  assert.equal(T.assemble(s,'7-5',t).fleet,3)
  for(const [i,r] of a.roster.entries()){
    const v=oldSet.port.ships.find(x=>x.name===r.name)
    Fitting.observeMounts(oldSet.port,v,2,i,[...v.equipped,null,null],t,true)
  }
  const ready=code=>T.crews(oldSet,code,t).find(c=>c.team===3)
  for(const code of ['2-6','7-4','7-5'])assert.equal(ready(code).ready,true)
  {
    const north=structuredClone(oldSet)
    assert.equal(T.shortNorth(north,'2-6',t),null)
    const v={name:'短线旗舰',level:101,type:'重巡',lock:'main',refit:'none',busy:false,slots:4,
      equipped:['英国双联8英寸炮','英国双联8英寸炮','英国双联8英寸炮','91式穿甲弹']}
    north.port.ships.push(v)
    assert.equal(T.shortNorth(north,'7-4',t),null)
    for(const key of ['busy','lock','level','equipped']){
      const save=v[key]
      v[key]=({busy:true,lock:'copy',level:74,equipped:['英国双联8英寸炮','91式穿甲弹','91式穿甲弹','91式穿甲弹']})[key]
      assert.equal(T.shortNorth(north,'2-6',t),null,key)
      v[key]=save
    }
    const armored={...v,name:'候选装母',type:'装母',level:104,equipped:['烈风','烈风','天河','天河']}
    north.port.ships.push(armored)
    assert.equal(T.shortNorth(north,'2-6',t).roster[0].name,armored.name)
    armored.equipped=Array(4).fill('天河')
    assert.equal(T.shortNorth(north,'2-6',t).roster[0].name,v.name)
    north.port.ships.pop()
    const before=JSON.stringify(north)
    const plan=T.shortNorth(north,'2-6',t)
    assert.equal(plan.roster[0].name,v.name)
    assert.deepEqual(plan.roster.slice(1).map(x=>x.name),plan.before.slice(1).map(x=>x.name))
    assert.equal(JSON.stringify(north),before)
    north.fleets[2][0].ship=v.name
    Fitting.observeMounts(north.port,v,2,0,v.equipped,t,true)
    assert.equal(T.shortNorth(north,'2-6',t),null)
    assert.equal(T.crews(north,'2-6',t).find(x=>x.team===3).ready,true)
    assert.equal(T.crews(north,'7-4',t).find(x=>x.team===3).ready,false)
    const next=T.cover(north,'2-6',1,t)
    assert.equal(next.roster[0].name,v.name)
    assert.equal(next.roster[1].name,'替补航母')
    assert.equal(T.assemble(north,'7-4',t).roster[0].type,'战巡')
  }
  const escort=oldSet.port.ships.find(r=>r.name==='替补丁')
  escort.equipped=['四联533毫米鱼雷','四联533毫米鱼雷']
  Fitting.observeMounts(oldSet.port,escort,2,4,[...escort.equipped,null,null],t,true)
  for(const code of ['2-6','7-4','7-5']){
    assert.match(ready(code).issues.join(''),/反潜/)
    assert.equal(ready(code).ready,false)
  }
  assert.equal(T.cover(oldSet,'7-5',1,t),null)
  assert.equal(T.cover(oldSet,'7-4',1,t),null,'protect anti-submarine role')
  spare.port.ships.at(-1).equipped=['烈风','烈风']
  assert.equal(T.cover(spare,'2-5',1,t),null)
  spare.port.ships.at(-1).lock='copy'
  assert.equal(T.cover(spare,'2-5',1,t),null)
  p.ships.at(-1).busy=true
  assert.equal(T.assemble(s,'7-4',t),null)
  p.ships.at(-1).busy=false
  p.ships.at(-1).lock='copy'
  assert.equal(T.assemble(s,'2-6',t),null)
  p.ships.at(-1).lock='main'
  p.mapLocks['2-6']='2-5'
  assert.equal(T.assemble(s,'2-6',t),null)
  s.cleared.push('2-5')
  p.fleetSource[0]='manual'
  assert.equal(T.assemble(s,'2-6',t),null)
})
test('construction sources are normal hulls with a known clock, never a blind complement of the roster',()=>{
  assert.ok(Object.keys(C.buildable).length>=190)
  assert.equal(C.buildable['赤城'],undefined)
  assert.ok(C.buildable['U-505'])
  assert.equal(D.recipeFor('U-505'),'low')
  assert.equal(D.recipeFor('U-96'),'small')
  assert.equal(D.recipeFor('H43'),'large')
  assert.equal(D.recipeFor('大凤'),'carrier')
  const p=H.create()
  assert.deepEqual(D.draw(p).pending,[])
  assert.equal(D.draw(p).target,null)
  p.wishes=['U-505','U-96']
  assert.equal(D.draw(p).target.name,'U-505')
  assert.deepEqual(D.draw(p).target.cost,[30,30,60,30])
  p.ships=[{name:'U-505',lock:'copy'}]
  assert.equal(D.draw(p).target.name,'U-96')
  D.rememberShips(p)
  p.ships=[]
  assert.equal(D.draw(p).target.name,'U-96')
  p.album.push('U-96')
  assert.equal(D.draw(p).target,null)
})
test('missing evidence, unknown names and insufficient reserves never dispatch a draw',()=>{
  const s=L.create(),p=s.port
  p.wishes=['U-505'];p.items['建造图纸']=10;p.stocks=[900,900,900,900]
  p.pursue=true
  assert.equal(D.drawRequest(s,t).name,'U-505')
  assert.equal(D.drawRequest(s,t).count,1)
  p.buildRequestedAt=t
  assert.equal(D.drawRequest(s,t),null)
  p.buildRequestedAt=0;p.buildReserve=10
  assert.equal(D.drawRequest(s,t),null)
  p.buildReserve=1;p.stocks[2]=59
  assert.equal(D.drawRequest(s,t),null)
  p.stocks[2]=null
  assert.equal(D.drawRequest(s,t),null)
  for(const bad of [{wishes:['赤城']},{album:['no such card']},{wishes:['U-505','U-505']},{pursue:2},{skipSubs:0},{sortieCap:501},{sortieCap:-1},{sortieCap:'500'},{sortieCap:0.5}]){
    assert.throws(()=>H.read({...H.create(),...bad}))
  }
  assert.deepEqual(H.read({}).wishes,[])
  assert.equal(H.read({}).sortieCap,0)
  assert.equal(H.read({sortieCap:500}).sortieCap,500)
})
test('a single map, main progress and filling old gaps choose different starts and honour prerequisites',()=>{
  const s=L.create()
  s.port.currentMap='7-4'
  s.port.mapLocks={'7-5':'7-4','8-1':'7-5','2-6':'2-5'}
  s.cleared=C.maps.filter(m=>C.maps.indexOf(m)<C.maps.findIndex(q=>q.code==='7-4')&&!['2-5','2-6'].includes(m.code)).map(m=>m.code)
  assert.equal(T.route(s,'gaps').queue[0],'2-5')
  assert.equal(T.route(s,'main').queue[0],'7-4')
  assert.deepEqual(T.route(s,'single','2-5').queue,['2-5'])
  assert.equal(T.route(s,'single','2-6').blocked,'2-5')
  assert.equal(T.route(s,'gaps').queue.includes('7-3'),false)
  assert.equal(T.route(s,'single','7-3').queue.length,0)
  s.cleared.push('7-4')
  assert.equal(T.route(s,'main').queue[0],'7-5')
  s.cleared=C.maps.map(m=>m.code)
  assert.equal(T.route(s,'gaps').queue.length,0)
  assert.equal(T.route(L.create(),'main').queue.length,0)
})
test('a single badly damaged or unknown ship blocks the whole fleet before continuing',()=>{
  const s=L.create(),p=s.port
  p.fast=12;p.sortieCap=5;p.reserve=10;p.natural=30
  const inputs={atPort:false,ships:['正常','大破','正常'],minutes:60,substitute:false,spent:0,allowFast:true,stock:12}
  const decide=options=>T.repairChoice(p,{...inputs,...options}).action
  assert.equal(decide({}),'retreat')
  assert.equal(decide({ships:['正常','待识别']}),'stop')
  assert.equal(decide({ships:[]}), 'stop')
  assert.equal(decide({ships:['正常','正常']}),'continue')
  assert.equal(decide({atPort:true,minutes:30}),'natural')
  assert.equal(decide({atPort:true,minutes:65,substitute:true}),'rotate')
  assert.equal(decide({atPort:true,minutes:65,stock:null}),'wait')
  assert.equal(decide({atPort:true,minutes:65,allowFast:false}),'wait')
  assert.equal(decide({atPort:true,minutes:65,stock:10}),'wait')
  assert.equal(decide({atPort:true,minutes:65,spent:5}),'wait')
  assert.equal(T.repairChoice(p,{...inputs,atPort:true}).remaining,2)
  assert.equal(decide({atPort:true}),'quick')
  assert.equal(decide({atPort:true,minutes:null}),'stop')
  assert.equal(decide({atPort:true,minutes:20,substitute:true}),'rotate')
  p.sortieCap=500
  assert.equal(decide({atPort:true,stock:1398,spent:500}),'wait')
  assert.equal(T.repairChoice(p,{...inputs,atPort:true,stock:1398,spent:499}).remaining,1)
  assert.equal(decide({atPort:true,stock:1398,spent:460,minutes:30}),'natural')
  assert.equal(decide({atPort:true,stock:1398,spent:460,substitute:true}),'rotate')
})
