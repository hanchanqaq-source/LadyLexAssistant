'use strict';
window.Fitting=(function(C,G,H,L,R){
  const canon=name=>R.lookupGear(name)||name;
  const gift='G7eT10线导鱼雷（潜艇）';
  const torpedoes=Object.fromEntries(Object.entries(C.refits).map(([k,cost])=>[k,{cost,gift}]));
  for(const [k,h] of Object.entries(window.ARSENAL?.hulls||{})){
    const r=h.retro;
    if(r?.core!=='潜艇')continue;
    const n=r.gear.find(x=>C.gear[x]?.[0]==='潜艇鱼雷'&&window.ARSENAL.gear[x].stars>=5);
    if(n)torpedoes[k]={cost:[r.level,r.cores,...r.cost],gift:n};
  }
  const roles=['均衡','制空','轰炸','鱼雷机','炮击','反潜','雷击','导弹'];
  const aviation=['航母','装母','轻母'];
  const guns={战巡:'大型主炮',战列:'大型主炮',航战:'大型主炮',重炮:'大型主炮',轻巡:'中型主炮（轻）',重巡:'中型主炮（重）',驱逐:'小型主炮'};
  const aa=['常规战斗机','对空'],dive=['常规轰炸机','轰炸'],torp=['攻击机','鱼雷'],radar=['通用雷达','命中'],shell=['炮弹','火力'];
  const torpedo=['通用鱼雷','鱼雷'],sub=['潜艇鱼雷','鱼雷'],sonar=['声纳','对潜'],asw=['反潜装备','对潜'];
  const typeOf=ship=>ship.refit==='yes'&&C.retros[ship.name]||ship.type;
  const slotsOf=v=>v.slots||Math.max(v.equipped?.length||0,typeOf(v)==='潜艇'?2:3);
  const byType=new Map();
  for(const [name,[kind,stats]] of Object.entries(C.gear)){
    if(!byType.has(kind))byType.set(kind,[]);
    byType.get(kind).push({name,stats});
  }
  const sale=new Set(C.shop.filter(r=>r[1]==='装备').map(r=>canon(r[2])));
  function count(s,name){
    name=canon(name);
    const idle=s.port.gear[name]||0;
    const used=Math.max(s.port.mounted?.[name]||0,s.port.ships.reduce((sum,v)=>sum+(v.equipped||[]).filter(k=>k===name).length,0));
    return {used,idle,total:used+idle};
  }
  function roleList(ship,goal){
    const type=typeOf(ship),gun=[guns[type],'火力'];
    if(type==='潜艇')return [sub,sub,sub,sub];
    if(aviation.includes(type)){
      const attack=goal==='鱼雷机'?torp:dive;
      return [aa,attack,attack,goal==='制空'?aa:attack,attack];
    }
    if(['驱逐','轻巡'].includes(type)){
      if(goal==='反潜')return [sonar,asw,gun,radar];
      if(goal==='雷击')return [torpedo,torpedo,radar,gun];
      return [gun,torpedo,radar,gun];
    }
    if(['战巡','战列','航战','重炮'].includes(type))return [gun,gun,goal==='炮击'?shell:radar,gun];
    if(type==='重巡')return [gun,gun,radar,gun];
    if(['导驱','导巡','导战'].includes(type))return [['反舰导弹发射器','命中'],['反舰导弹','火力'],['反舰导弹','火力'],radar];
    if(['防驱','防巡','防战'].includes(type))return [['防空导弹发射器','对空'],['防空导弹','对空'],radar];
    return [];
  }
  function compatible(ship,name){
    const type=typeOf(ship),eq=C.gear[name]?.[0];
    if(!eq)return false;
    if(eq==='强化部件')return true;
    if(aviation.includes(type))return ['常规战斗机','常规轰炸机','攻击机','侦察机','VTOL战斗机','VTOL轰炸机','通用雷达','防空炮'].includes(eq);
    if(type==='潜艇')return eq==='潜艇鱼雷';
    if(type==='重巡'&&eq==='中型主炮（轻）')return true;
    if(guns[type]){
      if([guns[type],'防空炮','通用雷达'].includes(eq))return true;
      if(['驱逐','轻巡'].includes(type))return ['声纳','反潜装备','通用鱼雷'].includes(eq);
      return ['副炮','炮弹','侦察机','小型主炮'].includes(eq);
    }
    return roleList(ship,'均衡').some(r=>r[0]===eq);
  }
  function status(ship){
    const retrofit=C.retros[ship.name],skills=ship.skillMax??3;
    const steps=[];
    if(ship.level<120)steps.push('练到 120 级，还差 '+(120-ship.level)+' 级');
    if(ship.refit!=='yes'&&(ship.refit!=='none'||retrofit))steps.push(retrofit?'核对并完成改造':'确认是否需要改造');
    if(skills>0&&ship.skill==null)steps.push('核对技能等级和上限');
    else if(skills>0&&ship.skill<skills){
      if(!ship.full)steps.push('先把强化补满');
      steps.push('技能升至 '+skills+' 级，还差 '+(skills-ship.skill)+' 级');
      steps.push('每次技能升级后重新强化至满');
    }else if(!ship.full)steps.push('补满最后一次强化');
    const trained=steps.length===0;
    const filled=!!ship.slots&&ship.equipped?.length===ship.slots&&ship.equipped.every(name=>compatible(ship,name));
    if(!filled)steps.push('核对可用槽数，补齐并检查装备');
    if(!ship.verifiedGear)steps.push('确认当前配装适合目标用途');
    const equipped=!!filled&&ship.verifiedGear===true;
    const graduated=trained&&equipped;
    return {trained,equipped,graduated,next:steps[0]||'已毕业，可继续出战',steps,filled,skills};
  }
  // Prioritize the role's primary stat. Use secondary stats only to break a tie.
  function score(name,stat){
    const data=C.gear[name]?.[1]||{};
    return (Number(data[stat])||0)*1000+Number(data.命中||0)*10+Number(data.回避||0)+Number(data.索敌||0);
  }
  const ownedTitle=name=>typeof name==='string'&&Object.prototype.hasOwnProperty.call(C.gear,name);
  function lastMounts(ship,team,pos){
    const x=ship?.sighting;
    if(!x||x.team!==team||x.pos!==pos||ship.name!==x.name||ship.level!==x.level||ship.type!==x.type||
       (ship.lock||'unknown')!==x.lock||JSON.stringify(ship.equipped||[])!==JSON.stringify(x.before))return null;
    return x.gear;
  }
  function lastHP(ship,team,pos,now=Date.now()){
    if(!lastMounts(ship,team,pos)||!Number.isSafeInteger(now)||!Number.isSafeInteger(ship.sighting.at)||
       now<ship.sighting.at||now-ship.sighting.at>3600000)return '';
    return H.durability(ship.sighting.hp);
  }
  function observeMounts(p,ship,team,pos,gear,at=Date.now(),matched=false,hp=''){
    if(!ship||!p.ships.includes(ship)||!Number.isInteger(team)||team<0||team>=4||
       !Number.isInteger(pos)||pos<0||pos>=6||!Number.isSafeInteger(at)||at<1||at>8e12||
       !Array.isArray(gear)||gear.length!==4||!gear.every(n=>n===null||ownedTitle(n)))
      throw Error('舰队实装读数无效');
    const original=(ship.equipped||[]).slice(),confirmed=gear.filter(Boolean);
    const sameSet=JSON.stringify(confirmed.slice().sort())===JSON.stringify(original.slice().sort());
    if(!ship.verifiedGear&&!ship.keepKit&&!p.kitPlans.some(plan=>plan.name===ship.name)&&sameSet&&confirmed.length===ship.slots&&
       gear.slice(0,ship.slots).every(Boolean))ship.equipped=confirmed;
    ship.sighting={team,pos,at,gear:gear.slice(),before:(ship.equipped||[]).slice(),
      name:ship.name,level:ship.level,type:ship.type,lock:ship.lock||'unknown'};
    const reading=H.durability(hp);
    if(reading)ship.sighting.hp=reading;
    // A full kit match does not recover the order of unnamed slots.
    const left=original.slice();
    if(matched===true&&original.length===ship.slots&&original.every(ownedTitle)&&confirmed.every(n=>{
      const i=left.indexOf(n);
      if(i<0)return false;
      left.splice(i,1);return true;
    }))ship.sighting.matched=true;
  }
  function recentGear(ship){
    const x=ship.sighting;
    return x&&lastMounts(ship,x.team,x.pos)||[];
  }
  // A sighting is not a warehouse scan. If a newly seen copy might have come
  // from the recorded spare pool, do not promise that pool until it is checked.
  function protectNewHolders(p,stock){
    const uncertain=new Set();
    for(const ship of p.ships){
      const prior=(ship.equipped||[]).slice();
      for(const name of recentGear(ship)){
        if(!name||!(stock[name]>0))continue;
        const i=prior.indexOf(name);
        if(i>=0)prior.splice(i,1);
        else if((p.observed['gear|'+name]||0)<=ship.sighting.at){
          stock[name]=0;uncertain.add(name);
        }
      }
    }
    return [...uncertain];
  }
  function holders(p,name){
    const names=[];
    for(const v of p.ships){
      if(v.equipped?.includes(name))names.push(v.name);
      else if(recentGear(v).includes(name))names.push(v.name+'（新识别）');
    }
    for(const row of p.sharedMounts||[])if(row.name===name&&row.qty)names.push(row.ship+'（同名待核对）');
    if(!names.length&&p.mounted[name])names.push('已装备，归属待核对');
    return [...new Set(names)];
  }
  function resolve(s,team,pos){
    const key=L.norm(s.fleets[team]?.[pos]?.ship||'');
    if(!key)return null;
    const matches=s.port.ships.filter(x=>L.norm(x.name)===key);
    const main=matches.filter(x=>x.lock==='main');
    return main.length===1?main[0]:matches.length===1?matches[0]:null;
  }
  const catalogLabels=Object.entries(C.gear).map(([name,[kind,stats]])=>({name,normalized:L.norm(name),stats}));
  const fullLabels=new Set(catalogLabels.map(v=>v.normalized.replace(/\(装备\)$/,'')));
  function mountName(a,b){
    if(![a,b].every(v=>v?.on===true&&Array.isArray(v.stats)))return null;
    const titles=[a,b].map(v=>[v.name,v.caption].filter(t=>typeof t==='string'&&t.length<=40&&L.norm(t).length>=2)
      .map(t=>L.norm(t).replace(/^[|丨]+|[|丨]+$/g,'')).filter(t=>t.length>=2));
    if(titles.some(names=>!names.length))return null;
    const exact=new Set(titles.flat().filter(t=>fullLabels.has(t)));
    if(exact.size>1)return null;
    const read=v=>{
      const pairs={};
      for(const row of v.stats){
        const m=String(row).normalize('NFKC').replace(/[\s:：]/g,'').replace(/−/g,'-').match(/^(命中|火力|轰炸|回避|索敌|耐久|鱼雷|装甲|对空|对潜|航速|幸运|射程)([+-]?[0-9]+(?:\.[0-9]+)?|超长|长|中|短)$/);
        if(!m)continue;
        const value=m[1]==='射程'?m[2]:Number(m[2]);
        if(m[1] in pairs&&pairs[m[1]]!==value)return null;
        pairs[m[1]]=value;
      }
      return pairs;
    };
    const one=read(a),two=read(b);
    if(!one||!two)return null;
    const agreed=Object.keys(one).filter(k=>one[k]===two[k]).length;
    const coverage=Object.keys({...one,...two}).length;
    const found=catalogLabels.filter(({normalized,stats})=>{
      const full=normalized.replace(/\(装备\)$/,'');
      if(exact.size&&!exact.has(full))return false;
      if(![one,two].every(dict=>Object.entries(dict).every(([key,value])=>stats[key]===value)))return false;
      if(titles.every(names=>names.some(n=>n===normalized||n===full)))return true;
      // A one-stat item has no secondary line to compare. Require two distinct scrolling
      // fragments (including the wrap from the last character to the first), both stat
      // values, and one unambiguous match in the complete catalogue.
      if(agreed===1&&coverage===1&&Object.keys(stats).length===1){
        const loop=full+full;
        if(titles[0].some(a=>a.length>=2&&loop.includes(a)&&titles[1].some(b=>
          b.length>=2&&b!==a&&loop.includes(b)&&Math.max(a.length,b.length)>=3&&new Set(a+b).size>=4)))return true;
      }
      // Long captions move. Accept overlapping ends when they reconstruct the entire
      // title, both frames agree on one stat and a second independent stat is present.
      if(agreed>=1&&coverage>=2&&titles.some((first,i)=>first.some(prefix=>
        prefix.length>=3&&full.startsWith(prefix)&&titles[1-i].some(suffix=>
          suffix.length>=3&&full.endsWith(suffix)&&prefix.length+suffix.length>=full.length+1))))return true;
      if(agreed<2)return false;
      return titles.every(names=>names.some(n=>n.length>=3&&normalized.includes(n)||
        n.length>=5&&(normalized.includes(n.slice(1))||normalized.includes(n.slice(0,-1)))));
    });
    return found.length===1?found[0].name:null;
  }
  function readMounts(frames){
    if(!Array.isArray(frames)||frames.length<2||frames.length>5||!frames.every(f=>Array.isArray(f)&&f.length===4))return null;
    return frames[0].map((_,j)=>{
      const list=frames.map(row=>row[j]),choices=new Set();
      if(list.some(v=>v?.on!==true||!Array.isArray(v.stats)))return null;
      for(let a=0;a<list.length;a++)for(let b=0;b<a;b++){
        const name=mountName(list[a],list[b]);
        if(name)choices.add(name);
      }
      if(choices.size!==1)return null;
      const [name]=choices;
      const witness={on:true,name,stats:[]};
      for(const v of list){
        if(!mountName(witness,{...v,name,caption:v.caption||v.name}))return null;
        if(!mountName(witness,{...v,caption:name}))return null;
      }
      return name;
    });
  }
  function matchFleet(s,team,read){
    if(!Array.isArray(read)||read.length>6||team<1||team>4||!Number.isInteger(team))throw Error('队号或站位无效');
    const seen=new Set();
    const short=n=>L.norm(n.replace(/[（(][^()（）]+[）)]$/,''));
    return read.map(({name,level,type,position})=>{
      if(!Number.isInteger(position)||position<0||position>5||seen.has(position))throw Error('站位有重复');
      seen.add(position);
      const ids=[];
      if(Number.isInteger(level)&&level>=1&&level<=130&&typeof name==='string'&&name.trim()){
        const exact=s.port.ships.some(v=>L.norm(v.name)===L.norm(name)&&v.level===level);
        s.port.ships.forEach((v,i)=>{
          if((exact?L.norm(v.name)===L.norm(name):short(v.name)===short(name))&&v.level===level&&
            (!type||typeOf(v)===type||v.type===type))ids.push(i);
        });
      }
      return {position,i:ids.length===1?ids[0]:-1};
    });
  }
  // Offer, never apply, the smallest level change. The same hull must have
  // a recent prior reading in this observed slot with corroborating equipment.
  function levelCandidate(s,cards,k,now=Date.now()){
    const c=cards[k];
    if(!c||c.i!==-1||c.rosterOnly||!Number.isSafeInteger(now))return -1;
    const {team,index,raw,gear}=c;
    if(!Number.isInteger(team)||team<0||team>3||!Number.isInteger(index)||index<0||index>5||
       s.port.fleetSource[team]!=='observed'||!raw||raw.position!==index||!Array.isArray(gear)||gear.length!==4)return -1;
    const v=resolve(s,team,index);
    if(!v||v.lock!=='main'||raw.name!==v.name||raw.type!==typeOf(v)||raw.level!==v.level+1||raw.level>120||
       !Number.isInteger(v.slots)||v.slots<1||v.slots>4||v.equipped?.length!==v.slots)return -1;
    const same=x=>L.norm(x||'')===L.norm(v.name);
    if(s.port.ships.filter(r=>same(r.name)).length!==1||cards.some((other,j)=>j!==k&&same(other.raw?.name)))return -1;
    const prior=lastMounts(v,team,index),old=H.durability(v.sighting?.hp),hp=H.durability(raw.hp);
    if(!prior||!hp||!old||old.split('/')[1]!==hp.split('/')[1]||!Number.isSafeInteger(v.sighting.at)||
       now<v.sighting.at||now-v.sighting.at>86400000)return -1;
    const frames=raw.outfit;
    if(!Array.isArray(frames)||frames.length<2||!frames.slice(0,2).every(row=>Array.isArray(row)&&row.length===4&&
       row.every((slot,j)=>slot?.on===(j<v.slots))))return -1;
    let agreement=false;
    const available=v.equipped.slice();
    for(let j=0;j<gear.length;j++){
      const name=gear[j];
      if(name===null)continue;
      const n=available.indexOf(name);
      if(j>=v.slots||!ownedTitle(name)||n<0||prior[j]&&prior[j]!==name)return -1;
      if(prior[j]===name)agreement=true;
      available.splice(n,1);
    }
    return agreement?s.port.ships.indexOf(v):-1;
  }
  const currentKit=ship=>Array.from({length:slotsOf(ship)},(_,j)=>ship.equipped?.[j]||'');
  function reserved(p,ship){
    const rec=p.kitPlans?.find(v=>v.name===ship.name);
    return rec&&JSON.stringify(rec.before)===JSON.stringify(currentKit(ship))?rec:null;
  }
  function reserveKit(s,row,role){
    const ship=s.port.ships[row.i];
    if(!ship||!roles.includes(role)||row.protected||row.name!==ship.name||ship.lock!=='main'||!ship.slots||
       ship.slots!==row.slots.length||!ownHull(ship.name))throw Error('请先确认上锁主力、装备槽和已有配装');
    const fresh=row.party?focus(s,row.party,role).first:fit(s,[row.i],role,Date.now(),row.i).rows[0];
    if(fresh?.i!==row.i||fresh.protected)throw Error('本队配装需求已变，请重新推荐');
    if(!fresh||!row.slots.every((slot,j)=>slot.name===fresh.slots[j].name&&slot.old===fresh.slots[j].old))throw Error('可用装备有变化，请重新推荐');
    const before=currentKit(ship),gear=row.slots.map(x=>x.name);
    if(!gear.some((v,i)=>v&&v!==before[i]))throw Error('当前没有可替换的闲置装备');
    s.port.kitPlans=s.port.kitPlans.filter(r=>r.name!==ship.name);
    s.port.kitPlans.push({name:ship.name,role,at:Date.now(),gear,before});
  }
  const ownHull=name=>Object.prototype.hasOwnProperty.call(C.shipNames,name);
  function fit(s,indices,goal='均衡',now=Date.now(),revisit=-1){
    const p=s.port,stock={...p.gear},rows=[],missing=[],warnings=[];
    const {active,unique}=H.availability(p,now);
    const uncertain=protectNewHolders(p,stock);
    const holds={},takenBy=new Map();
    for(const saved of p.kitPlans||[]){
      const ship=p.ships.find(v=>v.lock==='main'&&v.name===saved.name);
      if(!ship||p.ships[revisit]===ship||reserved(p,ship)!==saved)continue;
      saved.gear.forEach((item,n)=>{
        if(!item||item===saved.before[n])return;
        (holds[saved.name]??=[])[n]=stock[item]>0;
        if(stock[item]>0)stock[item]--;
        if(!takenBy.has(item))takenBy.set(item,new Set());
        takenBy.get(item).add(ship.name+'（已预留）');
      });
    }
    const pool=Object.keys(stock).filter(n=>stock[n]>0);
    const owned=new Set([...Object.keys(p.gear).filter(n=>p.gear[n]>0),...Object.keys(p.mounted).filter(n=>p.mounted[n]>0)]);
    for(const v of p.ships)for(const name of v.equipped||[])owned.add(name);
    const seen=new Set(),party=[],needs=new Map();
    for(const i of new Set(indices)){
      const ship=p.ships[i];
      if(!ship||party.length>=6)continue;
      if(!active(ship)||ship.lock!=='main'||!unique(ship)||seen.has(ship.name)){
        warnings.push(ship.name+' · 占用中或主力身份未确认，已跳过');continue;
      }
      seen.add(ship.name);
      const type=typeOf(ship),criteria=roleList(ship,goal),slots=[];
      if(!ship.slots)warnings.push(ship.name+' · 暂按 '+slotsOf(ship)+' 格试排，请核对实际槽数');
      if(!criteria.length)warnings.push(ship.name+' · 特殊舰种，请按游戏适配表手动配置');
      const current=currentKit(ship),plan=i===revisit?null:reserved(p,ship);
      const frozen=i!==revisit&&(ship.keepKit||ship.verifiedGear||!!plan);
      party.push({ship,i,type,criteria,slots,current,plan,frozen});
      if(!frozen)current.forEach((name,j)=>{
        const kind=criteria[j]?.[0];
        if(kind&&C.gear[name]?.[0]!==kind)needs.set(kind,(needs.get(kind)||0)+1);
      });
    }
    for(const {ship,i,type,criteria,slots,current,plan,frozen} of party){
      for(let j=0;j<current.length;j++){
        const old=current[j],rule=criteria[j];
        if(!rule){
          slots.push({old,name:old,source:old?'原装':'待定',kind:'需核对',stat:''});continue;
        }
        const [kind,stat]=rule;
        const good=name=>name&&C.gear[name]?.[0]===kind;
        const free=pool.filter(name=>stock[name]>0&&good(name)).sort((a,b)=>score(b,stat)-score(a,stat));
        const needed=needs.get(kind)||0,fill=!frozen&&!good(old);
        if(fill)needs.set(kind,needed-1);
        // Keep at least one compatible spare per unfilled role before replacing a working item.
        const best=fill||free.reduce((n,k)=>n+stock[k],0)>needed?free[0]:null;
        const preferred=[...owned].filter(good)
          .sort((a,b)=>score(b,stat)-score(a,stat))[0]||'';
        const owners=preferred?[...holders(p,preferred),...(takenBy.get(preferred)||[])]:[];
        if(uncertain.includes(preferred)&&!warnings.includes(preferred+' · 新识别到实装，需重新核对闲置数量'))
          warnings.push(preferred+' · 新识别到实装，需重新核对闲置数量');
        const ideal=byType.get(kind)?.slice().sort((a,b)=>score(b.name,stat)-score(a.name,stat))[0]?.name||'';
        if(frozen){
          const kept=plan?.gear[j]||old,valid=kept===old||holds[ship.name]?.[j];
          if(!valid)warnings.push(ship.name+' · 预留库存有变化，需重新核对');
          // A protected slot only shows a possible upgrade. It never claims that copy.
          const upgrade=free[0]&&good(kept)&&score(free[0],stat)>score(kept,stat)?free[0]:'';
          slots.push({old,name:kept,stat,kind,ideal,preferred,owners,upgrade,
            source:!valid?'待核对':kept===old?'保留':'已预留'});
          continue;
        }
        let name=good(old)?old:'',source=name?'原装':'待补';
        if(best&&(!name||score(best,stat)>score(name,stat))){
          name=best;stock[name]--;source='库存';
          if(!takenBy.has(name))takenBy.set(name,new Set());
          takenBy.get(name).add(ship.name+'（本次计划）');
        }
        if(!name){missing.push({ship:ship.name,j,kind,stat});if(old){name=old;source='待核对'}}
        const delta=source==='库存'&&good(old)?(C.gear[name][1][stat]||0)-(C.gear[old][1][stat]||0):null;
        slots.push({old,name,kind,stat,source,delta,preferred,ideal,owners});
      }
      rows.push({i,name:ship.name,type,level:ship.level,slots,protected:!!frozen,trained:status(ship).trained});
    }
    return {rows,stock,warnings,missing};
  }
  function focus(s,indices,role='均衡',preferred=-1,now=Date.now()){
    const valid=[...new Set(indices)].filter(i=>s.port.ships[i]).slice(0,6);
    const order=valid.includes(preferred)?[preferred,...valid.filter(i=>i!==preferred)]:valid;
    const result=fit(s,order,role,now);
    const first=result.rows.find(r=>!r.protected&&r.slots.some(slot=>slot.source==='库存'))||null;
    if(first)first.party=order;
    return {...result,first};
  }
  function duplicates(s,now=Date.now()){
    const p=s.port,groups={train:[],ready:[],collect:[],protected:[]};
    const {active,unique}=H.availability(p,now);
    p.ships.forEach((ship,i)=>{
      const rule=torpedoes[ship.name];
      const protect=why=>groups.protected.push({name:ship.name,i,why});
      if(ship.lock!=='copy')return protect(ship.lock==='main'?'锁定主力':'锁定待确认');
      if(!rule?.cost)return protect('未收录改造产物');
      if(!unique(ship))return protect('没有唯一锁定主力');
      if(!ship.trainCopy)return protect('尚未指定为临时培养');
      if(!active(ship))return protect('占用或修理中');
      if(!['no','yes'].includes(ship.refit))return protect('改造状态未确认');
      const [level,cores,...values]=rule.cost;
      const materialGaps=values.map((n,k)=>n&&p.stocks[k]===null?null:Math.max(0,n-(p.stocks[k]||0)));
      const coreGap=p.cores[4]===null?null:Math.max(0,cores-p.cores[4]);
      const row={i,name:ship.name,level,current:ship.level,need:Math.max(0,level-ship.level),cores,coreGap,materialGaps,
        affordable:coreGap===0&&materialGaps.every(x=>x===0),values,gift:rule.gift};
      groups[ship.refit==='yes'?'collect':row.need?'train':'ready'].push(row);
    });
    groups.train.sort((a,b)=>a.need-b.need||a.cores-b.cores||a.i-b.i);
    groups.ready.sort((a,b)=>Number(b.affordable)-Number(a.affordable)||a.cores-b.cores);
    return groups;
  }
  function lineup(s,code,now=Date.now()){
    const p=s.port,m=L.mapBy(code);
    if(!m)throw Error('未知海域');
    const {active,unique}=H.availability(p,now);
    let pool=p.ships.map((ship,i)=>({...ship,i,type:typeOf(ship)})).filter(x=>x.lock==='main'&&unique(x)&&active(x)&&x.type!=='未指定');
    pool.sort((a,b)=>b.level-a.level||Number(status(b).trained)-Number(status(a).trained)||a.i-b.i);
    const warnings=[],ships=[];
    const need=(types,n)=>{
      while(ships.length<6&&n>0){
        const j=pool.findIndex(v=>types.includes(v.type));
        if(j<0)break;
        ships.push(pool.splice(j,1)[0]);n--;
      }
      return n;
    };
    const sub=Object.values(m.enemies).some(e=>e.潜艇);
    const cond=p.shipGoal==='压制'&&m.suppress!=='无'?m.suppress:'';
    const taskForce=!cond&&['2-6','7-4','7-5'].includes(code);
    if(taskForce){
      // First-clear draft, not a claim that suppression conditions are mandatory.
      const rank=v=>{
        const kinds=Array.from(v.equipped||[],name=>C.gear[name]?.[0]);
        const match=v.type==='驱逐'||v.type==='轻巡'?kinds.some(k=>['声纳','反潜装备'].includes(k)):
          aviation.includes(v.type)?kinds.some(k=>['常规轰炸机','攻击机'].includes(k)):kinds.includes('大型主炮');
        return (v.level>=Math.min(75,Number(code.split('-')[0])*9+12)?100:0)+
          (status(v).filled?30:0)+(match?12:0)+(v.type==='战巡'&&v.name==='胡德'?8:0);
      };
      const scores=new Map(pool.map(v=>[v,rank(v)]));
      pool.sort((a,b)=>scores.get(b)-scores.get(a));
      if(need(['战巡'],1))warnings.push('缺少可用的战巡旗舰，先核对其他路线');
      if(need(['战列'],2))warnings.push('两艘战列尚未配齐');
      if(need(['驱逐','轻巡'],1))warnings.push('缺少反潜护卫');
      if(need(code==='2-6'?['航母','装母']:['航母'],2))warnings.push('双航母未配齐，先核对制空');
      if(code==='7-4')warnings.push('本图有循环航线，请核对已开放的分支');
    }
    const eq=cond.match(/^(驱逐|轻巡|重巡|战巡|战列|航母|轻母|潜艇)([=≥])(\d+)$/);
    if(eq){
      const lack=need([eq[1]],+eq[3]);
      if(lack)warnings.push('压制要求 '+cond+'，缺少 '+lack+' 艘'+eq[1]);
    }else if(cond)warnings.push('请检查压制条件 '+cond);
    if(!taskForce&&(!eq||eq[2]!=='='||+eq[3]!==6)){
      if(sub&&!ships.some(v=>['驱逐','轻巡','轻母'].includes(v.type)))need(['驱逐','轻巡','轻母'],1);
      for(const [types,n] of [[aviation,2],[['战列','战巡'],2],[['驱逐','轻巡','重巡'],1]]){
        need(types,n-ships.filter(x=>types.includes(x.type)).length);
      }
      need(['战列','战巡','重巡','轻巡','驱逐','航母','轻母','装母','航战','导驱','导巡'],6-ships.length);
    }
    if(sub&&!ships.some(x=>['驱逐','轻巡','轻母'].includes(x.type)))warnings.push('有潜艇节点，请核对是否需要反潜');
    if(ships.length<6)warnings.push('仅有 '+ships.length+' 艘符合，保留空位');
    if(code.startsWith('10-'))warnings.push('第十章只能手动推图');
    const draft=fit(s,ships.map(x=>x.i),sub?'反潜':'均衡',now);
    return {ships,code,draft,warnings:[...warnings,...draft.warnings]};
  }
  const compared={制空:[aa],轰炸:[dive],鱼雷机:[torp],反潜:[sonar,asw],
    炮击:[['大型主炮','火力'],shell],导弹:[['反舰导弹','火力']]};
  // Compare like for like. Absence of a known baseline cannot establish a gain.
  function upgrades(s,role,target=-1,now=Date.now()){
    const rules=compared[role]||[],ship=s.port.ships[target];
    const allowed=ship?roleList(ship,role).map(r=>r[0]):null;
    const live=Object.keys(s.port.quotes).filter(id=>id.startsWith('战利品|')&&
      L.quote(s,id,now)?.left>0&&L.exchangeRoom(s,id,now)&&!s.wish[id]);
    if(!live.length||!rules.length)return [];
    const spare=(s.bank.战利品||0)-L.budget(s,'战利品',now).cost;
    const items=live.map(id=>({id,name:id.slice(4),price:s.port.quotes[id].price,item:canon(id.slice(4))}));
    const result=[];
    for(const [kind,stat] of rules){
      if(allowed&&!allowed.includes(kind))continue;
      const choices=items.filter(x=>C.gear[x.item]?.[0]===kind&&C.gear[x.item][1][stat]>0);
      if(!choices.length)continue;
      let best;
      for(const {name,stats} of byType.get(kind)||[]){
        const value=stats[stat];
        if(!Number.isFinite(value)||value<=0||best&&value<best.value)continue;
        const n=count(s,name);
        if(n.total&&(!best||value>best.value||n.idle>best.idle))best={name,value,...n};
      }
      if(!best)continue;
      const options=choices.map(x=>{
        const value=C.gear[x.item][1][stat];
        return {...x,kind,stat,value,best,gain:value-best.value,afford:spare>=x.price};
      }).filter(x=>x.gain>0).sort((a,b)=>a.price-b.price||b.gain-a.gain);
      // Keep tradeoffs. A higher price must improve the selected attribute.
      let gain=0,price=0;
      for(const x of options){
        if(x.gain<gain||x.gain===gain&&x.price>price)continue;
        gain=x.gain;price=x.price;
        result.push(x);
      }
    }
    return result.sort((a,b)=>Number(b.afford)-Number(a.afford)||b.gain/b.price-a.gain/a.price);
  }
  function exchange(s,role,target=-1,now=Date.now(),measured=false){
    const ship=s.port.ships[target],want=ship?roleList(ship,role):[];
    const certain=R.summary(s,now).filter(a=>['gear','ships'].includes(a.id)).every(a=>a.state==='ready');
    const candidates=[],seen=new Set(),coin='战利品';
    const add=(name,why)=>{
      const id=coin+'|'+name,row=L.listing(s,id,now),item=canon(name),gear=C.gear[item];
      if(!row||!gear||seen.has(id)||count(s,item).total||(s.wish[id]||0)||!L.exchangeRoom(s,id,now)||measured&&!L.quote(s,id,now))return;
      const rule=want.find(r=>r[0]===gear[0]);
      if(ship&&!rule)return;
      const stat=rule?.[1];
      if(ship){
        const filled=(ship.equipped||[]).filter(n=>C.gear[n]?.[0]===gear[0]);
        if(filled.length>=want.filter(v=>v[0]===gear[0]).length&&filled.every(n=>score(n,stat)>=score(item,stat)))return;
      }
      seen.add(id);
      const detail=(ship?ship.name+' · '+gear[0]+' · ':'')+why+(certain?'':' · 库存未核对齐');
      candidates.push([...row,detail]);
    };
    for(const [n,why] of G.priorities[role]||[])add(n,why);
    if(ship){
      for(const [kind,stat] of want){
        const options=[...C.shop.map(x=>x[2]),...Object.keys(s.port.quotes).map(id=>id.split('|')[1])].filter(n=>C.gear[canon(n)]?.[0]===kind)
          .sort((a,b)=>score(canon(b),stat)-score(canon(a),stat));
        for(const name of options.slice(0,2))add(name,'优先比较'+stat);
      }
    }
    return candidates.sort((a,b)=>Number(b[3]<=s.bank[coin])-Number(a[3]<=s.bank[coin])).slice(0,6);
  }
  function audit(s,now=Date.now()){
    const certain=R.summary(s,now).filter(a=>['gear','ships'].includes(a.id)).every(a=>a.state==='ready');
    const plans=s.fleets.flatMap(team=>team.flatMap(v=>v.gear.split(/[、,，]/))).filter(x=>x);
    const keep=new Set([...s.favorites,...plans,...G.chestGear.map(x=>canon(x.item)),gift]);
    return Object.keys(s.port.gear).filter(n=>s.port.gear[n]>0).map(name=>{
      const {idle,used}=count(s,name),[kind,stats]=C.gear[name];
      const competitive=(byType.get(kind)||[]).some(r=>r.name!==name&&s.port.gear[r.name]>0&&Object.entries(stats).length>0&&
        Object.entries(stats).every(([k,n])=>typeof n==='number'?(r.stats[k]||0)>=n:r.stats[k]===n)&&
        Object.entries(stats).some(([k,n])=>typeof n==='number'&&(r.stats[k]||0)>n));
      const why=keep.has(name)?'收藏、改造来源或编队在用':sale.has(name)?'商店装备':used?'同款已装备':!certain?'先核对完整库存':!competitive?'尚无明确面板替代':'已有更高面板的同类装备';
      const lock=s.port.gearLocks?.[name]||'unknown',rare=window.ARSENAL?.gear[name]?.stars>=5;
      const protect=lock!=='open'||rare||keep.has(name)||sale.has(name)||!!used||!competitive||!certain;
      const reason=lock==='locked'?'已锁定，保留':lock==='unknown'?'锁标待核对':rare?'高稀有度，核对来源后保留':why;
      return {name,idle,used,why:reason,keep:protect,excess:protect?0:Math.max(0,idle-6)};
    }).sort((a,b)=>b.excess-a.excess||b.idle-a.idle);
  }
  const origins={manual:'手配 DIY',observed:'游戏识别',suggested:'推图推荐',training:'养成推荐',preset:'参考队'};
  const purposes=['主力演习','推图','自由编成','潜艇养成'];
  const opponents={mixed:'常规混编',carriers:'全航母、装母，无反潜',air:'航空为主，有护卫',sub:'潜艇为主'};
  function knownTeam(s,i,{main,active}){
    const names=s.fleets[i].map(x=>x.ship.trim()).filter(Boolean);
    const ships=names.map(n=>main.get(L.norm(n)));
    const issue=!names.length?'空队':new Set(names.map(L.norm)).size!==names.length?'有同名舰':
      ships.some(v=>!v)?'需核对唯一上锁舰':ships.some(v=>!active(v))?'有舰船正在休整或占用':'';
    return {names,ships,issue};
  }
  function huntTeams(s,code,node,now=Date.now()){
    if(!(code==='6-2'&&['A','B'].includes(node)||code==='7-2'&&node==='A'))return [];
    const teams=[],availability=H.availability(s.port,now);
    for(const [i,rows] of s.fleets.entries()){
      const {names,ships,issue}=knownTeam(s,i,availability);
      if(!names.length)continue;
      const source=s.port.fleetSource[i];
      const base={team:i+1,source:origins[source],match:false,total:null,candidate:false};
      if(issue){teams.push({...base,why:issue});continue}
      const types=ships.map(typeOf);
      if(ships.some(x=>!Number.isInteger(x.level)||x.level<1)||rows.slice(0,ships.length).some(x=>!x.ship.trim())){
        teams.push({...base,why:'需核对舰位和等级'});continue;
      }
      const total=ships.reduce((n,v)=>n+v.level,0);
      const cruisers=types.filter(x=>x==='重巡').length;
      const match=code==='7-2'?cruisers>=2:node==='A'?total>=400:total>=300&&total<400;
      const why=!match?(code==='7-2'?'重巡不足 2 艘':node==='B'&&total>=400?'也满足 A 点，优先换队':'总等级不足'):
        types.every(x=>['潜艇','炮潜'].includes(x))?'敌方有反潜威胁，慎用纯潜艇':
        code==='7-2'&&!types.some(x=>['轻巡','轻母','驱逐','雷巡','防驱','航巡'].includes(x))?'缺少反潜舰':
        source!=='observed'?'草案，需核对游戏编队':'';
      teams.push({...base,total,match,candidate:!why,why:why||'可核对出战'});
    }
    return teams;
  }
  function exercise(s,enemy='mixed',now=Date.now()){
    const p=s.port,availability=H.availability(p,now);
    const teams=s.fleets.map((rows,i)=>{
      const {names,ships,issue}=knownTeam(s,i,availability);
      const row={team:i+1,source:origins[p.fleetSource[i]],role:purposes[i],ready:false,names,why:issue};
      if(issue)return row;
      const types=ships.map(typeOf);
      const allSub=types.every(x=>['潜艇','炮潜'].includes(x));
      const escort=types.filter(x=>['驱逐','轻巡','轻母','防驱','雷巡','航巡'].includes(x)).length;
      const heavy=types.filter(x=>['战列','战巡','航母','装母'].includes(x)).length;
      if(enemy==='sub'&&!escort)return {...row,why:'缺少可反潜的舰种'};
      if(allSub&&enemy!=='carriers')return {...row,why:'纯潜艇队需先核对敌方反潜能力'};
      const formation=enemy==='sub'?'单横阵':enemy==='air'&&!allSub?'轮型阵':'单纵阵';
      const level=ships.reduce((n,v)=>n+v.level,0);
      const score=level+ships.length*15+(enemy==='sub'?escort*100:heavy*22)+(allSub?1500:0);
      const why=allSub?'对方缺少常规反潜能力，可练潜艇。核对特殊技能':
        enemy==='sub'?'有 '+escort+' 艘反潜候选，核对声纳、深弹或反潜机':
        enemy==='air'?'航空威胁较高，优先防空。请检查防空装备':'综合舰种、舰数和等级推荐';
      return {...row,ready:true,formation,score,why};
    });
    return {teams,best:teams.filter(x=>x.ready).sort((a,b)=>b.score-a.score)[0]||null};
  }
  function trainingTeam(s,now=Date.now(),role='均衡'){
    const taken=new Set(s.fleets.filter((_,i)=>i!==s.fleetIndex).flat().map(v=>L.norm(v.ship)));
    const p=s.port,priority=s.training.map(L.norm);
    const {active,unique}=H.availability(p,now);
    const rank=n=>{const i=priority.indexOf(L.norm(n));return i<0?Infinity:i};
    const pool=p.ships.map((v,i)=>({...v,i})).filter(v=>v.lock==='main'&&v.level<120&&
      !taken.has(L.norm(v.name))&&!s.trained.includes(v.name)&&unique(v)&&active(v)&&typeOf(v)!=='未指定');
    const lead=pool.sort((a,b)=>rank(a.name)-rank(b.name)||b.level-a.level)[0];
    const chosen=pool.filter(v=>['潜艇','炮潜'].includes(typeOf(v))===['潜艇','炮潜'].includes(lead&&typeOf(lead))).slice(0,6);
    const out=fit(s,chosen.map(v=>v.i),role,now);
    out.warnings.unshift('优先用养成清单，其次选接近目标等级的上锁舰。旗舰在前，水面与潜艇分开，不动其他三队。');
    return out;
  }
  return {gift,torpedoes,roles,typeOf,slotsOf,roleList,status,count,holders,resolve,matchFleet,levelCandidate,observeMounts,lastMounts,lastHP,mountName,readMounts,reserved,reserveKit,fit,focus,duplicates,lineup,upgrades,exchange,audit,origins,purposes,opponents,huntTeams,exercise,trainingTeam};
})(window.CATALOG,window.GUIDE,window.Harbor,window.Lex,window.PortReader);
