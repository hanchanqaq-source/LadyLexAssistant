const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    for(const [width,height] of [[390,844],[1280,800],[640,320],[320,700]]){
      const page=await browser.newPage({viewport:{width,height},locale:'zh-CN'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route(/^https?:/,r=>r.abort())
      page.setDefaultTimeout(2400)
      await page.clock.setFixedTime(new Date('2026-12-27T17:00:00+08:00'))
      await page.addInitScript(()=>{
        window.actions=[]
        window.LadyAndroid={mode:()=>'linked',connected:()=>true,startLocal:raw=>{actions.push(JSON.parse(raw));return true}}
      })
      await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
      await page.evaluate(()=>{
        const raw='U-81Lv.110已锁定\nU-47Lv.70已锁定\n8-5已通关\n当前海域9-1进度75%'
        Object.assign(UI.S,PortReader.merge(UI.S,PortReader.read(raw)))
        UI.S.fleets[0][0].ship='U-81';UI.S.fleets[1][0].ship='U-47'
        UI.S.sessions=Array.from({length:3},(_,i)=>({date:'2026-12-17',code:'8-5',minutes:18,drops:i,fuel:120,ammo:30}))
        UI.refresh()
      })
      const click=sel=>page.locator(sel).first().click()
      const act=k=>click('[data-action="'+k+'"]')
      const hide=()=>click('dialog [data-action="close"]')
      const shot=async name=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open] .sheet-body')].every(x=>x.scrollWidth<=x.clientWidth+1)),name+' overflow '+width)
        assert.deepEqual(errors,[])
        await page.screenshot({path:'.cache/screens/'+width+'-'+name+'.png'})
      }
      await click('[data-nav="maps"]');await act('mapProgress')
      assert.match(await page.locator('dialog').innerText(),/75%/)
      await shot('map-progress')
      await click('dialog [data-action="resumeMap"]')
      assert.equal(await page.evaluate(()=>UI.V.code),'9-1')
      assert.match(await page.locator('dialog').innerText(),/从头补漏/)
      await click('dialog [data-action="seeRoute"]')
      await act('mapTeam');assert.match(await page.locator('dialog').innerText(),/一键配队/);await hide()
      await click('[data-nav="ops"]');await click('[data-tab="loot"]')
      await act('addRun')
      await page.locator('#run-code').selectOption('8-5')
      for(const [id,value] of Object.entries({wait:12,min:18,gain:2,repair:7,steel:9,alum:5,ammo:10,fuel:40})){
        await page.locator('#run-'+id).fill(String(value))
      }
      await shot('farm-repair-log')
      await act('saveRun')
      const sample=await page.evaluate(()=>Lex.compare(UI.S.sessions)[0])
      assert.equal(sample.minutes,84)
      assert.equal(sample.wait,12)
      assert.equal(sample.perDrop,101.4)
      await act('manageRuns')
      assert.match(await page.locator('dialog').innerText(),/等修 12 分/)
      await click('[data-delrun="0"]')
      await hide()
      await act('farmSetup');await shot('farm-setup')
      assert.match(await page.locator('dialog').innerText(),/8-5/)
      await act('planFarm');assert.deepEqual(await page.evaluate(()=>actions),[])
      await page.locator('#farm-end').fill('2026-12-28T00:00')
      await page.locator('#farm-count').fill('4')
      await click('label:has(#farm-team2)')
      await click('label:has(#farm-verify)')
      await act('planFarm')
      await shot('rotation')
      await act('launchFarm')
      assert.deepEqual(await page.evaluate(()=>actions),[])
      await click('label:has(#farm-consent)')
      await act('launchFarm')
      const [request]=await page.evaluate(()=>actions)
      assert.equal(request.plan.items[0].code,'8-5')
      assert.deepEqual(request.plan.rotation.fleets,[1,2])
      assert.equal(request.plan.items[0].count,4)
      assert.deepEqual(errors,[])
      await page.close()
      console.log('OK '+width+'x'+height+' · progress, cleared-only route, rotation consent and payload')
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
