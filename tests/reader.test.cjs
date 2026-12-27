const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','guide','harbor','model','reader'])require('../web/'+name+'.js')
const R=PortReader,H=Harbor,L=Lex
const time=Date.parse('2026-12-27T17:00:00+08:00')
const frame=(...rows)=>({width:1280,height:720,lines:rows.map(([text,x=10,y=0,w=100,score=.98])=>({text,box:[x,y,w,30],score}))})
const review=(s,x)=>R.merge(s,R.read(x).filter(row=>row.checked),time)
test('quest cards use a unique title, goal and percentage on the same row, including duplicate pages',()=>{
  const pg=frame(['常规[远征]',329,95],['任务目标：完成3次远征',330,151,260],['任务完成度：',984,111],['66％',1100,107,48],
    ['食材全帯走',330,276],['任务目标:进行25次远征',330,334,290],['任务完成度:',985,289],['12%',1090,287,56],
    ['享用盛宴',330,457],['任务目标:进行12次料理',330,511,220],['任务完成度:100%',982,463,178],['2026',380,564])
  const out=R.read([pg,pg]).filter(x=>x.kind==='task')
  assert.deepEqual(Object.fromEntries(out.map(r=>[r.key,r.data])),{d_expedition:2,x_expedition:3,x_cook:12})
  assert.ok(out.every(r=>r.checked&&r.pages.length===2))
  const s=review(L.create(),pg)
  assert.equal(L.get(s,'d_expedition',time),2)
  assert.equal(L.get(s,'x_expedition',time),3)
})
test('quest cards never manufacture progress from reward labels, nearby goals, or impossible percentages',()=>{
  const header=[['常规[演习]',330,95],['任务目标:获得1次舰队演习胜利',330,151,310],['任务完成度:',984,111]]
  for(const tail of [[['前往',1090,187]],[['0%',1100,288]],[['10%',1100,112]],[['100%',1100,112],['0%',1120,112]]]){
    assert.deepEqual(R.read(frame(...header,...tail)).filter(r=>r.kind==='task'),[])
  }
  const bad=frame(...header.slice(0,1),['任务目标:进行12次料理',330,151,310],header[2],['100%',1100,112])
  assert.deepEqual(R.read(bad).filter(r=>r.kind==='task'),[])
})
test('completed quest has an individual reward button in place of a percentage, following quest starts fresh',()=>{
 const head=[['常规[远征]',330,94],['任务目标:完成3次远征',330,153,280],['全部领取',1045,660]]
 const next=[['[远征]大成功！',330,274],['任务目标:获得3次远征大成功',330,333,290],['任务完成度:',985,288],['33%',1098,285,54]]
 const tasks=more=>R.read(frame(...head,...next,...more)).filter(r=>r.kind==='task').map(r=>[r.key,r.data])
 assert.deepEqual(tasks([['领取奖励',1054,204]]),[['d_expedition',3],['d_great',1]])
 assert.deepEqual(tasks([]),[['d_great',1]])
 assert.deepEqual(tasks([['领取奖励',1054,384]]),[])
})
test('mother port production panel uses four real balances, ignoring capacity, K abbreviations and hourly income',()=>{
  const page=frame(['资源产量',617,57,94],['100K',740,13,70],
    ...[31000,100076,42100,77000].map((v,i)=>[v+'/52400',816,60+i*40,120]),
    ...[60,60,60,20].map((v,i)=>[v+'/小时',990,60+i*40,90]))
  const result=R.audit(L.create(),page,time)
  assert.deepEqual(result.rows.map(r=>r.data),[31000,100076,42100,77000])
  assert.equal(result.abbreviated,false)
  assert.ok(result.rows.every(v=>v.checked&&v.kind==='stock'))
  page.lines[2].text='31000/50000'
  assert.equal(R.read(page).length,0)
  page.lines.splice(2,1)
  assert.equal(R.read(page).length,0)
})
test('shows exact per-field gaps, including day rollover, zero inventory and mismatched totals',()=>{
  const s=review(L.create(),'燃油 0\n弹药 3\n钢材 24\n航母核心0\n潜艇核心20\n装备仓库\nF-4B×3\n装备数量5/100\n舰船1/100')
  const row=(k,now=time)=>R.summary(s,now).find(r=>r.id===k)
  assert.deepEqual(row('stocks').missing,['铝材'])
  assert.deepEqual(row('cores').missing,['驱逐','巡洋','战列'])
  assert.deepEqual(row('stocks',time+86400000).missing,H.materials)
  assert.equal(row('ships').gap,1)
  assert.equal(row('gear').gap,2)
  s.port.verified.gear=time
  assert.equal(row('gear').state,'partial','mismatched totals override even a stored checkmark')
  s.port.expected.gear=3
  assert.equal(row('gear').state,'ready')
  s.port.expected.gear=1
  assert.equal(row('gear').gap,-2)
  s.port.observed['stock|3']=time+1
  s.port.stocks[3]=0
  assert.deepEqual(row('stocks').missing,['铝材'],'a record from the future is not verified')
})
test('separates diamonds from the resource strip and never estimates K or M as exact',()=>{
  const bar=(...nums)=>frame(...nums.map((v,i)=>[v,304+i*188,8,84]))
  const rs=R.read(bar('0','1,002','22','3005','168'))
  assert.deepEqual(rs.map(v=>v.data),[0,1002,22,3005])
  assert.ok(rs.every(v=>!v.checked))
  assert.deepEqual(R.read(bar('102K','250K','158','1.2M','123')),[])
  const batch=R.audit(L.create(),bar('102K','15','158','1.2M','123'),time)
  assert.ok(batch.abbreviated)
  assert.equal(batch.rows.length,0)
  assert.ok(R.audit(L.create(),'燃油1.02M\n钢材 235K',time).abbreviated)
})
test('review compares real zero, flags regressions and refuses to mutate on preview',()=>{
  const s=review(L.create(),'提督Lv.64\n驱逐核心0\n胡德Lv.91 已锁定\n当前海域3-4进度80%\n装备仓库\nF-4B×2')
  const old=L.backup(s)
  const scan=R.audit(s,['提督Lv.46\n驱逐核心1\n胡德Lv.19 已锁定\n当前海域3-4进度30%','装备仓库\nF-4B×2','装备仓库\nF-4B×2'],time)
  const get=k=>scan.rows.find(x=>x.kind===k)
  assert.equal(get('core').previous,'0')
  assert.equal(get('core').checked,true)
  for(const k of ['commander','boss','ship'])assert.equal(get(k).checked,false)
  assert.equal(get('gear').unchanged,true)
  assert.deepEqual(get('gear').pages,[2,3])
  assert.equal(L.backup(s),old)
})
test('cores use full labels, no implicit zeros, no mixing across columns or rows',()=>{
  const x=frame(['历史战役'],['巡洋改造核心23',88,209,229],['驱逐改造核心170',89,132,240],['潜艇改造核心8',88,459,216],
    ['航母改造核心',60,374,160],['40',235,375,40],['战列改造核心',72,302,166],['43',890,303,38])
  let s=review(L.create(),x)
  assert.deepEqual(s.port.cores,[170,23,null,40,8])
  assert.equal(R.summary(s,time).find(x=>x.id==='cores').state,'partial')
  assert.equal(H.coreRank(s.port)[0].core,'潜艇')
  s=review(s,'战列核心 × 0')
  assert.equal(R.summary(s,time).find(x=>x.id==='cores').state,'ready')
  assert.equal(R.summary(s,time+86400000).find(x=>x.id==='cores').state,'stale')
})
test('conflicts and uncertain scores require review, private pages abort without emitting text',()=>{
  const r=R.read(frame(['钢材860',4,16,108],['钢材870',6,102,104],['弹药18',40,290,110,.66],['潜艇改造核心2',13,170,170,.38]))
  assert.equal(r.filter(x=>x.checked).length,0)
  assert.equal(r.filter(x=>x.conflict).length,2)
  assert.equal(r.length,3)
  assert.throws(()=>R.merge(L.create(),r,time))
  for(const w of ['隐私政策','短信验证码','密码登录','充值确认'])assert.throws(()=>R.read('铝材12\n'+w))
  assert.equal(R.read('UID 123456789\n提督名测试\n账号等级不可见'.replace('账号等级不可见','')).length,0)
})
test('inventory requires exact names and quantities, merge absolute, repeated pages are idempotent and scope is explicit',()=>{
  const s=L.create()
  const rows='燃料 1,234\n弹药500\n钢铁×4500\n铝材 48\n快速修理工具 28\n战利品 42\n装备仓库\nF-4B×2\n胡德 Lv.91 已锁定\nU-81 Lv59 未锁定\nU-81 Lv60 未锁定\n列克星敦 Lv.98\n舰船数量 122/300'
  const t=review(s,rows)
  assert.equal(s.port.ships.length,0)
  assert.deepEqual(t.port.stocks,[1234,500,4500,48])
  assert.equal(t.port.fast,28)
  assert.equal(t.bank.战利品,42)
  assert.equal(t.port.gear['F-4B'],2)
  assert.equal(t.port.ships.length,3)
  assert.equal(t.port.ships.find(v=>v.name==='胡德').lock,'main')
  assert.equal(t.port.ships.find(v=>v.name==='U-81').lock,'copy')
  assert.equal(t.port.expected.ships,122)
  const v=review(t,rows)
  assert.equal(v.port.ships.length,3)
  assert.equal(v.port.gear['F-4B'],2)
  assert.equal(R.summary(v,time).find(x=>x.id==='ships').state,'partial')
  assert.equal(R.summary(v,time).find(x=>x.id==='gear').state,'partial')
  assert.ok(!JSON.stringify(v).includes('胡德Lv'))
  assert.equal(R.read('获得F-4B×4\n奖励：战利品×19').length,0)
  assert.equal(review(t,'装备仓库\nF-4B×1').port.gear['F-4B'],1)
})
test('recognizes maps, timers, task progress, known and new events, exchange quotes independently',()=>{
  const t=review(L.create(),'当前海域 10-1 进度 44%\n3-4 已通关\n2-2 已压制\n远征第9章 已开放\n已签到\n邮件 未领取\n胡德 修理 01:07:40\n完成远征 2/3\n限时任务 测试补给 3/12 截止2026-12-30\n兑换商店\nF-4B 战利品 99')
  assert.deepEqual(t.cleared,['3-4'])
  assert.deepEqual(t.port.suppressed,['2-2'])
  assert.equal(t.port.currentMap,'10-1')
  assert.equal(t.port.boss['10-1'],44)
  assert.equal(t.port.chapter,9)
  assert.equal(H.stateOf(t,'sign',time),'done')
  assert.equal(H.stateOf(t,'mail',time),'pending')
  assert.equal(t.port.daily.mail,false)
  assert.equal(t.port.repairs[0].minutes,68)
  assert.equal(t.port.repairs[0].scrub,'actual')
  assert.equal(L.get(t,'d_expedition',time),2)
  assert.deepEqual(t.missionNotes,[{title:'测试补给',end:'2026-12-30',progress:3,max:12}])
  assert.equal(t.port.quotes['战利品|F-4B'].price,99)
  assert.equal(t.bank.战利品,0)
  assert.equal(t.port.gear['F-4B'],undefined)
  assert.equal(R.read('10-1').length,0)
  assert.equal(R.read('出征首胜 9/10\n装备仓库\nF-4B\n1/2').length,0)
})
test('batch numeric strips are hypotheses, do not infer top bar icon values as facts',()=>{
  const r=R.read(frame(['1222',350,10,80],['2345',555,10,75],['4567',760,10,71],['888',975,10,62]))
  assert.equal(r.length,4);assert.ok(r.every(x=>!x.checked&&x.area==='stocks'))
  const t=R.merge(L.create(),r,time)
  assert.deepEqual(t.port.stocks,[1222,2345,4567,888])
})
test('backup rejects invalid observations and preserves previous manual settings',()=>{
  const s=L.create();s.exitGame=true
  const t=review(s,'驱逐核心 20')
  assert.equal(t.exitGame,true)
  assert.equal(L.restore(L.backup(t)).exitGame,false)
  t.port.seen.cores=-1
  assert.throws(()=>L.restore(L.backup(t)))
})
test('ship grid and ambiguous short names need review, icon alone never decides a lock',()=>{
  const raw=frame(['舰船列表',500,60],['胡德',60,190,114],['Lv.90',69,145,92],['列克星敦',352,191,114],['Lv100',360,145,96],
    ['萨拉托加',633,190,117],['Lv.65',651,145,91],['40',70,380,55])
  const rows=R.read(raw).filter(r=>r.kind==='ship')
  assert.deepEqual(rows.map(x=>x.data.level).sort(),[100,100,65,90])
  assert.ok(rows.every(x=>!x.checked&&x.data.lock==='unknown'))
  const cv=rows.filter(r=>r.data.name.includes('列克星敦'))
  assert.ok(cv.every(r=>r.conflict))
  assert.throws(()=>R.merge(L.create(),cv,time))
  assert.equal(R.merge(L.create(),cv.slice(0,1),time).port.ships.length,1)
})
test('single-ship detail fields only attach when exactly one hull is identified, full and skill never inferred from level',()=>{
  const t=review(L.create(),'舰船详情\n胡德改 Lv.120 已锁定\n技能等级 2/3\n强化已满\n装备格 4\n第1格 美国三联14英寸炮\n提督等级 85')
  assert.equal(t.port.ships[0].refit,'yes')
  assert.equal(t.port.ships[0].skill,2)
  assert.equal(t.port.ships[0].skillMax,3)
  assert.equal(t.port.ships[0].full,true)
  assert.equal(t.port.ships[0].equipped[0],'美国三联14英寸炮')
  assert.equal(t.port.ships[0].verifiedGear,undefined)
  assert.equal(t.port.commander,85)
  const s=review(L.create(),'舰船详情\n胡德Lv.120\n赤城Lv.120\n技能等级3/3\n强化已满')
  assert.ok(s.port.ships.every(x=>!x.full&&x.skill===undefined))
})
test('a reviewed level update for a named training duplicate replaces it without overwriting locked main',()=>{
  const s=review(L.create(),'U-81 Lv.105 已锁定\nU-81 Lv.59 未锁定')
  s.port.ships[1].trainCopy=true
  const rows=R.read('U-81 Lv.60 未锁定')
  rows[0].match=1
  const t=R.merge(s,rows,time)
  assert.equal(t.port.ships.length,2)
  assert.equal(t.port.ships[1].level,60)
  assert.equal(t.port.ships[0].level,105)
  rows[0].match=0
  assert.throws(()=>R.merge(s,rows,time))
})
test('split equipment quantities and core labels on grid, meaningful quest title separate from progress',()=>{
  const r=R.read(frame(['装备仓库',40,30],['F-4B',170,315,98],['×3',197,275,50],['轰-5',490,318,92],['×5',494,276,46],
    ['射程',200,470,80],['改造核心',100,603,140],['5',90,560,30]))
  assert.equal(r.filter(v=>v.kind==='gear').length,2)
  assert.ok(r.every(x=>!x.checked))
  const current=R.merge(L.create(),r,time)
  assert.deepEqual(current.port.gear,{'F-4B':3,'轰-5':5})
  const s=review(L.create(),frame(['每日任务',60,30],['完成远征',120,108,121],['2/3',910,110,49],['出征首胜',120,250,116],['1/1',920,251,49]))
  assert.equal(L.get(s,'d_expedition',time),2)
  assert.equal(L.get(s,'d_first',time),1)
})
