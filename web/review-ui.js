'use strict';
(function(D){
  const {S,V,L,$,esc,btn,act,tag,select,search,modal,empty,note,on,action,refresh,toast}=UI;
  const counts=(rows,k)=>rows.filter(v=>v.key===k).length;
  const gearLocks={locked:'已锁定',open:'未锁定',unknown:'锁标待核对'};
  const labels={train:'练级取装',collect:'先看装备',hold:'先核对',feed:'强化候选',salvage:'分解候选',main:'上锁保留'};
  function items(row){
    const fmt=n=>n+'（'+D.rating(n)+' 星）';
    const tips=[];
    if(row.shared.length)tips.push('同名舰合计 · '+row.shared.map(x=>x.name+' × '+x.qty).join('、')+'。归属待核对。');
    if(row.key!=='main'&&row.start.length)tips.push((row.ship.refit==='yes'?'改后标配':'初始可能携带')+' · '+row.start.map(fmt).join('、'));
    if(row.r&&row.reward.length&&row.ship.refit!=='yes'){
      tips.push('改造至 Lv.'+row.r.level+' · '+row.reward.map(fmt).join('、'));
    }
    if(['feed','salvage'].includes(row.key)&&row.base){
      const q=row.key==='feed',v=q?row.base.feed:row.base.breakdown;
      tips.push((q?['火力','鱼雷','装甲','对空']:L.resources).map((k,i)=>k+' '+v[i]).join(' · '));
    }
    return tips.map(t=>' <small>'+esc(t)+'</small>').join('');
  }
  function rowShip(v){
    const s=v.ship;
    return `<button data-hull="${v.i}" class="review-entry">
      <span class="review-head"><b>${esc(s.name)} · Lv.${s.level}</b>
      ${tag(v.priority&&v.key==='train'?v.priority:labels[v.key],v.key==='train'?'blue':v.key==='main'?'green':'')}</span>
      <span class="review-sub">#${v.i+1} · ${esc(s.type)} · ${esc(v.why)}</span>${items(v)}</button>`;
  }
  function rowGear(v){
    const needLock=v.protect&&v.lock==='open';
    return `<button class="review-entry" data-stock="${esc(v.name)}">
      <span class="review-head"><b>${esc(v.name)}</b>${tag(needLock?'建议上锁':gearLocks[v.lock],needLock?'gold':v.lock==='locked'?'green':'')}</span>
      <span class="review-sub">${v.stars||'—'} 星 · 闲置 ${v.idle??'待核对'} · 已登记上舰 ${v.wear}${v.total===null?'':' · 持有 '+v.total}</span>
      <small>${esc(v.why)}${v.excess?' · 备用外 '+v.excess+' 件待复核':''}</small></button>`;
  }
  function refreshRows(){
    const ship=V.reviewView==='ships',filter=$('review-filter').value,q=$('review-query').value;
    const rows=ship?D.hulls(S):D.equipment(S);
    const tests={protect:v=>v.protect&&v.lock!=='locked',shop:v=>v.shop,excess:v=>v.excess>0,gold:v=>v.goldReview>0,
      locked:v=>v.lock==='locked',unknown:v=>v.lock==='unknown',train:v=>v.key==='train',
      shared:v=>v.shared?.length,torpedo:v=>v.key==='train'&&v.priority};
    const filtered=rows.filter(v=>(!q||L.matching([v.name,v.canonical,...(v.reward||[]),...(v.start||[]),...(v.shared||[]).map(x=>x.name),v.priority].join(' '),q))&&
      (filter==='all'||(tests[filter]?tests[filter](v):v.key===filter)));
    if(ship)filtered.sort((a,b)=>Object.keys(labels).indexOf(a.key)-Object.keys(labels).indexOf(b.key)||
      (a.key==='train'?Number(!a.priority)-Number(!b.priority)||a.need-b.need||a.r.cores-b.r.cores:0)||b.ship.level-a.ship.level||a.i-b.i);
    const cap=V.reviewLimit;
    $('review-rows').innerHTML=`<p class="muted">${filtered.length} ${ship?'艘':'种'} · 点一行核对本机档案</p>`+
      (filtered.slice(0,cap).map(ship?rowShip:rowGear).join('')||empty(rows.length?'这个分类暂无记录':'先识别港区或登记库存','Layers'))+
      (filtered.length>cap?act('reviewMore','再显示 24 条','ChevronDown','btn secondary full'):'');
  }
  function open(view='ships'){
    const ship=view==='ships',rows=ship?D.hulls(S):D.equipment(S);
    V.reviewView=view;V.reviewLimit=24;
    const candidates=ship?rows.filter(x=>x.key==='train'&&x.priority==='彩鱼雷'&&!x.ship.trainCopy&&x.ship.refit==='no'&&UI.C.refits[x.canonical]):[];
    const list=ship?[['all','全部舰船'],['torpedo','金 / 彩鱼雷'],['shared','同名舰装备'],...Object.entries(labels).map(([k,v])=>[k,v+' · '+counts(rows,k)])]:
      [['all','全部装备'],['protect','建议核对锁标'],['shop','兑换装'],['locked','已锁定'],['unknown','未知锁标'],['excess','普通装备余量'],['gold','金装多件复核']];
    const intro=ship?'上锁、唯一和不确定的舰船优先保留。初始装备仅供对照，先核对实际携带。强化和分解只列候选。':
      '优先保留兑换装、彩装、已锁和收藏。常见普通装备留 6 件备用。多件金装仅列至少 5 种舰船初始携带的型号，另留 24 件或与上舰数等量，取较大值。请核对实际获取难度，不自动拆解。';
    const top=ship?'上锁 '+counts(rows,'main')+' · 练级取装 '+counts(rows,'train')+' · 先核对 '+counts(rows,'hold'):
      '已锁 '+rows.filter(v=>v.lock==='locked').length+' 种 · 兑换装 '+rows.filter(v=>v.shop).length+' 种 · 待核对锁标 '+rows.filter(v=>v.protect&&v.lock!=='locked').length+' 种';
    modal('舰船与装备整理',`<div class="review-tabs">${act('reviewHull','舰船 · '+S.port.ships.length,'Ship',ship?'btn primary':'btn secondary')}${act('reviewGear','装备 · '+D.equipment(S).length,'Boxes',ship?'btn secondary':'btn primary')}</div>
      <p class="review-totals">${esc(top)}</p>${note(intro)}
      ${!ship&&S.port.pendingGear.length?note('待核型，暂不配装 · '+S.port.pendingGear.map(v=>v.name+' × '+v.qty).join('、'),'TriangleAlert','warm'):''}
      <div class="review-filter">${search('review-query','',ship?'搜舰名或改造产物':'搜装备') }${select('review-filter',list,'all','整理类别')}</div>
      <div id="review-rows"></div>`,
      (candidates.length?act('reviewTorpedoes','列入彩鱼雷培养 · '+candidates.length,'Plus','btn primary'):'')+
      (ship?act('copies','查看轮换队列','Ship','btn secondary'):act('gearStock','查看库存','Boxes','btn secondary')),true);
    refreshRows();
  }
  action('reviewHull',()=>open('ships'));action('reviewGear',()=>open('gear'));
  on('input','#review-query',()=>{V.reviewLimit=24;refreshRows()});
  on('change','#review-filter',()=>{V.reviewLimit=24;refreshRows()});
  action('reviewMore',()=>{V.reviewLimit+=24;refreshRows()});
  action('reviewTorpedoes',()=>{
    const targets=D.hulls(S).filter(x=>x.key==='train'&&x.priority==='彩鱼雷'&&!x.ship.trainCopy&&x.ship.refit==='no'&&UI.C.refits[x.canonical]);
    for(const v of targets)v.ship.trainCopy=true;
    refresh();open('ships');toast('已给 '+targets.length+' 艘副本标注临时培养，仅更新本机档案');
  });
})(window.DockReview);
