'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const f of ['catalog','arsenal','guide','harbor','model','reader','fitting','review','sortie']) require('../web/'+f+'.js')
const C=CATALOG,A=ARSENAL,R=DockReview
test('reference speeds preserve fractions and separate original from refit hulls',()=>{
  assert.deepEqual(A.speeds['萨拉托加'],[33.2,33.2])
  assert.deepEqual(A.speeds['企业'],[32.5,32])
  assert.deepEqual(A.speeds['伊利诺伊'],[33])
  assert.equal(Object.keys(A.speeds).length,Object.keys(A.hulls).length)
  for(const [name,values] of Object.entries(A.speeds)){
    assert.equal(values.length,A.hulls[name].retro?2:1)
    assert(values.every(n=>Number.isFinite(n)&&n>0&&n<60))
  }
})
const ship=(name,lock='main',level=1,extra={})=>({name,type:C.shipNames[name],level,lock,busy:false,...extra})
const record=(...ships)=>{const s=Lex.create();s.port.ships=ships;return s}
test('route speed includes each occupied position and accounts for unknown refits',()=>{
  const fleet=['胡德','翔鹤','纳尔逊','加贺','吹雪','科罗拉多'].map(name=>ship(name,'main',90,{refit:'no'}))
  const speed=Sortie.averageSpeed(fleet)
  assert.equal(speed.low,17470/600)
  assert.equal(Sortie.displaySpeed(speed),'29.12 节')
  assert.equal(speed.low,speed.high)
  fleet[0].refit='unknown'
  assert.equal(Sortie.averageSpeed(fleet).low,speed.low)
  assert.equal(Sortie.averageSpeed(fleet).high,17570/600)
  assert.equal(Sortie.displaySpeed(Sortie.averageSpeed(fleet)),'29.12–29.28 节')
  fleet[0].refit='yes'
  assert.equal(Sortie.averageSpeed(fleet).high,Sortie.averageSpeed(fleet).low)
  assert.equal(Sortie.averageSpeed(fleet.slice(1)),null)
  assert.equal(Sortie.averageSpeed([...fleet.slice(1),fleet[2]]),null)
  assert.equal(Sortie.averageSpeed([...fleet.slice(1),null]),null)
  assert.equal(Sortie.averageSpeed([...fleet.slice(1),ship('待核对')]),null)
})
test('the 8-1 shortlist preserves the other three fleets and keeps the speed cap conservative',()=>{
  const s=Lex.create(),p=s.port,t=Date.parse('2026-07-08T17:00:00+08:00')
  const third=['胡德','翔鹤','俾斯麦','加贺','吹雪','长门']
  const put=(name,level=91)=>{
    const items={航母:['烈风','天河'],装母:['烈风','天河'],驱逐:['改良型声纳','刺猬弹深弹投射器'],
      战列:['法国四联380毫米炮','法国四联380毫米炮']}
    const v=ship(name,'main',level,{refit:'yes',equipped:items[C.shipNames[name]],slots:2})
    p.ships.push(v)
    return v
  }
  for(let j=0;j<4;j++)for(let i=0;i<6;i++){
    const name=j===2?third[i]:j===0&&i===1?'贝亚恩':'保留舰'+j+'号'+i
    s.fleets[j][i].ship=name
    put(name)
  }
  const carrier=put('赤城',89),slow=put('科罗拉多',99)
  put('大凤',115)
  put('纳尔逊',87)
  assert.match(Sortie.bermuda(s,t).why,/识别四队/)
  p.fleetSource.fill('observed')
  const original=Lex.backup(s),plan=Sortie.bermuda(s,t)
  assert.equal(plan.roster.length,6)
  assert.equal(plan.roster[0].name,'赤城')
  assert.equal(plan.roster[0].before,'胡德')
  assert.equal(plan.roster.filter(x=>x.type==='航母').length,3)
  assert.equal(plan.roster.filter(x=>x.name===x.before).length,4)
  assert(!plan.roster.some(x=>['贝亚恩','大凤'].includes(x.name)))
  assert(plan.speed.high<=29.9)
  assert.equal(Lex.backup(s),original)
  slow.busy=true
  assert(!Sortie.bermuda(s,t).roster.some(x=>x.name===slow.name))
  slow.busy=false
  assert(Sortie.observeBusy(s,'替补暂不可用 · 科罗拉多 · 入浴中',t))
  assert(!Sortie.bermuda(s,t).roster.some(x=>x.name===slow.name))
  assert(Sortie.bermuda(s,t+900000).roster.some(x=>x.name===slow.name))
  for(const changes of [{lock:'copy'},{busy:true},{level:55},{equipped:['天河','天河']}]){
    const old={...carrier}
    Object.assign(carrier,changes)
    assert.match(Sortie.bermuda(s,t+900000).why,/航母/)
    Object.assign(carrier,old)
  }
  p.ships=p.ships.filter(x=>!['科罗拉多','纳尔逊'].includes(x.name))
  assert.match(Sortie.bermuda(s,t).why,/航速/)
  p.ships.find(v=>v.name==='吹雪').equipped=['五联533毫米鱼雷','五联533毫米鱼雷']
  assert.match(Sortie.bermuda(s,t).why,/反潜/)
})
test('same-name bath entries pause copy training and feeding until the last estimate expires',()=>{
  const t=Date.parse('2026-12-28T05:00:00+08:00')
  const s=record(ship('U-96'),ship('U-96','copy',41,{refit:'no',trainCopy:true}),ship('安东尼'),ship('安东尼','copy'))
  const timer=(name,minutes)=>({name,minutes,at:t,scrub:'actual',needed:false})
  s.port.repairs=[timer('U96',19),timer('Ｕ－９６',8),timer('安 东尼',10)]
  const before=Lex.backup(s)
  assert.equal(Harbor.availability(s.port,t).resting.get('u96'),19)
  assert.deepEqual(R.hulls(s,t).map(x=>x.key),['main','hold','main','hold'])
  assert.equal(Fitting.duplicates(s,t+11*60000).train.length,0)
  assert.equal(Fitting.duplicates(s,t+19*60000).train.length,1)
  assert.deepEqual(R.hulls(s,t+19*60000).map(x=>x.key),['main','train','main','feed'])
  assert.equal(Lex.backup(s),before)
})
test('shared equipment protects same-name copies without assigning it, duplicating stock or losing a training goal',()=>{
  const s=record(ship('安东尼'),ship('安东尼','copy'),ship('Z21'),ship('Z21','copy'),ship('U-96'),ship('U-96','copy'))
  const common='美国单装5英寸炮',rare='G7eT10线导鱼雷（潜艇）'
  const shop=C.shop.find(x=>x[0]==='战利品'&&C.gear[x[2]])[2]
  s.port.mounted={[common]:3,[rare]:3,[shop]:1}
  s.port.sharedMounts=[{ship:'安东尼',name:common,qty:3},{ship:'U-96',name:rare,qty:2},{ship:'Z21',name:shop,qty:1}]
  const first=R.hulls(s)
  assert.deepEqual(first.map(v=>v.key),['main','feed','main','collect','main','train'])
  assert.equal(first[1].shared[0].qty,3)
  assert.equal(first[5].priority,'彩鱼雷')
  s.port.gearLocks[common]='locked'
  assert.equal(R.hulls(s)[1].key,'collect')
  assert.equal(R.equipment(s).find(x=>x.name===common).wear,3)
  assert.ok(s.port.ships.every(x=>!x.equipped))
  assert.deepEqual(Lex.restore(Lex.backup(s)).port.sharedMounts,s.port.sharedMounts)
  s.port.sharedMounts[0].qty=4
  assert.throws(()=>Harbor.read(s.port))
  s.port.sharedMounts[0].qty=1
  s.port.sharedMounts.push({...s.port.sharedMounts[0]})
  assert.throws(()=>Harbor.read(s.port))
})
test('only high-stock gold with multiple initial sources enters a separate review group',()=>{
  const s=record(),name='美国三联16英寸炮（MK6）',rare='英国274型雷达'
  s.port.gear={[name]:80,[rare]:80}
  s.port.gearLocks={[name]:'open',[rare]:'open'}
  s.port.mounted[name]=37
  const item=()=>R.equipment(s).find(r=>r.name===name)
  assert.equal(item().reserve,37)
  assert.equal(item().goldReview,43)
  assert.equal(item().excess,0)
  assert.equal(R.equipment(s).find(r=>r.name===rare).goldReview,0)
  s.port.inventory[name]=90;assert.equal(item().goldReview,0)
  delete s.port.inventory[name]
  for(const lock of ['locked','unknown']){
    s.port.gearLocks[name]=lock;assert.equal(item().goldReview,0)
  }
  s.port.gearLocks[name]='open'
  s.favorites.push(name);assert.equal(item().goldReview,0)
  s.favorites=[];s.fleets[2][1].gear=name;assert.equal(item().goldReview,0)
})
test('only public equipment names and numeric stats are used',()=>{
  assert.ok(Object.keys(A.hulls).length>=650)
  assert.ok(Object.keys(A.gear).length>=770)
  assert.ok(Object.values(A.hulls).filter(x=>x.retro).length>=240)
  for(const [name,row] of Object.entries(A.hulls)){
    assert.ok(C.shipNames[name],name)
    for(const n of [...row.gear,...(row.retro?.gear||[])])assert.ok(A.gear[n]&&C.gear[n],name+' '+n)
    assert.equal(row.feed.length,4);assert.equal(row.breakdown.length,4)
  }
  assert.equal(A.gear['G7eT10线导鱼雷（潜艇）'].stars,6)
  assert.equal(A.gear['MK.16鱼雷（潜艇）'].stars,5)
  assert.equal(A.hulls['响'].retro.name,'信赖')
  assert.equal(A.hulls['U-47'].retro.level,66)
  assert.equal(A.hulls['U-96'].retro.cores,10)
})
test('retains the only copy, locked ships, ambiguous identities and active fleets',()=>{
  const s=record(ship('U-96','copy'),ship('胡德'),ship('胡德','copy',50,{busy:true}),ship('Z1','unknown'),ship('拉菲','copy',1,{type:'驱逐'}))
  const rows=R.hulls(s)
  assert.deepEqual(rows.map(x=>x.key),['hold','main','hold','hold','hold'])
  s.port.ships.push(ship('U-96'),ship('U-96'))
  assert.equal(R.hulls(s)[0].key,'hold')
})
test('distinguishes leveling targets, initial gear and unknown retrofit state',()=>{
  const s=record(ship('U-96'),ship('U-96','copy',40),ship('U-96','copy',60),ship('U-96','copy',62,{refit:'yes'}),ship('鹦鹉螺'),ship('鹦鹉螺','copy',1))
  const before=JSON.stringify(s),r=R.hulls(s)
  assert.equal(r[1].key,'train');assert.equal(r[1].need,20);assert.equal(r[1].priority,'彩鱼雷')
  assert.equal(r[2].key,'hold');assert.equal(r[3].key,'collect')
  assert.equal(r[5].priority,'金鱼雷');assert.equal(r[5].need,69)
  assert.equal(JSON.stringify(s),before)
})
test('shop gear, rare gear, locks and missing counts cannot be proposed for recycling',()=>{
  const s=record(),name=C.shop.find(x=>x[0]==='战利品'&&C.gear[x[2]])[2]
  s.port.gear={[name]:99,'G7eT10线导鱼雷（潜艇）':70,'美国单装5英寸炮':32}
  s.port.gearLocks={'美国单装5英寸炮':'locked'}
  assert.ok(R.equipment(s).every(x=>!x.excess))
  s.port.gearLocks={'美国单装5英寸炮':'open'}
  assert.ok(R.equipment(s).find(x=>x.name==='美国单装5英寸炮').excess>0)
  s.port.gearLocks={}
  assert.ok(R.equipment(s).every(x=>!x.excess))
})
test('the first candidate is kept but enough spares stop repeated refit suggestions',()=>{
  const s=record(ship('昆西'),ship('昆西','copy'),ship('昆西','copy'),ship('兰利'),ship('兰利','copy'),ship('兰利','copy'))
  const reward='美国博福斯40毫米防空炮（四联）'
  let a=R.hulls(s)
  assert.equal(a[1].key,'train')
  assert.notEqual(a[2].key,'train')
  assert.equal(a[4].key,'hold')
  assert.equal(a[5].key,'feed')
  s.port.gear[reward]=12
  a=R.hulls(s);assert.notEqual(a[1].key,'train')
  assert.match(a[1].why,/闲置 12/)
})
test('gold and rainbow training have separate rewards and costs with no implicit spending',()=>{
  const s=record(ship('鹦鹉螺'),ship('鹦鹉螺','copy',69,{trainCopy:true,refit:'no'}),ship('U-96'),ship('U-96','copy',40,{trainCopy:true,refit:'no'}))
  s.port.cores[4]=12
  const q=Fitting.duplicates(s)
  assert.deepEqual(q.train.map(x=>[x.gift,x.need,x.coreGap]),[['MK.16鱼雷（潜艇）',1,3],['G7eT10线导鱼雷（潜艇）',20,0]])
  assert.equal(s.port.cores[4],12)
})
