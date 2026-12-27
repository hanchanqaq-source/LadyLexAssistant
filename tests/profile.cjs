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
          mode:()=>os,connected:()=>false,hasLinked:()=>true,openLinked:()=>{requests.push('linked');return true},photos:()=>{requests.push('photos');return true},
          open:id=>{requests.push(id);return true},settings:()=>requests.push('settings'),
          startLocal:data=>{requests.push(JSON.parse(data));return true},copy:()=>{}
        }
        if(os==='windows')Object.defineProperty(window.chrome,'webview',{value:{
          postMessage:x=>requests.push(x.cmd),addEventListener:(name,fn)=>window.callback=(type,text)=>fn({data:{type,text}})}})
      },os)
      await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
      const pop=()=>page.evaluate(()=>requests.splice(0))
      const click=async k=>page.locator((await page.locator('dialog[open]').count()?'dialog ':'')+'[data-action="'+k+'"]').first().click()
      const shot=async name=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('dialog[open] .sheet-body')].every(x=>x.scrollWidth<=x.clientWidth+1)))
        await page.screenshot({path:'.cache/screens/'+os+'-'+name+'.png'})
      }
      if(os==='windows'){
        assert.deepEqual(await pop(),['status'])
        await page.evaluate(()=>{callback('device',{state:'front',text:'测试前台'});callback('idle','')})
      }
      if(os==='android'||os==='linked'){
        await shot('entry')
        assert.match(await page.locator('#mast').innerText(),os==='linked'?/联动版/:/普通版/)
        assert.match(await page.locator('#main').innerText(),/尚未盘点/)
        if(os==='android'){
          await click('openLinked')
          assert.deepEqual(await pop(),['linked'])
          await page.evaluate(()=>{LadyAndroid.hasLinked=()=>false;onLadyResume()})
          await click('linkHelp')
          assert.match(await page.locator('#sheet').innerText(),/联动版/)
          await page.keyboard.press('Escape')
          assert.deepEqual(await pop(),[])
        }else{
          await click('liveRead')
          assert.match(await page.locator('#sheet').innerText(),/无障碍/)
          assert.equal(await page.locator('#sheet [data-action="beginScan"]').count(),0)
          await page.keyboard.press('Escape')
          assert.deepEqual(await pop(),[])
        }
      }
      await click('profile')
      assert.match(await page.locator('#sheet').innerText(),/0\s*\/\s*11/)
      assert.match(await page.locator('#sheet').innerText(),/已记录 0 类/)
      await shot('profile')
      assert.equal(await page.locator('#sheet [data-action="tour"]').count(),['windows','linked'].includes(os)?1:0)
      if(os==='windows'){
        await click('tour')
        await click('backSheet')
        assert.equal(await page.locator('#sheet-title').innerText(),'识别港区')
        await click('tour')
        await click('beginTour')
        assert.deepEqual(await pop(),[])
        await page.locator('#tourAgree').check({force:true})
        await page.locator('#tourStock').check({force:true})
        await click('beginTour')
        assert.deepEqual(await pop(),['supplies'])
        await page.evaluate(()=>{callback('recognition',[{width:1280,height:720,lines:[{text:'快建5',score:.98,box:[5,5,96,31]}]}]);callback('idle','')})
        assert.equal(await page.evaluate(()=>UI.S.port.items['快建']),undefined)
        await click('saveScan')
        assert.equal(await page.evaluate(()=>UI.S.port.items['快建']),5)
      }
      await click('pasteScan')
      await page.locator('#ocr-text').fill('驱逐改造核心20\n巡洋核心10\n战列核心123\n航母核心1\n潜艇核心8\n铝材48\n钢材5600\n钢材6600\n胡德Lv.98已锁定\n装备仓库\nF-4B×2')
      await click('parseText')
      assert.equal(await page.locator('dialog [data-read]:checked').count(),8)
      await shot('review')
      assert.equal(await page.evaluate(()=>UI.S.port.cores[4]),null)
      await click('saveScan')
      assert.match(await page.locator('#sheet').innerText(),/待补.*燃料.*弹药.*钢材/)
      await page.locator('#sheet [data-area="gear"]').first().click()
      await page.locator('#port-total').fill('5')
      await click('saveTotal')
      assert.match(await page.locator('#sheet').innerText(),/还差 3 件/)
      assert.equal(await page.locator('#sheet [data-verified]').count(),0)
      await page.locator('#port-total').fill('2')
      await click('saveTotal')
      assert.match(await page.locator('#sheet').innerText(),/总数相符/)
      assert.equal(await page.evaluate(()=>UI.S.port.verified.gear),undefined)
      await page.locator('#sheet [data-verified]').click()
      assert.match(await page.locator('#sheet').innerText(),/已核对/)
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
      await page.evaluate(()=>{
        const p=UI.S.port
        p.expected.gear=4
        p.pendingGear=[{name:'型号待核',qty:2,lock:'locked'}]
        UI.showArea('gear')
      })
      assert.match(await page.locator('#sheet').innerText(),/已登记 4 件闲置装备/)
      assert.match(await page.locator('#sheet').innerText(),/2 件待核型/)
      assert.equal(await page.locator('#sheet [data-verified]').count(),0)
      await shot('pending-inventory')
      if(os==='linked'){
        await click('liveRead')
        await click('accessSettings')
        assert.deepEqual(await pop(),['settings'])
        await page.evaluate(()=>{LadyAndroid.connected=()=>true;window.onLadyResume()})
        assert.match(await page.locator('#mast').innerText(),/已授权/)
        assert.deepEqual(await pop(),[],'return from system settings never starts a session')
        await click('beginScan')
        assert.deepEqual(await pop(),[])
        await page.locator('#readAgree').check({force:true})
        await click('beginScan')
        assert.deepEqual(await pop(),[{type:'scan',plan:{},confirmed:true}])
        await page.evaluate(()=>window.onLadyResult('盘点结束'))
        if(await page.locator('dialog[open]').count())await click('close')
        await click('profile');await click('tour')
        await click('backSheet')
        assert.equal(await page.locator('#sheet-title').innerText(),'识别港区')
        await click('tour')
        await click('beginTour')
        assert.deepEqual(await pop(),[])
        await page.locator('#tourAgree').check({force:true})
        await click('beginTour')
        assert.deepEqual(await pop(),[{type:'tour',confirmed:true,plan:{}}])
        if(await page.locator('dialog[open]').count())await click('close')
        await click('profile');await click('tour')
        await page.locator('#tourStock').check({force:true})
        await click('beginTour')
        assert.deepEqual(await pop(),[])
        await page.locator('#tourAgree').check({force:true})
        await click('beginTour')
        assert.deepEqual(await pop(),[{type:'supplies',confirmed:true,plan:{}}])
        if(await page.locator('dialog[open]').count())await click('close')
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
      if(await page.locator('dialog[open]').count())await click('close')
      await page.evaluate(()=>UI.go('ops','shop'))
      const available=os==='linked'||os==='windows'
      assert.equal(await page.locator('[data-action="shelf"]').count(),available?1:0)
      if(available){
        await pop()
        await click('shelf')
        await click('beginShelf')
        assert.deepEqual(await pop(),[])
        await page.locator('#shelf-agree').check({force:true})
        await click('beginShelf')
        assert.deepEqual(await pop(),os==='windows'?['shelf']:[{type:'shelf',plan:{},confirmed:true}])
        const pg={shelf:true,width:1920,height:1080,loot:{balance:true,prices:[374]},lines:[
          ...['全部','装备','换装','舰船','其他'].map((t,i)=>[t,300+i*248,24]),['类型',786,136],
          ['300',1610,136],['SQS-23声纳',688,253],['剩余1次兑换',690,352],['100',1668,354]
        ].map(([text,x,y])=>({text,score:.98,box:[x,y,91,40]}))}
        await page.evaluate(({pg,os})=>{
          const batch=Array(252).fill(pg)
          if(os==='windows'){callback('recognition',batch);callback('idle','')}
          else onLadyScan(batch)
        },{pg,os})
        await shot('shelf-review')
        assert.match(await page.locator('#sheet').innerText(),/252 页读数相同/)
        assert.equal(await page.evaluate(()=>UI.S.port.quotes['战利品|SQS-23声纳']),undefined)
        await click('saveScan')
        assert.equal(await page.evaluate(()=>UI.S.port.quotes['战利品|SQS-23声纳'].left),1)
        assert.equal(await page.locator('dialog[open]').count(),0)
        assert.equal(await page.evaluate(()=>UI.S.bank.战利品),300)
        assert.deepEqual(errors,[])
      }
      await page.close()
      console.log('OK '+os+' · profile preview, partial, merge, saved, read only')
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
