const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const executablePath=process.env.LEX_BROWSER||['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>fs.existsSync(p))
const dimensions=[[320,700],[360,740],[390,844],[480,780],[570,320],[600,960],[640,320],[720,400],[800,450],[850,580],[920,560],[1024,768],[1100,660],[1140,700],[1280,720],[1440,900],[1920,1080]]
;(async()=>{
  const browser=await chromium.launch({headless:true,executablePath})
  try{
    const page=await browser.newPage({locale:'zh-CN'})
    const errors=[],found={}
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,r=>r.abort())
    await page.addInitScript(()=>{window.LadyAndroid={mode:()=>'linked',connected:()=>false,photos:()=>true}})
    await page.clock.setFixedTime(new Date('2026-12-27T17:00:00+08:00'))
    await page.goto(pathToFileURL(path.resolve(__dirname,'../web/index.html')).href)
    await page.evaluate(()=>{
      Object.assign(UI.S.port,{chapter:10,teams:4,horizon:2880,interval:30,stocks:[13040,18030,30000,4505],notes:{'1-2':'半小时接一次，补快修。长备注会换行，不能挤到其他路线。'}})
      UI.S.port.seen.expedition=Date.now()
      UI.S.selected=Lex.list.slice()
    })
    let count=0
    for(const [width,height,scale=1] of [...dimensions,...dimensions.map(d=>[...d,1.3])]){
      await page.setViewportSize({width,height})
      const [issues,visited]=await page.evaluate(scale=>{
        const problems=new Set()
        let visited=0
        const box=e=>e.getBoundingClientRect(),label=e=>e.tagName+'.'+e.className.toString().trim().replace(/\s+/g,'.')
        function measure(name){
          visited++
          // Simulate enlarged system text in a fresh render, keeping the same pixel viewport.
          if(scale>1){
            const nodes=[...document.querySelectorAll('body *:not(svg):not(svg *)')].filter(e=>!e.dataset.enlarged)
            const sizes=nodes.map(e=>parseFloat(getComputedStyle(e).fontSize))
            nodes.forEach((e,i)=>{e.style.fontSize=(sizes[i]*scale)+'px';e.dataset.enlarged='true'})
          }
          const record=(reason,e)=>problems.add(name+' '+reason+' '+label(e))
          const modal=document.querySelector('dialog[open]')
          const parent=modal||document.body
          if(document.documentElement.scrollWidth>innerWidth+1)record('root',parent)
          for(const node of parent.querySelectorAll('.heading,.row,.end,.card,.menurow,.ref,.tag,.link,.btn,.quest,.panel,.job,.field,.assignment,.sheet-body,.sheet-foot,.sheet-head,.subnav,.mastinner,.dockinner,.reviewrow,.scan-status')){
            if(node.clientWidth<1)continue
            if(node.scrollWidth>node.clientWidth+3&&!['auto','scroll'].includes(getComputedStyle(node).overflowX))record('overflow',node)
            if(!node.matches('.row,.end,.heading,.quest,.sheet-foot,.sheet-head,.reviewrow,.mastinner,.scan-status,.dockinner'))continue
            const kids=[...node.children].filter(x=>x.clientWidth&&x.clientHeight&&!['absolute','fixed'].includes(getComputedStyle(x).position))
            for(const child of kids){
              const b=box(child)
              if(b.left<-1||b.right>innerWidth+1)record('edge',child)
              if(child.matches('button,a,span.tag')&&child.scrollWidth>child.clientWidth+3&&getComputedStyle(child).overflowX==='visible')record('spill',child)
            }
          }
          for(const c of parent.querySelectorAll('.routes .card')){
            const action=c.querySelector('[data-route]'),ref=c.querySelector('.ref')
            if(!action||!ref)continue
            const a=box(action),b=box(ref),card=box(c)
            if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)record('actions intersect',c)
            if(a.left<card.left-1||b.left<card.left-1||a.right>card.right+1||b.right>card.right+1||card.width<190)record('route card too narrow',c)
          }
          if(modal){
            const body=modal.querySelector('.sheet-body')
            if(box(modal).bottom>innerHeight+1||box(modal).top<-1||body.clientHeight<52)record('modal clipped',modal)
          }
        }
        for(const [group,sub] of Object.entries({home:['today','quests','expeditions'],maps:['atlas','ships','enemy'],ops:['events','decisive','loot','shop'],fleet:['lineup','yard','training','equipment']})){
          for(const tab of sub){
            UI.go(group,tab);measure(tab)
            if(tab==='today'){
              for(const k of Lex.list.filter(x=>x!=='expedition')){
                UI.config(k);measure('config.'+k);UI.close()
              }
              for(const k of ['profile','settings','smartDay','review','liveRead']){
                const btn=document.querySelector('[data-action="'+k+'"]')
                if(btn){btn.click();measure(k);UI.close()}
              }
            }else if(tab==='expeditions'){
              document.querySelector('[data-route]')?.click();measure('route detail');UI.close()
            }
          }
        }
        return [[...problems],visited]
      },scale)
      count+=visited
      for(const msg of issues)(found[msg]??=[]).push(width+(scale>1?'+':''))
      if(scale===1&&[320,640,920,1280].includes(width)){
        await page.evaluate(()=>UI.go('home','expeditions'))
        await page.locator('.routes .card').first().screenshot({path:'.cache/screens/route-card-'+width+'.png'})
        if(width===1280)await page.screenshot({path:'.cache/screens/routes-wide.png'})
      }
    }
    console.log(count+' page and dialog checks at '+dimensions.length+' sizes')
    for(const [key,val] of Object.entries(found))console.log(key+': '+val.join(','))
    assert.deepEqual(errors,[])
    if(Object.keys(found).length)process.exitCode=1
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
