const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
require('../web/catalog.js')
require('../web/guide.js')
require('../web/harbor.js')
require('../web/model.js')
const H=Harbor,L=Lex
const time=Date.parse('2026-12-27T17:00:00+08:00')
test('practice settlement records follow the exercise periods, not the 03:00 quest reset',()=>{
 const entry=(h,s,day=27)=>'2026-12-'+day+' '+String(h).padStart(2,'0')+':00:00 · 日常 · 本轮已结束｜'+s
 const done='已结算演习 1 场',last='已结算上次演习，未重新挑战'
 const morning=entry(2,done)
 const logs=[entry(18,done),entry(12,done+'，跳过 1 队，'+done),entry(11,last),morning,morning,
    entry(1,done,26),entry(3,'未核对'+done),entry(6,'未结算'),entry(10,done,28)]
 assert.deepEqual(H.practiceSettlements(logs,time-12*3600000),[1,0,0])
 assert.deepEqual(H.practiceSettlements(logs,time),[2,2,0])
 assert.deepEqual(H.practiceSettlements(logs,time+3600000),[2,2,1])
 assert.deepEqual(H.practiceSettlements(logs,time+8*3600000),[0,0,0])
})
test('only current practice evidence explains an open opponent, without awarding a settlement',()=>{
 const entry=(s,h=15)=>'2026-12-27 '+h+':05:00 · 日常 · 本轮已结束｜已检查5页，'+s
 const old=entry('未见可挑战对手，跳过含潜艇 1 队')
 const sub=entry('演习第4位·6潜·换后仍含潜艇，未见可挑战对手，跳过含潜艇 1 队',16)
 const done=entry('演习第4位·6潜·换成水面队，已结算演习 1 场',16)
 assert.equal(H.practiceNote([old],time),'上次检查跳过 1 队含潜艇的对手')
 assert.equal(H.practiceNote([old,sub],time),'第 4 位原有 6 艘潜艇，换后仍含潜艇')
 assert.equal(H.practiceNote([entry('演习第5位·1潜·次数未核实')],time),'第 5 位原有 1 艘潜艇，次数未核实')
 assert.equal(H.practiceNote([done,old],time),'第 4 位原有 6 艘潜艇，换成水面队')
 assert.equal(H.practiceNote([entry('演习第3位·1潜·换成水面队·余0次，已结算演习 1 场')],time),'第 3 位原有 1 艘潜艇，换成水面队。当时剩余 0 次刷新')
 assert.equal(H.practiceNote([entry('演习第5位·2潜·换后仍含潜艇·余3次，跳过含潜艇 1 队')],time),'第 5 位原有 2 艘潜艇，换后仍含潜艇。当时剩余 3 次刷新')
 assert.equal(H.practiceNote([entry('演习第1位·1潜·换成水面队·余6次')],time),'')
 assert.equal(H.practiceNote([entry('演习位置未核实，未刷新，未见可挑战对手，跳过含潜艇 1 队')],time),'上次检查发现潜艇，位置未核实，未刷新')
 assert.equal(H.practiceNote([entry('未见可挑战对手，跳过舰种不清 1 队、含潜艇 2 队')],time),'上次检查跳过 2 队含潜艇的对手')
 assert.equal(H.practiceNote([old,entry('已结算演习 1 场',16)],time),'')
 assert.equal(H.practiceNote([entry('演习第4位·0潜·次数未核实')],time),'')
 assert.equal(H.practiceNote([entry('演习第5位·1潜·伪造')],time),'')
 assert.equal(H.practiceNote([old],time+3600000),'')
 assert.equal(H.practiceNote([old],time-2*3600000),'')
 assert.deepEqual(H.practiceSettlements([sub,old,done],time),[0,1,0])
})
test('the submarine preference is a boolean and survives old backups',()=>{
 const p=H.create()
 delete p.refreshSubs
 assert.equal(H.read(p).refreshSubs,true)
 assert.equal(H.read({...p,refreshSubs:false}).refreshSubs,false)
 assert.throws(()=>H.read({...p,refreshSubs:1}))
})
test('recent experience uses only complete dated voyage receipts and never adds repeated scans',()=>{
 const entry=(s,ms=0)=>new Date(time+8*3600000-ms).toISOString().slice(0,19).replace('T',' ')+' · '+s
 const result='已收并续派 2 队（1-4 经验 +60、2-3 经验 +135）'
 const later='日常 · 已停止｜已检查5页，已收并续派 2 队（1-4 经验 +90、1-3），已结算演习 1 场'
 assert.deepEqual(H.recentExperience([entry(result,10000),entry(later),entry(result,10000)],time),[
   {id:'1-4',at:time,xp:90,base:60},{id:'2-3',at:time-10000,xp:135,base:90}
 ])
 for(const t of [result.slice(0,-1),result.replace('2 队','4 队'),result.replace('2-3','1-4'),result.replace('1-4','10-4'),
    result.replace('135','0'),result.replace('60','999999'),result.replace('60','60 <script>'),'未核对'+result,'日常 · 已停止｜未核对'+result]){
   assert.deepEqual(H.recentExperience([entry(t)],time),[])
 }
 for(const date of [entry(result,8*86400000),entry(result,-1000),entry(result).replace(/^\d{4}-\d\d-\d\d/,'2026-02-31')])
   assert.deepEqual(H.recentExperience([date],time),[])
 assert.deepEqual(H.recentExperience([],time),[])
})
test('spare seats after required ships, no duplicate mains or copies and no changes to fleets',()=>{
 const s=L.create(),p=s.port
 p.ships=Array.from({length:20},(_,n)=>({name:'ship'+n,level:n+1,type:n===1?'轻巡':'驱逐',busy:n===2,lock:n===3?'copy':'main'}))
 p.ships[0].level=120
 s.fleets[0][0].ship='ship5'
 s.training.push('ship4')
 p.expTrain=true;p.interval=30
 const rows=[{id:'1-2',team:'1驱逐',level:2,minutes:30,teamNumber:5},{id:'2-1',team:'1轻巡2驱逐',level:1,minutes:120,teamNumber:6}]
 const before=L.backup(s)
 const out=H.support(s,rows,time),names=out.flatMap(r=>r.names)
 assert.equal(out[0].xp,45);assert.equal(out[0].rateXP,90)
 assert.equal(out[0].crewXP,270)
 assert.ok(out[1].names.includes('ship1'))
 assert.equal(new Set(names).size,12)
 assert.ok(names.every(n=>n==='ship1'||Number(n.slice(4))>=6))
 assert.equal(before,L.backup(s))
 p.expTurn=1;p.interval=60
 const next=H.support(s,rows,time)
 assert.equal(next[0].rateXP,45)
 assert.notDeepEqual(next[0].names,out[0].names)
 assert.ok(next[1].names.includes('ship1'))
 assert.equal(H.read(p).expTurn,1)
})
test('support drafts use unique free locked ships, avoid main and resting fleets, never move ships',()=>{
  const s=L.create(),p=s.port
  const ship=(name,level=20,extra={})=>({name,type:'驱逐',lock:'main',level,busy:false,...extra})
  p.ships=[ship('A',90),ship('B',30),ship('C',50),ship('D',5),ship('E',1),ship('A',1,{lock:'copy'}),
    ship('F',40,{busy:true}),ship('G',20,{lock:'unknown'}),ship('H'),ship('H'),ship('I',6),ship('J',2,{lock:'copy'})]
  p.repairs=[{name:'B',at:time,minutes:5,scrub:'actual',needed:true}]
  s.fleets[0][0].ship='A'
  const routes=[{id:'1-4',level:5,team:'2驱逐',teamNumber:5},{id:'1-2',level:2,team:'1驱逐',teamNumber:6}]
  const before=L.backup(s)
  const out=H.support(s,routes,time)
  assert.equal(out.length,2)
  assert.ok(out.every(x=>x.ready))
  assert.equal(out[0].names.length,2)
  assert.ok(p.ships.find(q=>q.name===out[0].names[0]).level>=5)
  const members=out.flatMap(v=>v.names)
  assert.equal(members.length,3);assert.equal(new Set(members).size,3)
  assert.ok(members.every(n=>['C','D','E','I'].includes(n)))
  assert.equal(L.backup(s),before)
  const missing=H.support(s,[{id:'2-1',team:'1轻巡2驱逐',level:5,teamNumber:6}],time)
  assert.equal(missing[0].ready,false)
  assert.match(missing[0].why,/轻巡/)
})
test('real expedition returns count only observed drops, never the wiki maximum',()=>{
 const p=H.create()
 p.returns=[{id:'1-2',at:time,team:5,great:false,stocks:[0,30,30,0],item:'',qty:0},
   {id:'1-2',at:time+1000,team:5,great:true,stocks:[0,45,45,0],item:'快修',qty:1}]
 assert.deepEqual(H.returnStats(p,'1-2'),{count:2,great:1,stocks:[0,75,75,0],items:{快修:1}})
 assert.equal(H.returnStats(p,'5-4').count,0)
})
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
