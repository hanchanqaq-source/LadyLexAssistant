const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const zlib=require('node:zlib')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    let desktopBackup
    for(const os of ['windows','android']){
      const page=await browser.newPage({viewport:os==='android'?{width:390,height:844}:{width:1210,height:832},locale:'zh-CN',
        isMobile:os==='android',hasTouch:os==='android'})
      await page.route(/^https?:/,r=>r.abort())
      await page.addInitScript(os=>{
        window.requests=[]
        if(os==='android'){
          window.LadyAndroid={copy:t=>window.requests.push({copy:t}),open:id=>{window.requests.push({open:id});return true}}
        }else{
          Object.defineProperty(window.chrome,'webview',{value:{postMessage:args=>window.requests.push(args),
            addEventListener:(type,fn)=>{window.sendEvent=fn}}})
        }
      },os)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
      const pop=async()=>{
        const out=await page.evaluate(()=>window.requests.splice(0))
        return out
      }
      const click=async key=>page.locator('[data-action="'+key+'"]').first().click({timeout:2500})
      const send=async(type,text)=>page.evaluate(({type,text})=>window.sendEvent({data:{type,text}}),{type,text})
      if(os==='windows'){
        assert.deepEqual(await pop(),[{cmd:'status'}])
        await send('device',{state:'offline',text:'尚未绑定本机专用实例，请查看使用说明'});await send('idle','')
        await click('device')
        assert.doesNotMatch(await page.locator('dialog').innerText(),/已绑定「/)
        assert.match(await page.locator('dialog').innerText(),/BUILD\.md/)
        await click('close')
        await send('device',{state:'front',text:'游戏在前台'});await send('idle','')
      }else{
        for(const [width,height] of [[640,320],[844,372],[960,480],[390,844]]){
          await page.setViewportSize({width,height})
          const first=await page.locator('.jobcontrol').first().boundingBox()
          const dock=await page.locator('#dock').boundingBox()
          assert.ok(first.y+first.height<=dock.y,'first task hidden by footer at '+width+'x'+height)
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
          await page.locator('#dock button.primary').tap()
          const submit=page.locator('dialog [data-action="launchMRA"]')
          const target=await submit.boundingBox()
          assert.ok(target.y+target.height<=height&&target.y>=0,'mobile confirmation out of view')
          await page.locator('dialog [data-action="close"]').first().tap()
        }
      }
      await click('review')
      const sheet=page.locator('dialog')
      assert.match(await sheet.innerText(),/个人开发/)
      assert.match(await sheet.innerText(),/不承担责任/)
      const cmd=os==='windows'?'run':'launchMRA'
      await click(cmd)
      assert.deepEqual(await pop(),[])
      await page.locator('#agree').check({force:true})
      if(os==='android')assert.match(await sheet.innerText(),/MXU 分享码/)
      await click(cmd)
      if(os==='android'){
        await page.waitForFunction(()=>window.requests.length===2,null,{timeout:2000})
        const requests=await pop()
        assert.equal(requests[1].open,'mra')
        const code=requests[0].copy
        assert.match(code,/^MRA:\/\/tab-sharing\/v1\//)
        const config=JSON.parse(zlib.inflateRawSync(Buffer.from(code.split('/').at(-1),'base64url')))
        assert.deepEqual(config.t.map(t=>t.tn),['自动远征','自动演习','结束前任务'])
        await click('close')
        await click('settings');await click('import')
        await page.locator('#backup-input').fill(desktopBackup)
        await click('restore')
        assert.deepEqual(await pop(),[],'restoring a desktop profile must not open another app')
        await page.reload()
        await click('review')
        assert.match(await sheet.innerText(),/3-4/)
        assert.equal(await page.locator('#agree').isChecked(),false)
        await page.locator('#agree').check({force:true})
        await click(cmd)
        await page.waitForFunction(()=>window.requests.length===2,null,{timeout:2000})
        const imported=await pop()
        const profile=JSON.parse(zlib.inflateRawSync(Buffer.from(imported[0].copy.split('/').at(-1),'base64url')))
        const map=profile.t.find(t=>t.tn==='自动出征Lite')
        assert.equal(map.ov.选择章节.c,'第三章')
        assert.equal(map.ov.选择关卡.c,'第四关')
        assert.equal(map.ov.战斗指定次数.v.战斗指定次数,'2')
        assert.equal(profile.t.at(-1).ov.结束后关闭游戏.v,false)
        assert.equal(imported[1].open,'mra')
      }else{
        const [msg]=await pop()
        assert.equal(msg.cmd,'run');assert.equal(msg.confirmed,true);assert.equal(msg.plan.exitGame,false)
        assert.deepEqual(msg.plan.items.map(v=>v.kind),['expedition','exercise','claim'])
        await send('step','收发远征')
        await click('close')
        await click('clearSelection')
        await click('presets')
        assert.equal(await page.locator('dialog').isVisible(),false)
        assert.equal(await page.locator('[data-pick]:checked').count(),3)
        await page.locator('#dock [data-action="log"]').click()
        await page.locator('dialog [data-action="stop"]').click()
        assert.deepEqual(await pop(),[{cmd:'stop'}])
        await send('stopped','已停止');await send('idle','')
        await click('close')
        await page.locator('[data-nav="maps"]').click()
        await page.locator('[data-map="3-4"]').first().click()
        await page.locator('[data-edit="map"]').first().click()
        await page.locator('#op-count').fill('2')
        await click('saveConfig')
        await page.locator('[data-exit]').check({force:true})
        await click('settings');await click('export')
        desktopBackup=(await pop())[0].text
        assert.equal(JSON.parse(desktopBackup).data.exitGame,false)
        await click('close');await click('device')
        await click('exitPrompt')
        assert.deepEqual(await pop(),[])
        await click('exitNow')
        assert.deepEqual(await pop(),[{cmd:'exit',confirmed:true}])
      }
      assert.deepEqual(errors,[])
      await page.close()
      console.log('Verified '+os+' confirmation and message handling on a local test bridge')
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
