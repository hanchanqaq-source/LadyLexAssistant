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
  await page.evaluate(()=>{UI.S.port.items['建造图纸']=12;UI.S.port.stocks=[500,800,1200,2000];UI.S.selected=['exercise'];UI.refresh()})
  await action('dailyRound')
  assert.equal(await page.locator('#roundBuild').isChecked(),false)
  assert.equal(await page.locator('#roundSkipSubs').isChecked(),true)
  assert.equal(await page.locator('#session-minutes').count(),0)
  await action('runRound')
  const plan=await page.evaluate(()=>launches.pop())
  assert.equal(plan.plan.count,0)
  assert.equal(plan.plan.exercise,true)
  assert.equal(plan.plan.skipSubs,true)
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
  assert.deepEqual(errors,[])
  console.log('24 responsive views, 96 dialogs, session separation, exercise filters and daily collection passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
