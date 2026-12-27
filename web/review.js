'use strict';
// Advice only. This module cannot send clicks, change the roster, or authorize recycling.
window.DockReview=(function(A,C,H,L,R){
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const keys={main:'上锁保留',hold:'先核对',train:'练级取装',collect:'核对装备',feed:'强化候选',salvage:'分解候选'};
  const canon=n=>A.aliases[n]||R.lookupGear(n)||n;
  const store=new Set(C.shop.map(x=>canon(x[2])));
  const names=new Map();
  const variants=new Map();
  const special=new Set();
  const sources=new Map();
  const initial=new Map();
  for(const [name,hull] of Object.entries(A.hulls)){
    for(const n of new Set(hull.gear))initial.set(n,(initial.get(n)||0)+1);
    if(hull.stars<=4)for(const n of new Set(hull.gear))sources.set(n,(sources.get(n)||0)+1);
    const k=L.norm(name.split('(')[0]);
    variants.set(k,[...(variants.get(k)||[]),name]);
    names.set(L.norm(name),name);
    if(hull.retro){
      if(hull.retro.name!==name)names.set(L.norm(hull.retro.name),name);
      for(const x of hull.retro.gear)if(!hull.gear.includes(x))special.add(x);
    }
  }
  // A common starter item can also be reissued when another hull is retrofitted.
  for(const n of special)if(A.gear[n].stars<=3&&sources.get(n)>=4)special.delete(n);
  function identify(v){
    const k=L.norm(v.name);
    if(names.has(k)){
      const name=names.get(k);
      if([C.shipNames[name],C.retros[name]].includes(v.type))return name;
    }
    const choices=(variants.get(k)||[]).filter(n=>[C.shipNames[n],C.retros[n]].includes(v.type));
    return choices.length===1?choices[0]:'';
  }
  const best=items=>items.slice().sort((a,b)=>A.gear[b].stars-A.gear[a].stars)[0];
  const rating=name=>A.gear[name]?.stars||0;
  function hulls(s,now=Date.now()){
    const p=s.port,ids=p.ships.map(identify),main=new Map();
    const resting=new Set(H.baths(p,now).filter(x=>x.remaining>0).map(x=>x.name));
    const drafted=new Set(s.fleets.flatMap(rows=>rows.map(x=>x.ship)).filter(Boolean));
    const reserved=new Set();
    const byName=new Map();
    for(const group of p.sharedMounts||[]){
      if(!byName.has(group.ship))byName.set(group.ship,[]);
      byName.get(group.ship).push(group);
    }
    const preferred=new Map();
    for(let i=0;i<p.ships.length;i++){
      const ship=p.ships[i],id=ids[i],previous=preferred.get(id);
      if(!id||ship.lock!=='copy'||ship.refit==='yes'||ship.busy)continue;
      if(!previous||ship.level>previous.level)preferred.set(id,ship);
    }
    ids.forEach((id,i)=>{if(id&&p.ships[i].lock==='main')main.set(id,(main.get(id)||0)+1)});
    return p.ships.map((ship,i)=>{
      const name=ids[i],facts=A.hulls[name],r=facts?.retro;
      const changed=ship.refit==='yes'||(r&&name!==r.name&&ship.name===r.name);
      const base=changed?r:facts;
      const start=base?.gear||[],reward=(r?.gear||[]).filter(x=>!facts.gear.includes(x));
      const important=start.filter(n=>store.has(n)||rating(n)>=4||special.has(n));
      const prize=best(reward);
      const priority=prize&&C.gear[prize]?.[0]==='潜艇鱼雷'&&rating(prize)>=5?(rating(prize)===6?'彩鱼雷':'金鱼雷'):'';
      const need=r?Math.max(0,r.level-ship.level):0;
      const shared=byName.get(name)||byName.get(ship.name)||[];
      const row=(key,why)=>({key,why,i,name:ship.name,canonical:name,ship,base,start,r,reward,need,prize,priority,important,shared});
      if(ship.lock==='main')return row('main',main.get(name)>1?'同名多艘上锁，全部保留':'已上锁，保留主力');
      if(ship.lock!=='copy')return row('hold','锁定状态未核实');
      if(!facts||!base)return row('hold','舰名、型号或舰种需要核对');
      if(main.get(name)!==1)return row('hold',main.has(name)?'同型多艘上锁，先核对身份':'未找到上锁的同型舰，按唯一舰保护');
      if(ship.busy||resting.has(ship.name))return row('hold','正在出勤或修理');
      if(ship.equipped?.some(Boolean))return row('collect','先核对舰上现有装备，保留有用装备');
      if(changed)return row('collect','已改造，核对改造赠装是否已入库及上锁');
      if(r&&ship.refit!=='no'&&ship.level>=r.level)return row('hold','等级已达标，先核对改造状态');
      const idle=prize?p.gear[prize]||0:0,kept=prize&&reserved.has(prize);
      const designated=priority||ship.trainCopy;
      if(r&&prize&&(designated||((rating(prize)>=5||store.has(prize))&&idle<6&&!kept&&preferred.get(name)===ship))){
        reserved.add(prize);
        return row('train',(need?'再练 '+need+' 级':'改造等级已达标')+'，改造需要 '+r.cores+' 个'+r.core+'核心');
      }
      if(ship.trainCopy||ship.level>1)return row('hold','已投入练度或指定培养，保留');
      if(drafted.has(ship.name))return row('hold','编队中有同名舰，需核对身份');
      if(shared.some(({name:n})=>store.has(n)||rating(n)>=4||special.has(n)||p.gearLocks[n]==='locked'||s.favorites.includes(n)))
        return row('collect','同名舰上有需保留的装备，先核对所在舰及装备锁');
      const stock=idle>=6?prize+' 已闲置 '+idle+' 件。':kept?'同种改造装备已有备选。':'';
      if(important.length)return row('collect',stock+'核对初始装备，确认已卸下并保留所需件数');
      if(facts.stars>=5)return row('hold','高稀有度副本，先核对获取途径');
      if(prize&&rating(prize)>=4&&idle<6&&!kept&&preferred.get(name)===ship){
        reserved.add(prize);
        return row('hold','先留 1 艘备选，改造可得 '+prize);
      }
      const benefit=base.feed.reduce((a,b)=>a+b,0);
      return benefit>=24||base.feed[1]>=8||base.feed[3]>=8?
        row('feed',stock+'可补主力强化缺口，实际需求以强化页为准'):
        row('salvage',stock+'强化收益较低，确认无在用装备和养成需求后再考虑');
    });
  }
  function equipment(s){
    const p=s.port,rows=[],used=new Map(),wanted=new Set(s.favorites.map(canon));
    for(const v of p.ships)for(const n of v.equipped||[])if(n)used.set(n,1+(used.get(n)||0));
    for(const team of s.fleets)for(const v of team)if(v.gear)for(const n of v.gear.split(/[、，,]/))wanted.add(canon(n.trim()));
    for(const k of Object.keys(s.wish))if(s.wish[k]>0)wanted.add(canon(k.split('|')[1]));
    for(const name of new Set([...Object.keys(p.gear),...Object.keys(p.inventory),...Object.keys(p.mounted),...used.keys()])){
      const idle=own(p.gear,name)?p.gear[name]:null,wear=Math.max(p.mounted[name]||0,used.get(name)||0);
      const total=own(p.inventory,name)?p.inventory[name]:null;
      if(!idle&&!wear&&!total)continue;
      const stars=rating(name),lock=p.gearLocks[name]||'unknown';
      const shop=store.has(name);
      const mismatch=total!==null&&wear+(idle||0)>total;
      let why=shop?'兑换装备，建议永久上锁':lock==='locked'?'已锁定，保留':
        wanted.has(name)?'收藏、愿望或编队所需':!stars?'未核对装备来源':stars>=6?'彩装，优先保护':
        special.has(name)?'改造可得，先核对替代成本':stars>=5?'金装，先比较同类用途和可获取性':
        !sources.has(name)?'缺少常见初始来源，先保留':
        mismatch?'持有数与分配记录冲突，需复查':lock!=='open'?'尚未核实锁标':idle===null?'未核实空闲数量':'保留 6 件空闲备用';
      const excess=why==='保留 6 件空闲备用'?Math.max(0,idle-6):0;
      const protect=shop||stars>=6||wanted.has(name);
      const reserve=Math.max(24,wear),origins=initial.get(name)||0;
      const goldReview=stars===5&&origins>=5&&!protect&&lock==='open'&&!mismatch&&idle>reserve?idle-reserve:0;
      if(goldReview)why=origins+' 种舰船初始携带。建议另留 '+reserve+' 件闲置，余 '+goldReview+' 件核对用途和再获取难度';
      rows.push({name,stars,lock,shop,idle,wear,total,excess,why,mismatch,protect,reserve,goldReview,origins});
    }
    return rows.sort((a,b)=>Number(b.protect&&b.lock!=='locked')-Number(a.protect&&a.lock!=='locked')||b.excess-a.excess||b.goldReview-a.goldReview||b.stars-a.stars||a.name.localeCompare(b.name,'zh'));
  }
  return {hulls,equipment,identify,keys,canon,rating};
})(window.ARSENAL,window.CATALOG,window.Harbor,window.Lex,window.PortReader);
