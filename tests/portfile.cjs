'use strict'
const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    for(const [width,height] of [[390,844],[1280,720],[640,320],[320,720]]){
      const page=await browser.newPage({viewport:{width,height},locale:'zh-CN'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route(/^https?:/,r=>r.abort())
      page.setDefaultTimeout(3500)
      await page.addInitScript(()=>{
        window.sent=[]
        Object.defineProperty(window.chrome,'webview',{value:{postMessage:x=>sent.push(x),addEventListener:(_,f)=>{window.receive=f}}})
      })
      await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
      const click=sel=>page.locator(sel).first().click()
      const act=k=>click('[data-action="'+k+'"]')
      const modal=k=>click('dialog [data-action="'+k+'"]')
      const select=(id,k)=>page.locator('#'+id).selectOption(String(k))
      const state=()=>page.evaluate(()=>window.UI.S)
      const layout=async label=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open] .sheet-body')].every(x=>x.scrollWidth<=x.clientWidth+1)),label+' overflow '+width)
        assert.deepEqual(errors,[])
      }
      const file=await page.evaluate(()=>{
        window.receive({data:{type:'device',text:{state:'front',text:'模拟前台'}}})
        window.receive({data:{type:'idle',text:''}})
        UI.S.port.natural=22
        UI.S.selected=['exercise'];UI.refresh()
        const s=Lex.create(),p=s.port
        p.ships=['胡德','U-47','海伦娜','U-96','Z1','晓','响','无敌'].map((name,i)=>({name,type:CATALOG.shipNames[name],level:75+i,busy:false,lock:'main'}))
        p.gear={'F-4B':4}
        p.gearLocks={'F-4B':'locked'}
        p.expected={ships:p.ships.length,gear:4}
        p.seen={ships:Date.now(),gear:Date.now()}
        s.fleets[3][0].ship='U-47';s.fleets[3][1].ship='U-96';p.fleetSource[3]='observed'
        p.daily.mail=true;p.cap=10
        p.returns=[{team:5,id:'1-2',great:false,at:Date.now(),stocks:[0,30,30,0],item:'',qty:0}]
        return Lex.backup(s)
      })
      await act('profile')
      await page.locator('#port-file-source').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(file)})
      await page.locator('dialog [data-action="applyPort"]').waitFor()
      await layout('review')
      await modal('applyPort')
      const after=await state()
      assert.equal(after.port.natural,22)
      assert.equal(after.port.daily.mail,false);assert.equal(after.port.cap,0)
      assert.equal(after.port.ships.length,8)
      assert.deepEqual(after.selected,['exercise'])
      await page.evaluate(raw=>{
        const a=Lex.restore(raw)
        a.port.ships[0].lock='copy'
        a.port.gearLocks['F-4B']='open'
        window.onPortFile(Lex.backup(a))
      },file)
      await layout('protection preview')
      assert.match(await page.locator('dialog').innerText(),/锁定舰船.*胡德/)
      await modal('applyPort')
      assert.equal((await state()).port.ships[0].lock,'main')
      assert.equal((await state()).port.gearLocks['F-4B'],'locked')
      await modal('close')
      await act('reviewHull')
      await select('review-filter','main')
      assert.match(await page.locator('#review-rows').innerText(),/胡德/)
      await layout('hulls')
      await modal('reviewGear')
      await select('review-filter','locked')
      assert.match(await page.locator('#review-rows').innerText(),/F-4B/)
      await layout('gear')
      await page.evaluate(()=>UI.go('home','today'))
      await click('[data-edit="exercise"]')
      await select('op-enemy','carriers')
      await modal('useExercise')
      assert.equal(await page.locator('#op-fleet').inputValue(),'4')
      await layout('team advisor')
      await modal('saveConfig')
      await click('[data-edit="build"]')
      await select('op-recipe','large')
      await page.locator('#op-count').fill('2')
      assert.match(await page.locator('#op-cost').innerText(),/油 1000.*钢 1200/)
      await layout('build')
      await modal('saveConfig')
      await act('review')
      await select('session-minutes','240')
      assert.equal(await page.locator('#agree').isChecked(),false)
      assert.equal((await state()).port.sessionMinutes,240)
      await layout('session')
      await page.evaluate(()=>UI.go('home','expeditions'))
      await click('[data-route-focus="快修"]')
      assert.equal((await state()).port.interval,30)
      await act('supportTeams')
      await layout('support')
      await page.evaluate(()=>UI.go('fleet','lineup'))
      await act('trainingFleet')
      await select('fit-mode','training')
      await layout('training')
      await modal('applyFleet')
      assert.equal((await state()).port.fleetSource[0],'training')
      await page.locator('[data-ship="0"]').fill('自选')
      assert.equal((await state()).port.fleetSource[0],'manual')
      await page.evaluate(()=>UI.go('home','today'))
      await act('profile')
      await modal('undoPort')
      await modal('confirmUndoPort')
      const before=await state()
      assert.equal(before.port.ships.length,0)
      assert.equal(before.port.natural,22)
      assert.equal(before.port.sessionMinutes,45)
      assert.ok(await page.evaluate(()=>!sent.some(v=>v.cmd==='run')))
      assert.deepEqual(errors,[])
      console.log('OK',width,height,'port file preview, save, filters, exercise, resource costs, rotation limit, training and undo')
      await page.close()
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
