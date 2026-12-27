const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    for(const os of ['windows','android','linked','plain']){
      const page=await browser.newPage({viewport:os==='windows'?{width:1210,height:822}:os==='linked'?{width:640,height:320}:{width:340,height:740},locale:'zh-CN'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.route(/^https?:/,r=>r.abort())
      page.setDefaultTimeout(2200)
      await page.addInitScript(os=>{
        window.requests=[]
        if(os==='android'||os==='linked')window.LadyAndroid={
          mode:()=>os,connected:()=>false,photos:()=>{requests.push('photos');return true},
          open:id=>{requests.push(id);return true},settings:()=>requests.push('settings'),
          startLocal:data=>{requests.push(JSON.parse(data));return true},copy:()=>{}
        }
        if(os==='windows')Object.defineProperty(window.chrome,'webview',{value:{
          postMessage:x=>requests.push(x.cmd),addEventListener:(name,fn)=>window.callback=(type,text)=>fn({data:{type,text}})}})
      },os)
      await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
      const pop=()=>page.evaluate(()=>requests.splice(0))
      const click=k=>page.locator('[data-action="'+k+'"]').first().click()
      const shot=async name=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open] .sheet-body')].every(x=>x.scrollWidth<=x.clientWidth+1)))
        await page.screenshot({path:'.cache/screens/'+os+'-'+name+'.png'})
      }
      if(os==='windows'){
        assert.deepEqual(await pop(),['status'])
        await page.evaluate(()=>{callback('device',{state:'front',text:'测试前台'});callback('idle','')})
      }
      await click('profile')
      await shot('profile')
      await click('pasteScan')
      await page.locator('#ocr-text').fill('驱逐改造核心20\n巡洋核心10\n战列核心123\n航母核心1\n潜艇核心8\n铝材48\n钢材5600\n钢材6600\n胡德Lv.98已锁定\n装备仓库\nF-4B×2')
      await click('parseText')
      assert.equal(await page.locator('dialog [data-read]:checked').count(),8)
      await shot('review')
      assert.equal(await page.evaluate(()=>UI.S.port.cores[4]),null)
      await click('saveScan')
      assert.deepEqual(await page.evaluate(()=>UI.S.port.cores),[20,10,123,1,8])
      assert.equal(await page.evaluate(()=>UI.S.port.stocks[2]),null)
      await page.reload()
      assert.equal(await page.evaluate(()=>UI.S.port.gear['F-4B']),2)
      if(os==='windows')await page.evaluate(()=>callback('idle',''))
      await pop()
      await click('profile')
      if(os!=='plain'){
        const frame={width:1280,height:720,lines:[{text:'潜艇核心7',score:.99,box:[15,33,177,29]}]}
        if(os==='windows'){
          await click('scanDesktop')
          assert.deepEqual(await pop(),['scan'])
          await page.evaluate(x=>{callback('recognition',x);callback('idle','')},frame)
        }else{
          await click('photos')
          assert.deepEqual(await pop(),['photos'])
          await page.evaluate(x=>window.onLadyScan([x]),frame)
        }
        await click('saveScan')
        assert.equal(await page.evaluate(()=>UI.S.port.cores[4]),7)
      }
      assert.deepEqual(errors,[])
      assert.deepEqual(await pop(),[])
      if(os==='linked'){
        await click('liveRead')
        await click('accessSettings')
        assert.deepEqual(await pop(),['settings'])
        await page.evaluate(()=>{LadyAndroid.connected=()=>true;window.onLadyResume()})
        assert.deepEqual(await pop(),[],'return from system settings never starts a session')
        await click('beginScan')
        assert.deepEqual(await pop(),[])
        await page.locator('#readAgree').check({force:true})
        await click('beginScan')
        assert.deepEqual(await pop(),[{type:'scan',plan:{},confirmed:true}])
        await page.evaluate(()=>window.onLadyResult('盘点结束'))
        await click('review')
        await click('runLocal')
        assert.deepEqual(await pop(),[])
        await page.locator('#agree').check({force:true})
        await click('runLocal')
        const [job]=await pop()
        assert.equal(job.type,'run')
        assert.deepEqual(job.plan.items.map(j=>j.kind),['expedition','exercise','claim'])
        assert.equal(job.plan.exitGame,false)
        await page.evaluate(()=>{onLadyResult('合成流程结束');UI.S.selected=[];UI.S.port.daily.mail=true;UI.draw()})
        await click('review')
        await page.locator('#agree').check({force:true});await click('runLocal')
        assert.deepEqual(await pop(),[],'mail attachments require a second opt-in every time')
        await page.locator('#mailAgree').check({force:true});await click('runLocal')
        assert.deepEqual(await pop(),[{type:'run',confirmed:true,plan:{items:[],exitGame:false,collect:['mail']}}])
        assert.equal(await page.evaluate(()=>Harbor.stateOf(UI.S,'mail')),'unknown')
        await page.evaluate(()=>onLadyReceipt('mail',Date.now()-86400000))
        assert.equal(await page.evaluate(()=>Harbor.stateOf(UI.S,'mail')),'unknown','old confirmation must not count for today')
        await page.evaluate(()=>onLadyReceipt('mail'))
        assert.equal(await page.evaluate(()=>Harbor.stateOf(UI.S,'mail')),'done')
        await click('review')
        assert.equal(await page.locator('#mailAgree').count(),0)
        assert.deepEqual(errors,[])
      }
      await page.close()
      console.log('OK '+os+' · profile preview, partial, merge, saved, read only')
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
