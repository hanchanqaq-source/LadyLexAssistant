const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
 const browser=await chromium.launch({headless:true,executablePath})
 try{
  const tab=await browser.newPage({locale:'zh-CN',viewport:{width:960,height:540}})
  const errors=[]
  tab.on('pageerror',e=>errors.push(e.message))
  tab.on('crash',()=>errors.push('renderer crashed'))
  await tab.route(/^https?:/,r=>r.abort())
  await tab.addInitScript(()=>{
    window.calls=[]
    window.LadyAndroid={mode:()=>'linked',connected:()=>true,photos:()=>true,todayOrder:()=>'sent',
      startLocal:value=>{calls.push(JSON.parse(value));return true}}
  })
  await tab.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
  await tab.evaluate(()=>{
    const {S,C}=UI
    const base=Object.entries(C.shipNames).filter(([k,t])=>/^(驱逐|航母|轻巡|重巡|战巡|战列|轻母|潜艇)$/.test(t))
    S.port.ships=Array.from({length:1200},(_,i)=>{
      const [name,type]=base[i%base.length]
      return {name,type,busy:false,lock:i>=base.length?'copy':'main',level:10+i%100,slots:4,equipped:[]}
    })
    for(let i=0;i<24;i++)S.fleets[i/6|0][i%6].ship=S.port.ships[i].name
    for(const k of Object.keys(C.gear).slice(0,900))S.port.gear[k]=1
    UI.save()
    UI.L.restore(localStorage.getItem('lady.lex.v1'))
  })
  await tab.reload()
  const result=await tab.evaluate(async()=>{
    if(UI.S.port.ships.length!==1200)throw Error('large roster lost on reload')
    const routes={home:['today','quests','expeditions'],maps:['atlas'],ops:['events','decisive','loot','shop'],fleet:['lineup','yard','training','equipment']}
    let ms={},count=0,size=[]
    for(let round=0;round<8;round++){
      for(const [name,sections] of Object.entries(routes))for(const section of sections){
        const start=performance.now()
        UI.go(name,section)
        if(!document.querySelector('main')?.offsetHeight||UI.V.tab!==section)throw Error(section+' failed')
        const took=performance.now()-start
        ;(ms[section]??=[]).push(Math.round(took))
        count++
      }
      UI.go('home','today')
      for(let i=0;i<4;i++){
        UI.dailyRound()
        if(!document.querySelector('#roundBuild')?.disabled)throw Error('lost build protection')
        UI.close()
      }
      const team={kind:'team',team:1,ships:UI.S.port.ships.slice(0,6).map(({name,level,type},position)=>({name,level,type,position}))}
      UI.dailyRound()
      window.onLadyFleet([team])
      if(UI.V.fleetRead?.length!==6)throw Error('observation missing')
      if(!UI.backTo()||UI.V.fleetRead)throw Error('observation retained after back')
      UI.close()
      window.onLadyFleet([team])
      UI.close()
      if(UI.V.fleetRead)throw Error('observation retained after cancel')
      window.onLadyScan('潜艇核心10')
      if(!UI.V.readings?.length)throw Error('readings missing')
      UI.modal('查看详情','<p>临时页面</p>')
      UI.backTo()
      if(!UI.V.readings?.length)throw Error('readings lost returning to review')
      UI.close()
      if(UI.V.readings?.length)throw Error('readings retained after cancel')
      for(const action of ['saveScan','discardScan']){
        window.onLadyScan('潜艇核心10')
        const btn=document.querySelector('#sheet .sheet-foot [data-action="'+action+'"]')
        if(!btn||btn.disabled)throw Error('missing '+action)
        btn.click()
        if(UI.V.readings.length||document.querySelector('#sheet-title')?.textContent!=='识别港区')throw Error('review not released after '+action)
        UI.backSheet()
        if(document.querySelector('dialog[open]'))throw Error('stale review after '+action)
      }
      if(document.querySelector('dialog[open]'))throw Error('sheet leaked')
      size.push(document.getElementsByTagName('*').length)
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    return {count,size,times:Object.fromEntries(Object.entries(ms).map(([k,v])=>[k,Math.max(...v)])),calls:calls.length}
  })
  console.log(JSON.stringify(result))
  assert.deepEqual(errors,[])
  assert.equal(result.calls,0)
  assert.equal(result.count,96)
  assert(Math.max(...result.size)-Math.min(...result.size)<20,'DOM grew after navigation')
  assert(Math.max(...Object.values(result.times))<2300,'blocking page transition')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
