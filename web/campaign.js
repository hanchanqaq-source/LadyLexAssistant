'use strict';
(function(T,R){
  const {L,G,C,S,V,$,android,win,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,select,field,num,val,fromNum,nullNum,check,segment,on,action,toast,close,modal,go,navButton,draw,refresh}=UI;
  const frontLabel=p=>p.code?p.code+' '+L.mapBy(p.code).name+(p.percent===null?'':' · '+p.percent+'%'):p.source;
  const ongoing=()=>UI.connected()&&android.pendingSea?.()||'';
  const showNext=code=>{
    const next=T.afterClear(S,code);
    if(!next)return;
    V.code=next;V.mapChapter=+next.split('-')[0];V.query='';
  };
  if(UI.linked&&!V.readonly)showNext();
  window.onLadySea=pages=>{
    if(!UI.linked||V.readonly||!Array.isArray(pages)||pages.length!==1)return;
    const page=pages[0];
    if(page?.kind!=='sea'||page.cleared!==true||typeof page.code!=='string'||!L.mapBy(page.code))return;
    if(!S.cleared.includes(page.code))S.cleared.push(page.code);
    for(const [code,need] of Object.entries(S.port.mapLocks))if(need===page.code||code===page.code)delete S.port.mapLocks[code];
    R.touch(S.port,'maps',Date.now(),'map|'+page.code);
    if(V.page==='maps'&&V.tab==='atlas')showNext(page.code);
    refresh();
  };
  const seaBanner=()=>(ongoing()?`<div class="campaign-head"><span class="fill"><b>${esc(ongoing())} · 未完战斗</b><small>先核对此次进度，防止重复出击。</small></span>${act('resumeSea','核对未完战斗','Ship','btn primary')}</div>`:'');
  action('resumeSea',()=>{
    const title=ongoing();
    if(!title)return toast('当前没有未完战斗');
    modal('核对未完战斗',note(title+'。只处理这次出征，回港后结束。不会再次发起出征。')+
      check('id="resume-mirror"',false,'黑屏时用系统临时共享。离开游戏即停。','consent'),
      act('backSheet','返回','','btn secondary')+act('continueSea','继续本次战斗','Ship','btn primary'));
  });
  action('continueSea',()=>{
    if(!ongoing()||V.busy||$('sheet-title')?.textContent!=='核对未完战斗')return;
    const req={type:'resumeSea',confirmed:true,plan:{},...($('resume-mirror').checked?{mirror:true}:{})};
    if(android.startLocal(JSON.stringify(req)))close();else toast('未接上，请核对当前战斗');
  });
  action('seaRest',()=>{
    if(!UI.connected()||V.busy||ongoing())return toast('请先结束当前战斗');
    modal('回港修理',note('从母港查看受损名单。只在快修关闭时选择全部入浴，对本轮新入浴的舰船尝试免费搓澡。用普通资源，不花钻石或快修。')+
      check('id="rest-mirror"',false,'黑屏时用系统临时共享。离开游戏即停。','consent'),
      act('backSheet','返回','','btn secondary')+act('startRest','自然入浴','Wrench','btn primary'));
  });
  action('startRest',()=>{
    if(!UI.connected()||V.busy||ongoing()||$('sheet-title')?.textContent!=='回港修理')return;
    const req={type:'seaRest',confirmed:true,plan:{},...($('rest-mirror').checked?{mirror:true}:{})};
    if(android.startLocal(JSON.stringify(req)))close();else toast('请检查游戏联动状态');
  });
  UI.mapStatus=()=>{
    const p=T.front(S),first=T.route(S,'gaps').first;
    const last=T.recent(S);
    const result=UI.linked&&!ongoing()?(last.trip?'<small>上次出击 · '+esc(last.trip)+'</small>':'')+
      (last.trace?'<small>'+esc(last.trace)+'</small>':'')+
      (last.bath?'<small>'+esc(last.bath)+'</small>':''):'';
    return seaBanner()+`<div class="campaign-head"><span class="fill"><b>${p.code?(p.source==='当前海域'?'主线记录 · ':'下一海域 · ')+esc(frontLabel(p)):'我的推图进度'}</b><small>已通关 ${p.done} / ${p.all} · 已压制 ${S.port.suppressed.length}${first?' · 最早未通关 '+esc(first):''}</small>${result}</span><div class="row gap wraprow">${UI.connected()&&!ongoing()?act('seaRest','回港修理','Wrench','btn secondary'):''}${act('mapProgress','海域总览','Map','btn secondary')}${p.code?act('resumeMap','接着推图','ChevronRight','btn primary'):act('profile','识别进度','ScanLine','btn primary')}</div></div>`;
  };
  function overview(){
    const p=T.front(S);
    const cards=C.chapters.map((name,i)=>{
      const rows=C.maps.filter(m=>m.code.startsWith(i+1+'-'));
      return `<section class="chapter"><div class="row spread"><b>第 ${i+1} 章 · ${esc(name)}</b>${tag(rows.filter(m=>S.cleared.includes(m.code)).length+' / '+rows.length)}</div>
        <div class="row gap wraprow">${rows.map(m=>{
          const k=m.code,yes=S.cleared.includes(k),pct=S.port.boss[k];
          return btn('data-set-map="'+k+'"',k+(pct!==undefined?' '+pct+'%':'')+(S.port.suppressed.includes(k)?' 压制':'')+(S.port.mapLocks[k]?' 需先过 '+S.port.mapLocks[k]:''),yes?'CircleCheck':'',yes?'pill trained':k===p.code?'pill selected':'pill');
        }).join('')}</div></section>`;
    }).join('');
    modal('海域进度',`<div class="port-overview"><span><b>${esc(frontLabel(p))}</b><small>${p.source} · 已通关 ${p.done} / ${p.all}</small></span>${badge('Map')}</div>
      ${bar(p.done,p.all)}<p>点海域可校准进度。通关和压制分别记录。只看到一张高章节地图时，前面的关卡仍需核对。</p>${cards}`,
      act('profile','识别港区','ScanLine','btn secondary')+(p.code?act('resumeMap','接着推图','ChevronRight','btn primary'):act('close','完成','','btn primary')),true);
  }
  UI.sections.maps=overview;
  action('mapProgress',overview);
  const visit=code=>{
    if(!L.mapBy(code))return;
    V.code=code;V.query='';V.mapChapter=+code.split('-')[0];go('maps','atlas');
    $('map-detail')?.scrollIntoView({behavior:'instant',block:'start'});
  };
  function reference81(){
    const pick=T.bermuda(S),title='<h3>8-1 下路参考 · 第三队</h3>';
    if(pick.why)return title+note(pick.why);
    return title+note('按现有装备估算，保留其他三队。出发前还要核对战况、耐久、补给和带路条件。这里只预览，不会换舰或出征。')+
      '<details><summary>平均航速约 '+esc(T.displaySpeed(pick.speed))+' · 调整 '+pick.swaps+' 位</summary>'+
      pick.roster.map((v,i)=>'<p><b>'+(i+1)+' · '+esc(v.before===v.name?'保留 '+v.name:v.before+' → '+v.name)+
        '</b>　'+esc(v.type+' Lv.'+v.level)+'<br><small>'+esc(v.gear.join('、'))+'</small></p>').join('')+'</details>';
  }
  function progressPlan(){
    const {queue,first,blocked,mode,manual}=T.route(S,V.routeMode,V.routePick);
    const m=L.mapBy(first);
    if(m)V.code=first;
    const draft=m&&!blocked&&first!=='8-1'?Fitting.lineup({...S,port:{...S.port,shipGoal:'首通'}},first):null;
    const preview=draft?.ships||[];
    const list=C.maps.filter(k=>!S.cleared.includes(k.code)).map(m=>[m.code,m.code+' '+m.name]);
    const teams=m&&!blocked&&UI.linked?T.crews(S,first):[];
    const candidate=teams.find(c=>c.ready);
    const swap=m&&!blocked&&UI.connected()&&!ongoing()&&T.assemble(S,first);
    const short=first==='2-6'&&!blocked&&UI.connected()&&!ongoing()&&T.shortNorth(S,first);
    const selected=candidate?.team||swap?.fleet||S.config.map.fleet;
    const last=UI.linked?T.recent(S):null;
    const body=segment('route-mode',{main:'从当前继续',gaps:'从头补漏',single:'只推一关'},mode)+
      (mode==='single'?field('选一关',select('route-id',list,V.routePick,'单选海域')):'')+
      (first?`<div class="port-overview"><span><small>下一关 · 余 ${queue.length} 关</small><b>${esc(first+' '+m.name)}${S.port.boss[first]!=null?' · '+S.port.boss[first]+'%':''}</b></span>${tag('第 '+selected+' 队','blue')}</div>
        <div class="yard-order">${queue.slice(0,8).map((code,i)=>tag(code,!i?'blue':'')).join('')}${queue.length>8?tag('另 '+(queue.length-8)+' 关'):''}</div>`:
        note('当前没有后续海域。可切到「从头补漏」核对前面的关卡。'))+
      (last?.trace&&last.trip.startsWith(first+' · ')?note('上次'+last.trace+'。战斗点按敌方舰种推测，不含资源点。'):'')+
      (first==='7-4'&&!blocked?note('先在同一次出击打两次 D 点，D 点不迂回。循环关闭后再核对 J 点和通往首领的航线。'):'')+
      (first==='8-1'&&!blocked?reference81():'')+
      (blocked?note('尚未解锁。请先通过 '+blocked+'，不会直接出征。','Lock','warm'):'')+
      (manual?note('第十章只提供配置建议，请在游戏中手动确认路线。','Map','warm'):'')+
      (teams.length?`<h3>现有编队</h3><div class="yard-order">${teams.map(c=>tag(c.team+' 队 · '+(c.ready?(c.injuries.length?'复查耐久':'可检查'):c.issues[0]),c.ready?(c.injuries.length?'gold':'green'):'')).join('')}</div>`:'')+
      (['2-5','2-6','7-4','7-5'].includes(first)&&!blocked&&UI.connected()&&!ongoing()&&S.port.fleetSource[2]==='observed'&&(!swap||first==='2-5'||first==='2-6'&&candidate?.team===3)?
        act('seeRelief','第三队单舰轮换','RefreshCw','btn secondary'):'')+
      (short?act('northSwap','预览 2-6 短线','Route','btn secondary')+
        note('只换旗舰为'+esc(short.roster[0].name)+'，保留其余五人。预计经 C 点消耗 90 钢，少打一场。可保留战巡走原路线。'):'')+
      (first==='2-5'&&UI.connected()&&!blocked&&!ongoing()&&T.surface(S,first)?
        act('surfaceSwap','双航母配战列','Ship','btn secondary')+note('保留两艘航母，换入一艘带穿甲弹的战列舰。适合舰载机补给较贵时，先看名单和实装。'):'')+
      (first==='2-5'&&UI.connected()&&!blocked&&!ongoing()&&T.lead(S,first)?
        act('leadSwap','战巡接替旗舰','Ship','btn secondary')+note('让空闲战巡替换重巡旗舰。只换 1 号位，保留两艘以上航母。'):'')+
      (swap?note('第三队可换入 '+swap.roster.filter((v,j)=>v.name!==swap.before[j].name).length+' 艘。不会抽调其他三队。请先查看更换清单。','Ship'):'')+
      (swap&&candidate?act('seeChanges','调整第三队','Ship','btn secondary')+note('也可以保留原队。换舰方案会优先补齐双战列和反潜驱逐。'):'')+
      (draft?`<h3>首通推荐 · ${preview.length} 艘</h3>
        <div class="yard-order">${preview.map(s=>tag(s.name+' Lv.'+s.level,'blue')).join('')||'请先识别舰船并确认锁定主力。'}</div>
        ${draft.warnings.length?note(draft.warnings.join('。'),'Info','warm'):''}`:'')+
      `<div class="formgrid">${field('优先自然修理（分钟以内）',num('route-rest',S.port.natural,2880,0,'自然修理分钟'))}
        ${field('推图快修上限（0 禁用）',num('route-budget',S.port.sortieCap,500,0,'推图快修上限'))}</div>`+
      note('大破撤退，耐久看不清就停。回港优先换船、自然入浴。只有全部替补都不可用、超出等待时间且确认还有额度时才建议快修。')+
      note('自动排列未通关海域，生成下一关的配队配装草案。此处不会更改游戏编队、花快修或直接出征。','Route');
    const foot=act('close','返回','','btn secondary')+(first?act('seeRoute','看地图','Map','btn secondary'):'')+
      (draft?act('routeFit','核对配队配装','Ship',candidate?'btn secondary':'btn primary'):act('mapProgress','海域总览','Map','btn primary'))+
      (candidate?act('inspectCourse','出击前检查','ScanLine','btn primary'):swap?act('seeChanges','调整第三队','Ship','btn primary'):'');
    modal('接着推图',body,foot,true);
  }
  action('resumeMap',()=>{
    V.routeMode=T.front(S).code?'main':'gaps';
    V.routePick=T.front(S).code||T.route(S,'gaps').first;
    progressPlan();
  });
  on('click','[data-route-mode]',b=>{V.routeMode=b.dataset.routeMode;progressPlan()});
  on('change','#route-id',()=>{V.routePick=val('route-id');progressPlan()});
  function keepRoute(){
    const natural=fromNum('route-rest'),cap=fromNum('route-budget');
    S.port.natural=natural;S.port.sortieCap=cap;UI.save();
  }
  action('seeRoute',()=>{keepRoute();visit(V.code)});
  function inspectCourse(team){
    const code=T.route(S,V.routeMode,V.routePick).first;
    if(!code||!UI.connected())return toast('请先连接游戏，在港区识别四队');
    const choices=T.crews(S,code).filter(c=>c.ready);
    const c=choices.find(v=>v.team===team)||choices[0];
    if(!c)return toast('没有符合要求的已识别队伍，请重新核对');
    const pick=choices.length>1?field('出征队伍',select('course-team',choices.map(v=>[v.team,v.team+' 队']),c.team,'出征队伍')):'';
    modal('出击前检查',pick+`<h3>${esc(code+' '+L.mapBy(code).name)} · 第 ${c.team} 队</h3>
      <div class="yard-order">${c.roster.map(v=>tag(v.name+' Lv.'+v.level,'blue')).join('')}</div>
      ${c.injuries.length?note('上次耐久不足 · '+c.injuries.map(x=>x.position+' 号 '+x.name+' '+x.hp).join('、')+'。可先轮换或自然修理。再次检查会重读六舰，满耐久才会出击。','Wrench','warm'):''}
      <p>上次核对 ${c.expected} 格装备，${c.seen} 格确认名称${c.matched?'，'+c.matched+' 格组合匹配':''}${c.expected>c.seen+c.matched?'，'+(c.expected-c.seen-c.matched)+' 格待核对':''}。只检查会核对舰名、耐久、装备格和油弹，不开战。检查并出击会核实实装，按需用普通资源补给，限本关一次。不换装、不用快修。${code==='2-5'?'本关遇到可迂回点时优先迂回，最多 3 次。无论成功与否，每次消耗全队 10% 燃料。':code==='2-6'?'本关仅在核对 G 点敌方舰种和迂回按钮后尝试 1 次迂回，计入全队 10% 燃料。'+(T.northGroup(c.roster)?'短线预计经 C 点消耗 90 钢。':''):code==='7-5'?'本关在 J 或 O 点核对敌方舰种后，合计最多尝试 1 次迂回，消耗全队 10% 燃料。':''}</p>`+
      (c.roster.some(m=>['航母','轻母','装母'].includes(m.type))?
        check('id="course-air"',false,'仅本次出击，补充舰载机超过 250 铝时，上限从库存的 0.5% 提到 1%（最多 600 铝）。','consent'):'')+
      check('id="course-mirror"',false,'黑屏时用系统临时共享。离开游戏即停。','consent'),
      act('backSheet','返回','','btn secondary')+btn('data-verify-course="'+c.team+'"','只检查','ScanLine','btn secondary')+
      btn('data-verify-course="'+c.team+'" data-start-course="yes"','检查并出击','Ship','btn primary'));
  }
  action('inspectCourse',()=>{keepRoute();inspectCourse()});
  UI.onRelease('调整第三队',()=>{V.regroup=null});
  action('seeRelief',()=>{
    if(!UI.connected()||ongoing()||V.busy)return;
    keepRoute();
    const code=T.route(S,V.routeMode,V.routePick).first;
    const offers=Array.from({length:6},(_,n)=>{
      const plans=T.reliefs(S,code,n);
      if(!plans.length)return '';
      const a=plans[0].before[n],b=plans[0].roster[n];
      const picker=plans.length>1?select('standby-'+n,plans.map(({roster},i)=>{
        const v=roster[n];
        return [v.name,(i?'':'推荐 · ')+v.name+' Lv.'+v.level];
      }),b.name,'第 '+(n+1)+' 位替补'):'';
      return `<div class="menurow relief-row"><div class="fill"><b>${n+1} 号 · ${esc(a.name)}${picker?'':' → '+esc(b.name)+' Lv.'+b.level}</b>
        ${picker}<small id="standby-gear-${n}">${esc(b.gear.join(' / '))}</small></div>${btn('data-relief="'+n+'" data-first="'+esc(b.name)+'"','换下'+a.name,'Ship','btn secondary')}</div>`;
    }).join('');
    const hold=T.unavailable(S);
    modal('第三队单舰轮换',note('只列出其他舰队没有在用、档案装备齐全的同舰种主力。先选休息的舰船，再核对名单。')+
      (hold.length?note('本次暂缓推荐 '+esc(hold.join('、'))+'。受损或忙碌的舰船暂缓 15 分钟，最早约 '+T.nextReview(S)+' 分钟后可重新列为候选，换入前还要核对舰况。'):'')+
      (offers||note('暂时没有符合要求的替补，请先识别四队和装备。')),act('backSheet','返回','','btn secondary'),true);
  });
  function selectedRelief(n,name){
    const code=T.route(S,V.routeMode,V.routePick).first;
    return T.reliefs(S,code,n).find(p=>p.roster[n].name===name);
  }
  on('change','select[id^="standby-"]',el=>{
    if($('sheet-title')?.textContent!=='第三队单舰轮换')return;
    const n=Number(el.id.slice(8)),slot=selectedRelief(n,el.value)?.roster[n];
    $('standby-gear-'+n).textContent=slot?slot.gear.join(' / '):'状态有变化，请重新核对';
  });
  on('click','[data-relief]',el=>{
    if(!UI.connected()||ongoing()||V.busy||$('sheet-title')?.textContent!=='第三队单舰轮换')return;
    const n=+el.dataset.relief;
    showChanges(selectedRelief(n,$('standby-'+n)?.value||el.dataset.first));
  });
  action('northSwap',()=>{
    if(!UI.connected()||ongoing()||V.busy)return;
    keepRoute();
    showChanges(T.shortNorth(S,T.route(S,V.routeMode,V.routePick).first));
  });
  action('leadSwap',()=>{
    if(!UI.connected()||ongoing()||V.busy)return;
    keepRoute();
    showChanges(T.lead(S,T.route(S,V.routeMode,V.routePick).first));
  });
  action('surfaceSwap',()=>{
    if(!UI.connected()||ongoing()||V.busy)return;
    keepRoute();
    showChanges(T.surface(S,T.route(S,V.routeMode,V.routePick).first));
  });
  action('seeChanges',()=>{
    if(!UI.connected()||ongoing()||V.busy)return;
    keepRoute();
    showChanges(T.assemble(S,T.route(S,V.routeMode,V.routePick).first));
  });
  function showChanges(plan){
    if(!plan)return toast('请先重新识别四队');
    const code=plan.code;
    V.regroup=plan;
    const rows=plan.roster.map((v,j)=>{
      const before=plan.before[j],keep=v.name===before.name;
      return `<div class="menurow"><span class="fill"><b>${j+1} · ${esc(keep?v.name:before.name+' → '+v.name)}</b><small>${esc(v.type)} · Lv.${v.level} · ${esc(v.gear.join(' / '))}</small></span>${tag(keep?'保留':'换入',keep?'green':'blue')}</div>`;
    }).join('');
    modal('调整第三队',note(code+' · 会在游戏中调整第三队。只换入空闲的上锁主力，换完核对实装，不出击、不拆装备。中断后已换入的成员会保留。')+
      rows+check('id="change-mirror"',false,'黑屏时用系统临时共享。离开游戏即停。','consent'),
      act('backSheet','返回','','btn secondary')+act('applyChanges','换舰并检查','ScanLine','btn primary'),true);
  }
  action('applyChanges',()=>{
    if(!UI.connected()||V.busy||ongoing()||!V.regroup||$('sheet-title')?.textContent!=='调整第三队')return;
    const slot=V.regroup.roster.findIndex((m,i)=>m.name!==V.regroup.before[i].name);
    const mixed=slot>0&&V.regroup.code==='2-5'&&V.regroup.before[slot].type==='航母'&&V.regroup.roster[slot].type==='战列';
    const lead=slot===0&&V.regroup.code==='2-5'&&V.regroup.before[0].type==='重巡'&&V.regroup.roster[0].type==='战巡';
    const code=T.route(S,V.routeMode,V.routePick).first;
    const north=slot===0&&code==='2-6'&&V.regroup.before[0].type==='战巡'&&T.northGroup(V.regroup.roster);
    const chosen=north?T.shortNorth(S,code):lead?T.lead(S,code):mixed?T.surface(S,code):slot>=0&&selectedRelief(slot,V.regroup.roster[slot].name);
    const plan=chosen||T.assemble(S,V.regroup.code);
    if(!plan||JSON.stringify(plan)!==JSON.stringify(V.regroup))return toast('编队有变化，请重新核对');
    const req={type:'regroup',confirmed:true,plan,...($('change-mirror').checked?{mirror:true}:{})};
    if(android.startLocal(JSON.stringify(req)))close();else toast('未更换，请确认游戏联动状态');
  });
  on('change','#course-team',el=>inspectCourse(+el.value));
  on('click','[data-verify-course]',el=>{
    if(!UI.connected()||V.busy||$('sheet-title')?.textContent!=='出击前检查')return;
    const code=T.route(S,V.routeMode,V.routePick).first;
    const c=T.crews(S,code).find(t=>t.ready&&t.team===+el.dataset.verifyCourse);
    if(!c)return toast('请重新核对编队');
    if(ongoing())return toast('请先核对上次战斗');
    const req={type:el.dataset.startCourse==='yes'?'advance':'passage',confirmed:true,plan:{code,fleet:c.team,roster:c.roster},...($('course-mirror').checked?{mirror:true}:{})};
    if(req.type==='advance'&&$('course-air')?.checked)req.plan.extraAir=true;
    if(android.startLocal(JSON.stringify(req)))close();else toast('未能开始检查，请确认游戏联动状态');
  });
  action('routeFit',()=>{keepRoute();S.fleetIndex=S.config.map.fleet-1;UI.planMap(V.code,'首通')});
  action('mapTeam',()=>UI.planMap(V.code));
  function edit(code){
    const m=L.mapBy(code);V.progressCode=code;
    modal(code+' · '+m.name,field('页面显示的进度（%）',num('boss-percent',S.port.boss[code]??'',100,0,'进度'))+
      `<div class="stack">${check('id="map-here"',S.port.currentMap===code,'设为当前海域')}
        ${check('id="map-passed"',S.cleared.includes(code),'已通关这张图')}
        ${check('id="map-suppressed"',S.port.suppressed.includes(code),'已完成压制任务')}</div>
        ${note('空白表示进度未知。压制要求 · '+(m.suppress||'待核对'))}`,
      act('mapProgress','返回总览','','btn secondary')+act('saveMapState','保存进度','Check','btn primary'));
  }
  action('editProgress',()=>edit(V.code));
  on('click','[data-set-map]',b=>edit(b.dataset.setMap));
  action('saveMapState',()=>{
    const p=S.port,code=V.progressCode,n=nullNum('boss-percent');
    if(n===null)delete p.boss[code];else p.boss[code]=n;
    if($('map-here').checked)p.currentMap=code;else if(p.currentMap===code)p.currentMap='';
    for(const [arr,id] of [[S.cleared,'map-passed'],[p.suppressed,'map-suppressed']]){
      if($(id).checked!==arr.includes(code))UI.toggle(arr,code);
    }
    for(const [k,need] of Object.entries(p.mapLocks))if(S.cleared.includes(k)||S.cleared.includes(need))delete p.mapLocks[k];
    R.touch(p,'maps');refresh();close();toast('已保存 '+code+' 的海域进度');
  });

  UI.farmStatus=()=>{
    const best=T.rank(S).best;
    return seaBanner()+`<div class="campaign-head"><span class="fill"><b>${best?'已通关图首选 · '+best.code:'按当前进度选图'}</b>
      <small>${best?best.perHour+' 个 / 小时 · '+best.n+' 轮实测':'优先试刷现有海域，或先推至指定目标'}</small></span>
      <div class="row gap wraprow">${act('mapProgress','海域进度','Map','btn secondary')}${act('farmSetup','打捞与轮换','Route','btn primary')}</div></div>`;
  };
  function setup(){
    const push=V.farmMode==='push',cost=V.farmGoal==='cost',rank=T.rank(S,cost?'cost':'rate',push);
    const chosen=rank.rows.find(x=>x.code===V.farmMap)||rank.best||rank.rows[0];
    const current=T.front(S),until=T.windowEnd(S);
    V.farmMap=chosen?.code||'';
    let body=segment('farm-mode',{stay:'只刷已通关图',push:'先推到目标图'},push?'push':'stay')+
      field('优先考虑',select('farm-goal',[['rate','每小时战利品最多'],['cost','每件消耗油弹最少']],cost?'cost':'rate','效率规则'))+
      (chosen?field('目标海域',select('farm-code',rank.rows.map(r=>[r.code,r.code+' · '+r.label+(r.open?'':' · 未通关')]),chosen.code,'打捞目标')):empty('还没有已核对的可打捞海域，请先登记进度。','Map'));
    if(chosen)body+=`<div class="assignment"><b>${chosen.code} · ${esc(chosen.label)} ${chosen.comparable?tag('实测 '+chosen.n+' 轮','green'):tag('样本不足','gold')}</b>
      ${chosen.n?'<p>'+chosen.n+' 轮 · '+chosen.minutes+' 分钟（等修 '+chosen.wait+' 分） · '+chosen.perHour+' 个 / 小时 · '+(chosen.perDrop===null?'尚无掉落':'每个油弹合计 '+chosen.perDrop)+'</p>':''}
      ${chosen.tip?'<p>'+esc(chosen.tip)+'</p>':''}</div>`;
    body+=note('每张图至少 3 轮、出击合计 15 分钟且有掉落才参与排名。效率计入停队等修和零掉落轮次，油弹含修理用油。出击油弹没有记录时不排成本。');
    let foot=act('mapProgress','海域总览','','btn secondary');
    if(chosen&&!chosen.open){
      body+=note((current.code?'从 '+current.code+' 开始，':'先确认当前进度，')+'目标 '+chosen.code+'。请先核对带路并逐图推到目标，只有确认通关后才能进入轮换。','TriangleAlert','warm');
      foot+=act('pushTarget','去推图','Map','btn primary');
    }else if(chosen){
      const p=S.config.map;
      body+=UI.sessionField('farm-session')+'<h3>轮换编队</h3>'+[1,2,3,4].map(id=>{
        const entry=T.readiness(S,id);
        return `<div class="optional-row">${check('id="farm-team'+id+'"',id===p.fleet,'第 '+id+' 队')}<small>${esc(entry.why)}</small></div>`;
      }).join('')+`<div class="row spread tail">${navButton('fleet','lineup','核对编队')}${btn('data-manage="repair"','查看修理','Bath','link')}</div>
      <div class="formgrid">${field('出征次数',num('farm-count',Math.max(1,p.count),20,1,'出征次数'))}
        ${field('每轮战斗节点',select('farm-nodes',[2,3,4,5,6],Math.max(2,p.nodes),'每轮战斗节点'))}
        ${field('阵型',select('farm-formation',G.formations,p.formation,'阵型'))}
        ${field('今日已获得',num('farm-gain',T.today(S),500,0,'已获得战利品'))}
        ${check('id="farm-wait"',false,'全队休整时，等最早结束的队伍，最多等 '+(S.port.sessionMinutes-30)+' 分钟','span2')}
        ${check('id="farm-detour"',p.detour,'优先尝试迂回','span2')}</div>
      ${until?note('本次有效至北京时间 '+new Date(L.clock(until).t).toISOString().slice(5,16).replace('T',' ')):
      note('未收录当前打捞开放期。只有在游戏中明确看到活动开放时，才填写本期截止时间。本次确认不会随备份或重启保留。','TriangleAlert','warm')+
        field('本期活动截止时间 · 北京时间','<input type="datetime-local" id="farm-end">')}
      ${check('id="farm-verify"',false,'已核对活动、今日额度、游戏内队号、阵容和当前战损','consent')}`;
      foot+=act('planFarm','检查轮换','ListChecks','btn primary');
    }else foot+=act('profile','识别港区','ScanLine','btn primary');
    modal('打捞与轮换',body,foot,true);
  }
  action('farmSetup',setup);
  on('change','#farm-session',e=>{
    const n=Number(e.value);
    if(V.busy||![45,120,240,480].includes(n))return;
    S.port.sessionMinutes=n;UI.save();setup();
  });
  on('click','[data-farm-mode]',b=>{V.farmMode=b.dataset.farmMode;V.farmMap='';setup()});
  on('change','#farm-goal',e=>{V.farmGoal=e.value;V.farmMap='';setup()});
  on('change','#farm-code',e=>{V.farmMap=e.value;setup()});
  action('pushTarget',()=>{
    if(!S.pinned.includes(V.farmMap))S.pinned.push(V.farmMap);
    UI.save();visit(T.front(S).code||V.farmMap);toast('已收藏目标图 '+V.farmMap+'。确认通关后再安排轮换');
  });
  action('planFarm',()=>{
    if(!$('farm-verify').checked)throw Error('请先核对游戏内的活动、队伍和战损');
    const cfg={code:val('farm-code'),formation:val('farm-formation'),count:fromNum('farm-count'),nodes:+val('farm-nodes'),
      teams:[1,2,3,4].filter(i=>$('farm-team'+i).checked),detour:$('farm-detour').checked,allowWait:$('farm-wait').checked,logged:fromNum('farm-gain')};
    let end=S.port.lootEnd;
    if($('farm-end')){
      end=Date.parse(val('farm-end')+':00+08:00');
      if(!Number.isFinite(end)||end<=Date.now()||end>Date.now()+45*86400000)throw Error('请核对活动截止时间，非活动期不要启动');
    }
    const plan=T.rotation({...S,port:{...S.port,lootEnd:end}},cfg);
    S.port.lootEnd=end;V.rotationCfg=cfg;V.rotation=plan;
    const {fleets,startAt}=plan.rotation;
    const order=Array.from({length:cfg.count},(_,i)=>fleets[i%fleets.length]+' 队');
    const available=win||UI.linked&&android.connected();
    modal('确认打捞轮换',`<div class="callout">${badge('Route')}<span class="fill"><b>${cfg.code} · ${cfg.count} 次 · ${cfg.nodes} 个战斗节点</b><small>${cfg.formation} · ${cfg.detour?'优先迂回':'不迂回'} · 不消耗快修</small></span></div>
      <p>${order.join(' → ')}</p>${startAt?note('先等实际修理计时结束，约 '+Math.ceil((startAt-Date.now())/60000)+' 分钟。保持母港前台。'):''}
      ${note('只操作本次选中的游戏内队号，休整中的其他编队不参战。遇到中破、大破、满舱或未确认回港时停止。每轮可能自动补给、续派远征和夜战。')}
      ${note('掉落数量需在游戏核对，无法按未识别的掉落自动停。请按剩余额度设置出征次数。单次最多 '+S.port.sessionMinutes+' 分钟，包含休整等待。','TriangleAlert','warm')}
      ${available?note('个人开发，仅供个人使用。模拟操作可能违反游戏协议，存在资源损失与封号风险。在适用法律允许的范围内开发者不承担责任。','ShieldAlert','warm')+
        check('id="farm-consent"',false,'接受风险，确认本轮编队和操作','consent'):note('此处只预览方案。执行需电脑端连接专用模拟器，或安卓端手动授权。')}`,
      act('farmSetup','修改安排','','btn secondary')+(available?act('launchFarm','开始轮换','Play','btn primary'):act('device','查看设备','Settings','btn primary')));
  });
  action('launchFarm',()=>{
    if(!$('farm-consent')?.checked)return toast('请先核对本轮操作与风险提示');
    const plan=T.rotation(S,V.rotationCfg);
    if(JSON.stringify(plan)!==JSON.stringify(V.rotation)){setup();return toast('编队或时间已变化，请重新检查')}
    if(!UI.runRotation(plan))toast('任务未开始，请检查当前设备');
  });
})(window.Sortie,window.PortReader);
