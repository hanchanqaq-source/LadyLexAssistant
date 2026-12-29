'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;

  action('fleetRead',()=>{
    if(!UI.connected())return UI.linked?UI.goAccess?.()||toast('请在设备页开启联动服务'):UI.openPhoto?.()||toast('可通过港区档案导入截图');
    modal('识别四支舰队',`<p>回到母港后依次读取一至四队。只查看编队和装备，不更换舰船，不花资源。</p>
      ${note('整屏画面仅在内存处理。确认后可将识别出的舰船头像保存在这台设备，不写入备份。','ScanLine')}
      ${check('id="fleetMirror"',false,'黑屏时用系统临时共享。系统可能共享整屏，离开游戏即停。','consent')}`,
      act('close','返回','','btn secondary')+act('startFleetRead','开始识别','ScanLine','btn primary'));
  });
  action('startFleetRead',()=>{
    if(!UI.connected()||V.busy||$('sheet-title')?.textContent!=='识别四支舰队')return;
    const req={type:'fleetRead',confirmed:true,plan:{},...($('fleetMirror').checked?{mirror:true}:{})};
    if(android.startLocal(JSON.stringify(req)))close();else toast('检查联动服务后重试');
  });

  const roster=()=>S.fleets[S.fleetIndex];
  const F=window.Fitting;
  const source=()=>roster().some(v=>v.ship)?F.origins[S.port.fleetSource[S.fleetIndex]]:'空队';
  const mapSpeed=()=>{
    const speed=window.Sortie.averageSpeed(roster().map((_,i)=>F.resolve(S,S.fleetIndex,i)));
    return speed?'带路平均航速约 '+window.Sortie.displaySpeed(speed):'';
  };
  const manual=()=>{S.port.fleetSource[S.fleetIndex]='manual';if($('fleet-source'))$('fleet-source').textContent=source();if($('fleet-speed'))$('fleet-speed').textContent=mapSpeed()};
  const portraitKey='lady.lex.portraits.1';
  const validPic=url=>typeof url==='string'&&url.length<45000&&/^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(url);
  let portraits={};
  function proof(raw,gear,open=false,verified=false){
    if(!gear||!raw.outfit)return '';
    const rows=gear.map((result,j)=>{
      const frames=raw.outfit.map(frame=>frame?.[j]);
      if(result||!frames.every(f=>f?.on===true))return '';
      const clues=frames.map(f=>[...new Set([f.caption,f.name,...(f.stats||[])].filter(v=>typeof v==='string'&&v.trim()))]
        .map(t=>esc(t.slice(0,32))).slice(0,9).join(' '));
      return `<div><b>第 ${j+1} 格</b>${clues.map((t,k)=>'<small>第 '+(k+1)+' 次　'+(t||'没有可用读数')+'</small>').join('')}</div>`;
    }).join('');
    return rows?'<details class="mount-proof"'+(open&&!verified?' open':'')+'><summary>'+(verified?'查看匹配依据':'查看待核对的读数')+'</summary>'+rows+'</details>':'';
  }

  try{portraits=JSON.parse(localStorage.getItem(portraitKey)||'{}')||{}}catch{}
  const photo=(v,src=portraits[v.name])=>validPic(src)?
    `<img class="portrait" src="${src}" alt="${esc(v.name)} 头像">`:
    `<span class="portrait no-photo" aria-label="暂无头像">${ic('Ship',24)}<small>${esc(v.type||'未识别')}</small></span>`;
  function fleetMember(v,i){
    const m=F.resolve(S,S.fleetIndex,i);
    const who=btn('data-member="'+i+'"',v.ship||'空位','','member-name','第 '+(i+1)+' 位 '+(v.ship||'空位'));
    const kit=m?.equipped?.filter(Boolean)||[],frozen=m?.verifiedGear||m?.keepKit,rec=m&&F.reserved(S.port,m);
    const type=m?F.typeOf(m):C.shipNames[v.ship]||'';
    const repeated=v.ship&&S.port.sharedMounts.some(q=>q.ship===v.ship);
    const actual=m&&F.lastMounts(m,S.fleetIndex,i);
    const hp=m&&F.lastHP(m,S.fleetIndex,i);
    const strength=hp?tag('上次耐久 '+hp,hp.split('/')[0]===hp.split('/')[1]?'':'gold'):'';
    const summary=actual&&(actual.some(Boolean)||m.sighting.matched)?actual.slice(0,m.slots||4).map(v=>esc(v||(m.sighting.matched?'组合匹配':'待核对'))).join(' · '):kit.length?kit.map(esc).join(' · '):v.gear?'草案 · '+esc(v.gear):repeated?'同名舰共用记录，待核对实装':v.ship?'实装未核实':'还没有识别到舰船';
    return `<article class="member-row ${i===0?'lead':''}">
      <div class="portrait-box">${photo(m||{name:v.ship,type})}<span>${i?'0'+(i+1):'旗舰'}</span></div>
      <div class="member-info"><div class="row wraprow">${who} ${m?tag('Lv.'+m.level,'blue'):''} ${strength}
        ${frozen?tag(m.verifiedGear?'配装已确认':'已保护','green'):rec?tag('已预留','blue'):''}</div>
        <small>${m?esc(type)+' · '+(m.level<120?'距 120 级还差 '+(120-m.level)+' 级':'等级达标')+' · 技能 '+(m.skill??'待识别')+(m.skill===undefined||m.skill==null?'':' / '+(m.skillMax??3)):esc(type)||'未匹配'}</small>
        <div class="member-kit">${summary}</div></div>
      ${btn('data-member="'+i+'"',m?'配装':'核对','ChevronRight','link member-more','查看第 '+(i+1)+' 位配装')}
    </article>`;
  }
  UI.onRelease('核对舰队识别',()=>{V.fleetRead=null;V.swapped=false});
  window.onLadyFleet=pages=>{
    const cards=[];
    const inspection=pages.length===1&&L.mapBy(pages[0].preflight)?pages[0]:null;
    const rosterOnly=inspection?.rosterOnly===true&&inspection?.regroup===true&&inspection.team===3;
    const seen=new Set();
    for(const batch of pages){
      if(batch.kind!=='team'||seen.has(batch.team))throw Error('队号重复');
      seen.add(batch.team);
      const results=F.matchFleet(S,batch.team,batch.ships);
      results.forEach(({position,i},k)=>cards.push({team:batch.team-1,index:position,i,raw:batch.ships[k],rosterOnly,gear:rosterOnly?null:F.readMounts(batch.ships[k].outfit)}));
    }
    if(!cards.length)return toast('没有可靠的舰队读数，原编队未改动');
    V.fleetRead=cards;
    V.swapped=inspection?.regroup===true&&inspection.team===3;
    const detected=cards.reduce((t,{raw})=>t+(raw.outfit?.[0]?.filter((s,i)=>s?.on&&raw.outfit[1]?.[i]?.on).length||0),0);
    const slots=cards.reduce((a,c)=>a+(c.gear?.filter(Boolean).length||0),0);
    const verified=!rosterOnly&&cards.length===6&&detected>=12&&detected===inspection?.verifiedLoadout&&slots<=detected;
    if(verified&&cards.every(c=>c.i>=0)&&new Set(cards.map(c=>c.i)).size===6&&cards.every(c=>
       c.raw.outfit[0].filter((s,i)=>s?.on&&c.raw.outfit[1][i]?.on).length===S.port.ships[c.i].slots)){
      for(const c of cards)c.matched=true;
    }
    const readout=rosterOnly?'只同步名单和耐久，原配装档案不变。出击前请重新识别装备。':verified?detected+' 格均与档案匹配。'+slots+' 格确认了名称。'+
      (detected>slots?'另 '+(detected-slots)+' 格通过装备组合核对，保留原记录，不推断槽序。':''):
      '识别到 '+detected+' 件实装，其中 '+slots+' 件已确认。保留未核实的原记录，资料一致时补齐槽序。';
    const views=cards.sort((a,b)=>a.team-b.team||a.index-b.index).map(({team,index,i,raw,gear},k)=>{
      const candidate=F.levelCandidate(S,cards,k);
      cards[k].candidate=candidate;
      const prior=i<0&&S.port.fleetSource[team]==='observed'?F.resolve(S,team,index):null;
      const stale=candidate<0&&prior?.name===raw.name&&prior&&prior.level!==raw.level?
        '<small>原记录 Lv.'+Number(prior.level)+'，请核对船坞。没有修改等级。</small>':'';
      const rise=candidate<0?'':check('id="level-'+team+'-'+index+'"',false,'同步本机等级 '+S.port.ships[candidate].level+' → '+raw.level+'（同一站位，耐久上限与装备相符）','consent');
      const ship=S.port.ships[i],correct=ship&&L.norm(S.fleets[team][index].ship)===L.norm(ship.name);
      return `<div class="fleet-match">${photo(raw,raw.photo)}<div class="fill">
        <b>${esc(ship?.name||raw.name)} · Lv.${Number(raw.level)}</b>
        <small>第 ${team+1} 队 · 第 ${index+1} 位 · ${esc(raw.type)}${raw.hp?' · 耐久 '+esc(raw.hp):''}</small>
        ${gear?'<small class="observed-kit">实装 · '+gear.slice(0,ship?.slots||4).map(x=>esc(x||(verified?'组合匹配':'待核对'))).join(' / ')+'</small>':''}${stale}${proof(raw,gear,!!inspection,verified)}${rise}</div>
        ${tag(correct?'已匹配':ship?'队员不同':rise?'可能升级':'待核对',correct?'green':'gold')}</div>`;
    }).join('');
    const n=cards.filter(c=>c.i>=0).length,levels=cards.filter(c=>c.candidate>=0).length;
    const review=(typeof inspection?.review==='string'?inspection.review:'').replace(/[。，]*未出征[。]?$/,'')||'出击前检查已中止';
    const hurt=inspection?cards.filter(c=>Harbor.durability(c.raw.hp)).filter(c=>{
      const [left,total]=Harbor.durability(c.raw.hp).split('/');return left!==total;
    }).map(c=>c.raw.name+' '+Harbor.durability(c.raw.hp)):[];
    const rested=UI.linked&&V.swapped&&n===6?window.Sortie.observeRelieved(S,inspection):[];
    const notice=(hurt.length?'耐久未满 · '+hurt.join('、')+'。请先轮换或等待修理。':'')+
      (rested.length?rested.join('、')+'换下时耐久未满，15 分钟内暂不推荐为替补。':'');
    modal('核对舰队识别',(inspection?note(inspection.preflight+' · '+review+'。未出征。'+notice+(V.swapped?'取消保存后，游戏里仍会保留这次换舰。':'')):'')+`<p>读到 ${seen.size} 队，共 ${cards.length} 个位置，${n} 艘可唯一关联。${levels?'另有 '+levels+' 艘可能升级，勾选对应舰船后才会更新。':''}${readout}</p>
      ${check('id="storePhotos"',true,'保存匹配的本机头像，不含整屏，不随备份导出','consent')}
      ${check('id="replaceTeam"',!!inspection?.regroup&&n===6&&S.port.fleetSource[2]==='observed','也更新完整匹配的六人编队，会覆盖对应队伍草案')}
      <div class="match-grid">${views}</div>`,act('close','取消','','btn secondary')+
         (n||levels?act('saveFaces','保存识别','Check','btn primary'):''),true);
  };
  action('saveFaces',()=>{
    if(!V.fleetRead||$('sheet-title')?.textContent!=='核对舰队识别'||!$('sheet')?.open)return;
    const data=V.fleetRead;let saved=0,teams=0,promoted=0;
    const chosen=data.filter(c=>c.candidate>=0&&$('level-'+c.team+'-'+c.index)?.checked);
    if(chosen.some(c=>F.levelCandidate(S,data,data.indexOf(c))!==c.candidate))throw Error('等级或队伍已变化，请重新识别');
    for(const c of chosen){
      c.i=c.candidate;S.port.ships[c.i].level=c.raw.level;promoted++;
    }
    for(const {team,index,i,gear,matched,raw,rosterOnly} of data){
      const ship=S.port.ships[i];
      if(ship&&rosterOnly){
        if($('replaceTeam').checked)F.observeMounts(S.port,ship,team,index,[null,null,null,null],Date.now(),false,raw.hp);
      }else if(ship&&gear)F.observeMounts(S.port,ship,team,index,gear,Date.now(),matched,raw.hp);
    }
    if($('storePhotos').checked){
      const next={...portraits};
      for(const {i,raw} of data){
        const ship=S.port.ships[i];
        if(ship&&validPic(raw.photo)&&ship.level===raw.level&&ship.lock==='main'){
          next[ship.name]=raw.photo;saved++;
        }
      }
      try{localStorage.setItem(portraitKey,JSON.stringify(next));portraits=next}
      catch{throw Error('没有足够本机空间保存头像，请先在设置中清理旧头像')}
    }
    if($('replaceTeam').checked)for(let k=0;k<4;k++){
      const rows=data.filter(c=>c.team===k);
      if(rows.length!==6||rows.some(c=>c.i<0)||new Set(rows.map(c=>S.port.ships[c.i].name)).size!==6)continue;
      S.fleets[k]=rows.map(({i,index})=>{
        const ship=S.port.ships[i].name,old=S.fleets[k][index];
        return {ship,gear:old.ship===ship?old.gear:''};
      });
      S.port.fleetSource[k]='observed';teams++;
    }
    const swapped=V.swapped;
    V.fleetRead=null;V.swapped=false;save();go('fleet','lineup');
    toast((promoted?'已同步 '+promoted+' 艘等级 · ':'')+(swapped?(teams?'第三队已同步到本机':'换舰已生效，本机编队未覆盖')+' · 已保存 '+saved+' 个头像':
      '已保存 '+saved+' 个头像，更新 '+teams+' 队 · 游戏未改动'));
  });
  action('forgetFaces',()=>{
    modal('清理本机头像',note('只删除头像缓存，不改舰船、队伍、配装或游戏。'),
      act('close','取消','','btn secondary')+act('deleteFaces','清理头像','','btn primary'));
  });
  action('deleteFaces',()=>{localStorage.removeItem(portraitKey);portraits={};close();draw();toast('本机头像已清理')});
  function focusView(index=-1){
    const party=roster().map((_,j)=>F.resolve(S,S.fleetIndex,j)).filter(m=>m?.lock==='main');
    const ids=party.map(m=>S.port.ships.indexOf(m));
    const role=V.focusRole||'均衡';
    const plan=F.focus(S,ids,role,index);
    const chosen=plan.first;
    const options=party.map((m,j)=>[ids[j],m.name+' · Lv.'+m.level]);
    V.focusPlan=chosen;
    modal('逐舰毕业',note('先用闲置装备补齐全队缺口，有余量再给优先舰升级。保留已保护、已装备和已预留的物品。每次只为一艘预留。')+
      (ids.length?`<div class="kit-controls">${field('这次优先',select('focus-ship',[[-1,'按本队顺序'],...options],index,'优先舰船'))}${field('用途',select('focus-role',F.roles,role,'配装用途'))}</div>`:
        note('还没有匹配到本队的锁定主力。请先识别四队。'))+
      (chosen?`<div class="menurow">${photo(S.port.ships[chosen.i])}<div class="fill"><b>先给 ${esc(chosen.name)} 配装</b>
        <small>${esc(F.status(S.port.ships[chosen.i]).next)}</small></div></div>
        ${chosen.slots.map((m,k)=>`<div class="menurow"><div class="fill"><b>${k+1} · ${esc(m.kind)}</b><small>${esc(m.old||'空位或待核对') }${m.source==='库存'?' → '+esc(m.name):''}</small></div>${tag(m.source,m.source==='库存'?'blue':'')}</div>`).join('')}`:
        ids.length?note('当前没有能直接分给这队的升级件。可换用途或核对闲置装备。'):'')+
      (plan.rows.length?'<h3>全队进度</h3>'+plan.rows.map(r=>{
        const v=S.port.ships[r.i],st=F.status(v);
        return `<div class="menurow"><div class="fill"><b>${esc(v.name)}</b><small>${esc(st.next)}</small></div>
          <div class="row gap wraprow">${tag(st.trained?'养成毕业':'养成中',st.trained?'green':'')}${tag(st.equipped?'配装毕业':r.protected?'受保护':'待配装',st.equipped?'green':'')}</div></div>`;
      }).join(''):'')+plan.warnings.map(w=>note(w)).join(''),
      act('backSheet','返回','','btn secondary')+(chosen?act('reserveFirst','只为这艘预留','Boxes','btn primary'):''),true);
  }
  UI.onRelease('逐舰毕业',()=>{V.focusPlan=null});
  action('focusKit',()=>{V.focusRole='均衡';focusView()});
  on('change','#focus-ship',el=>focusView(+el.value));
  on('change','#focus-role',el=>{V.focusRole=el.value;focusView(+val('focus-ship'))});
  action('reserveFirst',()=>{
    if(!V.focusPlan||$('sheet-title')?.textContent!=='逐舰毕业')return;
    const name=V.focusPlan.name;
    F.reserveKit(S,V.focusPlan,V.focusRole);
    save();refresh();focusView();toast('已为 '+name+' 预留。游戏装备未改动');
  });
  function kitView(){
    const i=V.kitIndex,m=S.port.ships[i];
    if(!m)return toast('请先核对船坞中的舰船身份');
    const role=V.kitRole||'均衡',roleChanged=V.reconsider===i;
    const result=F.fit(S,[i],role,Date.now(),roleChanged?i:-1),row=result.rows[0],stats=F.status(m);
    const rec=F.reserved(S.port,m);
    const mounted=(m.equipped||[]).filter(Boolean);
    const unknown=S.port.sharedMounts.filter(x=>x.ship===m.name);
    const slots=(row?.slots||[]).map(({name,old,kind,stat,source,ideal,preferred,owners=[],upgrade},j)=>{
      const target=upgrade||name,why=upgrade?'有闲置升级件 · '+upgrade:
        source==='库存'?(old?'可替换':'可补上')+' · '+target:source==='待补'?'暂无可用装备':source;
      const held=preferred&&preferred!==name&&owners.length?
        '较优的 '+preferred+' 在 '+owners.join('、')+'，不借用':'';
      const recommendation=ideal&&ideal!==target?'图鉴参考 · '+ideal+'（按'+stat+'）':'';
      return `<article class="kit-item">
        <div class="row spread wraprow"><b>${j+1} · ${esc(kind)}</b>${tag(why,upgrade||source==='库存'?'blue':'')}</div>
        <p>本机记录　${esc(old||'待识别')}${target&&target!==old?'　→　<strong>'+esc(target)+'</strong>':''}</p>
        ${target?'<small>'+esc(L.stats(target)||'属性待核对')+' · 闲置 '+F.count(S,target).idle+' 件</small>':''}
        ${held?'<small class="ownership">'+esc(held)+'</small>':''}
        <small>${esc(recommendation)}</small></article>`;
    }).join('');
    const mismatch=unknown.length?note('同名舰另有 '+unknown.reduce((sum,q)=>sum+q.qty,0)+' 件装备待核对归属，未加入可用库存。','Info','warm'):'';
    const canPlan=row&&!row.protected&&row.slots.some(v=>v.source==='库存')&&m.slots;
    V.kitRow=row;
    modal('配装与养成',`<div class="fleet-match">${photo(m)}<div class="fill"><b>${esc(m.name)}　Lv.${m.level}</b>
      <small>${esc(F.typeOf(m))} · ${esc(stats.next)}</small><small>当前记录 ${mounted.length} / ${m.slots||'?'} 格 · ${m.verifiedGear?'配装毕业':m.keepKit?'原装已保护':rec?'计划已预留':'未确认槽序'}</small></div></div>
      <div class="yard-order">${tag(stats.trained?'养成毕业':'养成中',stats.trained?'green':'')}${tag(stats.equipped?'配装毕业':'配装待核对',stats.equipped?'green':'')}</div><div class="kit-controls">${field('配装侧重',select('kit-role',F.roles,role,'选择配装方向'))}
        ${btn('data-hull="'+i+'"','核对实装与技能','Pencil','btn secondary')}</div>
      ${mismatch}${result.warnings.map(w=>note(w)).join('')}
      ${slots||note('当前没有可靠的配装建议，暂时保留原装备。')}
      ${row?.protected?note('当前配装不会被其他舰船或重新配队改动。要比较升级，请选择「看升级方案」。','Shield','')+act('reconsider','看升级方案','ChevronRight','link'):''}
      ${rec?act('cancelKit','取消预留','','link subdued'):''}
      ${m.verifiedGear||m.keepKit?act('unfreezeKit','取消保护','','link subdued'):''}
      <p>只分配闲置装备，按属性和用途排序。保留原装和预留计划不会更改游戏，套装效果及特殊限制需在游戏中核实。</p>`,
      act('close','返回','','btn secondary')+
      (stats.filled&&!m.verifiedGear&&!m.keepKit?act('protectKit','保留原装','Check','btn secondary'):'')+
      (canPlan?act('holdKit','预留推荐装备','Boxes','btn primary'):''),true);
  }
  on('click','[data-member]',b=>{
    const pos=+b.dataset.member,m=F.resolve(S,S.fleetIndex,pos);
    if(!m){
      if(UI.connected())return document.querySelector('[data-action="fleetRead"]').click();
      return toast('请先识别港区，或在手动编辑中核对舰名');
    }
    V.kitIndex=S.port.ships.indexOf(m);V.kitRole=F.reserved(S.port,m)?.role||'均衡';V.reconsider=-1;
    kitView();
  });
  on('change','#kit-role',()=>{V.kitRole=val('kit-role');kitView()});
  action('reconsider',()=>{V.reconsider=V.kitIndex;kitView()});
  function clearKit(){
    const ship=S.port.ships[V.kitIndex];
    S.port.kitPlans=S.port.kitPlans.filter(v=>v.name!==ship.name);
    return ship;
  }
  action('holdKit',()=>{F.reserveKit(S,V.kitRow,V.kitRole);close();refresh();toast('已为这艘船预留，不会重复分配')});
  action('cancelKit',()=>{clearKit();close();refresh();toast('已释放预留装备')});
  action('protectKit',()=>{clearKit().keepKit=true;close();refresh();toast('已保留这艘船的原装')});
  action('unfreezeKit',()=>{Object.assign(S.port.ships[V.kitIndex],{keepKit:false,verifiedGear:false});close();refresh();toast('已取消原装保护，未更换装备')});
  const suggested=L.uniq([...G.training.flatMap(r=>r[1].split(' ')),...C.chests.flatMap(r=>r[1].split('，'))]);
  const slot=(v,i)=>`<div class="shiprow"><div class="slotnumber">${i+1}</div><div class="shipinputs"><input aria-label="第 ${i+1} 位舰船" data-ship="${i}" list="suggested" maxlength="50" placeholder="${i===0?'旗舰':'舰船名称'}" value="${esc(v.ship)}">
      <input aria-label="第 ${i+1} 位装备" data-kit="${i}" placeholder="装备或备注" maxlength="220" value="${esc(v.gear)}"></div>
      <div class="row">${btn('data-up="'+i+'"'+(i?'':' disabled'),'','ArrowUp','iconbtn','向前调整')}${btn('data-down="'+i+'"'+(i<5?'':' disabled'),'','ArrowDown','iconbtn','向后调整')}</div></div>`;
  renderers.lineup=()=>`<div class="split rightwide"><div>${panel(title('舰队编成',navButton('fleet','equipment','选装备','Boxes'),'看实装、练度和替换建议。草案与游戏实际编成分开。'),
    `<div class="port-actions">${UI.linked?act('fleetRead','识别四队','ScanLine','btn primary'):''}${act('planFleet','按港区配队配装','Ship','btn primary')}${navButton('fleet','yard','我的舰船','Layers','btn secondary')}${act('gearStock','我的库存','Boxes','btn secondary')}</div>`+
    segment('fleetid',{0:'一队',1:'二队',2:'三队',3:'四队'},S.fleetIndex)+
    `<small id="fleet-speed" class="muted">${esc(mapSpeed())}</small>`+
    `<div class="row spread wraprow gap tail"><span>${F.purposes[S.fleetIndex]} · <b id="fleet-source">${source()}</b></span>${act('focusKit','逐舰毕业','Flag','btn secondary')}${act('trainingFleet','推荐养成队','Ship','btn secondary')}</div>`+
    `<datalist id="suggested">${suggested.map(n=>'<option value="'+esc(n)+'"></option>').join('')}</datalist>
    <div class="fleet-cards">${roster().map(fleetMember).join('')}</div>
    <details id="formationEditor"><summary>手动编辑舰名、站位和备注</summary>
      <div class="fleet-list">${roster().map(slot).join('')}</div>
      ${act('finishEdit','完成编辑','Check','btn secondary')}</details>
    <div class="row spread tail">${act('copyFleet','复制编队','ClipboardCopy','link')}${act('useArena','设为演习队','Check','link')}${act('useSortie','设为推图队','Check','link')}</div>`)}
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
  action('finishEdit',()=>refresh());
  action('useArena',()=>{S.config.exercise.fleet=S.fleetIndex+1;refresh();toast('已设置演习队号')});
  action('useSortie',()=>{S.config.map.fleet=S.fleetIndex+1;refresh();toast('已设置推图队号')});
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
