'use strict';
// Decisions use only reviewed local records. No ability to send a gesture or start a task.
window.Harbor=(function(C,G){
  const cores=Object.keys(G.cores);
  const materials=['燃料','弹药','钢材','铝材'];
  const activities=['远征中','修理中','入浴中','出征中'];
  const resources=['自动','综合',...materials,'快修','快建','建造图纸','开发图纸'];
  const classes=['未指定','驱逐','轻巡','重巡','战巡','战列','航母','轻母','装母','潜艇','航战','重炮','补给','导驱','导巡','防驱','导战','炮潜','航巡','防巡','雷巡','大巡','导潜','防战','其他'];
  const mapCodes=C.maps.map(x=>x.code);
  const areas={stocks:'资源与道具',cores:'改造核心',maps:'海域进度',expedition:'远征',ships:'舰船',gear:'装备仓库',repair:'入浴修理',daily:'日常与周常',events:'限时任务',shop:'兑换商店',decisive:'舰队决战'};
  const daily={sign:false,mail:false,friend:false,develop:false,enhance:false,cook:false,shop:false};
  const dailyNames={sign:'签到',mail:'领取邮件',friend:'好友演习',develop:'开发装备',enhance:'定向强化',cook:'食堂料理',shop:'资源与商店'};
  const metric={sign:'sign',friend:'friend',develop:'d_develop',enhance:'d_enhance',cook:'d_cook',shop:'shop'};
  const create=()=>({
    cores:Array(5).fill(null),targets:Array(5).fill(0),enabled:Array(5).fill(true),mode:'lowest',coreDate:'',
    chapter:1,teams:1,leaders:Array(4).fill(null),comps:Array(4).fill(''),stocks:Array(4).fill(null),
    resource:'自动',expTrain:false,expTurn:0,interval:60,horizon:240,assigned:[],notes:{},repairs:[],fast:null,reserve:0,cap:0,depart:0,natural:30,
    ships:[],gear:{},gearLocks:{},inventory:{},pendingGear:[],mounted:{},sharedMounts:[],currentMap:'',boss:{},suppressed:[],daily:{...daily},checks:{},train:'',shipGoal:'首通',
    kitPlans:[],wishes:[],album:[],pursue:false,skipSubs:true,refreshSubs:true,sortieCap:0,
    fleetSource:['manual','manual','manual','manual'],sessionMinutes:45,recipe:'low',buildRequestedAt:0,buildReserve:1,buildHeld:0,returns:[],mapLocks:{},
    seen:{},verified:{},expected:{},observed:{},quotes:{},items:{},special:[],stage:'',disks:null,limits:{},repeatBuild:false,commander:null,lootEnd:0
  });
  const int=(v,lo=0,hi=9999999)=>Number.isInteger(v)&&v>=lo&&v<=hi;
  const str=(x,n=64)=>typeof x==='string'&&x.length<=n;
  const bool=x=>typeof x==='boolean';
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const own=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
  const arr=(a,n,test)=>Array.isArray(a)&&a.length===n&&a.every(test);
  const time=x=>int(x,0,8e12);
  const known=v=>v===null||int(v);
  const route=id=>C.expeditions.find(r=>r[0]===id);
  function durability(raw){
    if(typeof raw!=='string')return '';
    const pair=/^(0|[1-9]\d{0,2})[/／]([1-9]\d{0,2})$/.exec(raw);
    return pair&&+pair[1]<=+pair[2]?pair[1]+'/'+pair[2]:'';
  }
  function read(input){
    if(input===undefined)return create();
    const p=create(),ok=v=>{if(!v)throw Error('港区数据格式无效，请检查备份')};
    ok(obj(input));
    for(const k of Object.keys(p))if(own(input,k))p[k]=input[k];
    ok(arr(p.cores,5,known)&&arr(p.targets,5,x=>int(x))&&arr(p.enabled,5,bool)&&['lowest','target','manual'].includes(p.mode));
    ok(str(p.coreDate,30)&&int(p.chapter,1,10)&&int(p.teams,1,4)&&arr(p.leaders,4,x=>x===null||int(x,1,130)));
    ok(arr(p.comps,4,x=>str(x,55))&&arr(p.stocks,4,known)&&resources.includes(p.resource));
    ok(bool(p.expTrain)&&int(p.expTurn,0,100000));
    ok(int(p.interval,0,2880)&&int(p.horizon,15,2880)&&known(p.fast)&&int(p.reserve)&&int(p.cap,0,12)&&time(p.depart));
    ok(Array.isArray(p.assigned)&&p.assigned.length<=4&&p.assigned.every(x=>obj(x)&&int(x.team,5,8)&&route(x.id)));
    ok(Array.isArray(p.returns)&&p.returns.length<=150&&p.returns.every(x=>obj(x)&&int(x.team,5,8)&&route(x.id)&&
      time(x.at)&&x.at>0&&bool(x.great)&&arr(x.stocks,4,n=>int(n,0,99999))&&
      (x.item===''?x.qty===0:resources.slice(6).includes(x.item)&&int(x.qty,1,20))));
    ok(obj(p.notes)&&Object.entries(p.notes).every(([id,n])=>route(id)&&str(n,250)));
    ok(int(p.natural,0,2880));
    ok(Array.isArray(p.repairs)&&p.repairs.length<=12&&p.repairs.every(x=>obj(x)&&str(x.name,40)&&time(x.at)&&int(x.minutes,1,43200)&&bool(x.needed)&&(x.substitute===undefined||bool(x.substitute))&&['todo','done','skip','actual'].includes(x.scrub)));
    ok(Array.isArray(p.ships)&&p.ships.length<=1200&&p.ships.every(x=>obj(x)&&str(x.name,50)&&x.name&&classes.includes(x.type)&&int(x.level,1,130)&&bool(x.busy)));
    ok(p.ships.every(x=>(x.lock===undefined||['main','copy','unknown'].includes(x.lock))&&
      (x.activity===undefined||x.busy&&activities.includes(x.activity))&&
      (x.refit===undefined||['unknown','yes','no','none'].includes(x.refit))&&
      (x.skill===undefined||x.skill===null||int(x.skill,0,3))&&(x.skillMax===undefined||int(x.skillMax,0,3))&&
      (x.full===undefined||bool(x.full))&&(x.verifiedGear===undefined||bool(x.verifiedGear))&&(x.keepKit===undefined||bool(x.keepKit))&&
      (x.slots===undefined||int(x.slots,1,5))&&(x.trainCopy===undefined||bool(x.trainCopy))&&
      (x.equipped===undefined||(Array.isArray(x.equipped)&&x.equipped.length<=5&&x.equipped.every(g=>g===''||own(C.gear,g))))));
    for(const {sighting:x} of p.ships)if(x!==undefined){
      ok(obj(x)&&str(x.name,50)&&classes.includes(x.type)&&int(x.level,1,130)&&
        (x.hp===undefined||!!x.hp&&durability(x.hp)===x.hp)&&
        (x.matched===undefined||bool(x.matched))&&['main','copy','unknown'].includes(x.lock)&&int(x.team,0,3)&&int(x.pos,0,5)&&time(x.at)&&
        arr(x.gear,4,n=>n===null||typeof n==='string'&&own(C.gear,n))&&
        Array.isArray(x.before)&&x.before.length<=5&&x.before.every(n=>n===''||typeof n==='string'&&own(C.gear,n)));
    }
    for(const name of ['seen','verified'])ok(obj(p[name])&&Object.entries(p[name]).every(([k,n])=>own(areas,k)&&time(n)));
    ok(obj(p.observed)&&Object.keys(p.observed).length<6000&&Object.entries(p.observed).every(([k,t])=>str(k,150)&&time(t)));
    ok(obj(p.expected)&&Object.entries(p.expected).every(([k,v])=>['ships','gear'].includes(k)&&int(v,0,99999)));
    ok(obj(p.quotes)&&Object.keys(p.quotes).length<=1200&&Object.entries(p.quotes).every(([k,v])=>/^(战利品|功勋|战备券)\|[^|]{1,80}$/.test(k)&&obj(v)&&int(v.price,1,999999)&&time(v.at)&&(v.left===undefined||int(v.left,0,999))));
    ok(obj(p.items)&&Object.entries(p.items).every(([k,n])=>['快建','建造图纸','开发图纸'].includes(k)&&int(n)));
    ok(Array.isArray(p.special)&&p.special.length<=100&&p.special.every(x=>str(x,100)));
    ok((p.stage===''||/^E[1-6]$/.test(p.stage))&&known(p.disks)&&obj(p.limits)&&Object.entries(p.limits).every(([k,n])=>['battle','exercise'].includes(k)&&int(n,0,99)));
    ok(obj(p.gear)&&Object.entries(p.gear).every(([k,n])=>own(C.gear,k)&&int(n,0,9999)));
    ok(obj(p.gearLocks)&&Object.entries(p.gearLocks).every(([k,v])=>own(C.gear,k)&&['locked','open','unknown'].includes(v)));
    ok(obj(p.inventory)&&Object.entries(p.inventory).every(([k,n])=>own(C.gear,k)&&int(n,0,9999)));
    ok(obj(p.mounted)&&Object.entries(p.mounted).every(([k,n])=>own(C.gear,k)&&int(n,0,9999)));
    // A shared observation is a subset of the mounted total, never another stock entry.
    ok(Array.isArray(p.sharedMounts)&&p.sharedMounts.length<=6000);
    const groups=new Set(),counts=new Map();
    for(const v of p.sharedMounts){
      ok(obj(v)&&str(v.ship,50)&&own(C.shipNames,v.ship)&&str(v.name,90)&&own(C.gear,v.name)&&int(v.qty,1,6000));
      const pair=JSON.stringify([v.ship,v.name]),total=(counts.get(v.name)||0)+v.qty;
      ok(!groups.has(pair)&&total<=p.mounted[v.name]);
      groups.add(pair);counts.set(v.name,total);
    }
    ok(Array.isArray(p.pendingGear)&&p.pendingGear.length<=800&&p.pendingGear.every(x=>obj(x)&&str(x.name,80)&&int(x.qty,1,9999)&&['locked','open','unknown'].includes(x.lock)));
    ok(arr(p.fleetSource,4,x=>['manual','observed','suggested','training','preset'].includes(x)));
    ok([45,120,240,480].includes(p.sessionMinutes)&&typeof p.recipe==='string'&&own(G.recipes,p.recipe));
    ok(Array.isArray(p.kitPlans)&&p.kitPlans.length<=1200&&new Set(p.kitPlans.map(x=>x?.name)).size===p.kitPlans.length);
    for(const row of p.kitPlans){
      ok(obj(row)&&own(C.shipNames,row.name)&&str(row.role,12)&&time(row.at)&&
        [row.before,row.gear].every(a=>Array.isArray(a)&&a.length>0&&a.length<=5&&a.every(n=>n===''||own(C.gear,n)))&&
        row.before.length===row.gear.length);
    }
    const uniqueNames=(list,source)=>Array.isArray(list)&&list.length<=Object.keys(source).length&&
      new Set(list).size===list.length&&list.every(name=>typeof name==='string'&&own(source,name));
    ok(uniqueNames(p.wishes,C.buildable||{})&&uniqueNames(p.album,C.shipNames)&&bool(p.pursue)&&bool(p.skipSubs)&&bool(p.refreshSubs)&&int(p.sortieCap,0,500));
    ok(time(p.buildRequestedAt)&&int(p.buildReserve,1)&&int(p.buildHeld));
    // Old backups recorded a start but not its quantity. Wait for a newer count.
    if(!own(input,'buildHeld')&&p.buildRequestedAt&&!(p.observed['item|建造图纸']>p.buildRequestedAt)){
      p.items={...p.items};delete p.items['建造图纸'];
    }
    ok((p.currentMap===''||mapCodes.includes(p.currentMap))&&obj(p.boss)&&Object.entries(p.boss).every(([k,n])=>mapCodes.includes(k)&&int(n,0,100)));
    ok(Array.isArray(p.suppressed)&&p.suppressed.length<=44&&p.suppressed.every(v=>mapCodes.includes(v)));
    ok(obj(p.mapLocks)&&Object.entries(p.mapLocks).every(([k,n])=>mapCodes.includes(n)&&mapCodes.indexOf(k)>mapCodes.indexOf(n)));
    ok(obj(p.daily)&&Object.keys(daily).every(k=>bool(p.daily[k]))&&Object.keys(p.daily).every(k=>own(daily,k)));
    ok(obj(p.checks)&&Object.entries(p.checks).every(([k,v])=>own(daily,k)&&obj(v)&&str(v.day,10)&&['done','pending','unknown'].includes(v.state)));
    ok(str(p.train,50)&&['首通','压制'].includes(p.shipGoal)&&bool(p.repeatBuild));
    ok(p.commander===null||int(p.commander,1,300));
    ok(time(p.lootEnd));
    return p;
  }
  function stateOf(s,key,now=Date.now()){
    const L=window.Lex,c=s.port.checks[key];
    if(metric[key]&&L.done(s,metric[key],now))return 'done';
    return c?.day===L.clock(now)[key==='sign'?'date':'day']?c.state:'unknown';
  }
  function mark(s,key,state,now=Date.now()){
    if(!own(daily,key)||!['done','pending','unknown'].includes(state))throw Error('未识别的日常状态');
    const L=window.Lex,id=metric[key];
    if(id&&state==='done')L.set(s,id,L.task(s,id,now).max,now);
    if(id&&state!=='done'&&L.done(s,id,now))L.set(s,id,0,now);
    s.port.checks[key]={day:L.clock(now)[key==='sign'?'date':'day'],state};
  }
  function coreRank(p){
    return cores.map((core,i)=>({i,core,n:p.cores[i],gap:p.targets[i]-p.cores[i]}))
      .filter(r=>p.enabled[r.i]&&r.n!==null&&(p.mode!=='target'||r.gap>0))
      .sort((a,b)=>(p.mode==='target'?b.gap-a.gap:0)||a.n-b.n||a.i-b.i);
  }
  function parseComp(value){
    const counts={},raw=String(value).replace(/[\s+、,，]+/g,'');
    if(!raw)return null;
    const rest=raw.replace(/(\d+)(驱逐|轻巡|重巡|战巡|战列|航母|轻母|装母|潜艇|航战|重炮|补给|导驱|导巡|防驱|导战|其他)/g,(_,n,k)=>{
      counts[k]=(counts[k]||0)+Number(n);return '';
    });
    if(rest||Object.values(counts).some(n=>n<1)||Object.values(counts).reduce((a,b)=>a+b,0)>6)throw Error('舰种按「1轻巡2驱逐」填写，每队至多 6 艘');
    return counts;
  }
  function canRun(p,r,index){
    if(index<0||index>=p.teams||r.chapter>p.chapter||r.minutes>p.horizon)return false;
    if(p.leaders[index]!==null&&p.leaders[index]<r.level)return false;
    const comp=parseComp(p.comps[index]);
    return !comp||Object.entries(parseComp(r.team)||{}).every(([k,n])=>(comp[k]||0)>=n);
  }
  function weights(p){
    if(p.resource==='自动'&&p.stocks.every(v=>v!==null)){
      const top=Math.max(...p.stocks);
      if(top>Math.min(...p.stocks))return p.stocks.map(v=>(top-v)/top);
    }
    return materials.map(m=>Number(['自动','综合',m].includes(p.resource)));
  }
  function returnStats(p,id){
    const out={count:0,great:0,stocks:[0,0,0,0],items:{}};
    for(const entry of p.returns){
      if(id&&entry.id!==id)continue;
      out.count++;out.great+=Number(entry.great);
      entry.stocks.forEach((n,i)=>out.stocks[i]+=n);
      if(entry.item)out.items[entry.item]=(out.items[entry.item]||0)+entry.qty;
    }
    return out;
  }
  // Informational only. Older, incomplete or imported log lines cannot change
  // the expedition order, availability, or the manually recorded item ledger.
  function* datedRuns(runs,now){
    for(const line of new Set(runs)){
      const match=/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) · (.+)$/.exec(line);
      if(!match)continue;
      const at=Date.parse(match[1].replace(' ','T')+'+08:00');
      if(!Number.isFinite(at)||at>now||now-at>7*86400000||
         new Date(at+28800000).toISOString().slice(0,19).replace('T',' ')!==match[1])continue;
      yield {at,text:match[2]};
    }
  }
  function practiceSettlements(runs,now=Date.now()){
    const slots=[0,0,0],today=window.Lex.clock(now).date;
    for(const {at,text} of datedRuns(runs,now)){
      const c=window.Lex.clock(at),daily=/^日常 · [^｜]+｜(.+)$/.exec(text);
      if(c.date!==today||!daily)continue;
      for(const part of daily[1].split('，')){
        if(part==='已结算演习 1 场'||part==='已结算上次演习')slots[c.slot]++;
      }
    }
    return slots;
  }
  function practiceNote(runs,now=Date.now()){
    const current=window.Lex.clock(now);
    let latest=-1,note='';
    for(const {at,text} of datedRuns(runs,now)){
      if(at<=latest)continue;
      const c=window.Lex.clock(at),daily=/^日常 · [^｜]+｜(.+)$/.exec(text);
      if(c.date!==current.date||c.slot!==current.slot||!daily)continue;
      let seen=false,detail='',legacy='';
      for(const part of daily[1].split('，')){
        if(part==='已结算演习 1 场'||part==='已结算上次演习'){
          seen=true;legacy='';
          if(!detail.includes('换成水面队'))detail='';
        }
        if(part==='演习位置未核实')detail='上次检查发现潜艇，位置未核实，未刷新';
        const old=/^跳过(?:(?:舰种不清|前后不一致|全是空位) [1-5] 队、)*含潜艇 ([1-5]) 队(?:、|$)/.exec(part);
        if(old)legacy='上次检查跳过 '+old[1]+' 队含潜艇的对手';
        const reason=/^演习第([1-5])位·([1-6])潜·(换成水面队|换后仍含潜艇|换后舰种不清|次数未核实|刷新次数已用完|此位已换过|上次刷新待核对|首位不刷新|已设置直接跳过|位置未核实|时段待核对|记录待核对|刷新结果待核对)(?:·余([0-4])次)?$/.exec(part);
        if(reason)detail='第 '+reason[1]+' 位原有 '+reason[2]+' 艘潜艇，'+reason[3]+
          (reason[4]?'。当时剩余 '+reason[4]+' 次刷新':'');
      }
      if(seen||detail||legacy){latest=at;note=detail||legacy}
    }
    return note;
  }
  function recentExperience(runs,now=Date.now()){
    const latest=new Map();
    for(const {at,text} of datedRuns(runs,now)){
      const match=/^(?:日常 · [^｜]*｜(?:[^，（）]+，)*)?已收并续派 ([1-4]) 队（([^（）]+)）(?:，.*)?$/.exec(text);
      if(!match)continue;
      const batch=match[2].split('、').map(v=>/^((?:10|[1-9])-[1-4])(?: 经验 \+([1-9]\d{0,4}))?$/.exec(v));
      if(batch.length!==+match[1]||batch.some(r=>!r||!C.expeditionXP[r[1]])||
         new Set(batch.map(r=>r[1])).size!==batch.length)continue;
      for(const [,id,xp] of batch){
        if(!xp||latest.has(id)&&latest.get(id).at>=at)continue;
        latest.set(id,{id,at,xp:+xp,base:C.expeditionXP[id]});
      }
    }
    return [...latest.values()].sort((a,b)=>b.at-a.at).slice(0,4);
  }
  function support(s,list,now=Date.now()){
    const p=s.port,norm=window.Lex.norm;
    const taken=new Set([...s.fleets.flat().map(x=>x.ship),...s.training].map(norm));
    const {main,active}=availability(p,now);
    const pool=[...main.values()].filter(v=>v&&active(v)&&!taken.has(norm(v.name))&&v.type!=='未指定'&&(!p.expTrain||v.level<120)).sort((a,b)=>a.level-b.level);
    if(p.expTrain&&pool.length)pool.push(...pool.splice(0,(p.expTurn*5)%pool.length));
    const result=new Map();
    // Reserve high-level flagships and the least replaceable hulls first.
    for(const r of [...list].sort((a,b)=>b.level-a.level)){
      const needs=parseComp(r.team)||{},types=Object.keys(needs);
      const free=pool.filter(v=>!taken.has(norm(v.name)));
      const hulls=[],missing=[];
      for(const k of types){
        const count=free.filter(v=>v.type===k).length;
        if(count<needs[k])missing.push((needs[k]-count)+' 艘'+k);
      }
      const leads=free.filter(v=>v.level>=r.level);
      const leader=leads.find(v=>types.includes(v.type))||
        (Object.values(needs).reduce((a,b)=>a+b,0)<6&&(leads.find(v=>v.type==='驱逐')||leads[0]));
      if(!leader)missing.push('旗舰 Lv.'+r.level+' 以上');
      if(!missing.length){
        hulls.push(leader);
        for(const k of types)hulls.push(...free.filter(v=>v!==leader&&v.type===k).slice(0,needs[k]-Number(leader.type===k)));
        for(const v of hulls)taken.add(norm(v.name));
      }
      result.set(r,{...r,ready:!missing.length,names:hulls.map(v=>v.name),members:hulls.map(v=>v.name+' Lv.'+v.level),
        why:missing.length?'缺少 '+missing.join('、'):'按最低舰种要求拟队，旗舰在前'});
    }
    // Only fill optional seats when every mandatory composition has been reserved.
    const extra=pool.filter(v=>!taken.has(norm(v.name)));
    return list.map(r=>{
      const team=result.get(r),xp=C.expeditionXP[r.id]||0;
      if(p.expTrain&&team.ready){
        for(const hull of extra.splice(0,Math.max(0,6-team.names.length))){
          team.names.push(hull.name);team.members.push(hull.name+' Lv.'+hull.level);
        }
        team.why='先满足远征条件，再用闲置主力补空位';
      }
      const interval=p.interval?Math.ceil(r.minutes/p.interval)*p.interval:r.minutes;
      return {...team,xp,crewXP:xp*team.names.length,rateXP:interval?Math.round(xp*600/interval)/10:0};
    });
  }
  function routes(p){
    const w=weights(p),want=resources.indexOf(p.resource)>=6;
    return C.expeditions.map(([id,name,minutes,team,level,...values])=>{
      const chapter=+id.split('-')[0], [item,bonus]=C.expeditionItems[id]||['',0];
      const effective=p.interval?Math.ceil(minutes/p.interval)*p.interval:minutes;
      const amount=want?(p.resource===item?bonus:0):values.reduce((v,n,i)=>v+n*w[i],0);
      const score=amount*60/effective;
      return {id,name,minutes,team,level,chapter,xp:C.expeditionXP[id],values,item,bonus,score,rate:Math.round(100*score)/100,wait:effective-minutes};
    }).filter(r=>r.chapter<=p.chapter&&r.minutes<=p.horizon&&r.score>0)
      .sort((a,b)=>b.score-a.score||a.wait-b.wait||b.minutes-a.minutes);
  }
  // One pass over unique routes, with a bit per occupied expedition fleet.
  function assign(p){
    let states=new Map([[0,{score:0,rows:[]}]]);
    for(const r of routes(p)){
      const next=new Map(states);
      for(const [mask,best] of states)for(let i=0;i<p.teams;i++){
        if((mask&(1<<i))||!canRun(p,r,i))continue;
        const m=mask|(1<<i),v=best.score+r.score;
        if(!next.has(m)||next.get(m).score<v)next.set(m,{score:v,rows:[...best.rows,{...r,teamNumber:i+5}]});
      }
      states=next;
    }
    return [...states.values()].sort((a,b)=>b.score-a.score)[0].rows.sort((a,b)=>a.teamNumber-b.teamNumber);
  }
  function baths(p,now=Date.now()){
    const rows=p.repairs.map((r,i)=>{
      const elapsed=Math.max(0,Math.floor((now-r.at)/60000));
      const normal=Math.max(0,r.minutes-elapsed);
      const shorter=Math.max(0,Math.ceil(r.minutes*9/10)-elapsed);
      const estimate=['todo','done'].includes(r.scrub)?shorter:normal;
      const remaining=r.scrub==='done'?shorter:normal;
        const soon=r.needed&&p.depart>0&&remaining>0&&
          r.at+Math.ceil(r.minutes*(r.scrub==='done'?9:10)/10)*60000>p.depart;
        const reason=!remaining?'预计已修完，请核对舰况':r.scrub==='todo'?'先搓澡，成功后再算时间':
          !r.needed?'下轮不用，自然恢复':r.substitute?'先用替补，不花快修':
          remaining<=p.natural?'短修自然恢复':!p.depart?'未设出发时间，先自然恢复':
          !soon?'出发前能修好':p.fast==null?'先识别快修库存':
          p.fast<=p.reserve?'已到保留量，等候或换人':!p.cap?'未开放快修额度':'';
        return {...r,i,remaining,estimate,soon,reason,recommend:false};
    });
    let budget=Math.max(0,Math.min(p.cap,(p.fast??0)-p.reserve));
      for(const row of rows.filter(r=>!r.reason).sort((a,b)=>b.remaining-a.remaining)){
        if(budget>0){row.recommend=true;budget--;row.reason='出发前修不完，建议快修'}
        else row.reason='本轮额度已分配，等候或换人';
    }
    return rows;
  }
  // A timer names a ship, not a unique copy. Protect every matching name until
  // the last timer ends. Never convert a timer into a persistent busy flag.
  function availability(p,now=Date.now()){
    const norm=window.Lex.norm,main=new Map(),resting=new Map(),copies=new Set(),seen=new Set();
    for(const ship of p.ships){
      const key=norm(ship.name);
      if(seen.has(key))copies.add(key);
      seen.add(key);
      if(ship.lock!=='main')continue;
      main.set(key,!key||main.has(key)?null:ship);
    }
    const timers=baths(p,now).filter(x=>x.remaining>0);
    for(const t of timers){
      const key=norm(t.name);
      resting.set(key,Math.max(resting.get(key)||0,t.remaining));
    }
    const active=ship=>!ship.busy&&!resting.has(norm(ship.name));
    const unique=ship=>main.get(norm(ship.name))?.name===ship.name;
    return {main,resting,timers,active,unique,copies};
  }
  function progress(s){
    const cleared=new Set(s.cleared.filter(id=>mapCodes.includes(id)));
    const next=C.maps.find(m=>m.code===s.port.currentMap&&!cleared.has(m.code))||C.maps.find(m=>!cleared.has(m.code));
    return {count:cleared.size,all:C.maps.length,next};
  }
  function lineup(p,code,now=Date.now()){
    const m=C.maps.find(v=>v.code===code);
    if(!m)throw Error('请选择已收录的海域');
    const warnings=[],ships=[],stock={...p.gear};
    const {active}=availability(p,now);
    const pool=p.ships.filter(s=>active(s)&&s.type!=='未指定').slice().sort((a,b)=>b.level-a.level);
    const take=(types,n)=>{
      for(let i=0;i<n&&ships.length<6;i++){
        const j=pool.findIndex(s=>types.includes(s.type)&&!ships.some(v=>v.name===s.name));
        if(j<0)return n-i;
        ships.push({...pool.splice(j,1)[0],gear:[]});
      }
      return 0;
    };
    if(p.shipGoal==='压制'&&m.suppress&&m.suppress!=='无'){
      let parsed=false;
      for(const q of m.suppress.matchAll(/(驱逐|轻巡|重巡|战列|战巡|轻母|航母|潜艇|装母)≥(\d+)/g)){
        parsed=true;
        const missing=take([q[1]],+q[2]);
        if(missing)warnings.push('压制缺少 '+missing+' 艘'+q[1]);
      }
      if(!parsed)warnings.push('请单独核对压制条件「'+m.suppress+'」');
    }
    const subs=Object.values(m.enemies).some(r=>r['潜艇']);
    if(subs&&!ships.some(x=>['驱逐','轻巡','轻母'].includes(x.type))&&take(['驱逐','轻巡','轻母'],1))warnings.push('部分节点有潜艇，缺少反潜舰');
    take(['航母','装母','轻母'],Math.max(0,2-ships.filter(s=>['航母','装母','轻母'].includes(s.type)).length));
    take(['战列','战巡'],2);
    take(['轻巡','驱逐','重巡'],1);
    take(['战列','战巡','航母','轻母','装母','重巡','轻巡','驱逐'],6-ships.length);
    let short=0;
    for(const s of ships){
      const cv=['航母','装母','轻母'].includes(s.type),asw=['轻巡','驱逐','轻母'].includes(s.type);
      const gun=['战巡','战列'].includes(s.type)?'大型主炮':s.type==='重巡'?'中型主炮（重）':s.type==='轻巡'?'中型主炮（轻）':'小型主炮';
      const roles=cv?[['常规战斗机','对空'],['常规轰炸机','轰炸'],['攻击机','鱼雷']]:
        asw&&subs?[['声纳','对潜'],['反潜装备','对潜'],[gun,'火力']]:[[gun,'火力'],[gun,'火力'],['通用雷达','命中']];
      for(const [type,stat] of roles){
        const best=Object.keys(stock).filter(k=>stock[k]>0&&C.gear[k]?.[0]===type)
          .sort((a,b)=>(+C.gear[b][1][stat]||0)-(+C.gear[a][1][stat]||0))[0];
        if(best){stock[best]--;s.gear.push(best)}else short++;
      }
    }
    if(ships.length<6)warnings.push('可用的常规舰不足六艘，缺 '+(6-ships.length)+' 艘');
    if(short)warnings.push('库存中缺少 '+short+' 个建议装备位，已留空');
    if(code.startsWith('10-'))warnings.push('第十章仅供手动出征');
    warnings.push('这是按舰种、等级与库存排的草案。请查看路线图，核对带路、舰速、索敌、装备适配与实际空槽。');
    return {ships,warnings};
  }
  return {cores,materials,resources,classes,activities,dailyNames,areas,create,read,durability,stateOf,mark,coreRank,parseComp,canRun,weights,routes,assign,support,returnStats,recentExperience,practiceSettlements,practiceNote,baths,availability,progress,lineup};
})(window.CATALOG,window.GUIDE);
