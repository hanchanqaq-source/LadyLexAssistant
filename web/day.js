'use strict';
window.DayPlan=(function(L,G,H,R){
  const catalog=window.CATALOG,extraRecipes={
    heavy:{label:'高钢战列',cost:[500,30,650,201]},
    lightCarrier:{label:'轻母',cost:[300,30,300,300]},
    auxiliary:{label:'补给与重炮',cost:[200,30,200,30]}
  };
  function recipeFor(name){
    return Object.hasOwn(catalog.buildable||{},name)?catalog.buildable[name][2]:null;
  }
  function shipInfo(name){
    const key=recipeFor(name),recipe=G.recipes[key]||extraRecipes[key];
    if(!recipe)return null;
    const [number,time]=catalog.buildable[name];
    return {name,number,time,key,type:catalog.shipNames[name],cost:recipe.cost.slice(),label:recipe.label};
  }
  function known(p){
    return new Set([...p.album,...p.ships.map(r=>r.name)].filter(n=>Object.hasOwn(catalog.shipNames,n)));
  }
  function rememberShips(p){p.album=[...known(p)]}
  function draw(p){
    const seen=known(p);
    const pending=p.wishes.filter(n=>!seen.has(n)).map(shipInfo).filter(Boolean);
    return {target:pending[0]||null,pending,seen,completed:p.wishes.filter(n=>seen.has(n))};
  }
  function drawRequest(s,now=Date.now()){
    const p=s.port,target=draw(p).target;
    if(!p.pursue||!target||blueprints(s).available<1||!Number.isInteger(p.items['建造图纸'])||
       p.buildRequestedAt&&L.clock(p.buildRequestedAt).day===L.clock(now).day||
       target.cost.some((n,i)=>!Number.isInteger(p.stocks[i])||p.stocks[i]<n))return null;
    return {...target,count:1};
  }
  function marked(s,kind,now){
    const t=s.port.observed['limit|'+kind];
    const today=L.clock(now);
    if(!t||t>now||L.clock(t).date!==today.date||kind==='exercise'&&L.clock(t).slot!==today.slot)return null;
    return s.port.limits[kind]??null;
  }
  function remaining(s,kind,now){
    const key=kind==='battle'?'battle':'slot'+L.clock(now).slot;
    return Math.min(L.task(s,key).max-L.get(s,key,now),marked(s,kind,now)??Infinity);
  }
  function budget(s,now=Date.now()){
    const p=s.port,t=p.observed['item|快修'];
    if(!t||t>now||now-t>1800000||p.fast===null)return 0;
    return Math.max(0,Math.min(12,p.cap,p.fast-p.reserve));
  }
  function blueprints(s,verifiedStock,reserve=s.port.buildReserve){
    const p=s.port,stock=verifiedStock??p.items['建造图纸'];
    const held=verifiedStock!==undefined||p.observed['item|建造图纸']>p.buildRequestedAt?0:p.buildHeld;
    return {stock,held,available:Math.max(0,(stock??0)-reserve-held),reserve};
  }
  function specials(s,now=Date.now()){
    const built=L.events(now).map(q=>({key:q.id,title:q.title,progress:L.get(s,q.id,now),max:q.max,metric:q.metric,active:true}));
    const custom=s.missionNotes.map(q=>({...q,key:'custom|'+q.title+'|'+q.end,active:!q.end||q.end>=L.clock(now).date}));
    return [...built,...custom].map(q=>({...q,selected:s.port.special.includes(q.key),done:q.progress>=q.max}));
  }
  function prepare(s,now=Date.now()){
    const p=s.port,skip=[],checks=[],extra=specials(s,now).filter(q=>q.selected&&q.active&&!q.done);
    const state={...s,selected:[...s.selected],config:JSON.parse(JSON.stringify(s.config))};
    const omit=(k,msg)=>{
      if(!state.selected.includes(k))return;
      state.selected=state.selected.filter(a=>a!==k);skip.push(G.operations[k][0]+' · '+msg);
    };
    if(!remaining(s,'exercise',now))omit('exercise','本时段已完成');
    const left=remaining(s,'battle',now);
    if(!left)omit('battle','今日次数已用完');
    else state.config.battle.count=Math.min(left,state.config.battle.count);
    if(L.done(s,'d_build',now)&&!p.repeatBuild&&!extra.some(q=>q.metric==='build'))omit('build','今日已完成');
    if(!p.repeatBuild&&p.buildRequestedAt&&L.clock(now).day===L.clock(p.buildRequestedAt).day)
      omit('build','本日已发起过建造，核对结果后可在建造设置中追加');
    const bp=blueprints(s);
    if(bp.stock===undefined)omit('build','请先识别或填写舰船蓝图库存');
    else if(bp.available<state.config.build.count)
      omit('build','至少保留 '+bp.reserve+' 张蓝图，本轮最多可用 '+bp.available+' 张，请更新库存或减少次数');
    for(const [k,on] of Object.entries(p.daily)){
      if(!on)continue;
      const check=H.stateOf(s,k,now);
      if(check==='done')skip.push(H.dailyNames[k]+' · 已完成');
      else checks.push({key:k,title:H.dailyNames[k],state:check});
    }
    for(const q of extra)checks.push({key:q.key,title:q.title,state:'pending',progress:q.progress,max:q.max});
    return {state,skip,checks};
  }
  function legacy(s,now=Date.now()){
    const r=prepare(s,now);
    r.state.selected=r.state.selected.filter(k=>{
      if(k==='exercise'&&s.port.skipSubs){
        r.skip.push('演习需识别潜艇，请用联动版「一键日常」');return false;
      }
      if(k==='build'&&s.port.pursue){
        r.skip.push('补图鉴需核对目标配方，请用联动版「一键日常」');return false;
      }
      return true;
    });
    return r;
  }
  function collection(s,now=Date.now()){
    return ['sign','mail'].filter(k=>s.port.daily[k]&&H.stateOf(s,k,now)!=='done');
  }
  const timed=plan=>plan.items.some(x=>x.kind==='map'||x.kind==='decisive');
  function request(s,now=Date.now(),native=false){
    const round=legacy(s,now),collect=native?collection(s,now):[];
    const plan=collect.length&&!round.state.selected.length?{items:[],exitGame:false}:L.plan(round.state);
    if(collect.length){plan.collect=collect;plan.exitGame=false}
    if(native&&timed(plan)&&s.port.sessionMinutes!==45)plan.sessionMinutes=s.port.sessionMinutes;
    if(native&&plan.items.some(x=>x.kind==='build'))plan.buildReserve=s.port.buildReserve;
    if(plan.items.some(x=>x.kind==='decisive'))plan.fastBudget=budget(s,now);
    return plan;
  }
  // Invalidate disposable observations before starting. A stopped execution may already have spent them.
  function consume(s,plan,now=Date.now()){
    if(plan.fastBudget)delete s.port.observed['item|快修'];
    for(const item of plan.items){
      if(item.kind==='build'){
        s.port.buildHeld=Math.min(9999999,blueprints(s).held+item.count);
        s.port.buildRequestedAt=now;
        s.port.repeatBuild=false;
        delete s.port.observed['item|建造图纸'];
      }
      if(item.kind==='battle'||item.kind==='exercise')delete s.port.observed['limit|'+item.kind];
    }
  }
  function suggest(s,now=Date.now()){
    const selected=['expedition'],reasons=[];
    const p=s.port;
    if(remaining(s,'exercise',now))selected.push('exercise');
    const list=H.coreRank(p),ready=R.summary(s,now).find(a=>a.id==='cores').state==='ready';
    let core='';
    if(remaining(s,'battle',now)){
      if(p.mode==='manual')core=s.config.battle.core;
      else if(ready&&list.length)core=list[0].core;
      else reasons.push(ready?'勾选的核心均已达标或被排除':'请先更新五种核心，可再添加战役');
      if(core)selected.push('battle');
    }
    if(s.selected.includes('build'))selected.push('build');
    selected.push('repair','claim');
    const round=prepare({...s,selected},now);
    return {selected:round.state.selected,core,reasons:[...round.skip,...reasons]};
  }
  return {remaining,budget,blueprints,specials,prepare,legacy,request,collection,consume,suggest,timed,draw,shipInfo,recipeFor,drawRequest,rememberShips};
})(window.Lex,window.GUIDE,window.Harbor,window.PortReader);
