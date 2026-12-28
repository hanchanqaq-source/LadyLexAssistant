'use strict';
(function(H,F,R){
  const {L,G,C,S,V,$,esc,ic,btn,act,tag,badge,note,empty,title,panel,link,select,field,num,val,fromNum,check,search,renderers,on,action,toast,save,toggle,close,modal,go,navButton,draw,refresh}=UI;
  const locks={unknown:'锁定待核对',main:'锁定主力',copy:'未锁定副本'};
  const refits={unknown:'未核对',no:'未改造',yes:'已改造',none:'不需要改造'};
  const suggest=(id,items)=>'<datalist id="'+id+'">'+items.map(k=>'<option value="'+esc(k)+'"></option>').join('')+'</datalist>';
  const gearList=suggest('eqLookup',Object.keys(C.gear));
  const shipList=suggest('shipLookup',Object.keys(C.shipNames));
  const text=(id,txt,list,placeholder)=>`<input id="${id}" maxlength="90" list="${list}" autocomplete="off" value="${esc(txt)}" placeholder="${esc(placeholder)}">`;
  function roster(){
    const p=S.port;
    const {active,unique,resting,copies}=H.availability(p);
    const entries=p.ships.map((s,i)=>({s,i,info:F.status(s)})).filter(({s,info})=>{
      if(!L.matching(s.name,V.ownedSearch||''))return false;
      return !V.ownedView||V.ownedView==='all'||s.lock===V.ownedView||V.ownedView==='unknown'&&!s.lock||
        V.ownedView==='busy'&&!active(s)||
        V.ownedView==='trained'&&info.trained&&s.lock==='main'||V.ownedView==='graduate'&&info.graduated&&s.lock==='main'||
        V.ownedView==='train'&&s.lock==='main'&&!info.trained;
    });
    const cap=V.ownedLimit||30;
    if(!entries.length)return empty(p.ships.length?'没有匹配舰船':'先识别船坞截图或登记一艘舰船','Ship');
    return `<p class="muted">共 ${entries.length} 艘 · 点舰名核对等级、改造、锁定和装备</p>`+
      entries.slice(0,cap).map(({s,i,info})=>{
        const lead=s.lock==='main',duplicates=lead&&!unique(s),minutes=resting.get(L.norm(s.name));
        const why=duplicates?'同名锁定冲突，请先核对':lead?info.next:s.lock==='copy'?s.trainCopy?'临时培养 · '+refits[s.refit||'unknown']:'受保护，未加入培养':'先核对锁定状态';
        return `<div class="menurow hull-row"><button data-hull="${i}" class="fill hull-detail"><b>${esc(s.name)} <span>Lv.${s.level}</span></b>
          <div class="row gap wraprow">${tag(F.typeOf(s))}${tag(locks[s.lock||'unknown'],lead?'blue':'')}${s.busy?tag(s.activity||'占用','gold'):''}
            ${minutes?tag((copies.has(L.norm(s.name))?'同名舰':'')+'修理约 '+minutes+' 分钟','gold'):''}
            ${lead&&info.trained?tag('养成毕业','green'):''}${lead&&info.equipped?tag('配装毕业','green'):''}</div>
          <small>${esc(why)}</small></button>
          ${lead&&!duplicates&&active(s)?btn('data-fitship="'+i+'"','配装','SlidersHorizontal','link'):btn('data-hull="'+i+'"','核对','Pencil','link')}</div>`;
      }).join('')+(entries.length>cap?act('moreHulls','再显示 30 艘','ChevronDown','btn secondary full'):'');
  }
  UI.trainingReport=()=>{
    const main=S.port.ships.filter(v=>v.lock==='main'),done=main.filter(v=>F.status(v).trained);
    const order=main.filter(v=>!F.status(v).trained).sort((a,b)=>Number(b.name===S.port.train)-Number(a.name===S.port.train)||b.level-a.level);
    return panel(title('港区养成',tag(done.filter(v=>F.status(v).graduated).length+' 艘毕业','green')),
      `<div class="port-overview"><span><b>${main.length} 艘主力</b><small>养成完成 ${done.length} 艘 · 待培养 ${order.length} 艘</small></span>${act('profile','盘点','ScanLine','link')}</div>
       ${order.slice(0,4).map(v=>`<button class="menurow" data-hull="${S.port.ships.indexOf(v)}"><span><b>${esc(v.name)} · Lv.${v.level}</b><small>${esc(F.status(v).next)}</small></span>${ic('ChevronRight')}</button>`).join('')}
       ${note('按锁定主力的 120 级、适用改造、技能上限、末次强化和配装分别核对。已毕业仍可出战。')}
       <div class="review-actions">${act('reviewHull','舰船与装备整理','Layers','btn primary full')}${act('copies','潜艇副本与改造装备','Ship','btn secondary full')}</div>`);
  };
  renderers.yard=()=>`<div class="split rightwide"><div>${panel(title('我的舰船',act('newHull','登记','Plus','link'),'本机档案，锁定状态请对照游戏。未确认的舰船不参与自动排队。'),
    `<div class="port-actions">${act('profile','识别港区','ScanLine','btn primary')}${act('gearStock','我的库存','Boxes','btn secondary')}${act('planFleet','配队配装','Ship','btn secondary')}</div>
    <div class="row filters">${search('owned-search',V.ownedSearch||'','搜索我的舰船')}${select('owned-type',[['all','全部'],['main','主力'],['train','需培养'],['trained','养成完成'],['graduate','已毕业'],['copy','未锁定'],['busy','占用中'],['unknown','待核对']],V.ownedView||'all','舰船状态')}</div>
    <div id="owned-list">${roster()}</div>`)}</div><aside>${UI.trainingReport()}</aside></div>`;
  UI.sections.ships=()=>go('fleet','yard');
  on('input','#owned-search',e=>{V.ownedSearch=e.value;V.ownedLimit=30;$('owned-list').innerHTML=roster()});
  on('change','#owned-type',e=>{V.ownedView=e.value;V.ownedLimit=30;$('owned-list').innerHTML=roster()});
  action('moreHulls',()=>{V.ownedLimit=(V.ownedLimit||30)+30;$('owned-list').innerHTML=roster()});
  function changeSlots(){
    const n=+val('hull-slots')||5;
    for(let j=0;j<5;j++)$('hull-kit'+j).closest('label').hidden=j>=n;
    const eligible=val('hull-lock')==='copy'&&!!F.torpedoes[R.shipName(val('hull-name'))]?.cost;
    $('hull-temp').closest('label').hidden=!eligible;
    if(!eligible)$('hull-temp').checked=false;
    const k=R.shipName(val('hull-name'));
    const t=F.torpedoes[k];
    $('hull-hint').innerHTML=(C.retros[k]?note('图鉴记录有改造，改造后舰种为'+C.retros[k]+'。'+(t?'改造需 '+t.cost[0]+' 级和 '+t.cost[1]+' 个潜艇核心，可得 '+t.gift+'。':'')):'');
  }
  function editHull(i=-1){
    const v=S.port.ships[i]||{name:'',type:'未指定',level:1,busy:false};
    V.hull=i;
    const selectF=(label,id,items,selected)=>field(label,select('hull-'+id,items,selected,label));
    const skill=[['','未核对'],0,1,2,3];
    const summary=F.status(v);
    const name=i<0?'':DockReview.identify(v)||v.name;
    const shared=S.port.sharedMounts.filter(x=>x.ship===name);
    const {resting,copies}=H.availability(S.port),key=L.norm(v.name),minutes=resting.get(key);
    modal(i===-1?'登记舰船':'核对 '+v.name,`${i>=0?note(summary.graduated?'养成与配装已核对完成':summary.steps.join(' · ')):''}
      ${minutes?note((copies.has(key)?'有同名舰入浴，无法确定具体是哪一艘。':'')+'修理还需约 '+minutes+' 分钟，暂时跳过配队。计时结束后请核对舰况。','Bath','warm'):''}
      <div class="formgrid">${field('舰名',text('hull-name',v.name,'shipLookup','图鉴名称'))}${field('等级',num('hull-level',v.level,130,1,'等级'))}
      ${selectF('锁定','lock',Object.entries(locks),v.lock||'unknown')}${selectF('舰种','type',H.classes,v.type)}
      ${selectF('改造','refit',Object.entries(refits),v.refit||'unknown')}${selectF('实际装备格','slots',[['','未核对'],1,2,3,4,5],v.slots||'')}
      ${selectF('技能当前等级','skill',skill,v.skill??'')}${selectF('技能上限','max',[[0,'无技能'],1,2,3],v.skillMax??3)}
      ${check('id="hull-full"',v.full,'当前强化已满')}${check('id="hull-busy"',v.busy,'占用或暂不出战')}
      ${v.activity?'<p class="muted">上次识别为'+esc(v.activity)+'。确认归队后，取消勾选「占用或暂不出战」并保存，即可重新参与配队。</p>':''}
      ${check('id="hull-temp"',v.trainCopy,'指定这艘副本临时练级取装备','span2')}</div>
      <div id="hull-hint"></div>
      <h3>当前装备</h3><p>这里填写已装备的物品，闲置仓库数量请单独更新。</p>
      ${shared.length?note('上次盘点的同名舰合计 · '+shared.map(x=>x.name+' × '+x.qty).join('、')+'。已计入上舰总数，请核对这艘舰的实际槽位。','Info','warm'):''}
      <div class="formgrid">${Array.from({length:5},(_,j)=>field('第 '+(j+1)+' 格',text('hull-kit'+j,v.equipped?.[j]||'','eqLookup','输入装备名'))).join('')}</div>
      ${check('id="hull-ok"',v.verifiedGear,'已在游戏里核对适配、槽位和毕业配装')}
      ${shipList+gearList}
      ${i>=0?'<div class="row spread gap tail">'+btn('data-shipquery="'+esc(v.name)+'"','查掉落','Search','link')+act('askRemoveHull','移除本机记录','Trash2','link warning')+'</div>':''}`,
      act('close','取消','','btn secondary')+act('saveHull','保存档案','Check','btn primary'),true);
    changeSlots();
  }
  on('click','[data-hull]',b=>editHull(+b.dataset.hull));
  on('change','#hull-slots,#hull-lock,#hull-refit',changeSlots);
  on('input','#hull-name',()=>{
    const name=R.shipName(val('hull-name'));
    if(name)$('hull-type').value=C.shipNames[name];
    changeSlots();
  });
  action('newHull',()=>editHull());
  action('saveHull',()=>{
    const name=R.shipName(val('hull-name'))||val('hull-name');
    if(!name||name.length>50)throw Error('请填写有效舰名');
    const lock=val('hull-lock'),refit=val('hull-refit');
    if(lock==='main'&&S.port.ships.some((s,i)=>s.name===name&&s.lock==='main'&&i!==V.hull))throw Error('已有同名锁定主力，请先核对另一条记录');
    const slots=+val('hull-slots'),equipped=[];
    for(let j=0;j<(slots||5);j++){
      const raw=val('hull-kit'+j);
      const exact=R.lookupGear(raw);
      if(raw&&!exact)throw Error('第 '+(j+1)+' 格未匹配图鉴，请核对完整名称');
      equipped.push(exact||'');
    }
    if(!slots)while(equipped.length&&!equipped.at(-1))equipped.pop();
    const row={name,type:val('hull-type'),level:fromNum('hull-level'),busy:$('hull-busy').checked,lock,refit,
      skill:val('hull-skill')===''?null:+val('hull-skill'),skillMax:+val('hull-max'),full:$('hull-full').checked,
      verifiedGear:$('hull-ok').checked,equipped,trainCopy:lock==='copy'&&!!F.torpedoes[name]?.cost&&$('hull-temp').checked};
    if(slots)row.slots=slots;
    const previous=S.port.ships[V.hull];
    if(previous?.name===name&&previous.keepKit&&!row.verifiedGear&&JSON.stringify(previous.equipped)===JSON.stringify(equipped))row.keepKit=true;
    if(row.busy&&previous?.name===name&&previous.activity)row.activity=previous.activity;
    if(row.skill>row.skillMax)throw Error('技能等级高于所选上限，请检查');
    if(C.retros[name]&&row.refit==='none')throw Error('图鉴收录了该舰改造，请先确认改造状态');
    if(row.verifiedGear&&!F.status(row).filled)throw Error('请先核对实际装备格、适配类型并填齐装备');
    const ships=S.port.ships.slice();
    if(V.hull<0)ships.push(row);else ships[V.hull]=row;
    S.port=H.read({...S.port,ships});R.touch(S.port,'ships');
    close();refresh();toast('已更新本机档案');
  });
  action('askRemoveHull',()=>modal('移除本机记录？',note('仅删除太太中的这条舰船记录，不会操作游戏、卸装备或拆船。','TriangleAlert','warm'),
    act('close','保留','','btn secondary')+act('removeHull','移除记录','Trash2','btn danger')));
  action('removeHull',()=>{if(V.hull>=0){S.port.ships.splice(V.hull,1);R.touch(S.port,'ships');close();refresh()}});
  function stockRows(){
    const rows=F.audit(S).filter(x=>L.matching(x.name,V.stockQuery||''));
    const cap=V.stockLimit||25;
    return rows.slice(0,cap).map(r=>`<div class="menurow"><button class="fill hull-detail" data-stock="${esc(r.name)}"><b>${esc(r.name)}</b>
      <small>闲置 ${r.idle} · 已装 ${r.used} · ${esc(r.why)}${r.excess?' · 可复核 '+r.excess+' 件':''}</small></button>
      ${btn('data-protect="'+esc(r.name)+'"',S.favorites.includes(r.name)?'已保留':'保留','Star','link')}${btn('data-stock="'+esc(r.name)+'"','','Pencil','iconbtn','修改数量')}</div>`).join('')+
      (rows.length>cap?act('moreStock','再看 25 件','ChevronDown','btn secondary full'):'')||empty('请识别未装备列表，或登记闲置数量。');
  }
  function stockView(){
    V.stockQuery='';V.stockLimit=25;
    modal('我的装备库存',note('已装在舰船上的物品单独统计。保留只做本机标记。仓库和舰船核对齐后，才提示同类替代和多余件数。建议至少保留 6 件，并另查特殊效果。不会自动拆除。')+
      `<div class="tail">${act('reviewGear','按锁标和来源整理','Layers','btn secondary full')}${search('stock-filter','','搜索装备')}</div><div id="stock-records">${stockRows()}</div>`,
      act('profile','识别库存','ScanLine','btn secondary')+act('newStock','登记装备','Plus','btn primary'),true);
  }
  UI.sections.gear=stockView;
  action('gearStock',stockView);
  on('input','#stock-filter',e=>{V.stockQuery=e.value;$('stock-records').innerHTML=stockRows()});
  action('moreStock',()=>{V.stockLimit+=25;$('stock-records').innerHTML=stockRows()});
  on('click','[data-protect]',e=>{toggle(S.favorites,e.dataset.protect);refresh();$('stock-records').innerHTML=stockRows()});
  function gearEditor(name=''){
    modal('登记装备',field('装备全名',text('stock-name',name,'eqLookup','输入图鉴中的名称'))+gearList+
      field('闲置数量',num('stock-qty',S.port.gear[name]??1,9999,0,'闲置数量'))+
      field('游戏内锁标',select('stock-lock',[['unknown','未核对'],['locked','已上锁'],['open','未上锁']],S.port.gearLocks[name]||'unknown','游戏内锁标'))+
      note('请按当前闲置数量和锁标填写。保存只更新本机记录，不会操作游戏。'),
      act('gearStock','返回','','btn secondary')+act('saveGear','更新库存','Check','btn primary'));
    $('stock-name').readOnly=!!name;
  }
  on('click','[data-stock]',b=>gearEditor(b.dataset.stock));
  action('newStock',()=>gearEditor());
  action('saveGear',()=>{
    const name=R.lookupGear(val('stock-name'));
    if(!name)throw Error('未匹配图鉴，请补全装备名称与型号');
    S.port.gear[name]=fromNum('stock-qty');S.port.gearLocks[name]=val('stock-lock');R.touch(S.port,'gear',Date.now(),'gear|'+name);refresh();stockView();
  });
})(window.Harbor,window.Fitting,window.PortReader);
