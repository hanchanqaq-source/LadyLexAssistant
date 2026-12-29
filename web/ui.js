'use strict';
window.UI=(function(L,G,C){
  const $=id=>document.getElementById(id);
  const key='lady.lex.v1';
  const win=window.chrome?.webview||null;
  const android=window.LadyAndroid||null;
  let readError=false;
  const densities={fit:'自适应',dense:'多看内容',roomy:'大字舒适'};
  const densityKey='lady.view.density';
  function setDensity(name,remember=false){
    if(!Object.prototype.hasOwnProperty.call(densities,name))name='fit';
    document.documentElement.dataset.density=name;
    if(remember)try{localStorage.setItem(densityKey,name)}catch{toast('本次显示偏好只在当前窗口有效')}
  }
  try{setDensity(localStorage.getItem(densityKey))}catch{setDensity('fit')}
  const S=L.create();
  const beforeKey='lady.lex.before-unification';
  let protectedCopy=false,copyFailed=false;
  try{
    const stored=localStorage.getItem(key);
    if(stored)Object.assign(S,L.restore(stored));
    if(android?.mode?.()==='linked'){
      // Capture the validated input before a redraw can normalize or prune it.
      // An empty marker distinguishes a clean install from an upgrade.
      try{
        if(localStorage.getItem(beforeKey)===null)localStorage.setItem(beforeKey,stored||'');
        protectedCopy=!!localStorage.getItem(beforeKey);
      }catch{copyFailed=!!stored}
    }
  }catch{readError=true}
  function beforeUpdate(){
    if(!protectedCopy)return '';
    const raw=localStorage.getItem(beforeKey);
    L.restore(raw);
    return raw;
  }
  const tabs={
    home:['日常','CalendarDays',{today:'今日安排',quests:'任务清单',expeditions:'远征推荐'}],
    maps:['推图','Map',{atlas:'海域图鉴',ships:'捞船查询',enemy:'按敌舰找图'}],
    ops:['作战与活动','Swords',{events:'限时活动',decisive:'舰队决战',loot:'战利品打捞',shop:'兑换商店'}],
    fleet:['舰队装备','Ship',{lineup:'舰队编成',yard:'我的舰船',training:'养成',equipment:'装备图鉴'}]
  };
  const V={page:'home',tab:'today',period:'daily',device:{state:'offline',text:win?'检查 MuMu':android?'安卓本机':'离线版'},
    busy:'',last:'',logs:[],ready:false,code:S.config.map.code,enemy:'战列',ship:'',query:'',chest:'',chestStage:'全部',
    minutes:120,resource:'燃料',coin:'战利品',category:'装备',shopQ:'',gearQ:'',gearType:'全部',sort:'火力',starred:false,
    shopLimit:24,gearLimit:24,mapChapter:0,stamp:'',readonly:readError};
  const escapes={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>escapes[c]);
  const ic=(name,size=18)=>`<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${window.ICONS[name]||window.ICONS.Circle}</svg>`;
  const spin=()=>'<span class="spinner"></span>';
  const btn=(attr,text,icon='',cls='btn',title='')=>`<button type="button" class="${cls}" ${attr} ${title?'aria-label="'+esc(title)+'" title="'+esc(title)+'"':''}>${icon?ic(icon):''}${esc(text)}</button>`;
  const act=(name,text,icon='',cls='btn',title='')=>btn('data-action="'+name+'"',text,icon,cls,title);
  const tag=(text,cls='')=>`<span class="tag ${cls}">${esc(text)}</span>`;
  const badge=(name,cls='blue',size=21)=>`<span class="badge ${cls}">${ic(name,size)}</span>`;
  const note=(text,name='Info',cls='')=>`<div class="note ${cls}">${ic(name,16)}<span>${esc(text)}</span></div>`;
  const empty=(text,name='Search')=>`<div class="empty">${ic(name,24)}<p>${esc(text)}</p></div>`;
  const title=(label,right='',desc='')=>`<div class="heading"><div><h2>${esc(label)}</h2>${desc?'<p>'+esc(desc)+'</p>':''}</div>${right}</div>`;
  const panel=(head,body,cls='')=>`<section class="panel ${cls}">${head}${body}</section>`;
  const fmt=n=>String(n).padStart(2,'0');
  const duration=m=>m>=60?Math.floor(m/60)+' 小时'+(m%60?' '+m%60+' 分':''):m+' 分钟';
  const bar=(n,total,cls='')=>`<progress class="${cls}" value="${n}" max="${total||1}"></progress>`;
  const link=(key,text=key)=>`<a class="ref" href="${esc(G.sources[key]||key)}" rel="noopener noreferrer" target="_blank">${esc(text)}${ic('ExternalLink',13)}</a>`;
  const opts=(items,value)=>items.map(item=>{
    const [val,label]=Array.isArray(item)?item:[item,item];
    return `<option value="${esc(val)}" ${String(value)===String(val)?'selected':''}>${esc(label)}</option>`;
  }).join('');
  const select=(id,items,value,aria)=>`<select id="${id}" aria-label="${esc(aria||id)}">${opts(items,value)}</select>`;
  const field=(label,control,cls='')=>`<label class="field ${cls}"><span>${esc(label)}</span>${control}</label>`;
  const num=(id,val,max=999999,min=0,label='数值')=>`<input type="number" inputmode="numeric" aria-label="${esc(label)}" id="${id}" min="${min}" max="${max}" step="1" value="${val}">`;
  const val=(id)=>$(id).value.trim();
  const fromNum=(id)=>{const input=$(id);if(!input.reportValidity()||input.value==='')throw Error('请填写范围内的整数');return input.valueAsNumber};
  const search=(id,value,placeholder)=>`<label class="search">${ic('Search')}<input id="${id}" type="search" maxlength="75" value="${esc(value)}" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" autocomplete="off"></label>`;
  const check=(attr,on,text,cls='')=>`<label class="check ${cls}"><input type="checkbox" ${attr} ${on?'checked':''}><i>${ic('Check',14)}</i>${esc(text)}</label>`;
  const segment=(key,options,active)=>`<div class="segment">${Object.entries(options).map(([k,label])=>btn('data-'+key+'="'+k+'" aria-pressed="'+(k===String(active))+'"',label,'',k===String(active)?'on':'')).join('')}</div>`;
  const tile=(name,main,small,cls='')=>`<div class="tile ${cls}"><span>${esc(name)}</span><strong>${esc(main)}</strong>${small?'<small>'+esc(small)+'</small>':''}</div>`;
  const renderers={},actions={},handlers={click:[],input:[],change:[]};
  const on=(event,selector,fn)=>handlers[event].push([selector,fn]);
  const action=(name,fn)=>actions[name]=fn;
  on('click','button[data-density]',b=>{
    if(b.tagName!=='BUTTON')return;
    setDensity(b.dataset.density,true);
    for(const other of document.querySelectorAll('button[data-density]')){
      other.classList.toggle('on',other===b);
      other.setAttribute('aria-pressed',String(other===b));
    }
  });
  let toastTimer;
  function toast(text){
    $('toast').textContent=text;$('toast').classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3300);
    if($('sheet').open)$('sheet').append($('toast'));else document.body.append($('toast'));
  }
  function save(){
    if(V.readonly){toast('旧数据未通过校验，本次更改仅在当前窗口有效');return}
    try{DayPlan.rememberShips(S.port);L.prune(S);localStorage.setItem(key,L.backup(S))}catch{toast('本机存储不可用，请导出备份')}
  }
  const toggle=(arr,k)=>{const i=arr.indexOf(k);if(i<0)arr.push(k);else arr.splice(i,1)};
  // Keep live form controls, including unsaved selections and the internal scroll position.
  const trail=[],releases=new Map();
  const onRelease=(label,clear)=>releases.set(label,clear);
  function close(){
    trail.length=0;
    const dialog=$('sheet');if(dialog.contains($('toast')))document.body.append($('toast'));
    if(dialog.open)dialog.close();
    dialog.innerHTML='';document.body.classList.remove('modal-open');releaseDrafts(dialog);
  }
  function backTo(label){
    const index=label?trail.findIndex(x=>x.label===label):trail.length-1;
    if(index<0)return false;
    const frame=trail[index],dialog=$('sheet');
    if(dialog.contains($('toast')))document.body.append($('toast'));
    trail.splice(index);
    dialog.className=frame.cls;
    dialog.replaceChildren(...frame.nodes);
    releaseDrafts(dialog);
    dialog.querySelector('.sheet-body').scrollTop=frame.scroll;
    // A return to an execution/permission prompt always requires fresh consent.
    for(const box of dialog.querySelectorAll('.consent input, #agree, #mailAgree, #readAgree'))box.checked=false;
    if(frame.focus?.isConnected&&frame.focus.tagName==='BUTTON')frame.focus.focus({preventScroll:true});
    return true;
  }
  function releaseDrafts(dialog){
    const active=dialog.querySelector('#sheet-title')?.textContent;
    for(const [label,clear] of releases)if(active!==label&&!trail.some(f=>f.label===label))clear();
  }
  function backSheet(){if(!backTo())close()}
  function modal(label,body,foot='',wide=false){
    const dialog=$('sheet');
    if(dialog.contains($('toast')))document.body.append($('toast'));
    if(dialog.open&&$('sheet-title')?.textContent!==label){
      const existing=trail.findIndex(f=>f.label===label);
      if(existing>=0)trail.splice(existing);
      else{
        trail.push({label:$('sheet-title')?.textContent,cls:dialog.className,nodes:[...dialog.childNodes],
          scroll:dialog.querySelector('.sheet-body').scrollTop,focus:document.activeElement});
        if(trail.length>14)trail.shift();
      }
    }
    dialog.className=wide?'wide':'';
    dialog.innerHTML=`<div class="sheet-head">${act('backSheet','返回','ChevronLeft','link sheet-back','返回上一步')}<h2 id="sheet-title">${esc(label)}</h2>${act('close','','X','iconbtn','关闭全部窗口')}</div><div class="sheet-body">${body}</div>${foot?'<div class="sheet-foot">'+foot+'</div>':''}`;
    releaseDrafts(dialog);
    if(!dialog.open)dialog.showModal();
    document.body.classList.add('modal-open');
    dialog.querySelector('.sheet-body').scrollTop=0;
  }
  action('backSheet',backSheet);
  action('close',b=>b?.closest('.sheet-foot')?backSheet():close());
  const go=(page,tab)=>{
    if(!tabs[page])return;
    close();V.page=page;V.tab=tab||Object.keys(tabs[page][2])[0];draw();
    window.scrollTo(0,0);
  };
  const navButton=(page,tab,label,icon='ChevronRight',cls='link')=>btn('data-go="'+page+'/'+tab+'"',label,icon,cls);
  function header(){
    const status=V.device;
    if(android)status.text=UI.linked?(UI.connected()?'游戏联动 · 已授权':'手动模式 · 未授权'):'手动模式 · 截图';
    const main=win?V.ready?'母港已识别':status.state==='front'?'MuMu 已连接':'MuMu 0 号':status.text;
    const [mode,permission]=android?main.split(' · '):[main];
    $('mast').innerHTML=`<div class="wrap mastinner"><button class="brand" data-go="home/today" aria-label="太太助手首页"><img src="assets/emblem.svg" alt=""><b>太太助手</b><span>战舰少女R</span></button>
      <nav aria-label="主导航">${Object.entries(tabs).map(([key,[name,icon]])=>btn('data-nav="'+key+'" aria-current="'+(key===V.page?'page':'false')+'"',name,icon,key===V.page?'active':'')).join('')}</nav>
      <div class="end"><button data-action="device" class="device" title="${esc(status.text)}" aria-label="${esc(main)}"><i class="dot ${V.ready?'green':status.state==='front'?'blue':''}"></i><span>${esc(mode)}${permission?'<span class="auth-detail"> · '+esc(permission)+'</span>':''}</span></button>${act('settings','','Settings','iconbtn','设置与资料')}</div></div>`;
  }
  function subnav(){
    return `<div class="subnav" role="group" aria-label="子页面">${Object.entries(tabs[V.page][2]).map(([k,name])=>btn('data-tab="'+k+'" aria-pressed="'+(V.tab===k)+'"',name,'',V.tab===k?'active':'')).join('')}</div>`;
  }
  function dock(){
    const collect=win||UI.linked?DayPlan.collection(S):[];
    const todo=DayPlan.prepare(S).state.selected;
    const n=todo.length+collect.length,running=!!V.busy;
    const text=V.busy==='run'?'正在执行':V.busy==='check'?'识别母港中':V.busy==='open'?'正在启动游戏':running?'检查中':'已选 '+n+' 项';
    $('dock').innerHTML=`<div class="wrap dockinner"><button class="dock-info" data-action="${running?'log':'review'}">
      <span class="dock-symbol">${running?spin():ic('ListChecks',21)}</span><span><b>${text}${ic('ChevronRight',15)}</b><small>${esc(running?V.last||'准备中':n?[...L.list.filter(k=>todo.includes(k)).map(k=>G.operations[k][0]),...collect.map(k=>Harbor.dailyNames[k])].join('、'):'从今日安排或海域添加任务')}</small></span></button>
      <div class="end">${win&&!running&&!collect.length?check('data-exit="true"',S.exitGame,'完成后退出游戏','exit-check'):''}
      ${running?act('stop','停止','Square','btn danger large'):act('review',win||UI.linked?'开始任务':android?'查看执行方案':'查看计划',win||UI.linked?'Play':'ClipboardList','btn primary large')}</div></div>`;
  }
  function draw(){
    header();
    const page=renderers[V.tab];
    $('main').innerHTML=`<div class="wrap content">${V.tab==='today'?'':subnav()}${page?page():''}</div>`;
    dock();
    const c=L.clock();V.stamp=c.date+c.day+c.slot+L.events().length;
  }
  const refresh=()=>{save();draw()};
  function listen(){
    for(const type of Object.keys(handlers)){
      document.addEventListener(type,e=>{
        if(e.isComposing)return;
        try{
          if(type==='click'){
            const b=e.target.closest('button');
            if(b){
              const d=b.dataset;
              if(d.action){actions[d.action]?.(b);return}
              if(d.nav){go(d.nav);return}
              if(d.tab){go(V.page,d.tab);return}
              if(d.go){go(...d.go.split('/'));return}
            }
          }
          for(const [sel,fn] of handlers[type]){
            const t=e.target.closest(sel);
            if(t){fn(t,e);return}
          }
        }catch(err){toast(err.message||'操作没有完成');console.error(err)}
      });
    }
    document.addEventListener('compositionend',e=>e.target.dispatchEvent(new Event('input',{bubbles:true})));
    $('sheet').addEventListener('cancel',e=>{e.preventDefault();backSheet()});
    $('sheet').addEventListener('click',e=>{
      if(e.target===$('sheet')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)backSheet()}
    });
    setInterval(()=>{
      const c=L.clock();
      if(!$('sheet').open&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName)&&V.stamp!==c.date+c.day+c.slot+L.events().length)draw();
      if($('next-time'))$('next-time').textContent=duration(c.until);
    },15000);
    if(readError)toast('原有进度未通过校验，已保护旧数据。可在设置中恢复备份。');
  }
  return {L,G,C,S,V,$,win,android,protectedCopy,copyFailed,beforeUpdate,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,
    search,check,segment,tile,renderers,on,action,toast,save,toggle,densities,setDensity,close,modal,onRelease,backTo,backSheet,go,navButton,header,subnav,dock,draw,refresh,listen};
})(window.Lex,window.GUIDE,window.CATALOG);
