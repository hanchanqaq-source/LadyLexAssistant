const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader','day','fitting'])require('../web/'+name+'.js')
const F=Fitting,H=Harbor,L=Lex,R=PortReader,C=CATALOG
const t=Date.parse('2026-12-27T17:00:00+08:00')
const hull=(name,level,lock='main',extra={})=>({name,level,lock,type:C.shipNames[name],busy:false,...extra})
test('opening routes check known levels, overlapping branches, anti-submarine risk and observed teams',()=>{
  const s=L.create()
  const put=(i,levels,type,source='observed')=>{
    s.port.fleetSource[i]=source
    levels.forEach((lv,j)=>{
      const name='第'+(i+1)+'队舰'+j
      s.port.ships.push(hull(name,lv,'main',{type}))
      s.fleets[i][j].ship=name
    })
  }
  put(0,[99,100,100],'航母')
  put(1,[100,100,100],'航母')
  put(2,[100,100,100,100],'战列')
  put(3,[99,100,100,100],'潜艇')
  const old=L.backup(s)
  const b=F.huntTeams(s,'6-2','B',t)
  assert.deepEqual(b.map(x=>x.total),[299,300,400,399])
  assert.deepEqual(b.map(x=>x.match),[false,true,false,true])
  assert.deepEqual(b.filter(x=>x.candidate).map(x=>x.team),[2])
  assert.match(b[2].why,/A 点/)
  assert.match(b[3].why,/反潜/)
  assert.deepEqual(F.huntTeams(s,'6-2','A',t).map(x=>x.match),[false,false,true,false])
  assert.deepEqual(F.huntTeams(s,'3-4','A',t),[])
  assert.equal(L.backup(s),old)
  s.port.fleetSource[1]='training'
  assert.equal(F.huntTeams(s,'6-2','B',t)[1].candidate,false)
  s.port.fleetSource[1]='observed'
  s.port.repairs.push({name:s.fleets[1][0].ship,minutes:40,at:t,scrub:'actual',needed:false})
  assert.match(F.huntTeams(s,'6-2','B',t)[1].why,/休整/)
  s.port.ships.push({...s.port.ships[3]})
  const ambiguous=F.huntTeams(s,'6-2','B',t)[1]
  assert.equal(ambiguous.total,null)
  assert.equal(ambiguous.candidate,false)
})
test('7-2 A checks for two heavy cruisers and points out missing anti-submarine slots',()=>{
  const s=L.create()
  const names=['威奇塔','欧根亲王','胡德']
  names.forEach((name,j)=>{
    s.fleets[2][j].ship=name
    s.port.ships.push(hull(name,90,'main',{type:j===2?'战巡':'重巡'}))
  })
  s.port.fleetSource[2]='observed'
  const route=()=>F.huntTeams(s,'7-2','A',t)[0]
  assert.equal(route().match,true)
  assert.match(route().why,/反潜/)
  s.port.ships[2].type='轻巡'
  assert.equal(route().candidate,true)
  s.port.ships[1].type='轻巡'
  assert.equal(route().match,false)
})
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
test('bath timers cover equivalent names and release without changing manual occupancy',()=>{
  const s=L.create(),p=s.port
  p.ships=[hull('U-81',92),hull('赤城',90,'main',{busy:true})]
  p.repairs=[{name:'U81',minutes:19,at:t,needed:false,scrub:'actual'}]
  assert.deepEqual(F.fit(s,[0,1],'均衡',t).rows,[])
  assert.equal(F.fit(s,[0,1],'均衡',t+19*60000).rows.length,1)
  assert.equal(p.ships[0].busy,false)
  assert.equal(p.ships[1].busy,true)
  p.ships.push(hull('U81',1,'main',{type:'潜艇'}))
  assert.equal(F.fit(s,[0],'均衡',t+20*60000).rows.length,0)
})
test('route drafts honor the flagship, escorts and fitted ships before suggesting a change',()=>{
  const s=L.create()
  const kit=(name,level,gear)=>hull(name,level,'main',{equipped:[gear],slots:1})
  s.port.ships=[hull('企业',120),kit('萨拉托加',100,'天河'),kit('赤城',96,'天河'),
    kit('胡德',95,'德国双联406毫米炮'),kit('星座',110,'德国双联406毫米炮'),
    kit('黎塞留',108,'德国双联406毫米炮'),kit('威斯康星',98,'德国双联406毫米炮'),
    kit('吹雪',108,'改良型声纳'),hull('白雪',120),hull('加贺',119,'copy')]
  for(const code of ['2-6','7-4','7-5']){
    const pick=F.lineup(s,code,t)
    assert.equal(pick.ships[0].name,'胡德')
    assert.equal(pick.ships.filter(x=>x.type==='战列').length,2)
    assert.ok(pick.ships.some(x=>x.name==='吹雪'))
    assert.ok(!pick.ships.some(x=>x.name==='企业'))
    assert.equal(pick.ships.length,6)
  }
  s.port.ships[3].busy=true
  assert.equal(F.lineup(s,'7-4',t).ships[0].name,'星座')
  s.port.ships[4].busy=true
  assert.match(F.lineup(s,'2-6',t).warnings.join(''),/战巡旗舰/)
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
test('compares verified prices to both idle and mounted stock and keeps cheaper and stronger choices',()=>{
  const s=L.create()
  s.port.gear={'改良型声纳':2,'天河':1,'F-4B':1}
  s.port.mounted={'刺猬弹深弹投射器':1}
  s.port.ships=[hull('吹雪',86),hull('赤城',120)]
  s.bank.战利品=200
  for(const [name,price] of [['米格19K',120],['SQS-23声纳',100],['先进型声纳',125],['梅农反潜迫击炮',80],['图-91（火箭鱼雷）',90],['TB2D-1（MK25）',135]]){
    s.port.quotes['战利品|'+name]={at:t,price,left:1}
  }
  const before=JSON.stringify(s)
  const rows=F.upgrades(s,'反潜',-1,t)
  assert.equal(rows.length,2)
  assert.equal(rows.find(x=>x.name==='SQS-23声纳').gain,5)
  assert.equal(rows.find(x=>x.name==='梅农反潜迫击炮').best.used,1)
  assert.deepEqual(F.upgrades(s,'制空',-1,t),[])
  assert.deepEqual(F.upgrades(s,'反潜',1,t),[])
  assert.deepEqual(F.upgrades(s,'鱼雷机',0,t),[])
  assert.deepEqual(F.upgrades(s,'鱼雷机',1,t).map(x=>x.gain),[6,7])
  assert.deepEqual(F.upgrades(s,'反潜',-1,t+8*86400000),[])
  assert.equal(JSON.stringify(s),before)
  s.port.quotes['战利品|梅农反潜迫击炮'].left=0
  delete s.port.quotes['战利品|先进型声纳'].left
  s.wish['战利品|SQS-23声纳']=1
  assert.deepEqual(F.upgrades(s,'反潜',-1,t),[])
  assert.equal(F.upgrades(s,'鱼雷机',-1,t).filter(x=>x.afford).length,1)
  delete s.port.gear['天河']
  assert.deepEqual(F.upgrades(s,'鱼雷机',-1,t),[])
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
