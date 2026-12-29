const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const name of ['catalog','arsenal','guide','harbor','model','reader'])require('../web/'+name+'.js')
const R=PortReader,H=Harbor,L=Lex
const time=Date.parse('2026-12-27T17:00:00+08:00')
const frame=(...rows)=>({width:1280,height:720,lines:rows.map(([text,x=10,y=0,w=100,score=.98])=>({text,box:[x,y,w,30],score}))})
const review=(s,x)=>R.merge(s,R.read(x).filter(row=>row.checked),time)
function lootPage(){
  const pg=frame(...['全部','装备','换装','舰船','其他'].map((t,i)=>[t,200+i*166,16,71]),
    ['全部',355,87,46],['类型',540,87,49],['380',949,86,66],['257',1076,86,75],
    ['HJP-12型火箭发射器',459,168,231],['剩余1次兌換',459,232,121,.90],['120',1112,235,55],
    ['“覆灭”',470,319,79],['巨型鱼雷',552,319,118],['剩余1次兑换',459,384,121],['110',1110,384,55],
    ['SQS-23声纳',459,471,156],['剩余3次兑换',459,534,121],['100',1110,534,55])
  pg.loot={balance:true,prices:[250,399]}
  return pg
}
test('the verified event menu is discarded, login or an extra private label still blocks it',()=>{
  const side=['商城','活动','建造','图鉴','好友','战备券','战利品','登录奖励','升级奖励','首充奖励']
  const menu=ts=>frame(...ts.map((t,i)=>[t,50,20+i*30]))
  assert.deepEqual(R.read(menu([...side,'燃料 50'])),[])
  assert.deepEqual(R.read(menu(side.slice(0,-1))),[])
  for(const ts of [side.slice(1),[...side,'登录'],[...side,'验证码']])assert.throws(()=>R.read(menu(ts)),/登录/)
})
test('trophy shelf separates two currencies, keeps both parts of a title and limits a wish to remaining stock',()=>{
  const pg=lootPage(),s=L.create(),id='战利品|HJP-12型火箭发射器'
  const rows=R.read([pg,pg])
  assert.deepEqual(rows.map(v=>v.kind).sort(),['bank','quote','quote'])
  assert.equal(rows.find(v=>v.kind==='bank').data,257)
  assert.equal(rows.find(v=>v.key===id).left,1)
  assert.ok(rows.find(v=>v.key==='战利品|“覆灭”巨型鱼雷'))
  const saved=review(s,pg)
  assert.equal(saved.bank.战利品,257)
  assert.deepEqual(saved.port.quotes[id],{price:120,at:time,left:1})
  saved.wish[id]=2
  assert.equal(L.budget(saved,'战利品',time).cost,120)
  assert.deepEqual(L.budget(saved,'战利品',time).adjusted,[{id,name:'HJP-12型火箭发射器',wanted:2,qty:1,expired:false}])
  assert.equal(L.budget(saved,'战利品',time+8*86400000).cost,240)
  assert.equal(saved.owned[id],undefined)
  saved.port.quotes[id].left=0
  assert.equal(L.budget(saved,'战利品',time).cost,0)
  assert.equal(L.budget(saved,'战利品',time).adjusted[0].qty,0)
  assert.equal(saved.wish[id],2)
  assert.equal(R.audit(saved,pg,time).rows.find(v=>v.key===id).unchanged,false)
  assert.equal(L.quote(saved,id,time-1),undefined)
  assert.equal(L.exchangeRoom(saved,id,time-1),2)
})
test('long scans are strictly limited to the shelf and never apply unrelated fields',()=>{
  const pg=lootPage()
  assert.throws(()=>R.read(Array(33).fill(pg)),/32/)
  pg.shelf=true
  const rows=R.read(Array(280).fill(pg))
  assert.equal(rows.length,3)
  assert.equal(rows[0].pages.length,280)
  assert.throws(()=>R.read(Array(281).fill(pg)),/280/)
  const other={...frame(['快修 33']),shelf:true,loot:{prices:[]}}
  assert.deepEqual(R.read([other]),[])
  assert.throws(()=>R.read([...Array(32).fill(pg),frame(['快修 33'])]),/32/)
})
test('two unrelated currencies can be mixed, never attach a price to both or infer a token from the title',()=>{
  const pg=lootPage()
  pg.lines.find(r=>r.text.includes('HJP')).text='飞龙S.4(红天使)'
  pg.lines.find(r=>r.text==='120').text='400'
  pg.loot.prices=[399]
  pg.loot.medals={balance:true,prices:[250]}
  const state=review(L.create(),pg),id='功勋|飞龙S.4（红天使）'
  assert.equal(state.bank.功勋,380)
  assert.equal(state.bank.战利品,257)
  assert.deepEqual(state.port.quotes[id],{price:400,at:time,left:1})
  assert.equal(state.port.quotes['战利品|“覆灭”巨型鱼雷'].price,110)
  state.wish[id]=1
  assert.equal(L.budget(state,'功勋',time).short,20)
  assert.equal(L.budget(state,'战利品',time).cost,0)
  pg.loot.prices=[250,399]
  assert.ok(!R.read(pg).some(v=>v.key===id))
  pg.loot.medals.prices=[399]
  assert.ok(!R.read(pg).some(v=>v.kind==='quote'))
  pg.loot.medals={balance:false,prices:[]}
  assert.ok(!R.read(pg).some(v=>v.key==='功勋'))
})
test('trophy names share exact national aliases with inventory and ambiguous OCR is never fuzzy matched',()=>{
  assert.equal(R.lookupGear('SBD(百斯特)'),'SBD（百思特）')
  assert.equal(R.lookupGear('SBD(百思特机)'),'SBD（百思特机）')
  assert.equal(R.lookupGear('AK-630'),'АК-630')
  assert.equal(R.lookupGear('AK-630(MR-123)'),'AK-630（MR-123）')
  assert.equal(R.lookupGear('E国18英寸主炮(M)'),'英国18英寸主炮（M）')
  for(const [title,expected,price] of [['E国双联5英寸炮','英国双联5英寸炮',50],['E国三联9.2寸主炮','英国三联9.2寸主炮',65],
      ['be-6水上飞机(轰炸)','Бе-6水上飞机（轰炸）',60],['PBY-6000火箭深弹','РБУ-6000火箭深弹',80],['BTD-1毀灭者(2000磅)','BTD-1毁灭者（2000磅）',70],
      ['E国双联5英寸炮(？)',null,50]]){
    const p=lootPage()
    p.lines.find(r=>r.text.includes('HJP')).text=title
    p.lines.find(r=>r.text==='120').text=String(price)
    p.loot.prices=[250]
    const rows=R.read(p).filter(v=>v.kind==='quote')
    assert.equal(rows[0]?.label??null,expected)
    if(expected){
      assert.equal(rows[0].checked,true)
      const stock=R.read(frame(['未装备',50,46],[title,158,217,133],['×2',185,177,44])).find(r=>r.kind==='gear')
      assert.equal(stock?.key,expected)
    }
  }
})
test('trophy shelf rejects modals and unrelated balances, detects conflicting limits and requires a matched icon',()=>{
  const pg=lootPage(),quotes=p=>R.read(p).filter(v=>v.kind==='quote')
  assert.equal(R.read({...pg,loot:undefined}).length,0)
  assert.equal(R.read({...pg,lines:pg.lines.concat(frame(['是否兑换',370,240]).lines)}).length,0)
  const q=lootPage()
  q.lines.find(r=>r.text==='剩余1次兌換').text='剩余2次兑换'
  assert.ok(!quotes([pg,q]).find(x=>x.label.includes('HJP')).checked)
  pg.lines=pg.lines.filter(v=>v.text!=='257'&&v.text!=='剩余1次兑换')
  assert.ok(!R.read(pg).some(v=>v.kind==='bank'))
  assert.equal(quotes(pg).length,1)
  pg.loot.prices=[550]
  pg.lines.find(r=>r.text==='100').text='180'
  assert.equal(quotes(pg)[0].checked,false)
})
test('a clipped closing parenthesis and newly listed known equipment are review only',()=>{
  const p=lootPage()
  p.loot.prices=[250]
  const title=p.lines.find(r=>r.text.includes('HJP'))
  title.text='仮装九四式四十厘三联主炮(可回收物'
  p.lines.find(r=>r.text==='120').text='30'
  let row=R.read(p).find(r=>r.kind==='quote')
  assert.equal(row.checked,false)
  assert.match(row.hint,/括号/)
  title.text='改良型声纳'
  row=R.read(p).find(r=>r.kind==='quote')
  assert.equal(row.checked,false)
  assert.match(row.hint,/新上架/)
  title.text='飞龙S.4(红天使)'
  assert.equal(R.read(p).some(r=>r.kind==='quote'),false)
})
test('a stale quest list immediately after Monday reset needs review, event tasks remain usable',()=>{
  const s=L.create(),before=Date.parse('2026-12-28T02:59:00+08:00'),after=before+120000
  const pg=frame(['[远征]大成功！',330,95],['任务目标:获得3次远征大成功',330,153,290],['任务完成度:',985,107],['66%',1098,104,54],
    ['大获全胜',330,274],['任务目标:舰队出征,获得20场战斗胜利(任意关卡)',330,333,423],['任务完成度:',985,288],['85%',1098,285,54],
    ['食材全带走',330,457],['任务目标:进行25次远征',330,511,250],['任务完成度:',985,465],['40%',1098,465,54])
  const old=R.audit(s,pg,before).rows
  assert.deepEqual(old.filter(r=>r.checked).map(r=>r.key).sort(),['d_great','w_wins','x_expedition'])
  const saved=R.merge(s,old,before)
  assert.throws(()=>R.merge(s,old,after),/刷新/)
  const rows=R.audit(saved,pg,after).rows
  assert.deepEqual(rows.filter(r=>r.checked).map(r=>r.key),['x_expedition'])
  assert.match(rows.find(r=>r.key==='d_great').hint,/刷新/)
  const fresh=R.audit(saved,frame(['大获全胜',330,95],['任务目标:舰队出征,获得20场战斗胜利(任意关卡)',330,153,423],
    ['任务完成度:',985,108],['0%',1098,105,54]),after)
  assert.ok(fresh.rows.find(r=>r.key==='w_wins').checked)
  L.set(saved,'d_first',1,before);L.set(saved,'d_wins',10,before)
  const restarted=R.audit(saved,frame(['击退敌军舰队',330,95],['任务目标:舰队出征,获得一次胜利',330,153,270],['领取奖励',1054,204],
    ['击退敌军舰队10次',330,274],['任务目标:舰队出征,获得10次战斗胜利',330,333,343],['任务完成度:',985,288],['0%',1098,285,54]),after)
  assert.deepEqual(restarted.rows.filter(r=>r.checked).map(r=>r.key).sort(),['d_first','d_wins'])
  assert.ok(R.audit(saved,pg,after+24*3600000).rows.find(r=>r.key==='w_wins').checked)
})
const rosterPage=(...entries)=>{
  const page=frame(['选择舰船',144,12],['快速编队',1115,210],['船坞容量',1001,23],['67/100',1132,22],['排列顺序',1119,335],['显示切换',1120,110],['全部舰船',1105,135])
  const word=(text,score=.98)=>({text,score})
  page.cards=Array.from({length:7},(_,i)=>{
    const [name,level,lock,type,confidence]=entries[i]||[]
    return name?{name:word(name,confidence),level:word(level),lock,type:word(type)}:{lock:'unknown'}
  })
  return page
}
test('roster protects busy ships and a missing status never clears the existing hold',()=>{
  const page=rosterPage(['晓','LV.35','main','驱逐(J国)'],['Z31','LV.50','main','驱逐(G国)'],['胡德','LV.110','main','战巡(E国)'])
  page.cards[0].activity='修理中'
  page.cards[1].activity='远征中'
  page.cards[2].activity='远征中？'
  const read=R.read(page).filter(x=>x.kind==='ship')
  assert.equal(read.length,3)
  assert.deepEqual(read.filter(x=>x.data.busy).map(x=>x.label).sort(),['Z31','晓'])
  assert.match(read.find(x=>x.label==='Z31').hint,/远征中/)
  const first=review(L.create(),page)
  delete page.cards[1].activity
  const s=review(first,page)
  assert.equal(s.port.ships.find(x=>x.name==='Z31').busy,true)
  assert.equal(s.port.ships.find(x=>x.name==='Z31').activity,'远征中')
  assert.equal(s.port.ships.find(x=>x.name==='胡德').busy,false)
})
test('seven-column list reads slot identity, explicit lock and capacity with no cross-card stitching',()=>{
  const main=['胡德','LV.110','main','战巡(E国)'],copy=['胡德','LV.1','copy','战巡(E国)']
  const page=rosterPage(main,copy,copy,['Z31','LV.1','unknown','驱逐(G国)'],['大鳳','LV.95','main','装母(J国)'])
  const rows=R.read([page,page]),ships=rows.filter(x=>x.kind==='ship')
  assert.equal(ships.length,5)
  assert.equal(rows.find(x=>x.kind==='expected').data,67)
  assert.equal(ships.filter(x=>x.data.lock==='copy').length,2)
  assert.equal(ships.find(x=>x.key.includes('Z31')).checked,false)
  assert.equal(ships.find(x=>x.label==='大凤').checked,true)
  assert.ok(ships.filter(x=>x.data.lock==='copy').every(x=>!x.checked))
  const merged=R.merge(L.create(),rows.filter(r=>r.checked||r.data.lock==='copy'),time)
  assert.equal(merged.port.ships.length,4)
  assert.equal(merged.port.ships.filter(x=>x.name==='胡德').length,3)
  assert.equal(merged.port.ships.filter(x=>x.name==='胡德'&&x.lock==='main')[0].level,110)
  assert.equal(merged.port.expected.ships,67)
})
test('a cropped trailing slash leaves a level to review, preserving all same-level positions',()=>{
  const duplicate=['G15','LV.1/','copy','装母(J国)']
  const page=rosterPage(duplicate,duplicate,duplicate,['G15','LV.1/','main','装母(J国)'],
    ['G14','LV.10/20','main','装母(J国)'],['G14','LV.3//','copy','装母(J国)'])
  const ships=R.read([page,page]).filter(v=>v.kind==='ship')
  assert.equal(ships.length,4)
  assert.ok(ships.every(r=>r.data.level===1&&!r.checked&&r.hint.includes('等级')&&r.pages.length===2))
  assert.equal(ships.filter(r=>r.data.lock==='copy').length,3)
  assert.equal(R.shipName('大鳳'),'大凤')
})
test('a main with an unresolved lock stays distinct from its same-name copy',()=>{
  const s=review(L.create(),'U-81 Lv.105 已锁定\nU-81 Lv.59 未锁定')
  const page=rosterPage(['U-81','LV.105','unknown','潜艇(G国)'])
  const row=R.audit(s,page,time).rows.find(v=>v.kind==='ship')
  assert.ok(!row.checked&&row.needsIdentity)
  assert.throws(()=>R.merge(s,[row],time),/锁标/)
  const after=R.merge(s,[{...row,match:0}],time)
  assert.equal(after.port.ships[0].lock,'main')
  assert.equal(after.port.ships[1].lock,'copy')
})
test('roster requires a real list, known ship type and an unambiguous level',()=>{
  const page=rosterPage(['獒','LV.1','copy','重巡(J国)'],['胡德','LV.1i0','main','战巡(E国)'],
    ['U-96','LV.88','main','轻巡(E国)'],['Z31','LV.81','main','驱逐(G国)',.78],
    ['大黄蜂','LV.0','main','航母(U国)'])
  const ships=r=>R.read(r).filter(x=>x.kind==='ship')
  const rows=ships(page)
  assert.deepEqual(rows.map(r=>r.label),['高雄','Z31'])
  assert.equal(rows.filter(r=>r.checked).length,0)
  assert.equal(ships({...page,lines:page.lines.slice(1)}).length,0)
  assert.equal(ships({...page,cards:page.cards.slice(0,6)}).length,0)
  assert.equal(ships({...page,lines:[...page.lines,...frame(['是否替换']).lines]}).length,0)
  const ambiguous=rosterPage(['列克星敦','LV.67','main','航母(U国)'])
  assert.ok(ships(ambiguous).length>=2&&ships(ambiguous).every(x=>!x.checked&&x.conflict))
})
test('a censored ship name can suggest the catalog entry but never infer a lock',()=>{
  assert.equal(R.shipName('犬'),'爱宕')
  const row=R.read('犬 Lv.1').find(r=>r.kind==='ship')
  assert.equal(row.data.name,'爱宕')
  assert.equal(row.data.lock,'unknown')
  assert.equal(row.checked,false)
  assert.equal(R.read('犬').length,0)
  assert.equal(R.shipName('犬A'),undefined)
})
test('short display names require a matching class, and can never turn into a confirmed ship on their own',()=>{
  const page=rosterPage(['柿','LV.1','copy','驱逐(J国)'],['鹰','LV.73','main','轻母(J国)'],
    ['鹰','LV.67','main','潜艇'],['柿','LV.30','main','战列'],['鲕','LV.10','unknown','潜艇'])
  const ships=R.read(page).filter(r=>r.kind==='ship')
  assert.deepEqual(ships.map(r=>r.data.name),['敷波','神鹰','鹰','吕-34'])
  assert.ok(ships.every(r=>!r.checked))
  assert.equal(R.shipName('柿'),'敷波')
  assert.equal(R.shipName('鹰'),undefined)
  assert.deepEqual(R.read('鹰 Lv.28').map(r=>r.data.name).sort(),['神鹰','鹰'].sort())
  assert.ok(R.read('鹰 Lv.28').every(r=>!r.checked&&r.conflict))
  assert.equal(R.read('鹰 修理 0:11:29').length,0)
  assert.ok(!R.read('柿 修理 0:11:29').some(r=>r.checked))
  assert.equal(R.shipName('柿子'),undefined)
})
test('ship and development yards keep blueprints apart and exclude the premium balance',()=>{
  const yard=(which,qty,...extra)=>frame(['建造',200,10],['解装',365,13],['开发',525,13],['废弃',694,10],
    [String(qty),878,82,56],['7',1020,84,20],['330',1160,81,50],
    ['点击开始'+which,975,160,174],['开始'+which,1001,213,124],...extra)
  const ship=yard('建造',61),gear=yard('开发',215)
  assert.deepEqual(review(L.create(),[ship,gear]).port.items,{建造图纸:61,快建:7,开发图纸:215})
  for(const bad of [yard('开发',61,['开始建造',1003,341]),yard('建造',21,['确定',550,352]),yard('建造',12,['4',1040,88])]){
    assert.equal(R.read(bad).filter(r=>r.checked).length,0)
  }
  assert.ok(!R.read([ship,gear]).some(r=>r.data===330))
  const complete=yard('建造',19,['建造完成',1006,350])
  complete.lines[0].text='建造完成'
  assert.deepEqual(review(L.create(),complete).port.items,{建造图纸:19,快建:7})
  complete.lines[0].score=.78
  assert.equal(R.read(complete).filter(r=>r.kind==='item').length,0)
})
test('decisive shelf reads the selected chapter and disks independently from node scores',()=>{
  const labels=[['沉默战士',94,24],['显示',998,65],['奖励',1090,68],['说明',1180,67],
    ['20/20',700,294],['0/30',410,247],['9/10',444,211],['重置关卡',610,650]]
  const shelf=(name='Ex-6 进攻方向',disk='二12/12⊕',score=.99)=>frame(...labels,[name,1046,588,164], [disk,342,648,71,score])
  const s=review(L.create(),shelf())
  assert.equal(s.port.stage,'E6')
  assert.equal(s.port.disks,12)
  assert.deepEqual(s.cleared,[])
  const changed=review(s,shelf('EX-1群岛反击','-2/12'))
  assert.equal(changed.port.disks,2)
  assert.equal(changed.port.stage,'E1')
  assert.ok(!R.read(shelf('EX-2群岛反击','15/12')).length)
  assert.ok(!R.read(frame(['EX-5猎火鸡',1050,588],['12/12',342,648])).length)
  assert.equal(R.read(shelf('EX-5猎火鸡','二1/12',.76)).find(x=>x.kind==='disks').checked,false)
  assert.ok(R.read([shelf(),shelf('Ex-2激战海空')]).filter(x=>x.kind==='stage').every(x=>x.conflict&&!x.checked))
})
test('map browser reads clear flags and chapter locks without recording the lock requirement as cleared',()=>{
  const tabs=[['出征',220,14],['演习',360,14],['远征',540,14],['战役',720,14],['决战',890,14]]
  const open=frame(...tabs,['7-1/比斯开湾',970,130,135],['已通关',1076,181],['显示',1130,607])
  const locked=frame(...tabs,['8-1/百慕大中心海域',940,123,210],['通关7-5百慕大三角防波堤',630,350,280])
  const s=review(L.create(),[open,locked])
  assert.deepEqual(s.cleared,['7-1'])
  assert.equal(s.port.mapLocks['8-1'],'7-5')
  assert.equal(s.port.currentMap,'')
  const circle=frame(...tabs,['1-5/乌兰托附近水域',939,123,210],['已通关',1076,181])
  assert.deepEqual(review(s,circle).cleared,['7-1','1-5'])
  for(const bad of [frame(...tabs,['7-1/错误名称',970,130],['已通关',1076,181]),
    frame(...tabs,['7-1/比斯开湾',970,130],['已通关',600,440]),frame(['7-1/比斯开湾',970,130],['已通关',1076,181])]){
    assert.deepEqual(R.read(bad).filter(x=>x.kind==='clear'||x.kind==='current'),[])
  }
})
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
test('sortie first victory joins only an exact neighbouring objective ending',()=>{
 const parts=[['击退敌军舰队',330,459],['任务目标:舰队出征，获得',332,514,182],['任务完成度：',985,469],['0％',1101,466,58]]
 const tasks=(...end)=>R.read(frame(...parts,...end)).filter(r=>r.kind==='task').map(r=>[r.key,r.data])
 const ok=['一次胜利',523,514]
 assert.deepEqual(tasks(ok),[['d_first',0]])
 assert.equal(R.read(frame(...parts,ok)).find(r=>r.kind==='task').display,'未完成')
 parts[3][0]='100%'
 assert.equal(R.read(frame(...parts,ok)).find(r=>r.kind==='task').display,'已完成')
 parts[3][0]='0%'
 for(const bad of [[],[ok,ok],[['一次胜利',523,489]],[['一次胜利',650,514]],[['一次胜利',523,514,93,.72]],[['三次胜利',523,514]]])
   assert.deepEqual(tasks(...bad),[])
})
test('sortie chains record only the progress reported for each individual card',()=>{
 const pg=frame(['击破敌军主力',330,95],['任务目标:舰队出征，击破任意关卡最终节点敌军舰队',330,151,465],['领取奖励',1055,201],
   ['击退敌军舰队10次',330,274],['任务目标:舰队出征,获得10次战斗胜利',330,334,420],['任务完成度:',985,289],['10%',1090,287,56],
   ['舰队休整',330,457],['任务目标:进行5次修理',330,511,212],['任务完成度:0%',982,463,178])
 const second=frame(['舰队补给',330,95],['任务目标:进行10次补给',330,151,212],['任务完成度:',985,109],['60%',1090,110,56])
 const data=review(L.create(),[pg,second])
 assert.deepEqual(['d_boss','d_wins','d_repair','d_supply'].map(id=>L.get(data,id,time)),[1,1,0,6])
 assert.equal(L.questState(data,'d_repair',time).known,true)
 assert.equal(L.questState(data,'d_first',time).known,false)
})
test('a random core quest needs matching title, target, quantity and a single core reward',()=>{
 const card=[['[出征]作战：航空母舰',330,95],['任务目标:舰队出征，击沉5艘敌军舰队中的航空母舰',330,151,429],
   ['任务完成度：',985,105],['40%',1098,107],['奖励',125,201],['1',260,203,11]]
 const s=review(L.create(),frame(...card))
 assert.equal(L.task(s,'d_enemy0',time).enemy,'航母')
 assert.equal(L.get(s,'d_enemy0',time),2)
 const conflicts=L.create()
 L.chooseEnemy(conflicts,'d_enemy0','驱逐',time)
 assert.equal(R.audit(conflicts,frame(...card),time).rows.find(x=>x.key==='d_enemy0').checked,false)
 for(const bad of [card.slice(0,4),card.concat([['50',367,205]]),[card[0],['任务目标:舰队出征，击沉10艘敌军舰队中的驱逐舰',330,151,430],...card.slice(2)]]){
   assert.equal(R.read(frame(...bad)).some(x=>x.key==='d_enemy0'),false)
 }
})
test('resource hunts stay distinct from a core hunt, even across pages or a different sort order',()=>{
 const card=(target,goal,pct,a,b,y,blueprint='1')=>[
   ['[出征]作战：'+target,330,y],['任务目标:舰队出征，击沉'+goal+'艘敌军舰队中的'+target,330,y+56,426],
   ['任务完成度：',983,y+5],[pct+'%',1098,y+6],['奖励',125,y+105],
   [a,260,y+108],[b,379,y+108],[blueprint,493,y+108]]
 const ca=card('重型巡洋舰',5,40,'100','250',95)
 const cvl=card('轻型航空母舰',10,20,'150','100',275,'国1')
 const page=frame(...ca,...cvl),single=frame(...cvl)
 const s=review(L.create(),[page,single])
 assert.equal(L.task(s,'d_enemy1',time).enemy,'重巡')
 assert.equal(L.get(s,'d_enemy1',time),2)
 assert.equal(L.task(s,'d_enemy2',time).enemy,'轻母')
 assert.equal(L.get(s,'d_enemy2',time),2)
 assert.equal(L.get(s,'d_enemy0',time),0)
 const last=R.audit(s,single,time).rows.filter(x=>x.kind==='task')
 assert.equal(last.length,1)
 assert.equal(last[0].key,'d_enemy2')
 assert.equal(last[0].checked,true)
 for(const bad of [ca.slice(0,-1),ca.concat([['2',606,206]]),card('重型巡洋舰',5,40,'150','100',95),
   card('重型巡洋舰',5,40,'100','250',95,'2')]){
   assert.equal(R.read(frame(...bad)).filter(x=>x.kind==='task').length,0)
 }
})
test('two battlecruiser cards on one page have independent rewards, progress and claim status',()=>{
 const hunt=(y,core,done=false)=>[
   ['[出征]作战：战列巡洋舰',330,y],['任务目标:舰队出征，击沉5艘敌军舰队中的战列巡洋舰',330,y+55,465],
   ['奖励',125,y+104],...(core?[['1',260,y+111]]:[['300',260,y+108],['300',379,y+107],['1',495,y+107]]),
   ...(done?[['领取奖励',1054,y+107]]:[['任务完成度：',982,y+8],[core?'40%':'20%',1100,y+7]])]
 const tasks=(...lines)=>R.read(frame(...lines)).filter(r=>r.kind==='task'&&r.checked)
 const assignments=(...lines)=>Object.fromEntries(tasks(...lines).map(r=>[r.key,r.data]))
 assert.deepEqual(assignments(...hunt(95,false),...hunt(275,true)),{d_enemy0:{enemy:'战巡',n:2},d_enemy1:{enemy:'战巡',n:1}})
 assert.deepEqual(assignments(...hunt(95,true,true),...hunt(275,false)),{d_enemy0:{enemy:'战巡',n:5},d_enemy1:{enemy:'战巡',n:1}})
 assert.deepEqual(assignments(...hunt(95,false),...hunt(275,true).slice(0,3)),{d_enemy1:{enemy:'战巡',n:1}})
 assert.deepEqual(tasks(...hunt(95,false),['[出征]作战：战列巡洋舰',330,97]),[])
})
test('historical battle page identifies all five ordered balances, ignoring rewards and the reset button',()=>{
 const base=[...['出征','演习','远征','战役','决战'].map((v,i)=>[v,198+166*i,11]),
    ['困难难度',958,90],['重置',1152,92],['2/500',1122,14],['10',260,173],['20%+6%',350,521],
    ...H.cores.map((v,i)=>[v+'改造核心',123+245*i,538])]
 const strip=[115,75,119,91,67].map((v,i)=>[String(v),150+150*i,92,48])
 const get=rows=>R.read(frame(...rows)).filter(r=>r.kind==='core'&&r.checked).map(r=>r.data)
 assert.deepEqual(get(base.concat(strip)),[115,75,119,91,67])
 const remaining=H.cores.map((v,i)=>['6/8',211+247*i,594,41])
 const moved=base.map(r=>r[0]==='困难难度'?['>>困难难度',941,88]:r)
 assert.deepEqual(get(moved.concat(strip)),[115,75,119,91,67])
 const actual=review(L.create(),frame(...moved,...strip,...remaining))
 assert.equal(actual.port.limits.battle,6)
 assert.equal(L.get(actual,'battle',time),2)
 for(const counts of [remaining.slice(0,2),remaining.concat([['8/8',210,593]]),remaining.map((r,i)=>i===1?['5/8',458,594]:r)]){
   assert.equal(R.read(frame(...base,...strip,...counts)).some(r=>r.key==='battle'),false)
 }
 for(const rows of [base.concat(strip.slice(1)),base.concat(strip,[['19',753,92]]),base.slice(0,-1).concat(strip),base.concat(strip,[['确认',637,493]])]){
   assert.deepEqual(get(rows),[])
 }
})
test('core list pairs the far right owned quantity, never the resource bar or a neighbouring row',()=>{
 const head=[['核心列表',92,33],['91250',366,98],['分解',1052,225]]
 const a=[['航母改造核心',255,153,146],['拥有：82',1017,161,112]]
 const b=[['巡洋改造核心',255,308,146],['拥有：63',1017,316,112]]
 const c=[['潜艇改造核心',255,463,146],['拥有：101',1017,470,112]]
 const read=(...rows)=>R.read(frame(...head,...rows)).filter(r=>r.kind==='core').map(r=>[r.key,r.data,r.checked])
 assert.deepEqual(read(...a,...b,...c),[[3,82,true],[1,63,true],[4,101,true]])
 assert.deepEqual(read(a[0],...b),[[1,63,true]])
 assert.deepEqual(read(...a,['拥有：56',1030,152]),[])
 assert.deepEqual(read(...a,['确认',702,494]),[])
 assert.deepEqual(read(a[0],b[1]),[])
 assert.deepEqual(read(...a,['分解数量',550,222]),[])
})
test('bath supply bar reads the tool count separately from fuel, steel and the quick switch',()=>{
 const pg=[['选择受损舰船',53,48,203],['32691',108,105,61],['40000',245,105,61],['134',357,105,60],['快速修理',486,105,90],
   ['0',609,108,16],['全部入浴',815,102],['全部修理',1021,104]]
 const s=review(L.create(),frame(...pg))
 assert.equal(s.port.fast,134)
 const textOnly=pg.slice(0,-2).concat([['全部入浴',870,107],['全部修理',1073,106]])
 assert.equal(review(L.create(),frame(...textOnly)).port.fast,134)
 assert.equal(R.read(frame(...textOnly,['全部修理',1066,107])).some(x=>x.key==='快修'),false)
 assert.deepEqual(s.port.stocks,[32691,null,40000,null])
 for(const bad of [pg.slice(0,-1),pg.filter((_,i)=>i!==3),pg.concat([['4',394,104,14]]),pg.concat([['确认',585,439]])]){
   assert.equal(R.read(frame(...bad)).some(x=>x.key==='快修'),false)
 }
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
test('inventory totals, unidentified items and verification remain independent',()=>{
  const s=L.create(),p=s.port
  p.seen={ships:time,gear:time}
  p.expected={ships:1,gear:6}
  p.ships=[{name:'赤城',type:'航母',lock:'main',busy:false,level:88}]
  p.gear={'F-4B':4}
  p.pendingGear=[{name:'型号待核',qty:2,lock:'locked'}]
  const row=(id,at=time)=>R.summary(s,at).find(r=>r.id===id)
  assert.equal(row('ships').total,1)
  assert.equal(row('ships').state,'partial')
  assert.equal(row('gear').total,6)
  assert.equal(row('gear').pending,2)
  assert.equal(row('gear').gap,0)
  p.verified.gear=time
  assert.equal(row('gear').state,'partial')
  p.pendingGear=[];p.gear['F-4B']=6
  assert.equal(row('gear').state,'ready')
  assert.equal(row('gear',time+86400000).state,'stale')
  assert.equal(row('stocks').total,null)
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
test('a plain rescan cannot alter a protected kit or silently merge identical copies',()=>{
  const s=L.create(),ship={name:'胡德',type:'战巡',level:90,busy:false,lock:'main',
    verifiedGear:true,keepKit:true,slots:1,equipped:['美国三联14英寸炮']}
  s.port.ships=[ship]
  const read=R.read('舰船详情\n胡德 Lv.91 已锁定\n装备格 1\n第1格 F-4B').find(r=>r.kind==='ship')
  assert.equal(read.data.equipped[0],'F-4B')
  const before=L.backup(s)
  const after=R.merge(s,[read],time).port.ships[0]
  assert.equal(after.level,91)
  assert.equal(after.verifiedGear,true)
  assert.deepEqual(after.equipped,ship.equipped)
  assert.equal(L.backup(s),before)
  const copy={name:'胡德',type:'战巡',level:1,busy:false,lock:'copy'}
  s.port.ships.push({...copy},{...copy,trainCopy:true})
  const dup=R.read('胡德 Lv.1 未锁定').find(r=>r.kind==='ship')
  assert.throws(()=>R.merge(s,[dup],time),/同名/)
  assert.equal(R.merge(s,[{...dup,match:2}],time).port.ships.length,3)
  assert.throws(()=>R.merge(s,[{...dup,match:0}],time),/锁定/)
  assert.throws(()=>R.merge(s,[{...read,match:-1}],time),/主力|同名/)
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
