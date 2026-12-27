'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;

  function mapButton(m){
    return `<button class="mapbtn ${V.code===m.code?'sel':''}" data-map="${m.code}">
      <b>${m.code}</b><span class="fill">${esc(m.name)}</span>${S.cleared.includes(m.code)?ic('CircleCheck',16):S.pinned.includes(m.code)?ic('Star',16):ic('ChevronRight',16)}</button>`;
  }
  function matches(){
    const q=V.query;
    const candidates=C.maps.filter(m=>(!V.mapChapter||m.code.split('-')[0]===String(V.mapChapter)));
    const rows=candidates.filter(m=>!q||L.matching(m.code+' '+m.name+' '+m.chapter,q)||m.drops.some(([_,n])=>L.matching(n,q)));
    rows.sort((a,b)=>Number(S.pinned.includes(b.code))-Number(S.pinned.includes(a.code)));
    return rows.map(mapButton).join('')||empty('未找到相关海域，试试换个舰名或章节。');
  }
  function mapDetail(){
    const m=L.mapBy(V.code);
    const pin=S.pinned.includes(V.code),done=S.cleared.includes(V.code);
    const drops=m.drops.map(([tier,names])=>{
      const matches=V.query?names.split(/[，、]/).filter(n=>L.matching(n,V.query)):[];
      return `<details ${matches.length?'open':''}><summary>${esc(tier)}${matches.length?tag('命中 '+matches.length,'green'):''}</summary>
        <p class="names">${names.split(/[，、]/).map(n=>matches.includes(n)?'<mark>'+esc(n)+'</mark>':esc(n)).join('、')}</p></details>`;
    }).join('')||note('本地资料没有该海域的常规掉落表。');
    const enemies=Object.entries(m.enemies).map(([node,types])=>{
      const [scout,air,certain,speed]=m.limits[node]||[];
      return `<details><summary><b>${esc(node.replace('BOSS',' · Boss'))}</b><span class="nodeinfo">${Object.entries(types).map(([k,[a,b]])=>esc(k)+(a===b?a:a+'–'+b)).join('　')}</span></summary>
        <p>敌方数据的各项最高值</p><div class="statgrid">${tile('索敌',scout??'—')}${tile('空优',air??'—')}${tile('空确',certain??'—')}${tile('作战航速',speed??'—')}</div></details>`;
    }).join('');
    const ref=C.sources[m.chapter]+'#'+encodeURIComponent(m.code+'_'+m.name);
    return panel(`<div class="row spread"><span class="eyebrow">${esc(m.chapter)}</span>
      <div class="row">${act('pinMap',pin?'已收藏':'收藏','Star',pin?'link marked':'link')}${act('clearMap',done?'已通关':'标记通关','CircleCheck',done?'link positive':'link')}</div></div>`,
      `<div class="row spread detail-title"><h1>${m.code} <span>${esc(m.name)}</span></h1>
        ${m.code.startsWith('10-')?tag('手动开荒'):btn('data-edit="map" data-from="map"','加入出征','Plus','btn primary')}</div>
      <div class="row gap wraprow">${act('mapTeam','按本图配队配装','Ship','link')}${act('editProgress',S.port.boss[m.code]!==undefined?'本图进度 '+S.port.boss[m.code]+'%':'更新本图进度','Pencil','link')}${S.port.suppressed.includes(m.code)?tag('已压制','green'):''}</div>
      <div class="statgrid mapmetrics">${tile('舰船基础经验',m.xp)}${tile('压制任务条件',m.suppress||'未收录')}${tile('战利品权重',m.weight||'未收录')}</div>
      ${note('压制是额外任务条件。带路请查路线图，权重也不能直接当成掉率。')}
      <div class="row spread">${link(ref,'查看路线图与带路条件')}${navButton('fleet','lineup','安排编队','Ship')}</div>
      <h3>各节点敌舰</h3><p class="muted">数字为各阵容的数量范围，点击查看索敌和制空数据。</p>
      <div class="details">${enemies}</div><h3>捞船与胜利条件</h3><div class="details">${drops}</div>
      <h3>我的路线笔记</h3><textarea id="map-note" maxlength="500" rows="3" aria-label="路线笔记" placeholder="记录带路、阵型和撤退节点，会自动保存在本机。">${esc(S.mapNotes[m.code]||'')}</textarea>`);
  }
  renderers.atlas=()=>`${UI.mapStatus()}<div class="split atlas">${panel(title('常规海域',tag(C.maps.length+' 张图')),`<div class="filtercol">${search('map-query',V.query,'搜关卡、海域或掉落舰船')}
    ${select('map-chapter',[[0,'全部章节'],...C.chapters.map((n,i)=>[i+1,'第 '+(i+1)+' 章 · '+n])],V.mapChapter,'选择章节')}</div>
    <div id="maps-list" class="maplist">${matches()}</div>`,'mapselector')}<div id="map-detail">${mapDetail()}</div></div>`;
  on('input','#map-query',el=>{V.query=el.value.trim();$('maps-list').innerHTML=matches()});
  on('change','#map-chapter',el=>{V.mapChapter=+el.value;$('maps-list').innerHTML=matches()});
  on('input','#map-note',el=>{S.mapNotes[V.code]=el.value;save()});
  on('click','[data-map]',b=>{
    V.code=b.dataset.map;
    if(V.tab!=='atlas'){V.mapChapter=0;V.query=V.tab==='ships'?V.ship:'';go('maps','atlas')}
    else{
      const prev=$('maps-list').scrollTop;
      $('maps-list').innerHTML=matches();$('maps-list').scrollTop=prev;
      $('map-detail').innerHTML=mapDetail();
    }
    $('map-detail').scrollIntoView({behavior:'instant',block:'start'});
  });
  on('click','[data-chapter]',b=>{
    V.mapChapter=+b.dataset.chapter;V.query='';V.code=V.mapChapter+'-1';go('maps','atlas');
  });
  action('clearMap',()=>{toggle(S.cleared,V.code);PortReader.touch(S.port,'maps');refresh()});
  action('pinMap',()=>{toggle(S.pinned,V.code);refresh()});
  function shipResults(){
    if(!V.ship)return empty('输入舰名即可查常规图的掉落点与胜利要求。','Ship');
    const hits=L.findShips(V.ship),box=C.chests.filter(([s,n])=>L.matching(n,V.ship));
    return (box.length?`<div class="note">${ic('Box')}<span>决战随机舰娘箱也有匹配条目　${box.map(([stage])=>esc(stage.replace(/E(\d)E/,'E$1 / E'))).join('、')}</span>${navButton('ops','decisive','查决战')}</div>`:'')+
      (hits.map(hit=>`<button class="menurow" data-map="${hit.code}"><span><b>${esc(hit.code+' '+hit.name)}　${esc(hit.matches.join('、'))}</b><small>${esc(hit.tier)}</small></span>${ic('ChevronRight')}</button>`).join('')||empty('常规掉落表中未找到，可能来自建造、决战、活动或其他途径。'));
  }
  renderers.ships=()=>panel(title('按舰名捞船',link('海域','海域资料')),
    search('ship-query',V.ship,'试试赤城、列克星敦或 U-47')+
    `<div class="row filters wraprow">${['赤城','列克星敦','U-47','空想'].map(n=>btn('data-shipquery="'+n+'"',n,'','pill')).join('')}</div><div id="ship-results">${shipResults()}</div>`);
  on('input','#ship-query',el=>{V.ship=el.value.trim();$('ship-results').innerHTML=shipResults()});
  on('click','[data-shipquery]',b=>{V.ship=b.dataset.shipquery;go('maps','ships')});
  on('click','[data-find-enemy]',b=>{V.enemy=b.dataset.findEnemy;go('maps','enemy')});
  function huntAdvice(type){
    if(!L.own(G.targets,type))return '';
    const best=L.huntPlan(S,type).slice(0,3);
    if(!best.length)return note('目前没有符合条件的已通关首点。可先在海域中标记通关进度，再查看建议。');
    const range=(a,b)=>a===b?String(a):a+'–'+b;
    const extra=best[0].remaining?'还差 '+best[0].remaining+' 艘 · ':'';
    const teams=rows=>{
      if(!rows.length)return '';
      return '<div class="stack">'+rows.map(x=>`<div class="row wraprow">${tag(x.team+' 队'+(x.total?' · '+x.total+' 级':''),x.candidate?'green':'')}<small>${esc(x.source+' · '+x.why)}</small></div>`).join('')+
        '<small>按已存资料筛选。核对实际分支、装备、耐久及补给后再出战。</small></div>';
    };
    return panel(title('已通关首点建议',tag(extra+type,'blue'),'优先看每场最少出现几艘，再看能否兼做其他日常。场数按每场全歼估算，实际进度以任务卡为准。'),
      `<div class="cardgrid hunt-grid">${best.map(r=>{
        const rows=Fitting.huntTeams(S,r.code,r.node);
        return `<div class="hunt-plan"><button class="card tappable hunt-advice" data-map="${r.code}">
        <div class="row spread wraprow"><b>${esc(r.code+'　'+r.node+' 点')}</b>${tag('每场 '+range(r.min,r.max)+' 艘','blue')}</div>
        <p>${esc(r.route)}</p>
        ${teams(rows)}
        ${r.visits?`<b>约 ${range(...r.visits)} 场</b>`:''}
        ${r.also.length?`<p>可同时打${esc(r.also.join('、'))}</p>`:''}
        ${r.possible.length?`<p>有机会遇到${esc(r.possible.join('、'))}，并非每场都有</p>`:''}
        <div class="link">查看海域 ${ic('ChevronRight',15)}</div></button>
        ${rows.filter(x=>x.candidate).map(x=>btn('data-hunt-team="'+x.team+'" data-hunt-code="'+r.code+'" data-hunt-node="'+r.node+'"',
          '用 '+x.team+' 队填写首点方案','ListChecks','btn secondary')).join('')}</div>`;
      }).join('')}</div>`);
  }
  on('click','[data-hunt-team]',b=>{
    const {huntCode:code,huntNode:node,huntTeam:team}=b.dataset;
    const route=L.huntPlan(S,V.enemy).find(x=>x.code===code&&x.node===node);
    if(!route||!Fitting.huntTeams(S,code,node).some(x=>x.team===+team&&x.candidate))
      return toast('编队或通关记录已变化，请重新找图');
    UI.config('map','hunt',{code,node,fleet:+team,enemy:V.enemy});
  });
  renderers.enemy=()=>{
    const rows=L.enemy(V.enemy);
    const types=L.uniq([...Object.keys(G.targets),...C.maps.flatMap(m=>Object.values(m.enemies).flatMap(Object.keys))]);
    return huntAdvice(V.enemy)+panel(title('全部海域',select('target-type',types,V.enemy,'敌舰种类'),'包含未通关和非首点的记录。请核实入口分支和迂回，出现不代表一定击沉。'),
      `<div class="cardgrid">${rows.map(r=>`<button class="card tappable" data-map="${r.code}"><div class="row spread"><b>${esc(r.code+'　'+r.node)}</b>${tag(V.enemy+' × '+(r.min===r.max?r.min:r.min+'–'+r.max),r.min?'blue':'')}</div><p>${esc(r.name)} · 经验 ${r.xp}</p><span class="link">查看海域 ${ic('ChevronRight',15)}</span></button>`).join('')||empty('暂未收录该舰种')}</div>`);
  };
  on('change','#target-type',el=>{V.enemy=el.value;draw()});

})();
