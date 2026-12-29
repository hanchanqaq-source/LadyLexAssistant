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
  // The log uses Beijing wall time. These labels never authorize an action
  // or change a ship's availability, progress or actual repair state.
  function routeHint(code,trail,count,cleared){
    if(!trail||!['2-6','7-4','7-5'].includes(code))return '';
    const points=trail.split('→'),known=Object.keys(L.mapBy(code).enemies).map(k=>k[0]);
    if(points.length!==count||!points.some(p=>p!=='?')||points.some(p=>p!=='?'&&!known.includes(p)))return '';
    const path='推测战斗点 '+points.map(p=>p==='?'?'待核对':p).join('→');
    if(code!=='7-4'||cleared)return path;
    const hits=points.filter(p=>p==='D').length;
    if(points.includes('J'))return path+'。请核对 G→L 是否已开放';
    if(hits===2)return path+'。同次出击有两场疑似 D 点战斗，请核对循环是否关闭';
    if(hits===1)return path+'。本次辨出 1 场疑似 D 点战斗，不能跨次累计';
    return path;
  }
  function recent(s,now=Date.now()){
    const stamp=L.clock(now),info={trip:'',bath:''};
    let sawBath=false,lastCheck=0,earliest=0;
    for(const line of s.runs||[]){
      const match=/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) · (.+)$/.exec(line);
      if(!match)continue;
      const at=Date.parse(match[1]+'T'+match[2]+'Z');
      if(!Number.isFinite(at)||at>stamp.t||stamp.t-at>86400000)continue;
      const record=match[3];
      if(!info.trip){
        const result=/^(\d{1,2}-\d)(已核实通关，回到母港|已结束，尚未通关) · 战斗 ([1-6]) 场(?: · (检测到受损|油弹未核实|耐久未核实|战报未完整确认|燃料耗尽|中断后保守)(?:，已?回港|回港))?(?: · 尝试迂回 ([1-3]) 次)?(?: · 推测战斗点 ([A-O?](?:→[A-O?]){0,4}))?$/.exec(record);
        if(result&&L.mapBy(result[1])){
          const [,code,outcome,count,why,attempts,trail]=result;
          const hint=routeHint(code,trail,+count,outcome.startsWith('已核实'));
          if(hint)info.trace=hint;
          info.trip=[code,outcome.startsWith('已核实')?'已通关':'未通关',count+' 场',
            attempts?'迂回尝试 '+attempts+' 次':'',why==='中断后保守'?'中断后回港':why].filter(Boolean).join(' · ');
        }
      }
      const daily=/^日常 · [^｜]+｜(.+)$/.exec(record);
      const bath=daily?.[1].split('，').find(v=>/^(已安排自然入浴|浴场还有舰船)/.test(v));
      if(bath||record.startsWith('已安排自然入浴')){
        const first=!sawBath;
        if(first){sawBath=true;lastCheck=at}
        // An unconfirmed new booking must not revive an old countdown.
        if(!first&&(!earliest||at>lastCheck))continue;
        let end;
        if(bath){
          const estimate=/^(?:已安排自然入浴|浴场还有舰船)（最早约 (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) 结束）$/.exec(bath);
          if(!estimate)continue;
          end=Date.parse(estimate[1].replace(' ','T')+':00Z');
          if(!Number.isFinite(end)||end<at-3600000||end>at+2880*60000||
             new Date(end).toISOString().slice(0,16).replace('T',' ')!==estimate[1])continue;
        }else{
          const duration=/^已安排自然入浴，最早约([1-9]\d{0,3})分钟结束，未使用快修$/.exec(record);
          if(!duration||+duration[1]>2880)continue;
          end=at+Number(duration[1])*60000;
        }
        // A later scan can see a different occupied berth. Keep an earlier
        // estimate for a ship still due at the time of that scan.
        if(!first&&(end<=lastCheck||end>=earliest||!earliest||earliest<=lastCheck))continue;
        earliest=end;
        const day=Math.floor(end/86400000)-Math.floor(stamp.t/86400000);
        if(end>stamp.t)info.bath='浴场最早约'+(['','明天 ','后天 '][day]||'')+new Date(end).toISOString().slice(11,16)+' 结束';
        else if(stamp.t-end<3600000)info.bath='预计已到出浴时间，请核对舰况';
      }
      if(info.trip&&sawBath&&!earliest)break;
    }
    return info;
  }
  // A verified sortie may steer the atlas, never the pinned front or farming settings.
  function afterClear(s,code='',now=Date.now()){
    if(!code)code=/^(\d{1,2}-\d) · 已通关 · /.exec(recent(s,now).trip)?.[1];
    if(!order.includes(code)||!s.cleared.includes(code))return '';
    return order.slice(order.indexOf(code)+1).find(k=>!s.cleared.includes(k))||route(s,'gaps').first||code;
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
  function hullSpeed(ship){
    const speeds=window.ARSENAL?.speeds?.[ship?.name];
    if(!Array.isArray(speeds)||!speeds.length||!speeds.every(n=>Number.isFinite(n)&&n>0&&n<60))return null;
    if(ship.refit==='yes'&&speeds.length!==2)return null;
    const choice=ship.refit==='yes'?[speeds[1]]:ship.refit==='no'?[speeds[0]]:speeds;
    return {low:Math.round(Math.min(...choice)*100),high:Math.round(Math.max(...choice)*100)};
  }
  // Map routes use the arithmetic mean, independent of combat engagement speed.
  function averageSpeed(fleet){
    if(!Array.isArray(fleet)||fleet.length!==6)return null;
    let low=0,high=0;
    const names=new Set();
    for(const ship of fleet){
      const value=hullSpeed(ship),name=L.norm(ship?.name||'');
      if(!value||!name||names.has(name))return null;
      names.add(name);low+=value.low;high+=value.high;
    }
    return {low:low/600,high:high/600};
  }
  function displaySpeed(speed){
    if(!speed)return '';
    const low=speed.low.toFixed(2),high=speed.high.toFixed(2);
    return (low===high?low:low+'–'+high)+' 节';
  }
  // For each role, discard only combinations dominated at equal or lower
  // total speed. Compare kept positions first, then levels and fighter slots.
  function better(a,b){
    return b.kept-a.kept||b.levels-a.levels||b.fighters-a.fighters||a.speed-b.speed;
  }
  function add(a,b){
    return {kept:a.kept+b.kept,levels:a.levels+b.levels,fighters:a.fighters+b.fighters,
            speed:a.speed+b.speed,rows:a.rows.concat(b.rows)};
  }
  function bestBySpeed(rows){
    let best=null;
    return rows.sort((a,b)=>a.speed-b.speed||better(a,b)).filter(row=>{
      if(best&&better(row,best)>=0)return false;
      best=row;return true;
    });
  }
  function groups(candidates,n){
    const choices=Array.from({length:n+1},()=>[]);
    choices[0]=[{kept:0,levels:0,fighters:0,speed:0,rows:[]}];
    for(const ship of candidates)for(let i=n;i>0;i--)
      choices[i]=bestBySpeed([...choices[i],...choices[i-1].map(v=>add(v,ship))]);
    return choices[n];
  }
  // This projection is for review only. It is never accepted as a verified
  // roster and must not unlock a map or grant permission to start a sortie.
  function bermuda(s,now=Date.now()){
    const F=window.Fitting,p=s.port,occupied=new Map(),third=[];
    const incomplete={why:'请先识别四队，核对每个位置的唯一锁定舰。'};
    if(p.fleetSource.length!==4||!p.fleetSource.every(v=>v==='observed'))return incomplete;
    const {active,unique}=H.availability(p,now),deferred=blockedReliefs(s,now);
    for(let i=0;i<4;i++)for(let j=0;j<6;j++){
      const v=F.resolve(s,i,j);
      if(!v||v.lock!=='main'||!unique(v)||occupied.has(L.norm(v.name)))return incomplete;
      occupied.set(L.norm(v.name),i===2?j:-1);
      if(i===2)third.push(v);
    }
    const air=[],heavy=[],screen=[];
    for(const v of p.ships){
      const key=L.norm(v.name),pos=occupied.get(key),speed=hullSpeed(v);
      if(pos===-1||!speed||v.lock!=='main'||!unique(v)||!active(v)||deferred.has(key)||v.level<75||
         !v.slots||!F.status(v).filled||C.shipNames[v.name]!==v.type)continue;
      if(!['yes','no'].includes(v.refit)&&C.retros[v.name]&&C.retros[v.name]!==v.type)continue;
      const seen=v.sighting,hp=seen&&F.lastHP(v,seen.team,seen.pos,now);
      if(hp&&hp.split('/')[0]!==hp.split('/')[1])continue;
      if(seen?.matched===false&&F.lastMounts(v,seen.team,seen.pos))continue;
      const type=F.typeOf(v),gear=v.equipped.map(g=>C.gear[g]?.[0]);
      const fighters=gear.filter(k=>k==='常规战斗机').length;
      const member={kept:Number(pos!==undefined),levels:v.level,fighters,speed:speed.high,rows:[v]};
      if(type==='航母'&&fighters&&gear.some(k=>['常规轰炸机','攻击机'].includes(k)))air.push(member);
      if(type==='战列'&&gear.filter(k=>k==='大型主炮').length>=2)heavy.push(member);
      if(['驱逐','轻巡'].includes(type)&&gear.some(k=>['声纳','反潜装备'].includes(k)))screen.push(member);
    }
    const gaps=[];
    if(air.length<3)gaps.push('航母 '+(3-air.length)+' 艘');
    if(heavy.length<2)gaps.push('战列 '+(2-heavy.length)+' 艘');
    if(!screen.length)gaps.push('反潜护卫 1 艘');
    if(gaps.length)return {why:'按当前配装还缺'+gaps.join('、')+'。'};
    const carriers=groups(air,3),guns=groups(heavy,2),escorts=bestBySpeed(screen);
    const cores=bestBySpeed(carriers.flatMap(c=>guns.map(g=>add(c,g))));
    let pick=null;
    for(const core of cores)for(const escort of escorts){
      const row=add(core,escort);
      if(row.speed<=17940&&(!pick||better(row,pick)<0))pick=row;
    }
    if(!pick)return {why:'现有组合的平均航速可能高于 29.9 节，暂不推荐下路。'};
    const fresh=pick.rows.filter(v=>!third.includes(v));
    const ordered=third.map(v=>pick.rows.includes(v)?v:fresh.shift());
    const roster=ordered.map((v,i)=>({name:v.name,before:third[i].name,type:F.typeOf(v),level:v.level,gear:v.equipped.slice()}));
    return {roster,speed:averageSpeed(ordered),swaps:6-pick.kept,fighters:pick.fighters};
  }
  // A candidate is eligible for a live check, never a substitute for the in-game preflight.
  function crews(s,code,now=Date.now()){
    const F=window.Fitting;
    const availability=H.availability(s.port,now);
    const locked=s.port.mapLocks[code],section=Number(code?.split('-')[0]);
    return [0,1,2,3].map(team=>{
      const slots=Array.from({length:6},(_,j)=>F.resolve(s,team,j));
      const names=new Set(),issues=[],roster=[],injuries=[];
      let seen=0,matched=0,expected=0,total=0,carriers=0,guns=0,fighters=0;
      if(!order.includes(code)||s.cleared.includes(code)||locked&&!s.cleared.includes(locked))issues.push('海域未开放或已通关');
      for(let j=0;j<6;j++){
        const v=slots[j],label=(j+1)+'号';
        if(!v||v.lock!=='main'||names.has(v.name)){issues.push(label+'未匹配唯一主力');continue}
        if(!availability.active(v))issues.push(v.name+'忙碌或修理中');
        if(v.level<Math.min(75,section*9+12))issues.push(v.name+'等级偏低');
        names.add(v.name);total+=v.level;
        const type=F.typeOf(v),eq=v.equipped||[],types=eq.map(n=>C.gear[n]?.[0]);
        if(!F.status(v).filled||!v.slots||v.slots>4)issues.push(v.name+'配装待核对');
        if(['航母','装母','轻母'].includes(type)){
          carriers++;fighters+=types.filter(t=>t==='常规战斗机').length;
          if(!types.some(t=>['常规轰炸机','攻击机'].includes(t)))issues.push(v.name+'未确认攻击机或轰炸机');
        }else if(['战列','战巡','航战'].includes(type)){
          guns++;
          if(!types.includes('大型主炮'))issues.push(v.name+'缺少主炮');
        }else if(!['驱逐','轻巡','重巡'].includes(type))issues.push('需要专门路线');
        const current=F.lastMounts(v,team,j),hp=F.lastHP(v,team,j,now);
        if(hp&&hp.split('/')[0]!==hp.split('/')[1])injuries.push({name:v.name,hp,position:j+1});
        if(!current||!v.sighting?.at||now<v.sighting.at||now-v.sighting.at>3600000)issues.push('请重新识别四队');
        const pool=eq.slice();
        for(const item of current||[])if(item){
          const idx=pool.indexOf(item);
          if(idx<0)issues.push(v.name+'实装与档案不同');
          else{pool.splice(idx,1);seen++}
        }
        if(current&&v.sighting?.matched===true&&v.slots===eq.length)matched+=pool.length;
        expected+=v.slots||0;
        roster.push({name:v.name,type,level:v.level,gear:eq});
      }
      if(carriers+guns<2||carriers&&!fighters)issues.push('火力或制空装备不足');
      if(code==='2-6'&&roster[0]?.type!=='战巡'&&!(team===2&&northGroup(roster)))issues.push('需战巡旗舰或已核实的 C 点编队');
      if(['7-4','7-5'].includes(code)&&(roster[0]?.type!=='战巡'||roster.filter(v=>v.type==='战列').length<2))issues.push('优先战巡旗舰和两艘战列');
      if(['2-6','7-4','7-5'].includes(code)&&!roster.some(v=>['驱逐','轻巡'].includes(v.type)&&
        v.gear.some(k=>['声纳','反潜装备'].includes(C.gear[k]?.[0]))))issues.push('需要带声纳或反潜装备的护卫');
      if(section>=8)issues.push('先核对本章带路条件');
      return {team:team+1,ready:!issues.length&&roster.length===6,roster,seen,matched,expected,total,injuries,issues:[...new Set(issues)]};
    }).sort((a,b)=>Number(b.ready)-Number(a.ready)||b.seen-a.seen||b.total-a.total||a.team-b.team);
  }
  // Plan a small, reversible change in fleet three. Never move a member of the other fleets.
  function assemble(s,code,now=Date.now()){return changes(s,code,null,now)?.[0]||null}
  function cover(s,code,slot,now=Date.now()){return reliefs(s,code,slot,now)[0]||null}
  function reliefs(s,code,slot,now=Date.now()){
    if(!Number.isInteger(slot)||slot<0||slot>5)return [];
    return changes(s,code,slot,now)||[];
  }
  const northTail=['航母','战列','航母','驱逐','战列'];
  function northLead(type,level,items){
    if(!Array.isArray(items)||items.length!==4||level<90)return false;
    const kinds=items.map(n=>C.gear[n]?.[0]);
    return type==='重巡'&&kinds.filter(k=>k==='中型主炮（重）').length>=2||
      ['装母','轻母'].includes(type)&&kinds.includes('常规战斗机')&&kinds.some(k=>['常规轰炸机','攻击机'].includes(k));
  }
  function northGroup(roster){
    if(roster.length!==6||!northTail.every((type,i)=>roster[i+1]?.type===type&&roster[i+1].level>=75))return false;
    const lead=roster[0];
    return northLead(lead.type,lead.level,lead.gear);
  }
  // C spends steel but skips the D encounter. Never change the other five
  // positions to obtain a different branch, or turn a preview into a sortie.
  function shortNorth(s,code,now=Date.now()){
    if(code!=='2-6')return null;
    for(const kind of ['装母','重巡','轻母']){
      const plan=changes(s,code,0,now,kind)?.[0];
      if(plan&&northGroup(plan.roster))return plan;
    }
    return null;
  }
  // Retain the two strongest fighter complements when replacing a carrier.
  function surface(s,code,now=Date.now()){
    if(code!=='2-5')return null;
    const F=window.Fitting,carriers=[];
    for(let i=0;i<6;i++){
      const v=F.resolve(s,2,i);
      if(v&&F.typeOf(v)==='航母')carriers.push({i,n:(v.equipped||[]).filter(x=>C.gear[x]?.[0]==='常规战斗机').length});
    }
    if(carriers.length!==3)return null;
    const slot=carriers.filter(x=>x.i>0).sort((a,b)=>a.n-b.n)[0].i;
    return changes(s,code,slot,now,'战列')?.[0]||null;
  }
  function lead(s,code,now=Date.now()){
    if(code!=='2-5')return null;
    return changes(s,code,0,now,'战巡')?.[0]||null;
  }
  // Temporary exclusions are local to this installation. They never authorize
  // a swap and are not loaded from the task log or an imported port backup.
  const held=new WeakMap(),stores=new WeakMap(),holdKey='lady.relief.v1',holdMs=15*60000;
  const holdReasons=new Set(['修理中','入浴中','远征中','出征中','换下时耐久未满']);
  function writeHolds(s,list){
    held.set(s,list);
    const store=stores.get(s);
    if(!store)return;
    try{
      if(list.size)store.setItem(holdKey,JSON.stringify([...list.values()].sort((a,b)=>a.at-b.at).slice(-64)));
      else store.removeItem(holdKey);
    }catch{} // The in-memory exclusions still apply if local storage is unavailable.
  }
  function clearHolds(s,store){
    if(store)stores.set(s,store);
    writeHolds(s,new Map());
  }
  function blockedReliefs(s,now){
    const list=held.get(s)||new Map();
    if(!list.size)return list;
    const unique=new Map(),before=list.size;
    for(const v of s.port.ships)if(v.lock==='main'){
      const id=L.norm(v.name);
      if(list.has(id))unique.set(id,unique.has(id)?null:v);
    }
    for(const [id,r] of list){
      const v=unique.get(id);
      if(!v||r.name!==v.name||r.type!==window.Fitting.typeOf(v)||r.level!==v.level||
         now<r.at||now-r.at>=holdMs)list.delete(id);
    }
    if(list.size!==before)writeHolds(s,list);
    return list;
  }
  function connectHolds(s,store,now=Date.now()){
    if(!store)return;
    stores.set(s,store);
    let raw;
    try{raw=store.getItem(holdKey)}catch{return}
    if(!raw)return;
    const list=new Map();
    try{
      const data=typeof raw==='string'&&raw.length<24000?JSON.parse(raw):null;
      if(Array.isArray(data)&&data.length<=64)for(const row of data){
        if(!row||typeof row.name!=='string'||!row.name||row.name.length>35||
           !holdReasons.has(row.reason)||!Number.isSafeInteger(row.at)||row.at<=0)continue;
        const {name,type,level,reason,at}=row;
        list.set(L.norm(name),{name,type,level,reason,at});
      }
    }catch{}
    held.set(s,list);
    if(!list.size)clearHolds(s);
    else blockedReliefs(s,now);
  }
  function nextReview(s,now=Date.now()){
    const rows=[...blockedReliefs(s,now).values()];
    return rows.length?Math.ceil((Math.min(...rows.map(r=>r.at))+holdMs-now)/60000):0;
  }
  function observeBusy(s,text,now=Date.now()){
    if(typeof text!=='string'||!Number.isSafeInteger(now)||now<=0)return false;
    const m=/^替补暂不可用 · ([^\r\n]{1,35}) · (修理中|入浴中|远征中|出征中)$/.exec(text);
    if(!m)return false;
    const key=L.norm(m[1]);
    const matches=s.port.ships.filter(v=>v.lock==='main'&&L.norm(v.name)===key);
    if(matches.length!==1||matches[0].name!==m[1])return false;
    const list=blockedReliefs(s,now);
    list.set(key,{name:m[1],type:window.Fitting.typeOf(matches[0]),level:matches[0].level,reason:m[2],at:now});
    writeHolds(s,list);
    return true;
  }
  function observeRelieved(s,batch,now=Date.now()){
    const F=window.Fitting,list=batch?.resting;
    if(!Number.isSafeInteger(now)||now<=0||batch?.regroup!==true||batch.kind!=='team'||batch.team!==3||
       !Array.isArray(list)||!list.length||list.length>6||!Array.isArray(batch.ships)||batch.ships.length!==6||
       !L.mapBy(batch.preflight)||s.port.fleetSource[2]!=='observed')return [];
    const pending=new Map();
    for(const prior of list){
      const pos=prior?.position,hp=H.durability(prior?.hp);
      if(!Number.isInteger(pos)||pos<0||pos>=6||!hp)return [];
      const [left,full]=hp.split('/').map(Number);
      const ship=F.resolve(s,2,pos),next=batch.ships.filter(v=>v?.position===pos);
      if(left>=full||full>300||!ship||ship.lock!=='main'||prior.name!==ship.name||
         prior.type!==F.typeOf(ship)||prior.level!==ship.level||next.length!==1||!next[0].name||
         batch.ships.some(v=>L.norm(v?.name||'')===L.norm(ship.name)))return [];
      const key=L.norm(ship.name);
      if(pending.has(key)||s.port.ships.filter(v=>v.lock==='main'&&L.norm(v.name)===key).length!==1)return [];
      pending.set(key,{at:now,name:ship.name,type:prior.type,level:ship.level,reason:'换下时耐久未满'});
    }
    const blocked=blockedReliefs(s,now);
    for(const [key,r] of pending)blocked.set(key,r);
    writeHolds(s,blocked);
    return Array.from(pending.values(),v=>v.name);
  }
  function unavailable(s,now=Date.now()){
    return Array.from(blockedReliefs(s,now).values(),r=>r.name+'（'+r.reason+'）');
  }
  function changes(s,code,slot,now,replacement=''){
    const p=s.port,F=window.Fitting,gate=p.mapLocks[code];
    if(!(['2-6','7-4','7-5'].includes(code)||slot!==null&&code==='2-5')||s.cleared.includes(code)||gate&&!s.cleared.includes(gate)||
       p.fleetSource?.length!==4||!p.fleetSource.every(v=>v==='observed'))return null;
    const {active,unique}=H.availability(p,now),excluded=new Set(),before=[],roster=[];
    for(let team=0;team<4;team++)for(let j=0;j<6;j++){
      const v=F.resolve(s,team,j);
      if(!v||excluded.has(L.norm(v.name))||!unique(v)||v.lock!=='main')return null;
      excluded.add(L.norm(v.name));
      if(team===2)before.push({name:v.name,type:F.typeOf(v),level:v.level});
    }
    const allowed=v=>active(v)&&unique(v)&&v.lock==='main'&&v.level>=Math.min(75,Number(code[0])*9+12)&&
      v.slots>=2&&v.slots<=4&&F.status(v).filled;
    const heldBack=blockedReliefs(s,now);
    const pool=p.ships.filter(v=>allowed(v)&&!excluded.has(L.norm(v.name))&&!heldBack.has(L.norm(v.name)));
    const roles=code==='2-5'?before.map(r=>r.type):['战巡','航母','战列','航母','驱逐','战列'];
    const takingShort=code==='2-6'&&slot===0&&['装母','重巡','轻母'].includes(replacement);
    if(code==='2-6'&&slot!==null&&!replacement&&['装母','重巡','轻母'].includes(before[0].type))roles[0]=before[0].type;
    if(slot!==null&&roles.some((type,j)=>type!==before[j].type))return null;
    if(replacement==='战巡'&&(roles[0]!=='重巡'||roles.filter(k=>k==='航母').length<2))return null;
    if(replacement)roles[slot]=replacement;
    let alternatives=[];
    for(const [j,type] of roles.entries()){
      const meets=v=>{
        if(!v||F.typeOf(v)!==type||!allowed(v))return false;
        const gear=v.equipped.map(n=>C.gear[n]?.[0]);
        if(j===0&&(takingShort||code==='2-6'&&type!=='战巡'))return northLead(type,v.level,v.equipped);
        if(replacement==='战巡'&&j===slot)return v.level>=85&&v.slots===4&&gear.filter(k=>k==='大型主炮').length>=3;
        if(replacement==='战列'&&j===slot)return v.level>=75&&gear.filter(k=>k==='大型主炮').length>=2&&
          v.equipped.some((n,i)=>gear[i]==='炮弹'&&n.includes('穿甲弹'));
        if(type==='航母')return gear.includes('常规战斗机')&&gear.some(k=>['常规轰炸机','攻击机'].includes(k));
        if(type==='驱逐')return (code==='2-5'||gear.some(k=>['声纳','反潜装备'].includes(k)))&&gear.some(k=>['通用鱼雷','小型主炮','反潜装备'].includes(k));
        if(type==='重巡'||type==='轻巡')return gear.some(k=>k==='中型主炮（重）'||k==='中型主炮（轻）');
        return (type==='战列'||type==='战巡')&&gear.includes('大型主炮');
      };
      const current=F.resolve(s,2,j);
      if(slot!==null&&slot!==j&&!meets(current))return null;
      const keep=slot!==j&&meets(current);
      const options=keep?[current]:pool.filter(meets).sort((a,b)=>
        (replacement==='战列'?Number(b.name==='黎塞留')-Number(a.name==='黎塞留'):Number(b.name==='胡德')-Number(a.name==='胡德'))||b.level-a.level);
      if(slot===j)alternatives=options;
      const next=options[0];
      if(!next)return null;
      if(next!==current)pool.splice(pool.indexOf(next),1);
      roster.push({name:next.name,type,level:next.level,gear:next.equipped.slice()});
    }
    if(roster.every((r,j)=>r.name===before[j].name))return null;
    const plan={code,fleet:3,before,roster};
    if(code==='2-6'&&roster[0].type!=='战巡'&&!northGroup(roster))return null;
    if(slot===null)return [plan];
    return alternatives.map(v=>({...plan,roster:roster.map((r,j)=>j===slot?
      {name:v.name,type:r.type,level:v.level,gear:v.equipped.slice()}:r)}));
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
    const budget=allowFast===true&&Number.isInteger(p.sortieCap)&&p.sortieCap>=0&&p.sortieCap<=500&&
      Number.isSafeInteger(p.reserve)&&p.reserve>=0&&Number.isSafeInteger(stock)&&stock>=0&&Number.isInteger(spent)&&spent>=0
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
  return {eligible,front,recent,afterClear,route,crews,averageSpeed,displaySpeed,bermuda,assemble,surface,lead,shortNorth,northGroup,cover,reliefs,observeBusy,observeRelieved,unavailable,connectHolds,clearHolds,nextReview,repairChoice,rank,today,readiness,windowEnd,rotation};
})(window.CATALOG,window.GUIDE,window.Lex,window.Harbor);
