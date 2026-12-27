const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader','day','fitting'])require('../web/'+name+'.js')
const F=Fitting,H=Harbor,L=Lex,R=PortReader,C=CATALOG
const t=Date.parse('2026-12-27T17:00:00+08:00')
const hull=(name,level,lock='main',extra={})=>({name,level,lock,type:C.shipNames[name],busy:false,...extra})
test('exercise reads existing teams separately from training suggestions and does not apply them',()=>{
  const s=L.create()
  const names=['胡德','无敌','U-47','U-96','海伦娜','赤城','H43','北卡罗来纳']
  s.port.ships=names.map((n,i)=>hull(n,90-i))
  s.port.ships.push(hull('U-81',1,'copy'),hull('大黄蜂',1,'main',{busy:true}))
  s.fleets[0][0].ship='胡德';s.fleets[0][1].ship='无敌'
  s.fleets[3][0].ship='U-47';s.fleets[3][1].ship='U-96'
  s.port.fleetSource[3]='observed';s.training=['海伦娜','U-81']
  s.trained=['赤城'];s.fleetIndex=1
  const before=Lex.backup(s)
  const carriers=F.exercise(s,'carriers',t)
  assert.equal(carriers.best.team,4)
  assert.match(carriers.best.source,/识别/)
  assert.equal(carriers.teams[2].ready,false)
  const aa=F.exercise(s,'air',t)
  assert.notEqual(aa.best?.team,4)
  assert.equal(aa.best?.formation,'轮型阵')
  const plan=F.trainingTeam(s,t)
  assert.equal(plan.rows[0].name,'海伦娜')
  assert.ok(plan.rows.every(r=>!['赤城','U-81','大黄蜂','胡德','无敌','U-47','U-96'].includes(r.name)))
  assert.equal(before,Lex.backup(s))
  s.port.ships[2].busy=true
  assert.equal(F.exercise(s,'carriers',t).teams[3].ready,false)
  s.port.ships[2].busy=false
  s.port.ships.push(hull('U-47',40))
  assert.equal(F.exercise(s,'carriers',t).teams[3].ready,false)
})
test('graduation never changes the actual ship, equipment and training have separate criteria',()=>{
  assert.equal(C.retros['扶桑'],'航战')
  assert.equal(C.retros['胡德'],'战巡')
  assert.ok(Object.keys(C.retros).length>=240)
  const ship=hull('胡德',120,'main',{refit:'yes',skill:3,skillMax:3,full:true,slots:3})
  assert.equal(F.status(ship).trained,true)
  assert.equal(F.status(ship).graduated,false)
  ship.equipped=['F-4B','F-4B','F-4B']
  assert.equal(F.status(ship).graduated,false)
  ship.verifiedGear=true
  assert.equal(F.status(ship).graduated,false,'incompatible equipment never completes a known role')
  const gun=Object.keys(C.gear).find(k=>C.gear[k][0]==='大型主炮')
  ship.equipped=[gun,gun,gun]
  assert.equal(F.status(ship).graduated,true)
  ship.skill=2
  assert.match(F.status(ship).next,/技能/)
  ship.full=false
  assert.match(F.status(ship).next,/强化/)
  ship.skill=3
  assert.match(F.status(ship).next,/强化/)
  ship.refit='no';assert.match(F.status(ship).next,/改造/)
  ship.refit='yes';ship.skillMax=1;ship.skill=1;ship.full=true
  assert.equal(F.status(ship).trained,true)
  ship.level=119
  assert.equal(F.status(ship).trained,false)
})
test('a fleet upgrade uses idle inventory once, retains stronger gear, never steals from another ship',()=>{
  const s=L.create(),p=s.port
  p.ships=[hull('赤城',120,'main',{slots:3,equipped:['F2A水牛','轰-5','']}),hull('萨拉托加',90,'main',{slots:3}),hull('胡德',110,'main',{busy:true})]
  p.gear={'F-4B':1,'轰-5':1,'F2A水牛':3}
  const result=F.fit(s,[0,1,2],'制空')
  assert.equal(result.rows.length,2)
  assert.equal(result.rows.flatMap(x=>x.slots).filter(x=>x.source==='库存'&&x.name==='F-4B').length,1)
  assert.equal(result.rows[0].slots[0].name,'F-4B')
  assert.equal(result.rows[0].slots[0].old,'F2A水牛')
  assert.equal(result.rows[0].slots[1].source,'原装')
  assert.equal(result.rows.flatMap(x=>x.slots).filter(x=>x.name==='轰-5').length,2)
  assert.ok(result.missing.length>0)
  assert.equal(p.gear['F-4B'],1)
  assert.equal(p.ships[0].equipped[0],'F2A水牛')
  assert.ok(F.fit(s,[0,0],'制空').rows.length===1)
  assert.equal(F.count(s,'轰-5').total,2)
})
test('sub training queue only rotates confirmed duplicates and lists ship-specific core, level, resource gaps',()=>{
  const s=L.create(),p=s.port
  p.cores[4]=5;p.stocks=[5000,null,4000,0]
  const dup=(name,level,lock='copy',more={})=>hull(name,level,lock,{trainCopy:true,refit:'no',...more})
  p.ships=[hull('U-81',120),dup('U-81',59),dup('U-81',60),dup('U-47',60),hull('U-47',100),
    dup('U-505',50),dup('U-81',54,'unknown'),dup('U-47',63,'copy',{busy:true}),dup('U-81',65,'copy',{refit:'yes'}),
    dup('U-81',50,'copy',{trainCopy:false})]
  const q=F.duplicates(s)
  assert.deepEqual(q.train.map(x=>x.i),[1,3])
  assert.deepEqual(q.ready.map(x=>x.i),[2])
  assert.equal(q.train[1].need,6)
  assert.equal(q.ready[0].coreGap,3)
  assert.equal(q.ready[0].affordable,false)
  assert.equal(q.ready[0].materialGaps[1],null)
  assert.ok(q.protected.some(v=>v.i===5))
  assert.equal(q.collect[0].i,8)
  p.ships[1].level=60
  assert.equal(F.duplicates(s).train[0].i,3)
  p.ships.push(hull('U-47',80))
  assert.ok(!F.duplicates(s).train.some(x=>x.i===3))
  assert.equal(p.ships.length,11)
})
test('map formation excludes unknown locks, duplicates, busy ships and honors exact suppression',()=>{
  const s=L.create()
  s.port.ships=['吹雪','白雪','初雪','深雪','晓','响'].map(name=>hull(name,80))
  s.port.ships.push(hull('胡德',120),hull('赤城',120,'unknown'),hull('响',120,'copy'))
  s.port.shipGoal='压制'
  const plan=F.lineup(s,'3-2')
  assert.equal(plan.ships.length,6)
  assert.ok(plan.ships.every(x=>x.type==='驱逐'&&x.lock==='main'))
  s.port.ships[0].busy=true
  const partial=F.lineup(s,'3-2')
  assert.ok(partial.warnings.join('').includes('缺少'))
  assert.equal(partial.ships.length,5)
})
test('current prices, equipment on hand and currently mounted influence recommendations without changing redemption limits',()=>{
  const s=L.create()
  s.bank.战利品=100;s.wish['战利品|F-4B']=1
  s.port.quotes['战利品|F-4B']={price:99,at:t}
  assert.equal(L.budget(s,'战利品',t).cost,99)
  assert.equal(L.budget(s,'战利品',t+15*86400000).cost,130)
  s.port.ships=[hull('赤城',120,'main',{equipped:['F-4B']})]
  s.wish={}
  assert.ok(!F.exchange(s,'制空',0,t).some(x=>x[2]==='F-4B'))
  s.port.ships[0].equipped=['F2A水牛']
  assert.equal(F.exchange(s,'制空',0,t)[0][2],'F-4B')
  assert.equal(F.exchange(s,'制空',0,t)[0][3],99)
  s.port.gear['F-4B']=1
  assert.ok(!F.exchange(s,'制空',0,t).some(x=>x[2]==='F-4B'))
  assert.equal(s.owned['战利品|F-4B'],undefined)
  s.port.quotes['战利品|新装备']={price:40,at:t}
  s.wish['战利品|新装备']=1
  assert.equal(L.budget(s,'战利品',t).cost,40)
  assert.equal(L.restore(L.backup(s)).wish['战利品|新装备'],1)
})
test('favorite, event, and retrofit gear and unverified inventories are always protected',()=>{
  const s=L.create()
  s.port.gear={'F-4B':3,'G7eT10线导鱼雷（潜艇）':4,'F2A水牛':12,'零战二一型':15}
  s.favorites=['F2A水牛']
  assert.ok(F.audit(s,t).every(r=>!r.excess))
  s.port.seen.gear=s.port.verified.gear=s.port.seen.ships=s.port.verified.ships=t
  const rows=F.audit(s,t)
  assert.ok(rows.find(x=>x.name==='F2A水牛').keep)
  assert.ok(rows.find(x=>x.name==='F-4B').keep)
  assert.ok(rows.find(x=>x.name==='G7eT10线导鱼雷（潜艇）').keep)
  assert.equal(F.audit(s,t+86400000).some(x=>x.excess>0),false)
})
