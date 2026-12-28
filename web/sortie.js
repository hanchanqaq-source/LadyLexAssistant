'use strict';
window.Sortie=(function(C,G,L,H){
  const order=C.maps.map(m=>m.code);
  const eligible=code=>!!L.mapBy(code)&&!code.startsWith('1-')&&!code.startsWith('10-')&&code!=='5-5';
  function front(s){
    const p=s.port,done=new Set(s.cleared.filter(k=>order.includes(k)));
    let code=p.currentMap,source='当前海域';
    if(!code||done.has(code)){
      const index=code?order.indexOf(code):Math.max(-1,...[...done].map(x=>order.indexOf(x)));
      code=index<0?'':order.slice(index+1).find(k=>!done.has(k))||'';
      source=code?'按海域顺序推算':done.size===order.length?'全部通关':'待核对';
    }
    return {code,done:done.size,all:order.length,percent:p.boss[code]??null,source};
  }
  function route(s,mode,selection){
    const cleared=new Set(s.cleared),start=front(s).code;
    if(!['main','gaps','single'].includes(mode))throw Error('请选择推图方式');
    let keys=mode==='single'?[selection]:mode==='gaps'?order:order.includes(start)?order.slice(order.indexOf(start)):[];
    const queue=keys.filter(k=>order.includes(k)&&!cleared.has(k));
    const first=queue[0],required=s.port.mapLocks[first];
    const blocked=required&&!cleared.has(required)?required:'';
    return {queue,first,blocked,mode,manual:!!first&&first.startsWith('10-')};
  }
  function repairChoice(p,{atPort,ships,minutes,substitute,spent,allowFast,stock}){
    const stop={action:'stop',remaining:0};
    if(!Array.isArray(ships)||!ships.length||ships.length>6||typeof atPort!=='boolean')return stop;
    if(!atPort&&ships.includes('大破'))return {action:'retreat',remaining:0};
    if(!ships.every(v=>['正常','轻伤','小破','中破','大破'].includes(v)))return stop;
    if(!atPort)return {action:ships.includes('中破')?'retreat':'continue',remaining:0};
    if(!Number.isFinite(minutes)||minutes<0||minutes>7*1440||typeof substitute!=='boolean')return stop;
    if(!minutes)return {action:'continue',remaining:0};
    if(substitute)return {action:'rotate',remaining:0};
    if(minutes<=p.natural)return {action:'natural',remaining:0};
    const budget=allowFast===true&&Number.isSafeInteger(stock)&&stock>=0&&Number.isInteger(spent)&&spent>=0
      ?Math.max(0,Math.min(p.sortieCap-spent,stock-p.reserve)):0;
    return {action:budget>0?'quick':'wait',remaining:budget};
  }
  function rank(s,goal='rate',push=false){
    const measured=L.compare(s.sessions),listed=G.routes.map(([code])=>code);
    const rows=L.uniq([...measured.map(x=>x.code),...listed,...s.cleared]).filter(eligible).map(code=>{
      const stats=measured.find(r=>r.code===code);
      const guide=G.routes.find(([k])=>k===code);
      const comparable=!!stats&&stats.n>=3&&stats.active>=15&&stats.drops>0&&
        (goal!=='cost'||stats.perDrop>0&&s.sessions.filter(x=>x.code===code).every(x=>x.fuel+x.ammo>0));
      return {code,open:s.cleared.includes(code),comparable,...stats,label:guide?.[1]||L.mapBy(code).name,tip:guide?.[2]||''};
    }).filter(r=>push||r.open);
    rows.sort((a,b)=>Number(b.comparable)-Number(a.comparable)||
      (a.comparable&&b.comparable?(goal==='cost'?a.perDrop-b.perDrop:b.perHour-a.perHour):0)||
      Number(b.open)-Number(a.open)||Number(!!b.tip)-Number(!!a.tip)||(b.n||0)-(a.n||0));
    return {rows,best:rows.find(r=>r.comparable)||null};
  }
  function windowEnd(s,now=Date.now()){
    const event=G.calendar.find(v=>v.type==='loot'&&L.isActive(v,now));
    const midnight=Date.parse(L.clock(now).date+'T00:00:00+08:00')+86400000;
    const end=event?Date.parse(event.end):s.port.lootEnd;
    return end>now?Math.min(end,midnight):0;
  }
  function today(s,now=Date.now()){
    return s.sessions.filter(r=>r.date===L.clock(now).date).reduce((n,x)=>n+x.drops,0);
  }
  function readiness(s,team,now=Date.now()){
    const names=s.fleets[team-1].map(x=>x.ship.trim()).filter(Boolean);
    if(!names.length)return {team,why:'编队空白'};
    const {main,timers:all}=H.availability(s.port,now);
    const keys=new Set(names.map(L.norm)),locks=[...keys].map(k=>main.get(k));
    if(keys.size!==names.length||locks.some(v=>!v))return {team,why:'待确认唯一主力'};
    if(locks.some(v=>v.busy))return {team,why:'主力占用'};
    const timers=all.filter(x=>keys.has(L.norm(x.name)));
    const startAt=Math.max(0,...timers.map(x=>x.at+x.minutes*60000));
    if(timers.some(x=>x.scrub!=='actual')||startAt>now+(s.port.sessionMinutes-30)*60000)return {team,why:'仍需休整'};
    return {team,names,startAt,why:startAt?'休整约 '+Math.ceil((startAt-now)/60000)+' 分钟':'待确认游戏中状态'};
  }
  function rotation(s,cfg,now=Date.now()){
    const {code,nodes,count,teams,formation,detour,allowWait,logged}=cfg;
    const until=windowEnd(s,now);
    if(!until)throw Error('尚未核对战利品活动开放时间');
    if(!eligible(code)||!s.cleared.includes(code))throw Error('只支持已通关且可打捞的常规图');
    if(!Array.isArray(teams)||!teams.length||new Set(teams).size!==teams.length||!teams.every(v=>[1,2,3,4].includes(v)))throw Error('请选择不同的现有编队');
    if(!Number.isInteger(logged)||logged<0||Math.max(today(s,now),logged)>=50)throw Error('今日已达常规上限或进度未知');
    if(nodes<2)throw Error('仅打首点无法打捞');
    const status=teams.map(n=>readiness(s,n,now));
    const issue=status.find(r=>r.startAt===undefined&&!r.why.includes('休整'));
    if(issue)throw Error('第 '+issue.team+' 队 · '+issue.why);
    const all=status.filter(r=>r.startAt!==undefined);
    const startAt=Math.min(...all.map(x=>x.startAt));
    if(!all.length||startAt&&(!allowWait||startAt>=until))throw Error('所有所选编队均需休整，请等待或更换');
    const ready=all.filter(x=>x.startAt===startAt);
    const names=ready.flatMap(x=>x.names.map(L.norm));
    if(new Set(names).size!==names.length)throw Error('轮换队之间存在重复舰船，请调整编队');
    const fleets=ready.map(x=>x.team);
    const map={code,nodes,count,formation,detour,fleet:fleets[0]};
    L.validateConfig('map',map);
    const plan={items:[{kind:'map',...map}],rotation:{fleets,startAt,until},exitGame:false};
    if(s.port.sessionMinutes!==45)plan.sessionMinutes=s.port.sessionMinutes;
    return plan;
  }
  return {eligible,front,route,repairChoice,rank,today,readiness,windowEnd,rotation};
})(window.CATALOG,window.GUIDE,window.Lex,window.Harbor);
