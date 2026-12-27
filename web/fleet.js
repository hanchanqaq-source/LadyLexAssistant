'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;

  const roster=()=>S.fleets[S.fleetIndex];
  const F=window.Fitting;
  const source=()=>roster().some(v=>v.ship)?F.origins[S.port.fleetSource[S.fleetIndex]]:'空队';
  const manual=()=>{S.port.fleetSource[S.fleetIndex]='manual';if($('fleet-source'))$('fleet-source').textContent=source()};
  const suggested=L.uniq([...G.training.flatMap(r=>r[1].split(' ')),...C.chests.flatMap(r=>r[1].split('，'))]);
  const slot=(v,i)=>`<div class="shiprow"><div class="slotnumber">${i+1}</div><div class="shipinputs"><input aria-label="第 ${i+1} 位舰船" data-ship="${i}" list="suggested" maxlength="50" placeholder="${i===0?'旗舰':'舰船名称'}" value="${esc(v.ship)}">
      <input aria-label="第 ${i+1} 位装备" data-kit="${i}" placeholder="装备或备注" maxlength="220" value="${esc(v.gear)}"></div>
      <div class="row">${btn('data-up="'+i+'"'+(i?'':' disabled'),'','ArrowUp','iconbtn','向前调整')}${btn('data-down="'+i+'"'+(i<5?'':' disabled'),'','ArrowDown','iconbtn','向后调整')}</div></div>`;
  renderers.lineup=()=>`<div class="split rightwide"><div>${panel(title('舰队编成',navButton('fleet','equipment','选装备','Boxes'),'记录四支编队和站位。这里只会保存草案，需在游戏中按相同顺序编队。'),
    `<div class="port-actions">${act('planFleet','按港区配队配装','Ship','btn primary')}${navButton('fleet','yard','我的舰船','Layers','btn secondary')}${act('gearStock','我的库存','Boxes','btn secondary')}</div>`+
    segment('fleetid',{0:'一队',1:'二队',2:'三队',3:'四队'},S.fleetIndex)+
    `<div class="row spread wraprow gap tail"><span>${F.purposes[S.fleetIndex]} · <b id="fleet-source">${source()}</b></span>${act('trainingFleet','推荐养成队','Ship','btn secondary')}</div>`+
    `<datalist id="suggested">${suggested.map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
    <div class="fleet-list">${roster().map(slot).join('')}</div>
    <div class="row spread tail">${act('copyFleet','复制编队','ClipboardCopy','link')}${act('useFleet','用此队号演习和推图','Check','btn secondary')}</div>`)}
    ${panel(title('配装顺序',link('装备','属性表')),G.loadouts.map(([role,tip,type,stat],i)=>`<div class="menurow"><span class="fill"><b>${role}</b><small>${tip}</small></span>${btn('data-loadout="'+i+'"','看装备','ChevronRight','link')}</div>`).join(''))}</div>
    <aside>${panel(title('参考编队',tag('按图调整')),G.presets.map(([name,list,hint],i)=>`<article class="preset"><div class="row spread"><b>${name}</b>${btn('data-preset="'+i+'"','套用','Plus','link')}</div><p>${esc(list.split(' ').join('、'))}</p><small>${hint}</small></article>`).join(''))}</aside></div>`;
  on('click','[data-fleetid]',b=>{S.fleetIndex=+b.dataset.fleetid;refresh()});
  on('input','[data-ship]',el=>{roster()[+el.dataset.ship].ship=el.value;manual();save()});
  on('input','[data-kit]',el=>{roster()[+el.dataset.kit].gear=el.value;manual();save()});
  function swap(i,j,arr){
    if(i>=0&&j>=0&&i<arr.length&&j<arr.length){[arr[i],arr[j]]=[arr[j],arr[i]];if(arr===roster())manual();refresh()}
  }
  on('click','[data-up]',b=>swap(+b.dataset.up,+b.dataset.up-1,roster()));
  on('click','[data-down]',b=>swap(+b.dataset.down,+b.dataset.down+1,roster()));
  function applyPreset(){
    S.fleets[S.fleetIndex]=G.presets[V.preset][1].split(' ').map(ship=>({ship,gear:''}));
    S.port.fleetSource[S.fleetIndex]='preset';
    close();refresh();toast('已写入第 '+(S.fleetIndex+1)+' 队草案');
  }
  on('click','[data-preset]',b=>{
    V.preset=+b.dataset.preset;
    if(roster().some(v=>v.ship||v.gear))modal('替换这队的草案？',note('当前 6 个舰位的船名与装备备注会被替换。其他编队不受影响。','TriangleAlert','warm'),act('close','保留','','btn secondary')+act('applyPreset','替换','','btn primary'));
    else applyPreset();
  });
  action('applyPreset',applyPreset);
  action('useFleet',()=>{
    S.config.map.fleet=S.fleetIndex+1;S.config.exercise.fleet=S.fleetIndex+1;
    refresh();toast('已设置队号。请确认游戏内编队与草案一致。');
  });
  action('copyFleet',()=>UI.copy('第 '+(S.fleetIndex+1)+' 编队\n'+roster().map(({ship,gear},i)=>(i+1)+'. '+(ship||'空位')+' '+gear).join('\n')));
  function trainingPlan(){
    return panel(title('我的养成顺序',tag(S.training.length+' 艘','blue')),
      S.training.map((n,i)=>`<div class="menurow"><span class="fill"><b>${i+1}. ${esc(n)}</b>${btn('data-shipquery="'+esc(n)+'"','查掉落','','link')}</span>${btn('data-trainup="'+i+'"'+(i?'':' disabled'),'','ArrowUp','iconbtn','提升优先级')}${btn('data-trained="'+esc(n)+'"','','Check','iconbtn','标记练成')}</div>`).join('')||empty('点左侧舰名加入列表，优先练自己已有且能补齐队伍缺口的舰船。','Star'));
  }
  renderers.training=()=>`<div class="split rightwide"><div>${panel(title('按职责选练船目标',link('推荐','NGA 练船表整理'),'活动攻坚参考 · 2026 年 12 月 1 日。开荒先补制空、索敌、反潜和带路，再追求极限输出。'),
    G.training.map(([role,names,tip])=>`<article class="preset"><b>${role}</b><p>${tip}</p><div class="row wraprow">${names.split(' ').map(n=>btn('data-train="'+esc(n)+'"',n,S.trained.includes(n)?'CircleCheck':S.training.includes(n)?'Check':'Plus',S.trained.includes(n)?'pill trained':S.training.includes(n)?'pill selected':'pill')).join('')}</div></article>`).join(''))}</div>
    <aside>${UI.trainingReport()}${trainingPlan()}${panel(title('手动标记练成',tag(S.trained.length+' 艘','green')),
      '<div class="row wraprow">'+S.trained.map(n=>btn('data-trained="'+esc(n)+'"',n,'Check','pill trained')).join('')+'</div><p class="muted">再次点击已练成的舰名可将它移回养成队列。</p>')}</aside></div>`;
  on('click','[data-train]',b=>{const n=b.dataset.train;if(S.trained.includes(n))toggle(S.trained,n);toggle(S.training,n);refresh()});
  on('click','[data-trained]',b=>{
    const n=b.dataset.trained;const was=S.trained.includes(n);toggle(S.trained,n);
    S.training=S.training.filter(x=>x!==n);if(was)S.training.push(n);refresh();
  });
  on('click','[data-trainup]',b=>swap(+b.dataset.trainup,+b.dataset.trainup-1,S.training));
  const types=L.uniq(Object.values(C.gear).map(row=>row[0]));
  const available=new Map(C.shop.filter(r=>r[1]==='装备').map(r=>[L.norm(r[2]),r]));
  function sortedGear(){
    const rows=Object.entries(C.gear).filter(([n,[type]])=>(!V.starred||S.favorites.includes(n))&&(V.gearType==='全部'||type===V.gearType)&&L.matching(n,V.gearQ));
    const value=stats=>V.sort==='射程'?(['短','中','长','超长'].indexOf(stats.射程)+1):Number(stats[V.sort]||0);
    rows.sort((a,b)=>value(b[1][1])-value(a[1][1]));
    return `<p class="muted tail">共 ${rows.length} 件 · 按${esc(V.sort)}降序。不同舰种的适配、特殊效果请再核对游戏说明。</p>
      <div class="cardgrid">${rows.slice(0,V.gearLimit).map(([name,[type,stats]])=>{
        const sale=available.get(L.norm(name)),source=G.chestGear.find(g=>L.norm(g.item)===L.norm(name));
        const marked=S.favorites.includes(name);
        return `<article class="card gear"><div class="row spread"><small>${esc(type)}</small>${btn('data-star="'+esc(name)+'"','','Star','iconbtn '+(marked?'marked':''),marked?'取消收藏':'收藏装备')}</div>
          <b>${esc(name)}</b><p>${esc(L.stats(name)||'无基础面板数据')}</p>
          <div class="row wraprow">${sale?btn('data-shopitem="'+esc(sale[2])+'"',sale[0]+' '+sale[3],'Coins','link'):''}
          ${source?btn('data-chestitem="'+esc(source.item)+'"',source.stages,'Box','link'):''}
          ${btn('data-equip="'+esc(name)+'"','配给舰船','Plus','link') }${link('https://www.zjsnrwiki.com/wiki/'+encodeURIComponent(name),'百科')}</div></article>`;
      }).join('')||empty('当前筛选下没有匹配装备。')}</div>
      ${V.gearLimit<rows.length?act('moreGear','再看 24 件','ChevronDown','btn secondary full'):''}`;
  }
  renderers.equipment=()=>panel(title('装备图鉴',act('favorites',V.starred?'显示全部':'只看收藏','Star',V.starred?'link marked':'link')),
    `<div class="port-actions">${act('gearStock','我的库存','Boxes','btn primary')}${act('profile','识别港区','ScanLine','btn secondary')}</div><div class="row filters wraprow">${search('gear-query',V.gearQ,'搜装备名，如轰-5、MK6')}${select('gear-type',['全部',...types],V.gearType,'类别')}${select('gear-sort',C.fields.map(k=>[k,'按'+k+'排序']),V.sort,'排序')}</div>
    <div id="gear-results">${sortedGear()}</div>`);
  function showGear(q='',type='全部',stat='火力'){
    V.gearQ=q;V.gearType=type;V.sort=stat;V.starred=false;V.gearLimit=24;go('fleet','equipment');
  }
  on('click','[data-loadout]',b=>{const [, ,kind,stat]=G.loadouts[+b.dataset.loadout];showGear('',kind,stat)});
  on('click','[data-gearq]',b=>showGear(b.dataset.gearq));
  on('click','[data-chestitem]',b=>{V.chest=b.dataset.chestitem;V.chestStage='全部';go('ops','decisive')});
  on('click','[data-shopitem]',b=>{V.shopQ=b.dataset.shopitem;V.coin=available.get(L.norm(V.shopQ))[0];V.category='装备';go('ops','shop')});
  on('click','[data-equip]',b=>{
    V.equip=b.dataset.equip;
    modal('装备加入草案',field('第 '+(S.fleetIndex+1)+' 队 · '+V.equip,select('eq-slot',roster().map((x,i)=>[i,(i+1)+' · '+(x.ship||'空位')]),0,'舰位'))+
      note('追加到装备备注，具体槽位、数量和可装备类型请在游戏中确认。'),act('assign','加入草案','Plus','btn primary'));
  });
  action('assign',()=>{
    const slot=roster()[+val('eq-slot')],list=[slot.gear,V.equip].filter(Boolean).join('、');
    if(list.length>220)return toast('装备备注超过 220 字，请先整理');
    slot.gear=list;manual();save();close();toast('已加入第 '+(S.fleetIndex+1)+' 队草案');
  });
  function updateGear(){ $('gear-results').innerHTML=sortedGear() }
  on('input','#gear-query',el=>{V.gearQ=el.value.trim();V.gearLimit=24;updateGear()});
  on('change','#gear-type',el=>{V.gearType=el.value;V.gearLimit=24;updateGear()});
  on('change','#gear-sort',el=>{V.sort=el.value;updateGear()});
  on('click','[data-star]',b=>{toggle(S.favorites,b.dataset.star);save();updateGear()});
  action('favorites',()=>{V.starred=!V.starred;draw()});
  action('moreGear',()=>{V.gearLimit+=24;updateGear()});

})();
