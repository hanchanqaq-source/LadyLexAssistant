const {chromium}=require('playwright')
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath})
 try{
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https?:/,r=>r.abort())
  await page.addInitScript(()=>{
    window.launches=[]
    window.LadyAndroid={mode:()=>'linked',connected:()=>true,photos:()=>true,
      startLocal:body=>{launches.push(JSON.parse(body));return true},testCard:()=>true}
  })
  page.setDefaultTimeout(3000)
  await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
  const click=s=>page.locator(s).first().click()
  const action=id=>click('[data-action="'+id+'"]')
  const check=async label=>{
    const failures=await page.evaluate(()=>{
      let problems=[]
      const modal=document.querySelector('dialog[open]')
      const parent=modal||document.body
      if(document.documentElement.scrollWidth>innerWidth+1)problems.push('window')
      for(let row of parent.querySelectorAll('.job,.row,.wrap,.sheet-head,.sheet-body,.sheet-foot,.check,.draw-option,.daily-choice,.mastinner,.fleet-match,.campaign-head,.route-chip,.check-grid,.round-grid,.dashboard,.description,.field,.hero-actions,.tasks-head,.dockinner')){
        if(!row.clientWidth)continue
        if(row.scrollWidth>row.clientWidth+3&&!['auto','scroll'].includes(getComputedStyle(row).overflowX))problems.push(row.className)
      }
      if(modal&&modal.querySelector('.sheet-body').clientHeight<64)problems.push('no room for content')
      return [...new Set(problems)]
    })
    assert.deepEqual(failures,[],label+': '+failures.join(','))
  }
  const size=()=>page.locator('.jobdesc b').first().evaluate(row=>parseFloat(getComputedStyle(row).fontSize))
  assert((await page.locator('main .wrap').boundingBox()).width>1490,'large displays use extra width')
  const original=await size()
  await action('settings');await click('button[data-density="roomy"]');await action('close')
  assert(await size()>original)
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-density'),'roomy')
  for(const density of ['roomy','fit','dense']){
    for(const [width,height] of [[320,700],[390,844],[600,320],[800,450],[960,540],[1280,720],[1550,900],[1920,1080]]){
      await page.setViewportSize({width,height})
      await page.evaluate(d=>UI.setDensity(d),density)
      let label=density+' '+width
      await check(label)
      for(const id of ['dailyRound','drawBook','waitVoyage','resumeMap']){
        await page.evaluate(id=>{UI.S.port.currentMap='7-4';UI.go('home','today')
          const btn=document.querySelector('[data-action="'+id+'"]')
          if(btn)btn.click()
          else{const t=document.createElement('button');t.dataset.action=id;document.body.append(t);t.click();t.remove()}},id)
        assert.equal(await page.locator('#sheet[open]').count(),1,id)
        await check(label+' '+id)
        await page.evaluate(()=>UI.close())
      }
    }
  }
  await page.evaluate(()=>{
    UI.S.fleets[0][0].ship='测试旗舰'
    UI.S.config.exercise.fleet=1
    window.onLadyResult('日常 · 未能核对演习开战页，未继续｜已检查5页')
  })
  await action('dailyRound')
  await action('unfinishedExercise')
  await action('resumeExercise')
  assert.equal(await page.evaluate(()=>launches.length),0)
  await click('label:has(#exerciseConfirm)')
  await action('resumeExercise')
  const resume=await page.evaluate(()=>launches.pop())
  assert.equal(resume.plan.resume,'测试旗舰')
  assert.equal(resume.plan.count,0)
  assert(!('refreshSubs' in resume.plan))
  for(const key of ['repair','claim','expedition','supply'])assert.equal(resume.plan[key],false)
  await page.evaluate(()=>{UI.close();UI.S.fleets[0][0].ship='';UI.S.runs=[]})
  await page.evaluate(()=>{UI.S.port.items['建造图纸']=12;UI.S.port.stocks=[500,800,1200,2000];UI.S.selected=['exercise'];UI.refresh()})
  await action('dailyRound')
  assert.equal(await page.locator('#roundBuild').isChecked(),false)
  assert.equal(await page.locator('#roundSkipSubs').isChecked(),true)
  assert.equal(await page.locator('#roundRefreshSubs').isChecked(),true)
  assert.equal(await page.locator('#roundRefreshSubs').isDisabled(),false)
  for(const k of ['SkipSubs','Exercise']){
    await click('label:has(#round'+k+')')
    assert.equal(await page.locator('#roundRefreshSubs').isDisabled(),true)
    await click('label:has(#round'+k+')')
    assert.equal(await page.locator('#roundRefreshSubs').isDisabled(),false)
  }
  assert.equal(await page.locator('#session-minutes').count(),0)
  await action('runRound')
  const plan=await page.evaluate(()=>launches.pop())
  assert.equal(plan.plan.count,0)
  assert.equal(plan.plan.exercise,true)
  assert.equal(plan.plan.skipSubs,true)
  assert.equal(plan.plan.refreshSubs,true)
  for(const k of ['SkipSubs','Exercise','RefreshSubs']){
    await action('dailyRound')
    await click('label:has(#round'+k+')')
    if(k==='Exercise')await click('label:has(#roundRepair)')
    await action('runRound')
    assert(!('refreshSubs' in (await page.evaluate(()=>launches.pop())).plan))
  }
  assert(!plan.plan.waitMinutes&&!plan.plan.fastBudget)
  await action('waitVoyage')
  await action('beginWait')
  const wait=await page.evaluate(()=>launches.pop())
  assert.equal(wait.type,'waitVoyage')
  assert.deepEqual(Object.keys(wait.plan),['minutes'])
  await action('settings');await action('drawBook')
  await page.locator('#yardSearch').fill('U-505')
  await click('[data-yard-wish="U-505"]')
  await page.locator('#yardSearch').fill('U-96')
  await click('[data-yard-wish="U-96"]')
  await click('label:has(#dailyPursue)')
  await action('saveWishes')
  await page.evaluate(()=>UI.close())
  await action('dailyRound')
  await click('label:has(#roundBuild)')
  await action('runRound')
  const target=await page.evaluate(()=>launches.pop())
  assert.equal(target.plan.count,1);assert.equal(target.plan.target,'U-505')
  assert.equal(target.plan.reserve,11)
  await page.evaluate(()=>{
    const {S}=UI
    S.port.ships=[];S.port.currentMap='2-5';S.cleared=[]
    for(let i=0;i<6;i++){
      const v={name:'测试舰'+i,level:95,type:'航母',lock:'main',busy:false,slots:4,equipped:['烈风','烈风','F4U-7','F4U-7']}
      S.port.ships.push(v);S.fleets[2][i].ship=v.name
      Fitting.observeMounts(S.port,v,2,i,['烈风','烈风',null,'F4U-7'])
    }
    UI.go('maps','atlas')
  })
  for(const [width,height] of [[320,700],[640,320],[960,540],[1920,1080]]){
    await page.setViewportSize({width,height})
    await action('resumeMap');await check('推图选队 '+width)
    await action('inspectCourse');await check('出征前核对 '+width)
    assert.equal(await page.locator('#course-mirror').isChecked(),false)
    assert.match(await page.locator('body').innerText(),/优先迂回，最多 3 次。无论成功与否，每次消耗全队 10% 燃料/)
    assert.equal(await page.locator('#course-air').isChecked(),false)
    await click('label:has(#course-air)')
    await click('label:has(#course-mirror)')
    await click('[data-verify-course]')
    const preflight=await page.evaluate(()=>launches.pop())
    assert.equal(preflight.type,'passage');assert.equal(preflight.mirror,true)
    assert.equal(preflight.plan.fleet,3);assert.equal(preflight.plan.code,'2-5')
    assert.equal(preflight.plan.roster.length,6)
    assert.deepEqual(Object.keys(preflight.plan).sort(),['code','fleet','roster'])
  }
  await action('resumeMap');await action('inspectCourse')
  await click('[data-start-course]')
  const armed=await page.evaluate(()=>launches.pop())
  assert.equal(armed.type,'advance')
  assert.equal(armed.mirror,undefined)
  assert.equal(armed.plan.fleet,3)
  assert.equal(armed.plan.fastBudget,undefined)
  assert.equal(armed.plan.extraAir,undefined)
  await action('resumeMap');await action('inspectCourse')
  await click('label:has(#course-air)')
  await click('[data-start-course]')
  const opted=await page.evaluate(()=>launches.pop())
  assert.deepEqual(opted,{...armed,plan:{...armed.plan,extraAir:true}})
  await action('resumeMap');await action('inspectCourse')
  assert.equal(await page.locator('#course-air').isChecked(),false)
  await action('close')
  await action('seaRest');await action('startRest')
  assert.deepEqual(await page.evaluate(()=>launches.pop()),{type:'seaRest',confirmed:true,plan:{}})
  await page.evaluate(()=>{
    const {S}=UI
    S.port.fleetSource.fill('observed')
    for(const k of [0,1,3])for(let i=0;i<6;i++){
      const name='其他队'+k+'号'+i
      S.port.ships.push({name,type:'航母',lock:'main',busy:false,level:81,slots:2,equipped:['烈风','天河']})
      S.fleets[k][i].ship=name
    }
    S.port.ships.push({name:'替补航母',type:'航母',lock:'main',busy:false,level:92,slots:2,equipped:['烈风','天河']})
    S.port.ships.push({name:'另一艘航母',type:'航母',lock:'main',busy:false,level:94,slots:2,equipped:['海毒牙','天河']})
    UI.refresh()
  })
  await page.evaluate(()=>{
    const p=UI.S.port
    window.beforeNorth=JSON.stringify(p.ships)
    p.currentMap='2-6'
    for(const [i,type]of ['战巡','航母','战列','航母','驱逐','战列'].entries()){
      const v=p.ships[i]
      v.type=type
      if(type!=='航母')v.equipped=type==='驱逐'?['改良型声纳','刺猬弹深弹投射器','改良型声纳','改良型声纳']:Array(4).fill('德国双联406毫米炮')
      Fitting.observeMounts(p,v,2,i,v.equipped,Date.now(),true)
    }
    p.ships.push({name:'候选重巡',type:'重巡',lock:'main',busy:false,level:98,slots:4,
      equipped:Array(4).fill('英国双联8英寸炮')})
    UI.refresh()
  })
  await page.setViewportSize({width:320,height:700})
  await action('resumeMap');await check('北方地区短线')
  assert.match(await page.locator('#sheet').innerText(),/90 钢/)
  await action('northSwap')
  assert.match(await page.locator('#sheet').innerText(),/测试舰0 → 候选重巡/)
  await action('applyChanges')
  const shortcut=await page.evaluate(()=>launches.pop())
  assert.equal(shortcut.type,'regroup')
  assert.equal(shortcut.plan.roster[0].name,'候选重巡')
  await page.evaluate(()=>{
    UI.S.fleets[2][0].ship='候选重巡'
    const p=UI.S.port,v=p.ships.at(-1)
    Fitting.observeMounts(p,v,2,0,v.equipped,Date.now(),true)
    UI.refresh()
  })
  await action('resumeMap');await action('inspectCourse')
  assert.match(await page.locator('#sheet').innerText(),/C 点.*90 钢/)
  await action('close')
  await page.evaluate(()=>{
    UI.S.fleets[2][0].ship='测试舰0'
    UI.S.port.currentMap='2-5';UI.S.port.ships=JSON.parse(window.beforeNorth)
    UI.refresh()
  })
  await page.evaluate(()=>{
    const p=UI.S.port
    window.originalShips=JSON.stringify(p.ships)
    for(const i of [0,4,5])Object.assign(p.ships[i],{type:'重巡',equipped:Array(4).fill('英国双联8英寸炮')})
    p.ships[2].equipped[1]='天河'
    p.ships.push({name:'测试战列',type:'战列',lock:'main',busy:false,level:97,slots:4,
      equipped:['德国双联406毫米炮','德国双联406毫米炮','德国双联406毫米炮','91式穿甲弹']})
  })
  await page.setViewportSize({width:320,height:700})
  await action('resumeMap');await check('双航母预览入口')
  await action('surfaceSwap');await check('双航母换入战列')
  assert.match(await page.locator('#sheet').innerText(),/测试舰2 → 测试战列/)
  await action('applyChanges')
  const mixed=await page.evaluate(()=>launches.pop())
  assert.equal(mixed.type,'regroup')
  assert.equal(mixed.plan.roster[2].name,'测试战列')
  assert.equal(mixed.plan.roster.filter(v=>v.type==='航母').length,2)
  await page.evaluate(()=>{
    UI.S.port.ships.push({name:'首位替补',type:'战巡',lock:'main',busy:false,level:96,slots:4,
      equipped:['德国双联406毫米炮','德国双联406毫米炮','德国双联406毫米炮','91式穿甲弹']})
  })
  await action('resumeMap');await action('leadSwap')
  await check('接替旗舰')
  assert.match(await page.locator('#sheet').innerText(),/测试舰0 → 首位替补/)
  await action('applyChanges')
  const flagship=await page.evaluate(()=>launches.pop())
  assert.equal(flagship.type,'regroup')
  assert.equal(flagship.plan.roster[0].name,'首位替补')
  assert.equal(flagship.plan.roster.filter((v,i)=>v.name!==flagship.plan.before[i].name).length,1)
  await page.evaluate(()=>{UI.S.port.ships=JSON.parse(window.originalShips);delete window.originalShips})
  await action('resumeMap');await action('seeRelief')
  for(const [width,height] of [[320,700],[640,320],[1280,720]]){
    await page.setViewportSize({width,height})
    await check('轮换名单 '+width)
  }
  assert.match(await page.locator('#standby-gear-1').textContent(),/海毒牙.*天河/)
  assert.equal(await page.locator('#standby-1').inputValue(),'另一艘航母')
  await page.locator('#standby-1').selectOption('替补航母')
  assert.match(await page.locator('#standby-gear-1').textContent(),/烈风.*天河/)
  await page.evaluate(()=>{UI.close();window.onLadyResult('替补暂不可用 · 另一艘航母 · 修理中')})
  await action('resumeMap');await action('seeRelief')
  await check('跳过正在修理的航母')
  assert.match(await page.locator('#sheet').innerText(),/暂缓推荐 另一艘航母（修理中）.*15 分钟/)
  assert.equal(await page.locator('#standby-1').count(),0)
  assert.equal(await page.locator('[data-relief="1"]').getAttribute('data-first'),'替补航母')
  assert.equal(await page.evaluate(()=>UI.S.port.ships.find(v=>v.name==='另一艘航母').busy),false)
  assert.equal(await page.evaluate(()=>launches.length),0)
  await click('[data-relief="1"]')
  await check('确认换舰')
  await action('applyChanges')
  const change=await page.evaluate(()=>launches.pop())
  assert.equal(change.type,'regroup')
  assert.equal(change.plan.fleet,3)
  assert.equal(change.plan.before[1].name,'测试舰1')
  assert.equal(change.plan.roster[1].name,'替补航母')
  assert.equal(change.plan.roster.filter((v,i)=>v.name!==change.plan.before[i].name).length,1)
  await page.evaluate(plan=>{
    window.onLadyFleet([{team:3,kind:'team',regroup:true,preflight:plan.code,rosterOnly:true,
      review:'第三队名单已核实，装备读取 2/6 后中断',
      ships:plan.roster.map((m,position)=>({...m,position,hp:'53/53'}))}])
  },change.plan)
  assert.match(await page.locator('#sheet').textContent(),/装备读取 2\/6.*只同步名单和耐久/)
  assert.equal(await page.locator('#replaceTeam').isChecked(),true)
  await action('saveFaces')
  assert.equal(await page.evaluate(()=>UI.S.fleets[2][1].ship),'替补航母')
  assert.equal(await page.evaluate(()=>UI.S.port.ships.filter(v=>v.sighting?.team===2&&v.sighting?.matched).length),0)
  await page.evaluate(()=>{UI.S.fleets[2][1].ship='测试舰1'})
  await page.evaluate(plan=>{
    window.onLadyFleet([{team:3,kind:'team',regroup:true,preflight:plan.code,
      resting:[{...plan.before[1],position:1,hp:'43/53'}],
      review:'第三队换舰完成，实装已核实，未出征',verifiedLoadout:22,ships:plan.roster.map((m,position)=>{
        const row=Array.from({length:4},(_,i)=>({name:i===0?'':m.gear[i],stats:[],on:!!m.gear[i]}))
        return {...m,position,hp:'53/53',outfit:[row,row]}
      })}])
  },change.plan)
  assert.equal(await page.locator('#replaceTeam').isChecked(),true)
  assert.match(await page.locator('#sheet').textContent(),/取消.*游戏.*保留/)
  assert.match(await page.locator('#sheet').textContent(),/测试舰1.*换下时耐久未满.*15 分钟/)
  assert.equal((await page.locator('#sheet').textContent()).split('未出征').length,2)
  assert.match(await page.locator('#sheet').textContent(),/22 格均与档案匹配.*16 格.*6 格/)
  assert.equal(await page.locator('details.mount-proof[open]').count(),0)
  assert.equal(await page.evaluate(()=>UI.S.fleets[2][1].ship),'测试舰1')
  await action('saveFaces')
  assert.equal(await page.evaluate(()=>UI.S.fleets[2][1].ship),'替补航母')
  assert.equal(await page.evaluate(()=>UI.S.fleets[0][0].ship),'其他队0号0')
  assert.match(await page.locator('#toast').textContent(),/第三队.*已同步/)
  assert.equal(await page.evaluate(()=>UI.S.port.ships.filter(v=>v.sighting?.matched).length),6)
  assert.equal(await page.evaluate(()=>UI.S.port.ships.filter(v=>v.sighting?.hp==='53/53').length),6)
  await page.evaluate(()=>{
    const v=UI.S.port.ships.find(v=>v.name==='替补航母')
    window.onLadyFleet([{kind:'team',team:3,ships:[{position:1,type:v.type,name:v.name,level:v.level+1,hp:'53/53'}]}])
  })
  assert.equal(await page.locator('#level-2-1').count(),0)
  assert.match(await page.locator('#sheet').textContent(),/原记录 Lv\.\d+，请核对船坞。没有修改等级/)
  await action('close')
  for(const update of [false,true]){
    await page.evaluate(()=>{
      const v=UI.S.port.ships.find(v=>v.name==='替补航母')
      const row=Array.from({length:4},(_,i)=>({name:i===0?'':v.equipped[i],stats:[],on:!!v.equipped[i]}))
      window.onLadyFleet([{kind:'team',team:3,ships:[{position:1,type:v.type,name:v.name,level:v.level+1,hp:'53/53',outfit:[row,row]}]}])
    })
    assert.equal(await page.locator('#level-2-1').count(),1)
    assert.equal(await page.locator('#level-2-1').isChecked(),false)
    if(update)await click('label:has(#level-2-1)')
    const before=await page.evaluate(()=>UI.S.port.ships.find(v=>v.name==='替补航母').level)
    await action('saveFaces')
    assert.equal(await page.evaluate(()=>UI.S.port.ships.find(v=>v.name==='替补航母').level),before+Number(update))
    if(update)await page.evaluate(()=>{
      const v=UI.S.port.ships.find(v=>v.name==='替补航母')
      v.level--;v.sighting.level=v.level;v.sighting.matched=true
    })
  }
  await page.evaluate(()=>{UI.S.port.ships.find(v=>v.name==='替补航母').sighting.hp='39/53'})
  await page.evaluate(()=>UI.go('maps','atlas'))
  await action('resumeMap');await action('inspectCourse')
  assert.match(await page.locator('#sheet').textContent(),/上次核对.*22 格.*16 格.*6 格.*组合匹配/)
  assert.match(await page.locator('#sheet').textContent(),/替补航母.*39\/53.*满耐久/)
  await action('close')
  await page.evaluate(()=>{
    UI.S.fleets[2][1].ship='测试舰1'
    UI.go('maps','atlas')
    window.onLadyResult('2-5已结束，尚未通关 · 战斗 4 场 · 检测到受损，回港 · 尝试迂回 2 次')
    window.onLadyResult('已安排自然入浴，最早约25分钟结束，未使用快修')
  })
  assert.match(await page.locator('.campaign-head').first().innerText(),/上次出击.*未通关.*4 场.*迂回尝试 2 次.*受损/)
  assert.match(await page.locator('.campaign-head').first().innerText(),/浴场最早约.*结束/)
  assert.equal(await page.evaluate(()=>UI.S.cleared.includes('2-5')),false)
  await check('结算和自然入浴时间')
  await page.evaluate(()=>{
    UI.S.runs=[]
  })
  await page.evaluate(()=>{
    const {S}=UI
    S.port.ships.splice(6)
    for(const k of [0,1,3])for(let i=0;i<6;i++)S.fleets[k][i].ship=''
    LadyAndroid.pendingSea=()=>'2-5 · 第 3 队';UI.refresh()
  })
  assert.equal(await page.locator('[data-action="seaRest"]').count(),0)
  await action('resumeSea');await action('continueSea')
  assert.deepEqual(await page.evaluate(()=>launches.pop()),{type:'resumeSea',confirmed:true,plan:{}})
  await page.evaluate(()=>{
    const {S}=UI
    S.fleetIndex=1
    for(const [n,name] of ['企业','赤城'].entries()){
      S.port.ships.push({name,type:'航母',lock:'main',busy:false,level:76,slots:1,equipped:[]})
      S.fleets[1][n].ship=name
    }
    S.port.gear={'F2A水牛':1}
    UI.go('fleet','lineup')
  })
  for(const [width,height] of [[320,680],[720,330],[1320,720]]){
    await page.setViewportSize({width,height})
    await action('focusKit')
    await page.locator('#focus-role').selectOption('制空')
    await page.locator('#focus-ship').selectOption('7')
    await check('逐舰毕业 '+width)
    assert.match(await page.locator('#sheet').textContent(),/先给 赤城 配装/)
    if(width!==1320)await page.evaluate(()=>UI.close())
  }
  await action('reserveFirst')
  assert.deepEqual(await page.evaluate(()=>UI.S.port.kitPlans.map(r=>r.name)),['赤城'])
  assert.equal(await page.locator('[data-action="reserveFirst"]').count(),0)
  assert.equal(await page.evaluate(()=>launches.length),0)
  await page.evaluate(()=>{
    UI.close()
    UI.S.port.mapLocks={'2-6':'2-5','7-5':'7-4'}
    UI.S.port.currentMap='7-4'
    UI.V.page='maps'
    UI.V.tab='atlas'
    UI.V.code='2-5'
    window.onLadySea([{kind:'sea',code:'2-5',cleared:false}])
    window.onLadySea([{kind:'sea',code:'2-5',cleared:1}])
    window.onLadySea([{kind:'sea',code:'3-5',cleared:true}])
    if(UI.S.cleared.length!==0)throw Error('unconfirmed clearance')
    for(let i=0;i<2;i++)window.onLadySea([{kind:'sea',code:'2-5',cleared:true}])
    if(UI.V.code!=='2-6'||UI.S.config.map.code==='2-6')throw Error('atlas did not advance independently')
    if(UI.S.cleared.join(',')!=='2-5'||UI.S.port.mapLocks['2-6']||UI.S.port.mapLocks['7-5']!=='7-4'||
       UI.S.port.currentMap!=='7-4')throw Error('clearance update disturbed other routes')
  })
  await page.evaluate(()=>{
    Object.assign(UI.S,UI.L.create())
    UI.S.port.ships=[{name:'测试替补',type:'航母',level:90,lock:'main',busy:false}]
    window.onLadyResult('替补暂不可用 · 测试替补 · 修理中')
  })
  await page.reload()
  assert.deepEqual(await page.evaluate(()=>Sortie.unavailable(UI.S)),['测试替补（修理中）'])
  const originalPort=await page.evaluate(()=>UI.L.backup(UI.S))
  assert(!originalPort.includes('lady.relief'))
  await action('settings');await action('import')
  await page.locator('#backup-input').fill(originalPort)
  await action('restore')
  assert.deepEqual(await page.evaluate(()=>Sortie.unavailable(UI.S)),[])
  await page.reload()
  assert.deepEqual(await page.evaluate(()=>Sortie.unavailable(UI.S)),[])
  assert.equal(await page.evaluate(()=>UI.S.port.ships[0].name),'测试替补')
  await page.evaluate(()=>{
    window.onLadyResult('替补暂不可用 · 测试替补 · 入浴中')
    const saved=UI.L.restore(UI.L.backup(UI.S)),p=saved.port
    p.gear={'F-4B':1};p.expected={ships:1,gear:1};p.seen={ships:Date.now(),gear:Date.now()}
    window.onPortFile(UI.L.backup(saved))
  })
  await action('applyPort')
  assert.deepEqual(await page.evaluate(()=>Sortie.unavailable(UI.S)),[])
  await page.evaluate(()=>{
    window.onLadyResult('替补暂不可用 · 测试替补 · 远征中')
    window.LadyAndroid.portFile=()=>true
  })
  assert.equal(await page.evaluate(()=>Sortie.unavailable(UI.S).length),1)
  await action('profile');await action('undoPort');await action('confirmUndoPort')
  assert.deepEqual(await page.evaluate(()=>Sortie.unavailable(UI.S)),[])
  await page.evaluate(()=>{
    UI.S.port.currentMap='7-4'
    window.onLadyResult('7-4已结束，尚未通关 · 战斗 5 场 · 燃料耗尽，已回港 · 推测战斗点 B→E→D→E→D')
    UI.go('maps','atlas')
  })
  assert.match(await page.locator('.campaign-head').innerText(),/推测战斗点 B→E→D→E→D/)
  await action('resumeMap')
  assert.match(await page.locator('#sheet').textContent(),/同次出击有两场疑似 D 点战斗/)
  for(const [width,height] of [[320,680],[640,320],[1280,800]]){
    await page.setViewportSize({width,height})
    await check('战斗点记录 '+width)
  }
  await action('close')
  assert.deepEqual(await page.evaluate(()=>UI.S.cleared),[])
  assert.equal(await page.evaluate(()=>launches.length),0)
  assert.deepEqual(errors,[])
  console.log('24 responsive views, 96 dialogs, session separation, exercise filters and daily collection passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
