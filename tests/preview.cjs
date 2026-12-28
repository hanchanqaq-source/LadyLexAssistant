const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
const url=pathToFileURL(path.resolve(__dirname,'../packages/太太助手-交互预览.html')).href
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    for(const [width,height] of [[1366,850],[390,844],[640,320],[320,700]]){
      const page=await browser.newPage({viewport:{width,height},locale:'zh-CN'})
      page.setDefaultTimeout(2600)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>{if(r.url()!==url&&!(r.url().startsWith('data:')))errors.push(r.url().slice(0,120))})
      await page.route(/^https?:/,r=>r.abort())
      await page.addInitScript(()=>{
        localStorage.setItem('lady.lex.v1','sentinel')
        window.calls=[]
        window.LadyAndroid={mode:()=>{calls.push('connected');return 'linked'}}
        Object.defineProperty(window.chrome,'webview',{value:{postMessage:x=>calls.push(x)}})
      })
      await page.goto(url)
      const act=id=>page.locator('[data-action="'+id+'"]').first().click()
      const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open] .sheet-body')].every(x=>x.scrollWidth<=x.clientWidth+1))
      assert.deepEqual(errors,[])
      assert.match(await page.locator('body').innerText(),/示例港区/)
      assert.ok(await page.locator('.hero').evaluate(el=>getComputedStyle(el).backgroundImage.includes('data:image/png;base64,')),'cover must be visible offline')
      assert.ok(await fit())
      assert.ok(await page.evaluate(()=>UI.S.port.ships.length>=6&&!UI.win&&!UI.android&&UI.S.port.cores[4]===8))
      assert.ok(await page.evaluate(()=>UI.S.port.ships.some(s=>Fitting.status(s).graduated)))
      assert.equal(await page.evaluate(()=>UI.S.selected.includes('battle')),false)
      await page.screenshot({path:'.cache/screens/preview-'+width+'.png'})
      await act('profile');assert.ok(await fit());await page.keyboard.press('Escape')
      await act('smartDay')
      assert.match(await page.locator('#sheet').innerText(),/潜艇核心/)
      await act('adoptDay')
      assert.equal(await page.evaluate(()=>UI.S.selected.includes('battle')),true)
      assert.equal(await page.evaluate(()=>localStorage.getItem('lady.lex.v1')),'sentinel')
      assert.deepEqual(await page.evaluate(()=>window.calls),[])
      await page.reload()
      assert.equal(await page.evaluate(()=>UI.S.selected.includes('battle')),false)
      assert.equal(await page.evaluate(()=>localStorage.getItem('lady.lex.v1')),'sentinel')
      assert.deepEqual(errors,[])
      await page.close()
      console.log('OK '+width+'x'+height+' · self-contained, sample fleet, plan, isolated storage, no native bridge or external requests')
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
