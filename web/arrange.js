'use strict';
(function(H,F){
  const {L,G,C,S,V,$,esc,ic,btn,act,tag,badge,note,empty,title,panel,link,select,field,num,val,fromNum,check,renderers,on,action,toast,save,toggle,close,modal,go,navButton,draw,refresh}=UI;
  function showSlots(row){
    return `<article class="assignment"><div class="row spread"><b>${esc(row.name)} · Lv.${row.level}</b>${tag(row.type,'blue')}</div>${row.slots.map(({name,source,old,kind,stat,delta,ideal,preferred,owners,upgrade},j)=>{
      const compare=source==='库存'&&old?old+' → ':'';
      const diff=delta!==null&&delta>0?' · '+stat+' +'+delta:'';
      const sub=source==='待核对'?'该位建议 '+kind+'，暂无合适闲置装备':name?L.stats(name)||'核对适配限制':kind;
      const lines=[sub];
      if(ideal&&ideal!==name&&ideal!==preferred)lines.push('图鉴参考 · '+ideal);
      if(preferred&&preferred!==name)lines.push('港区优选 · '+preferred+(owners?.length?'，已给 '+owners.join('、'):''));
      if(upgrade)lines.push('可升级为 '+upgrade+'，等你确认后再换');
      return `<div class="kit-row">${tag((j+1)+' · '+source,source==='原装'?'green':source==='库存'?'blue':'gold')}
        <span class="fill"><b>${esc(compare+(name||'留空')+diff)}</b>${lines.map(t=>'<small>'+esc(t)+'</small>').join('')}</span></div>`;
    }).join('')}</article>`;
  }
  function copyDraft(rows){
    return rows.map((r,i)=>(i+1)+'. '+r.name+' · '+r.slots.map(x=>x.name||'缺'+x.kind).join('、')).join('\n');
  }
  function fitDraft(){
    const p=S.port,mode=V.fitMode;
    let result,problems=[];
    if(mode==='single')result=F.fit(S,[V.fitIndex],V.fitRole);
    else if(mode==='training')result=F.trainingTeam(S,Date.now(),V.fitRole);
    else if(mode==='current'){
      const ids=S.fleets[S.fleetIndex].map(v=>{
        if(!v.ship)return -1;
        const i=p.ships.findIndex(x=>x.lock==='main'&&L.norm(x.name)===L.norm(v.ship));
        if(i<0)problems.push('未匹配锁定主力 · '+v.ship);return i;
      });
      result=F.fit(S,ids,V.fitRole);
    }else{
      const plan=F.lineup({...S,port:{...p,shipGoal:V.fitGoal}},V.fitCode);
      result=V.fitRole==='均衡'?plan.draft:F.fit(S,plan.ships.map(s=>s.i),V.fitRole);
      problems.push(...plan.warnings);
    }
    const warn=L.uniq([...problems,...result.warnings]);
    const summary=PortReader.summary(S);
    if(summary.some(a=>['ships','gear'].includes(a.id)&&a.state!=='ready'))warn.unshift('舰船或库存仅部分核对，先按现有记录试排');
    V.draft=result.rows;
    const missing=result.missing.length;
    return `<div class="row gap wraprow">${tag(result.rows.length+' 艘','blue')}${tag('用闲置 '+result.rows.flatMap(r=>r.slots).filter(x=>x.source==='库存').length+' 件','green')}${missing?tag('缺 '+missing+' 格','gold'):''}</div>
      ${result.rows.map(showSlots).join('')||empty('没有匹配的可用主力，请先在舰船档案核对锁定状态和占用情况。','Ship')}
      ${warn.length?note(warn.join('。'),'TriangleAlert','warm'):''}
      ${note('按舰种和面板属性试排。原装不占闲置库存，不借用别舰装备。请检查专属限制、射程、载机量和地图带路条件。保存只改本机草案。')}
      <div class="row wraprow gap tail">${navButton('fleet','yard','核对舰船')}${act('gearStock','查看库存','Boxes','link')}${act('copyDraft','复制建议','ClipboardCopy','link')}</div>`;
  }
  function fleetPlan(){
    let controls='';
    const single=V.fitMode==='single';
    if(!single){
      controls+=field('配队方式',select('fit-mode',[['map','按海域配队配装'],['training','按养成清单组演习队'],['current','保留当前草案队员，重排装备']],V.fitMode,'配队方式'));
      if(V.fitMode==='map'){
        controls+=field('推图目标',select('fit-goal',['首通','压制'],V.fitGoal,'推图目标'));
        controls+=field('海域',select('fit-code',C.maps.map(m=>[m.code,m.code+' '+m.name]),V.fitCode,'配队海域'));
      }
    }
    controls+=field('配装侧重',select('fit-role',F.roles,V.fitRole,'配装侧重'));
    const draft=fitDraft();
    const stats=single?F.status(S.port.ships[V.fitIndex]):null;
    modal(single?'我的配装建议':'一键配队配装',(single?note(stats.next):'')+'<div class="formgrid">'+controls+'</div>'+draft,
      act('close','返回','','btn secondary')+(single?btn('data-hull="'+V.fitIndex+'"','核对档案','Pencil','btn primary'):
      V.draft.length?act('applyFleet','写入第 '+(S.fleetIndex+1)+' 队草案','Check','btn primary'):act('profile','识别港区','ScanLine','btn primary')),true);
  }
  UI.planMap=(code,goal)=>{
    V.fitMode='map';V.fitRole='均衡';V.fitCode=code||S.port.currentMap||V.code;V.fitGoal=goal||S.port.shipGoal;fleetPlan();
  };
  action('planFleet',()=>UI.planMap());
  action('trainingFleet',()=>{
    V.fitMode='training';V.fitRole='均衡';V.fitCode=S.port.currentMap||V.code;V.fitGoal=S.port.shipGoal;fleetPlan();
  });
  on('click','[data-fitship]',b=>{
    V.fitMode='single';V.fitIndex=+b.dataset.fitship;V.fitRole='均衡';fleetPlan();
  });
  on('change','#fit-mode,#fit-role,#fit-goal,#fit-code',el=>{
    V[{ 'fit-mode':'fitMode','fit-role':'fitRole','fit-goal':'fitGoal','fit-code':'fitCode' }[el.id]]=el.value;
    fleetPlan();
  });
  action('copyDraft',()=>UI.copy(copyDraft(V.draft)));
  function putDraft(){
    if(!V.draft?.length)throw Error('没有可以保存的舰船');
    const rows=Array.from({length:6},(_,i)=>{
      const row=V.draft[i];
      const old=S.fleets[S.fleetIndex][i];
      if(V.fitMode==='current'){
        const found=V.draft.find(x=>L.norm(x.name)===L.norm(old.ship));
        return found?{ship:old.ship,gear:found.slots.map(x=>x.name||'缺'+x.kind).join('、')}:old;
      }
      return row?{ship:row.name,gear:row.slots.map(x=>x.name||'缺'+x.kind).join('、')}:{ship:'',gear:''};
    });
    if(rows.some(r=>r.gear.length>220))throw Error('装备备注过长，请复制建议后核对');
    S.fleets[S.fleetIndex]=rows;S.port.shipGoal=V.fitGoal;
    if(V.fitMode!=='current')S.port.fleetSource[S.fleetIndex]=V.fitMode==='training'?'training':'suggested';
    save();go('fleet','lineup');toast('已保存第 '+(S.fleetIndex+1)+' 队草案，游戏内编队未修改');
  }
  action('applyFleet',()=>{
    if(S.fleets[S.fleetIndex].some(x=>x.ship||x.gear)){
      modal('更新这队草案？',note('将替换本机第 '+(S.fleetIndex+1)+' 队的'+(V.fitMode==='current'?'相关装备备注':'队员和装备备注')+'，其他三队保留。','TriangleAlert','warm'),
        act('close','保留','','btn secondary')+act('replaceDraft','更新草案','Check','btn primary'));return;
    }
    putDraft();
  });
  action('replaceDraft',putDraft);
  function copies(){
    const q=F.duplicates(S);
    const item=(x,state)=>{
      const fields=[x.coreGap===null?'潜艇核心未知':x.coreGap?'缺 '+x.coreGap+' 核心':'',...x.materialGaps.map((v,i)=>v===null?H.materials[i]+'未知':v?'缺 '+v+' '+H.materials[i]:'')].filter(Boolean);
      const tip=state==='collect'?'请先卸下并核对装备，再取消临时培养标记':fields.join(' · ')||'按当前记录材料足够';
      return `<button class="menurow" data-hull="${x.i}"><span class="fill"><b>${esc(x.name)} · Lv.${x.current} / ${x.level}</b><small>${esc(x.gift)} · ${x.cores} 个潜艇核心 · ${esc(tip)}</small></span>
        ${tag(state==='collect'?'核对产物':x.need?'差 '+x.need+' 级':'等级已到',x.need?'blue':'green')}${ic('ChevronRight')}</button>`;
    };
    const gifts=L.uniq(Object.values(F.torpedoes).map(r=>r.gift));
    modal('潜艇副本轮换',`${note('先用闲置鱼雷，再按缺口取装。只有唯一上锁主力的同型未锁副本，明确标记临时培养后才会进入队列。')}
      ${gifts.map(n=>{const c=F.count(S,n);return `<div class="menurow"><span><b>${esc(n)}</b><small>闲置 ${L.own(S.port.gear,n)?c.idle:'待核对'} · 已登记上舰 ${c.used}</small></span>${tag(n===F.gift?'彩鱼雷':'金鱼雷',n===F.gift?'blue':'gold')}</div>`}).join('')}
      <h3>下一艘练谁</h3>${q.train.map(x=>item(x,'train')).join('')||empty('请先在副本档案中核对未改造，并勾选临时练级。','Ship')}
      ${q.ready.length?'<h3>已到改造等级</h3>'+q.ready.map(x=>item(x,'ready')).join(''):''}
      ${q.collect.length?'<h3>已改造 · 核对产物</h3>'+q.collect.map(x=>item(x,'collect')).join(''):''}
      ${note('每次更新等级自动重排。舰队决战能否获得目标舰经验请先实测。当前不会代替换舰、改造、解锁或拆船。','ShieldAlert','warm')}
      <details><summary>改造门槛与产物来源</summary>
      ${Object.entries(F.torpedoes).map(([ship,{gift,cost:[level,cores,...cost]}])=>`<div class="menurow"><span class="fill"><b>${ship} · Lv.${level}</b><small>${esc(gift)} · 潜艇核心 ${cores} · ${H.materials.map((k,i)=>k+' '+cost[i]).join(' ')}</small></span>${link(C.sources[ship]||'https://www.zjsnrwiki.com/wiki/'+encodeURIComponent(ship),'核对')}</div>`).join('')}</details>
      <div class="row wraprow tail">${link('鱼雷','装备来源')}${btn('data-map="8-5"','查看 8-5','Map','link')}${navButton('ops','decisive','决战资料')}</div>`,
      act('profile','识别舰船','ScanLine','btn secondary')+navButton('fleet','yard','核对副本','Ship','btn primary'),true);
  }
  action('copies',copies);
})(window.Harbor,window.Fitting);
