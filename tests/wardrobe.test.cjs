const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const m of ['catalog','guide','harbor','model','reader','day','fitting'])require('../web/'+m+'.js')
const F=Fitting,L=Lex,H=Harbor
test('wrap-around titles are matched with two consistent stats from a single-stat item, never by a number alone',()=>{
  const ta=(caption,stat)=>({on:true,caption,stats:[stat]})
  assert.equal(F.mountName(ta('妖F2H','对空+15'),ta('F2H报丧','对空+15')),'F2H报丧女妖')
  assert.equal(F.mountName(ta('机F','对空+14'),ta('FD-1','对空+14')),'FD-1鬼怪战斗机')
  assert.equal(F.mountName(ta('队）B-','轰炸+20'),ta('B-25（','轰炸+20')),'B-25（杜立特队）')
  assert.equal(F.mountName(ta('系统改','回避+10'),ta('改良','回避+10')),'改良型动力系统')
  assert.equal(F.mountName(ta('B','轰炸+20'),ta('B','轰炸+20')),null)
  assert.equal(F.mountName(ta('妖F2H','对空+14'),ta('F2H报丧','对空+15')),null)
  assert.equal(F.mountName(ta('FD-1','对空+14'),ta('F2H报丧','对空+14')),null)
})
test('a moving caption needs two independent observations and matching attributes to name a mount',()=>{
  const a={on:true,name:'06毫米炮',stats:['火力+21','命中+6','射程超长']}
  const b={on:true,name:'德国双联4',stats:['火力+21','命中+6','射程超长']}
  const original='德国双联406毫米炮'
  assert.equal(F.mountName(a,b),original)
  assert.equal(F.mountName(a,a),original)
  assert.equal(F.mountName(a,{...b,stats:['火力+24']}),null)
  assert.equal(F.mountName({...a,stats:[]},{...a,stats:[]}),null)
  assert.equal(F.mountName({...a,on:false},b),null)
  assert.equal(F.mountName(undefined,a),null)
  const c={on:true,name:'91式穿甲弹',stats:['火力+6','命中+1']}
  assert.equal(F.mountName(c,c),'91式穿甲弹')
  assert.equal(F.mountName(c,{...c,stats:['火力+9']}),null)
  assert.equal(F.mountName({on:false},{on:false}),null)
  assert.equal(F.mountName({...a,name:'毫米炮',stats:[]},{...a,name:'毫米炮',stats:[]}),null)
})
test('independent fragments may cover the whole scrolling name, never vote past a contradictory value',()=>{
  const a={on:true,name:'德国双联406',stats:['火力 +21','命中＋6']}
  const b={on:true,caption:'406毫米炮',stats:['命中+6','射程 超长']}
  assert.equal(F.mountName(a,b),'德国双联406毫米炮')
  assert.equal(F.mountName({...a,stats:['火力+20','火力+21','命中+6']},b),null)
  assert.equal(F.mountName({...a,stats:['火力+21']},{...b,stats:[]}),null)
  assert.equal(F.mountName({...a,stats:['火力+21']},{...b,stats:['火力+21']}),null)
  assert.equal(F.mountName(a,{...b,name:'91式穿甲弹'}),null)
  assert.equal(F.mountName(a,{...b,caption:'380毫米炮'}),null)
  assert.equal(F.mountName({on:true,name:'91式穿甲弹',stats:[]},{on:true,name:'91式穿甲弹',stats:[]}), '91式穿甲弹')
})
const carrier=(name,level=78,gear=[])=>({name,type:'航母',level,refit:'none',busy:false,lock:'main',slots:1,equipped:gear})
function fleet(){
  const s=L.create()
  s.port.ships=[carrier('企业',120,['F-4B']),carrier('赤城'),carrier('加贺')]
  s.port.gear={'F2A水牛':1,'F-4B':0}
  s.port.mounted={'F-4B':1}
  s.fleets[0][0].ship='企业';s.fleets[0][1].ship='赤城';s.fleets[1][0].ship='加贺'
  return s
}
test('a protected set can be used without claiming graduation and a single spare upgrades one target',()=>{
  const s=fleet(),v=s.port.ships[0]
  v.keepKit=true
  const info=F.status(v)
  assert.equal(info.equipped,false)
  assert.equal(info.graduated,false)
  assert.equal(F.fit(s,[0],'制空').rows[0].protected,true)
  v.verifiedGear=true
  assert.equal(F.status(v).equipped,true)
  assert.equal(F.status(v).trained,false)
  const q=F.focus(s,[0,1,2],'制空',2)
  assert.equal(q.first.i,2)
  assert.equal(q.first.slots[0].name,'F2A水牛')
  assert.equal(q.rows.find(r=>r.i===1).slots[0].name,'')
  assert.equal(q.rows.find(r=>r.i===0).slots[0].name,'F-4B')
  assert.equal(F.focus(s,[0,1,2],'制空',0).first.i,1)
  assert.equal(s.port.gear['F2A水牛'],1)
  assert.equal(L.restore(L.backup(s)).port.ships[0].keepKit,true)
})
test('one spare fills the team first, a second can graduate the preferred ship',()=>{
  const s=fleet(),p=s.port
  p.ships[0].equipped=['F2A水牛']
  p.mounted={'F2A水牛':1}
  p.gear={'F-4B':1}
  const plan=F.focus(s,[0,1],'制空',0)
  assert.equal(plan.first.i,1)
  assert.equal(plan.rows[0].slots[0].source,'原装')
  assert.equal(plan.rows[1].slots[0].name,'F-4B')
  assert.equal(plan.stock['F-4B'],0)
  assert.equal(p.gear['F-4B'],1)
  p.gear['F-4B']=2
  const spare=F.focus(s,[0,1],'制空',0)
  assert.equal(spare.first.i,0)
  assert.equal(spare.rows[1].slots[0].name,'F-4B')
  p.gear['F-4B']=1
  assert.throws(()=>F.reserveKit(s,spare.first,'制空'))
  F.reserveKit(s,plan.first,'制空')
  assert.equal(p.kitPlans[0].name,'赤城')
  assert.equal(F.focus(s,[0,1],'制空',0).first,null)
})
test('only a recent, matching observation displays a previous durability reading',()=>{
  const s=fleet(),p=s.port,x=p.ships[0],seen=Date.now()
  const read=hp=>F.observeMounts(p,x,0,0,['F2A水牛',null,null,null],seen,false,hp)
  read('47／61')
  const y=L.restore(L.backup(s)).port.ships[0]
  assert.equal(F.lastHP(y,0,0,seen),'47/61')
  for(const [team,slot,now] of [[1,0,seen],[0,1,seen],[0,0,seen+3600001],[0,0,seen-1]])
    assert.equal(F.lastHP(y,team,slot,now),'')
  y.level++
  assert.equal(F.lastHP(y,0,0,seen),'')
  for(const hp of ['0/0','1/01','00/99','21/20','25/25!','unknown',200,{},null]){
    read(hp)
    assert.equal(F.lastHP(x,0,0,seen),'')
    x.sighting.hp=hp
    assert.throws(()=>H.read(p))
  }
  read('0/64')
  assert.equal(F.lastHP(x,0,0,seen),'0/64')
  read()
  assert.equal(F.lastHP(x,0,0,seen),'')
})
test('confirmed observation survives reload, respects protected records and blocks stale free stock',()=>{
  const s=fleet(),p=s.port,x=p.ships[0]
  const seen=Date.now()
  x.verifiedGear=true
  F.observeMounts(p,x,0,0,['F2A水牛',null,null,null],seen)
  assert.deepEqual(x.equipped,['F-4B'])
  assert.equal(x.verifiedGear,true)
  assert.equal(F.fit(s,[1],'制空').rows[0].slots[0].name,'')
  assert.deepEqual(F.holders(p,'F2A水牛'),['企业（新识别）'])
  assert.deepEqual(F.lastMounts(L.restore(L.backup(s)).port.ships[0],0,0),['F2A水牛',null,null,null])
  F.observeMounts(p,x,0,0,['F2A水牛',null,null,null],seen,true)
  assert.equal(x.sighting.matched,undefined,'conflicting evidence is never labelled as a complete match')
  x.sighting.matched='true'
  assert.throws(()=>H.read(p))
  delete x.sighting.matched
  assert.equal(F.lastMounts(x,1,0),null)
  p.observed['gear|F2A水牛']=seen+1
  assert.equal(F.fit(s,[1],'制空').rows[0].slots[0].name,'F2A水牛')
  assert.throws(()=>F.observeMounts(p,x,0,0,['不是装备',null,null,null],seen))
  x.level--
  assert.equal(F.lastMounts(x,0,0),null)
  x.sighting.gear[0]='<script>'
  assert.throws(()=>H.read(p))
})
test('only a complete, matching multiset can restore equipment order, no guessed or released items',()=>{
  const s=fleet(),x=s.port.ships[0]
  x.slots=2;x.equipped=['F-4B','F2A水牛']
  F.observeMounts(s.port,x,0,0,['F2A水牛',null,null,null])
  assert.deepEqual(x.equipped,['F-4B','F2A水牛'])
  F.observeMounts(s.port,x,0,0,['F2A水牛','F-4B',null,null])
  assert.deepEqual(x.equipped,['F2A水牛','F-4B'])
  x.verifiedGear=true
  F.observeMounts(s.port,x,0,0,['F-4B','F2A水牛',null,null])
  assert.deepEqual(x.equipped,['F2A水牛','F-4B'])
})
test('show owner, exact main, alternatives and a later copy without stealing or counting a released item twice',()=>{
  const s=fleet(),p=s.port
  p.ships[0].verifiedGear=true
  const r=F.fit(s,[0,1,2],'制空').rows
  assert.equal(r[0].protected,true)
  const b=r[1].slots[0]
  assert.equal(b.preferred,'F-4B')
  assert.deepEqual(b.owners,['企业'])
  assert.equal(b.name,'F2A水牛')
  assert.equal(r[2].slots[0].name,'')
  F.reserveKit(s,r[1],'制空')
  assert.equal(F.fit(s,[2],'制空').rows[0].slots[0].name,'')
  assert.equal(F.fit(s,[1],'制空').rows[0].slots[0].name,'F2A水牛')
  assert.equal(p.gear['F2A水牛'],1)
  p.gear['F-4B']=1
  const newer=F.fit(s,[1,2],'制空').rows
  assert.equal(newer[0].slots[0].name,'F2A水牛')
  assert.equal(newer[0].slots[0].upgrade,'F-4B')
  assert.equal(newer[1].slots[0].name,'F-4B')
  assert.equal(p.ships[1].equipped.length,0)
  assert.equal(Fitting.fit(L.restore(L.backup(s)),[2],'制空').rows[0].slots[0].name,'F-4B')
})
test('confirmed weaker or unusual equipment stays untouched even when a better item is free',()=>{
  const s=fleet(),p=s.port
  p.ships[1].equipped=['F2A水牛'];p.ships[1].verifiedGear=true
  p.gear['F-4B']=1
  const r=F.fit(s,[1,0],'制空').rows[0]
  assert.equal(r.slots[0].name,'F2A水牛')
  assert.equal(r.slots[0].upgrade,'F-4B')
  assert.equal(F.fit(s,[1],'制空').stock['F-4B'],1)
  assert.throws(()=>F.reserveKit(s,r,'制空'))
  const alt=F.fit(s,[1],'制空',Date.now(),1).rows[0]
  assert.equal(alt.slots[0].name,'F-4B')
  assert.equal(p.ships[1].equipped[0],'F2A水牛')
})
test('an unknown owner is not a second copy, shared names never become individual slot ownership',()=>{
  const s=fleet(),p=s.port
  p.ships.push({...carrier('企业',1),lock:'copy'})
  p.sharedMounts=[{ship:'企业',name:'F-4B',qty:1}]
  p.ships[0].equipped=[]
  assert.deepEqual(F.holders(p,'F-4B'),['企业（同名待核对）'])
  assert.equal(F.resolve(s,0,0).level,120)
  p.ships[3].lock='main'
  assert.equal(F.resolve(s,0,0),null)
  assert.throws(()=>H.read({...p,kitPlans:[{name:'企业',gear:['不存在']}]}))
})
test('a one-level rise is offered only for a corroborated unique locked fleet member, never silently applied',()=>{
  const s=fleet(),v=s.port.ships[1],now=1700000000000
  v.slots=3;v.equipped=['F-4B','烈风','烈风']
  s.port.fleetSource[0]='observed'
  F.observeMounts(s.port,v,0,1,['F-4B',null,'烈风',null],now-1000,true,'53/61')
  const active={on:true},empty={on:false},row=[active,active,active,empty]
  const c={i:-1,index:1,team:0,gear:['F-4B',null,null,null],
    raw:{position:1,type:'航母',name:'赤城',level:79,hp:'61/61',outfit:[row,row]}}
  const offer=(change={},context=s,at=now)=>F.levelCandidate(context,[{...c,...change}],0,at)
  assert.equal(offer(),1)
  assert.equal(v.level,78)
  for(const patch of [{type:'战列'},{name:'加贺'},{level:81},{level:78},{level:76},{hp:'61/63'},{hp:''},{position:2},{outfit:[row]},{outfit:[row,[active,active,empty,empty]]}]){
    assert.equal(offer({raw:{...c.raw,...patch}}),-1,JSON.stringify(patch))
  }
  assert.equal(offer({team:1}),-1)
  assert.equal(offer({i:0}),-1)
  assert.equal(offer({gear:['烈风',null,null,null]}),-1)
  assert.equal(offer({gear:['F-4B','F-4B',null,null]}),-1)
  assert.equal(offer({gear:[null,null,null,null]}),-1)
  assert.equal(offer({},s,now+2*86400000),-1)
  assert.equal(F.levelCandidate(s,[c,{...c,team:1}],0,now),-1)
  for(const change of [
    copy=>copy.port.ships.push({...v,level:4,lock:'copy'}),
    copy=>copy.port.ships[1].lock='copy',
    copy=>copy.port.ships[1].sighting.hp='',
    copy=>copy.fleets[0][1].ship='企业',
    copy=>copy.port.fleetSource[0]='manual',
    copy=>copy.port.ships[1].equipped.reverse()
  ]){
    const copy=structuredClone(s);change(copy);assert.equal(offer({},copy),-1)
  }
})
test('fleet sync binds a picture only to the recognised slot and handles manual team drafts independently',()=>{
  const s=fleet()
  const before=JSON.stringify(s.fleets)
  const hit={name:'企业',level:120,type:'航母',position:0}
  const report=F.matchFleet(s,1,[hit,{...hit,name:'赤城',level:78,position:1}])
  assert.equal(report[0].i,0)
  assert.equal(report[1].i,1)
  assert.equal(F.matchFleet(s,2,[{...hit,level:13}])[0].i,-1)
  assert.equal(F.matchFleet(s,1,[{...hit,name:'未知舰'}])[0].i,-1)
  assert.equal(JSON.stringify(s.fleets),before)
})
