'use strict';
// Import observations, never expenditure limits, mail, execution settings or a runnable plan.
window.PortFile=(function(L,H){
  function preview(s,raw,now=Date.now()){
    const a=L.restore(raw),src=a.port;
    const data=L.restore(L.backup(s)),p=data.port;
    data.exitGame=s.exitGame;
    const ships=src.ships.length;
    const gear=Object.values(src.gear).reduce((n,x)=>n+x,0)+src.pendingGear.reduce((n,x)=>n+x.qty,0);
    const {expected,seen}=src;
    if(!ships||!gear||ships!==expected.ships||gear!==expected.gear||!seen.ships||!seen.gear||
       seen.ships>now+300000||seen.gear>now+300000)throw Error('盘点缺少时间、完整舰船或装备总数，已保留原资料');
    const identity=v=>v.lock==='main'?[v.name,v.type].join('|'):'';
    function unique(rows){
      const keys=new Map();
      for(const v of rows){
        const k=identity(v);
        if(k)keys.set(k,keys.has(k)?null:v);
      }
      return keys;
    }
    const previous=unique(p.ships),fresh=unique(src.ships);
    const warnings=[];
    for(const area of ['ships','gear']){
      if(p.seen[area]>seen[area])warnings.push('本机'+(area==='ships'?'舰船':'装备')+'记录较新');
    }
    const missing=[],lower=[];
    for(const [key,old] of previous){
      if(!old)continue;
      const row=fresh.get(key);
      if(!row)missing.push(old.name);
      else if(old.level>row.level)lower.push(row.name);
    }
    const unprotected=Object.keys(p.gearLocks).filter(name=>p.gearLocks[name]==='locked'&&src.gearLocks[name]!=='locked');
    for(const [text,names] of [['锁定舰船缺失或不再唯一',missing],['等级降低',lower],['未保留装备锁定记录',unprotected]]){
      if(names.length)warnings.push(text+' · '+names.slice(0,3).join('、')+(names.length>3?' 等 '+names.length+' 项':''));
    }
    p.ships=src.ships.map(v=>{
      const key=identity(v),old=fresh.get(key)&&previous.get(key);
      const ship={name:v.name,type:v.type,lock:v.lock||'unknown',refit:v.refit||'unknown',
        busy:v.busy,level:v.level,verifiedGear:false};
      for(const k of ['slots','equipped','activity'])if(v[k]!=null)ship[k]=v[k];
      if(old?.busy&&!v.busy){
        ship.busy=true;
        if(old.activity)ship.activity=old.activity;
      }
      if(old&&old.level<=v.level&&(!v.refit||v.refit==='unknown'||!old.refit||v.refit===old.refit)){
        for(const k of ['skill','skillMax','full'])if(old[k]!=null)ship[k]=old[k];
        if(!v.refit||v.refit==='unknown')ship.refit=old.refit||'unknown';
      }
      return ship;
    });
    for(const k of ['gear','gearLocks','mounted','inventory','pendingGear'])p[k]=src[k];
    p.sharedMounts=src.sharedMounts.map(({ship,name,qty})=>({ship,name,qty}));
    for(const area of ['ships','gear']){
      p.expected[area]=expected[area];
      p.seen[area]=seen[area];
      delete p.verified[area];
    }
    for(const k of Object.keys(p.observed))if(/^(ship|gear)\|/.test(k))delete p.observed[k];
    const changes=[];
    for(let i=0;i<4;i++){
      const team=a.fleets[i];
      if(!data.fleets[i].some(v=>v.ship||v.gear)&&src.fleetSource[i]==='observed'&&team.some(v=>v.ship)&&
         team.every(v=>!v.ship||src.ships.some(x=>x.name===v.ship))){
        data.fleets[i]=team.map(v=>({ship:v.ship,gear:''}));
        p.fleetSource[i]='observed';changes.push(i+1);
      }
    }
    const sync=(key,index,assign)=>{
      const stamp=src.observed[key]||0;
      if(!stamp||stamp>now+300000||stamp<(p.observed[key]||0))return;
      if(key==='item|建造图纸'&&stamp<=p.buildRequestedAt)return;
      assign();p.observed[key]=stamp;
      p.seen[index]=Math.max(p.seen[index]||0,stamp);
    };
    for(const [key,area] of [['stock','stocks'],['core','cores']]){
      src[area].forEach((n,i)=>{if(n!==null)sync(key+'|'+i,area,()=>{p[area][i]=n})});
    }
    if(src.fast!==null)sync('item|快修','stocks',()=>{p.fast=src.fast});
    for(const k in src.items)sync('item|'+k,'stocks',()=>{p.items[k]=src.items[k]});
    if(src.commander)sync('commander|level','stocks',()=>{p.commander=src.commander});
    for(const kind of ['battle','exercise']){
      const key='limit|'+kind,stamp=src.observed[key],n=src.limits[kind];
      if(!stamp||n==null||L.clock(stamp).date!==L.clock(now).date)continue;
      if(kind==='exercise'&&L.clock(stamp).slot!==L.clock(now).slot)continue;
      sync(key,'daily',()=>{p.limits[kind]=n});
    }
    for(const record of src.repairs){
      const id='repair|'+record.name,old=p.repairs.find(x=>x.name===record.name);
      if(record.scrub!=='actual'||record.at>now+300000||record.at+record.minutes*60000<=now||
         (old&&old.at>record.at)||(!old&&p.repairs.length>=12))continue;
      sync(id,'repair',()=>{
        const saved={name:record.name,minutes:record.minutes,at:record.at,scrub:'actual'};
        if(old)Object.assign(old,saved);
        else p.repairs.push({...saved,needed:false,substitute:false});
      });
    }
    let tasks=0;
    for(const q of [...window.GUIDE.daily,...window.GUIDE.weekly,...window.GUIDE.extra,...L.events(now)]){
      const id=q.id,key='task|'+id,stamp=src.observed[key];
      if(!stamp||L.progressKey(id,stamp)!==L.progressKey(id,now)||!L.questState(a,id,now).known)continue;
      const target=L.task(a,id,now).enemy,prior=L.task(data,id,now).enemy;
      if(q.random&&(!target||(prior&&target!==prior)))continue;
      const n=L.get(a,id,now);
      if(n<L.get(data,id,now))continue;
      sync(key,id.startsWith('x_')?'events':'daily',()=>{
        if(q.random)L.chooseEnemy(data,id,target,now);
        L.set(data,id,n,now);tasks++;
      });
    }
    for(const coin of L.money)sync('bank|'+coin,'shop',()=>{data.bank[coin]=a.bank[coin]});
    for(const [id,price] of Object.entries(src.quotes)){
      const field='quote|'+id;
      if(src.observed[field]!==price.at||!L.quote(a,id,now)||p.quotes[id]?.at>price.at)continue;
      sync(field,'shop',()=>{
        p.quotes[id]={price:price.price,at:price.at,...(price.left===undefined?{}:{left:price.left})};
      });
    }
    if(src.disks!==null)sync('disks|磁盘','decisive',()=>{p.disks=src.disks});
    if(src.stage)sync('stage|stage','decisive',()=>{p.stage=src.stage});
    if(src.currentMap)sync('current|current','maps',()=>{p.currentMap=src.currentMap});
    for(const code of a.cleared)sync('clear|'+code,'maps',()=>{if(!data.cleared.includes(code))data.cleared.push(code)});
    for(const [code,need] of Object.entries(src.mapLocks))sync('mapLock|'+code,'maps',()=>{p.mapLocks[code]=need});
    for(const [code,need] of Object.entries(p.mapLocks))if(data.cleared.includes(code)||data.cleared.includes(need))delete p.mapLocks[code];
    for(const code of src.suppressed)sync('suppress|'+code,'maps',()=>{if(!p.suppressed.includes(code))p.suppressed.push(code)});
    for(const [code,value] of Object.entries(src.boss))sync('boss|'+code,'maps',()=>{p.boss[code]=value});
    sync('chapter|chapter','expedition',()=>{p.chapter=Math.max(p.chapter,src.chapter)});
    src.leaders.forEach((n,i)=>{
      if(n!==null)sync('leader|'+i,'expedition',()=>{
        p.leaders[i]=n;p.teams=Math.max(p.teams,i+1);
      });
    });
    const returned=new Map(p.returns.map(x=>[x.team+'|'+x.at,x]));
    for(const {team,at,id,great,stocks,item,qty} of src.returns){
      if(at>now+300000||returned.has(team+'|'+at))continue;
      returned.set(team+'|'+at,{team,at,id,great,stocks,item,qty});
      p.seen.expedition=Math.max(p.seen.expedition||0,at);
    }
    p.returns=[...returned.values()].sort((a,b)=>b.at-a.at).slice(0,150);
    if(src.cores.every(v=>v!==null)&&src.cores.every((v,i)=>v===p.cores[i])&&src.coreDate)p.coreDate=src.coreDate;
    H.read(p);
    return {ships,gear,changes,tasks,warnings,at:Math.min(seen.ships,seen.gear),data};
  }
  return {preview};
})(window.Lex,window.Harbor);
