'use strict';
window.Lex = (function(C,G){
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const uniq=a=>Array.from(new Set(a));
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s·“”"'‘’－\-._]/g,'').replace(/^大鳳$/,'大凤');
  const matching=(text,q)=>norm(text).includes(norm(q));
  const bounded=(v,hi=999999)=>Math.min(hi,Math.max(0,Math.floor(Number(v)||0)));
  const hr=3600000;
  const ymd=t=>new Date(t).toISOString().slice(0,10);
  const monday=t=>ymd(t-((new Date(t).getUTCDay()+6)%7)*24*hr);
  const clock=(now=Date.now())=>{
    const t=+new Date(now)+8*hr, d=new Date(t),hour=d.getUTCHours(), slot=hour<12?0:hour<18?1:2;
    return {t,hour,slot,date:ymd(t),day:ymd(t-3*hr),week:monday(t-3*hr),monday:monday(t),
      weekday:'日一二三四五六'[d.getUTCDay()],month:d.getUTCMonth()+1,dom:d.getUTCDate(),
      until:Math.ceil((([12,18,24][slot])*hr-t%(24*hr))/60000)};
  };
  function isActive(ev,now=Date.now()){
    return +new Date(now)>=Date.parse(ev.start)&&+new Date(now)<Date.parse(ev.end);
  }
  const events=now=>G.calendar.some(ev=>ev.type==='christmas'&&isActive(ev,now))?G.christmas:[];
  const farming=now=>G.calendar.some(ev=>ev.type==='loot'&&isActive(ev,now));
  const qAll=[...G.daily,...G.weekly,...G.extra,...G.christmas];
  const qIndex=Object.fromEntries(qAll.map(q=>[q.id,q]));
  function period(id,now){
    const c=clock(now);
    if(id.startsWith('x_'))return '2026-christmas';
    if(id.startsWith('w_'))return c.week;
    if(id.startsWith('slot')||id==='battle'||id==='sign')return c.date;
    if(id==='disk')return c.monday;
    return c.day;
  }
  const progressKey=(id,now)=>period(id,now)+'|'+id;
  function task(s,id,now){
    const item=qIndex[id];
    if(!item)throw new Error('未知的任务');
    const enemy=item.random&&s.random[progressKey(id,now)];
    if(!enemy)return item;
    return {...item,title:item.title+' · '+enemy,max:G.targets[enemy],metric:'kill'+enemy,enemy};
  }
  function chooseEnemy(s,id,target,now){
    if(!qIndex[id]?.random || (target&&!own(G.targets,target)))throw Error('请选择有效舰种');
    s.random[progressKey(id,now)]=target;
    set(s,id,0,now);
  }
  function get(s,id,now){return bounded(s.counts[progressKey(id,now)],task(s,id,now).max)}
  function set(s,id,value,now){s.counts[progressKey(id,now)]=bounded(value,task(s,id,now).max)}
  const done=(s,id,now)=>get(s,id,now)>=task(s,id,now).max;
  function ready(s,t,now=Date.now()){
    if(!t.prev)return true;
    const observed=s.port.observed['task|'+t.id];
    // A confirmed card from today's scan can survive its predecessor.
    // This does not award a win or set the missing predecessor's count.
    if(t.id.startsWith('d_')&&observed&&observed<=+new Date(now)&&
       own(s.counts,progressKey(t.id,now))&&period(t.id,observed)===period(t.id,now))return true;
    if(!t.id.startsWith('w_')||!t.prev.startsWith('d_'))return done(s,t.prev,now);
    // A manually entered weekly count also confirms the quest was available.
    if(get(s,t.id,now)>0)return true;
    const {week,day}=clock(now);
    for(let at=Date.parse(week);at<=Date.parse(day);at+=24*hr){
      if(s.counts[ymd(at)+'|'+t.prev]>=qIndex[t.prev].max)return true;
    }
    return false;
  }
  const summary=(s,rows,now)=>({all:rows.length,done:rows.filter(t=>done(s,t.id,now)).length});
  function questState(s,id,now=Date.now()){
    const q=task(s,id,now),n=get(s,id,now),known=own(s.counts,progressKey(id,now));
    const key=n>=q.max?'done':n?'active':!ready(s,q,now)?'blocked':!known?'unknown':'pending';
    const label={done:'已完成',active:'进行中',blocked:'前置未完成',unknown:'未识别',pending:'未完成'}[key];
    const unit=/^(kill|sink)/.test(q.metric)?'艘':'次';
    const detail=q.random&&!q.enemy?'请先选择任务指定的舰种':q.max<=1?'':n>=q.max?'已完成 '+n+' '+unit:
      known&&key!=='blocked'?'已做 '+n+' '+unit+'，还差 '+(q.max-n)+' '+unit:'目标 '+q.max+' '+unit;
    return {key,label,detail,known};
  }
  function record(s,metric,number=1,now=Date.now()){
    const keys=[metric];
    if(metric.startsWith('kill'))keys.push('sink');
    if(metric==='exerciseWin'||metric==='exercise')keys.push('exercise','round'+clock(now).slot);
    if(metric==='great')keys.push('expedition');
    if(metric==='boss'||metric.startsWith('flag'))keys.push('boss','win');
    const rows=[...G.daily,...G.weekly,...G.extra,...events(now)].map(t=>task(s,t.id,now))
      .filter(t=>keys.includes(t.metric)&&ready(s,t,now)&&!done(s,t.id,now));
    for (const t of rows) set(s,t.id,get(s,t.id,now)+bounded(number),now);
    return rows;
  }

  const shopMap=new Map(C.shop.map(row=>[row[0]+'|'+row[2],row]));
  const gearIndex=new Map(Object.keys(C.gear).map(n=>[norm(n),n]));
  const gearFor=name=>C.gear[name]||C.gear[gearIndex.get(norm(name))];
  const stats=name=>Object.entries(gearFor(name)?.[1]||{}).map(([k,v])=>k+' '+(typeof v==='number'&&v>0?'+':'')+v).join('  ·  ');
  const mapBy=code=>C.maps.find(m=>m.code===code);
  const findShips=query=>!norm(query)?[]:C.maps.flatMap(m=>m.drops.flatMap(([tier,names])=>{
    const matches=names.split(/[，、]/).filter(n=>matching(n,query));
    return matches.length?[{code:m.code,name:m.name,tier,matches}]:[];
  }));
  const enemy=type=>C.maps.flatMap(m=>Object.entries(m.enemies).filter(([,v])=>v[type])
    .map(([node,v])=>({code:m.code,name:m.name,node,min:v[type][0],max:v[type][1],xp:m.xp})))
    .sort((a,b)=>(Number(b.node==='A')-Number(a.node==='A'))||b.min-a.min||b.max-a.max);
  function huntGoals(s,now=Date.now()){
    const goals=new Map();
    function include(q,enemy){
      const goal=goals.get(enemy)||{enemy,remaining:0,ids:[]};
      // One ship can advance all open cards of this class, even when their counters differ.
      goal.remaining=Math.max(goal.remaining,q.max-get(s,q.id,now));
      goal.ids.push(q.id);
      goals.set(enemy,goal);
    }
    for(const row of G.daily.filter(q=>q.random)){
      const q=task(s,row.id,now);
      if(!q.enemy||!ready(s,q,now)||done(s,row.id,now))continue;
      include(q,q.enemy);
    }
    for(const q of events(now)){
      if(!q.metric.startsWith('kill')||!own(s.counts,progressKey(q.id,now))||done(s,q.id,now))continue;
      include(q,q.metric.slice(4));
    }
    return [...goals.values()];
  }
  function huntPlan(s,type,now=Date.now()){
    if(!own(G.targets,type))return [];
    const need=new Map(huntGoals(s,now).map(g=>[g.enemy,g.remaining]));
    const remaining=need.get(type)||null;
    return G.huntRoutes.flatMap(([code,node,route])=>{
      if(!s.cleared.includes(code))return [];
      const encounters=mapBy(code)?.enemies[node];
      const [min,max]=encounters?.[type]||[];
      if(!(min>0&&max>=min))return [];
      const also=[...need.keys()].filter(k=>k!==type&&encounters[k]?.[0]>0);
      const possible=[...need.keys()].filter(k=>k!==type&&encounters[k]?.[0]===0&&encounters[k][1]>0);
      const visits=remaining?[Math.ceil(remaining/max),Math.ceil(remaining/min)]:null;
      return [{code,node,route,min,max,remaining,visits,also,possible}];
    }).sort((a,b)=>b.min-a.min||b.also.length-a.also.length||b.max-a.max);
  }
  const chestGear=q=>G.chestGear.filter(v=>[v.item,v.ship,v.stages].some(n=>matching(n,q)));
  const money=['战利品','功勋','战备券'];
  function quote(s,id,now=Date.now()){
    const value=s.port?.quotes?.[id];
    if(value&&now>=value.at&&now-value.at<=7*86400000)return value;
  }
  function listing(s,id,now=Date.now()){
    const current=shopMap.get(id),price=quote(s,id,now);
    if(!price)return current;
    const [coin,name]=id.split('|');
    return [coin,current?.[1]||(gearFor(name)?'装备':'新商品'),name,price.price,current?.[4]||0];
  }
  function exchangeRoom(s,id,now=Date.now()){
    const item=listing(s,id,now);
    if(!item)return 0;
    const room=Math.max(0,(item[4]||99)-bounded(s.owned[id]));
    return Math.min(room,quote(s,id,now)?.left??room);
  }
  function budget(s,currency,now=Date.now()){
    const rows=[],adjusted=[];
    let cost=0;
    for (const [id,num] of Object.entries(s.wish)){
      const r=listing(s,id,now);
      if(!id.startsWith(currency+'|')||!num)continue;
      const qty=bounded(num,exchangeRoom(s,id,now));
      if(qty<num)adjusted.push({id,name:id.slice(currency.length+1),wanted:num,qty,expired:!r});
      if(qty){rows.push({id,name:r[2],qty,price:r[3]});cost+=qty*r[3]}
    }
    return {rows,adjusted,cost,short:Math.max(0,cost-bounded(s.bank[currency]))};
  }
  function recommend(s,role,now=Date.now()){
    return (G.priorities[role]||[]).map(([name,reason])=>{
      const id='战利品|'+name,item=listing(s,id,now);
      if(!item||!exchangeRoom(s,id,now))return null;
      return [...item,reason];
    }).filter(Boolean);
  }
  const resources=['燃料','弹药','钢材','铝材'];
  function expeditions(minutes,res){
    const index=resources.indexOf(res);
    return C.expeditions.filter(r=>r[2]<=minutes && r[5+index]>0).map(row=>{
      const [id,name,minutes,team,level,...values]=row;
      return {id,name,minutes,team,level,values,yield:values[index],rate:Math.round(values[index]*600/minutes)/10};
    }).sort((a,b)=>b.rate-a.rate || b.yield-a.yield);
  }
  function compare(sessions){
    const totals={};
    for (const session of sessions){
      if(!mapBy(session.code)||!bounded(session.minutes))continue;
      const row=totals[session.code]||(totals[session.code]={code:session.code,n:0,drops:0,minutes:0,
        fuel:0,ammo:0,wait:0,repairFuel:0,steel:0,alum:0});
      row.n++;
      for(const k of ['minutes','drops','fuel','ammo','wait','repairFuel','steel','alum'])row[k]+=bounded(session[k]);
    }
    return Object.values(totals).map(r=>({...r,active:r.minutes,minutes:r.minutes+r.wait,
      perHour:Math.round(r.drops*600/(r.minutes+r.wait))/10,
      perDrop:r.drops?Math.round((r.fuel+r.ammo+r.repairFuel)*10/r.drops)/10:null})).sort((a,b)=>b.perHour-a.perHour);
  }
  const team={fleet:1,formation:'单纵阵'};
  const defaults={
    expedition:{},exercise:{...team},battle:{core:'驱逐',count:1,hard:false,formation:'单纵阵'},
    build:{count:1},map:{...team,code:'3-4',count:1,nodes:1,detour:false},
    decisive:{stage:'E4',count:1,kearsarge:true},repair:{},claim:{}
  };
  const maxCount={battle:8,build:4,map:20,decisive:3};
  const list=Object.keys(defaults);
  function create(){
    return {counts:{},random:{},selected:['expedition','exercise','claim'],exitGame:false,config:JSON.parse(JSON.stringify(defaults)),
      bank:{战利品:0,功勋:0,战备券:0},owned:{},wish:{},favorites:[],trained:[],training:[],
      sessions:[],fleets:Array.from({length:4},()=>Array.from({length:6},()=>({ship:'',gear:''}))),
      fleetIndex:0,mapNotes:{},pinned:[],goal:'制空',runs:[],missionNotes:[],cleared:[],port:window.Harbor.create()};
  }
  function ensure(condition){if(!condition)throw Error('数据无效，请核对格式、次数或关卡')}
  const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
  function validateConfig(kind,cfg){
    ensure(own(defaults,kind)&&cfg&&typeof cfg==='object'&&!Array.isArray(cfg));
    const d=defaults[kind];
    ensure(Object.keys(cfg).length===Object.keys(d).length);
    for(const k of Object.keys(d)){
      let x=cfg[k];ensure(typeof d[k]===typeof x);
      if(k==='formation')ensure(G.formations.includes(x));
      if(k==='count')ensure(integer(x,1,maxCount[kind]));
      if(k==='nodes')ensure(integer(x,1,6));
      if(k==='fleet')ensure(integer(x,1,4));
      if(k==='stage')ensure(['E4','E5','E6'].includes(x));
      if(k==='core')ensure(own(G.cores,x));
      if(k==='code')ensure(!!mapBy(x)&&!x.startsWith('10-'));
    }
  }
  function plan(s){
    ensure(Array.isArray(s.selected)&&s.selected.length&&s.selected.every(k=>list.includes(k))&&uniq(s.selected).length===s.selected.length);
    const items=list.filter(k=>s.selected.includes(k)).map(kind=>{
      validateConfig(kind,s.config[kind]);
      if(kind==='build'){
        ensure(typeof s.port.recipe==='string'&&own(G.recipes,s.port.recipe));
        return {kind,...s.config[kind],recipe:s.port.recipe};
      }
      return {kind,...s.config[kind]};
    });
    return {items,exitGame:s.exitGame===true};
  }

  function backup(s){
    return JSON.stringify({version:1,data:{...s,port:{...s.port,lootEnd:0},exitGame:false}});
  }
  const isString=(s,n=120)=>typeof s==='string'&&s.length<=n;
  function restore(raw){
    ensure(isString(raw,1500000));
    const o=JSON.parse(raw,(k,v)=>{ensure(!['__proto__','prototype','constructor'].includes(k));return v});
    ensure(o?.version===1 && o.data && typeof o.data==='object'&&!Array.isArray(o.data));
    const s=create(),v=o.data;
    ensure(Object.keys(s).every(k=>k==='port'||own(v,k)));
    s.port=window.Harbor.read(v.port);
    s.port.lootEnd=0;
    for (const k of list)validateConfig(k,v.config[k]);
    s.config=Object.fromEntries(list.map(k=>[k,v.config[k]]));
    ensure(Array.isArray(v.selected)&&v.selected.every(k=>list.includes(k)));
    s.selected=uniq(v.selected);
    for(const k of ['counts','random','bank','owned','wish','mapNotes']){
      ensure(v[k]&&typeof v[k]==='object'&&!Array.isArray(v[k]));
      for (const [id,val] of Object.entries(v[k])){
        if(k==='counts'||k==='random'){
          ensure(/^(?:\d{4}-\d{2}-\d{2}|2026-christmas)\|[\w]+$/.test(id)&&own(qIndex,id.split('|')[1]));
          ensure(k==='counts'?integer(val,0,9999):val===''||own(G.targets,val));
        }else if(k==='mapNotes'){ensure(mapBy(id)&&isString(val,500))}
        else {ensure((k==='bank'?money.includes(id):shopMap.has(id)||own(s.port.quotes,id))&&integer(val,0,999999))}
        s[k][id]=val;
      }
    }
    for(const k of ['favorites','trained','training','pinned','cleared']){
      ensure(Array.isArray(v[k])&&v[k].length<=1000&&v[k].every(x=>isString(x,90)));
      s[k]=uniq(v[k]);
    }
    ensure(integer(v.fleetIndex,0,3)&&Array.isArray(v.fleets)&&v.fleets.length===4&&own(G.priorities,v.goal));
    s.fleetIndex=v.fleetIndex;s.goal=v.goal;
    s.fleets=v.fleets.map(f=>{
      ensure(Array.isArray(f)&&f.length===6);
      return f.map(({ship,gear})=>{ensure(isString(ship,50)&&isString(gear,220));return {ship,gear}});
    });
    ensure(Array.isArray(v.sessions)&&v.sessions.length<=500);
    s.sessions=v.sessions.map(({code,drops,minutes,fuel,ammo,date,wait=0,repairFuel=0,steel=0,alum=0})=>{
      ensure(mapBy(code)&&integer(drops,0,500)&&integer(minutes,1,1440)&&integer(fuel,0,999999)&&integer(ammo,0,999999)&&isString(date,20));
      ensure(integer(wait,0,1440)&&[repairFuel,steel,alum].every(v=>integer(v,0,999999)));
      return {code,drops,minutes,fuel,ammo,date,wait,repairFuel,steel,alum};
    });
    ensure(Array.isArray(v.missionNotes)&&v.missionNotes.length<=80);
    s.missionNotes=v.missionNotes.map(({title,end,progress,max})=>{
      ensure(isString(title,80)&&isString(end,10)&&integer(max,1,9999)&&integer(progress,0,max));
      return {title,end,progress,max};
    });
    ensure(Array.isArray(v.runs)&&v.runs.length<=50&&v.runs.every(x=>isString(x,300)));
    s.runs=v.runs;
    return s;
  }
  function prune(s,now){
    const threshold=ymd(clock(now).t-42*24*hr);
    for(const bank of [s.random,s.counts]){
      for(const key of Object.keys(bank))if(key.slice(0,10)<threshold&&!key.includes('christmas'))delete bank[key];
    }
  }
  return {own,uniq,norm,matching,bounded,clock,isActive,events,farming,task,progressKey,get,set,chooseEnemy,done,ready,summary,record,questState,
    shopMap,gearFor,stats,mapBy,findShips,enemy,huntPlan,huntGoals,chestGear,money,quote,listing,exchangeRoom,budget,recommend,resources,expeditions,compare,
    maxCount,list,create,validateConfig,plan,backup,restore,prune};
})(window.CATALOG,window.GUIDE);
