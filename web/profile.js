'use strict';
(function(R,H){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,select,field,num,val,fromNum,check,on,action,toast,save,close,modal,go,navButton,refresh}=UI;
  const icons={stocks:'Layers',cores:'Shield',maps:'Map',expedition:'Ship',ships:'Ship',gear:'SlidersHorizontal',repair:'Bath',daily:'ListChecks',events:'CalendarDays',shop:'Gift',decisive:'Flag'};
  const hints={stocks:'点母港资源栏读完整数字。快修看「生活区 → 浴场 → 选择舰船」上方的工具数，灰色开关不代表库存。',cores:'在「出征 → 战役」读一页，或从侧栏进入「改造 → 改造 → 核心列表」，上下各读一页。不要点分解。',maps:'逐章打开海域，保留关卡号、通关或压制字样、进度百分比。',expedition:'打开远征解锁页和第 5 至 8 队编成，核对旗舰等级与舰种。',ships:'船坞 → 编队 → 点一艘船，打开七列「选择舰船」。保持普通模式、全部舰船和横屏，等列表停稳再读。金锁保留，灰锁和不清楚的锁标需核对。',gear:'切到未装备列表，拍到完整装备名和闲置数量。装备中的物品另记在舰船上。',repair:'在浴场点「选择舰船」读快修库存。修理时间请保留舰名和剩余时长。',daily:'打开每日、周常任务和演习页，拍到任务名及进度。',events:'打开限时任务，保留标题、当前进度、目标和截止日期。',shop:'活动 → 战利品 → 装备。保留右上角余额、商品全名、剩余次数和单价，列表静止后再读。',decisive:'打开舰队决战，保留 E1 至 E6 的关卡号和磁盘数量。'};
  const states={empty:'未识别',partial:'部分记录',ready:'已核对',stale:'需更新'};
  const labels={empty:'',partial:'blue',ready:'green',stale:'gold'};
  const sections=UI.sections={};
  UI.linked=android?.mode?.()==='linked';
  if(UI.linked&&!V.readonly)try{window.Sortie.connectHolds(S,localStorage)}catch{}
  UI.connected=()=>!!(UI.linked&&android.connected?.());
  UI.hasLinked=()=>!!(android&&!UI.linked&&android.hasLinked?.());
  UI.linkButton=()=>UI.hasLinked()?act('openLinked','打开联动版','Smartphone','btn secondary'):act('linkHelp','如何联动','CircleHelp','btn secondary');
  const offlineTip='太太助手已合并攻略、截图识别和可选的游戏联动。旧普通版的本机档案独立保留，可到设置里复制备份，再到太太助手恢复。';
  action('openLinked',()=>{
    if(!UI.hasLinked()||!android.openLinked?.())linkHelp();
  });
  function linkHelp(){
    modal('如何使用联动版',note(offlineTip)+
      '<p>安卓 11 及以上安装「太太助手.apk」即可。只查攻略、配装或导入自己选的截图时，无需开启无障碍。</p><p>想让助手操作游戏，点「读游戏画面」，按提示开启联动。每次读屏前单独确认，授权本身不会开始盘点。</p>',
      act('close','知道了','','btn primary'));
  }
  action('linkHelp',linkHelp);
  const summary=()=>R.summary(S);
  const when=t=>new Date(L.clock(t).t).toISOString().slice(5,16).replace('T',' ');
  const areaStatus=a=>{
    if(a.state==='partial'&&a.total!==null){
      if(a.gap)return tag('数量有差异','gold');
      if(a.pending)return tag('待核型号','gold');
      if(a.gap===0)return tag('总数相符','blue');
    }
    return tag(states[a.state],labels[a.state]);
  };
  const counts=rows=>({
    recorded:rows.filter(a=>a.state!=='empty').length,
    ready:rows.filter(a=>a.state==='ready').length
  });
  const gapText=a=>a.gap?(a.gap>0?'还差 ':'多出 ')+Math.abs(a.gap)+(a.id==='gear'?' 件':' 艘'):
    a.missing.length?'待补 · '+a.missing.join('、'):'';
  UI.scanStatus=()=>{
    if(!android)return '';
    const {recorded,ready}=counts(summary());
    const status=recorded?'已记录 '+recorded+' 类 · 已核对 '+ready+' 类':'尚未盘点';
    const subtitle=UI.linked?(UI.connected()?'授权已就绪，确认后才读屏':'点「读游戏画面」按提示授权'):'普通版用截图，联动版可直接读游戏';
    return `<div class="scan-status ${UI.linked?'is-linked':''}"><div><b>${status}</b><small>${subtitle}</small></div>${UI.linked?act('profile','港区档案','Layers','btn secondary'):UI.linkButton()}</div>`;
  };
  const iconFor=id=>badge(icons[id],['stocks','repair','expedition'].includes(id)?'teal':id==='shop'||id==='cores'?'orange':'blue',18);
  const quick=(id,text=H.areas[id])=>btn('data-area="'+id+'"',text,icons[id],'btn secondary');
  UI.areaButton=quick;
  const edit=(id,text='查看与修改')=>btn('data-manage="'+id+'"',text,'ChevronRight','link');
  UI.profileCard=()=>{
    const list=summary(),started=list.filter(a=>a.state!=='empty').length;
    const missing=list.find(a=>a.state!=='ready');
    return panel(title('我的港区',act('profile','查看档案','ChevronRight','link')),
      `<div class="port-overview"><div><b>${started?'已记录 '+started+' 类资料':'先认识你的港区'}</b><small>${esc(started?(missing?'待核对 · '+missing.name:'已逐项核对，请留意变化'):'资源、核心、进度、舰船和装备')}</small></div>${badge('ScanLine','blue')}</div>
      <div class="row wraprow gap tail">${win||android?act('open','打开游戏','Play','btn secondary'):act('record','登记进度','Plus','btn secondary')}${btn('data-manage="cores"','选择核心','Shield','btn secondary')}</div>`);
  };
  const scanButtons=()=>{
    const photo=android?.photos?act('photos','选择截图','ScanLine','btn primary'):'';
    const screenshot=win?act('scanDesktop','识别模拟器当前页','ScanLine','btn primary'):'';
    const tour=win||UI.linked?act('tour','一键检查日常','ListChecks','btn primary'):'';
    return `<div class="port-actions">${tour}${UI.linked?act('liveRead','读游戏画面','ScanLine','btn secondary'):''}${screenshot}${photo}${act('pasteScan','粘贴文字','ClipboardCopy','btn '+(photo||screenshot?'secondary':'primary'))}</div>`;
  };
  function profile(){
    const rows=summary(),{recorded,ready}=counts(rows);
    const next=rows.find(r=>r.state!=='ready');
    const instruction=win||UI.linked?'一键检查从母港出发，自动查看资源、任务和战役。盘点舰船、装备时请单独读相应页面。':android?.photos?'普通版请从相册选 1 至 16 张游戏截图。想边翻页边识别，可用联动版。':'可按行粘贴游戏文字。';
    modal('识别港区',`<div class="port-intro"><div class="row spread wraprow gap"><b>已记录 ${recorded} 类 · 已核对 ${ready} / ${rows.length} 类</b>${next?tag('下一步 · '+next.name,'blue'):tag('核对完成','green')}</div>
      ${bar(ready,rows.length)}<p>${instruction}确认保存后才写入本机。</p>${scanButtons()}${UI.portFileButtons?.()||''}</div>
      <div class="port-list">${rows.map(a=>`<button class="menurow" data-area="${a.id}">${iconFor(a.id)}<span class="fill"><b>${a.name}</b><small>${esc(a.desc)}</small>${gapText(a)?`<small class="missing">${esc(gapText(a))}</small>`:''}</span>${areaStatus(a)}${ic('ChevronRight',15)}</button>`).join('')}</div>
      ${note('总数相符后，仍需逐页核对舰名、锁定和装备型号。资料在北京时间凌晨 3 点提示更新，修理记录半小时后提示复查。') }`,(android&&!UI.linked?UI.linkButton():'')+act('close','完成','','btn secondary'),true);
  }
  action('profile',profile);
  function area(id){
    const a=summary().find(x=>x.id===id);
    if(!a)return;
    const p=S.port,total=a.total;
    const inventory=['gear','ships'].includes(id);
    const mismatch=!!a.gap;
    let more='';
    if(id==='stocks')more=`<div class="statgrid">${H.materials.map((m,i)=>UI.tile(m,p.stocks[i]??'待识别')).join('')}${UI.tile('快速修理',p.fast??'待识别')}${Object.entries(p.items).map(([m,n])=>UI.tile(m,n)).join('')}</div>`;
    if(id==='cores')more=`<div class="statgrid">${H.cores.map((m,i)=>UI.tile(m,p.cores[i]??'待识别')).join('')}</div>`;
    if(id==='shop')more=Object.entries(p.quotes).slice(-40).map(([k,d])=>`<div class="menurow"><b>${esc(k.split('|')[1])}</b><span>${esc(k.split('|')[0])} × ${d.price}${d.left===undefined?'':' · 剩余 '+d.left+' 次'}${L.quote(S,k)?'':' · 已过期'}</span></div>`).join('');
    const foot=act('profile','返回港区','','btn secondary')+edit(id,({ships:'舰船档案',gear:'装备库存',maps:'海域进度',cores:'选择核心',stocks:'补录资源',expedition:'远征方案',repair:'修理安排'})[id]);
    modal(a.name,`<div class="callout">${iconFor(id)}<div class="fill"><b>${esc(a.desc)}</b><small>${a.at?'最近核对 '+when(a.at)+' · 北京时间':'尚未更新'}</small></div>${areaStatus(a)}</div><p>${hints[id]}</p>
      ${scanButtons()}${more}
      ${inventory?`<div class="port-actions">${field(id==='gear'?'闲置装备总件数':'拥有舰船数',num('port-total',p.expected[id]??'',99999,0,'页面总数'))}${btn('data-action="saveTotal" data-kind="'+id+'"','核对总数','Check','btn secondary')}</div><small>已登记 ${total} ${id==='gear'?'件闲置装备，不含舰上装备':'艘舰船，含同名副本'}。填实际数量，留空可取消总数。</small>`:''}
      ${mismatch?note(gapText(a)+'，请检查漏页、重复记录和总数范围。','TriangleAlert','warm'):''}
      ${a.pending?note('待核型号已计入闲置总数，暂不参与配装。请对照游戏核对型号后重新导入。','TriangleAlert','warm'):''}
      ${!['cores','stocks'].includes(id)&&a.state!=='ready'&&(a.at||id==='repair')&&!mismatch&&!a.pending?btn('data-verified="'+id+'"','我已核对这一类的全部页面','Check','btn secondary full'):''}`,foot);
  }
  UI.showArea=area;
  action('saveTotal',b=>{
    const id=b.dataset.kind;
    if(!['gear','ships'].includes(id))return;
    const total=nullable('port-total');
    if(total===null)delete S.port.expected[id];else S.port.expected[id]=total;
    R.touch(S.port,id);refresh();area(id);
  });
  on('click','[data-area]',b=>area(b.dataset.area));
  on('click','[data-verified]',b=>{
    const id=b.dataset.verified;
    const a=summary().find(x=>x.id===id);
    if(!a||a.gap||a.pending||['cores','stocks'].includes(id))return;
    S.port.seen[id]=S.port.verified[id]=Date.now();refresh();area(id);
  });
  const editStocks=()=>{
    const p=S.port;
    const row=(label,id,n)=>field(label,num(id,n??'',9999999,0,label));
    modal('核对港区资源','<div class="formgrid">'+H.materials.map((m,i)=>row(m,'res-'+i,p.stocks[i])).join('')+row('快速修理','res-fast',p.fast)+['快建','建造图纸','开发图纸'].map((k,i)=>row(k,'res-tool'+i,p.items[k])).join('')+'</div>'+note('空白表示数量未知。数量为零时请填 0。'),
      act('profile','取消','','btn secondary')+act('saveStocks','保存资源','Check','btn primary'));
  };
  sections.stocks=editStocks;
  const nullable=UI.nullNum=id=>val(id)===''?null:fromNum(id);
  action('saveStocks',()=>{
    const p=S.port;
    const values=H.materials.map((_,i)=>nullable('res-'+i)),fast=nullable('res-fast'),items=['快建','建造图纸','开发图纸'].map((k,i)=>[k,nullable('res-tool'+i)]);
    p.stocks=values;p.fast=fast;p.items=Object.fromEntries(items.filter(([,v])=>v!==null));
    values.forEach((v,i)=>R.touch(p,'stocks',Date.now(),'stock|'+i));R.touch(p,'stocks',Date.now(),'item|快修');
    refresh();profile();
  });
  on('click','[data-manage]',b=>{
    const id=b.dataset.manage;
    if(sections[id])return sections[id]();
    const dest={cores:['home','today'],daily:['home','quests'],expedition:['home','expeditions'],repair:['home','today'],events:['ops','events'],shop:['ops','shop'],decisive:['ops','decisive'],maps:['maps','atlas'],gear:['fleet','equipment'],ships:['fleet','training']};
    if(dest[id])go(...dest[id]);
  });
  action('pasteScan',()=>modal('粘贴游戏文字',`<p>每项一行，保留名称和数值。请勿粘贴账号、密码、聊天或登录信息。</p>
    <textarea id="ocr-text" aria-label="游戏文字" rows="8" maxlength="30000" placeholder="燃料 32800&#10;驱逐改造核心 53&#10;胡德 Lv.92 已锁定&#10;装备仓库&#10;F-4B × 2&#10;当前海域 3-4 进度 60%"></textarea>`,
    act('profile','返回','','btn secondary')+act('parseText','检查读数','ScanLine','btn primary')));
  action('parseText',()=>showScan(val('ocr-text')));
  action('photos',()=>{
    if(!android?.photos?.())return toast('无法打开相册，请稍后再试');
    toast('选择游戏截图后在本机识别');
  });
  const selected=()=>[...document.querySelectorAll('#sheet [data-read]:checked')];
  const estimate=()=>{
    const n=selected().length;
    const b=$('sheet').querySelector('[data-action="saveScan"]');
    b.textContent='保存 '+n+' 项';b.disabled=!n;
  };
  on('change','[data-read]',el=>{
    if(el.checked&&V.readings[el.dataset.read].conflict){
      for(const other of selected())if(other!==el&&V.readings[other.dataset.read].id===V.readings[el.dataset.read].id)other.checked=false;
    }
    estimate();
  });
  function afterScan(){
    // A standalone Android result has no parent. Do not push its spent controls onto the stack.
    if(!UI.backTo('识别港区'))close();
    profile();
  }
  action('discardScan',()=>{if(!UI.backTo())afterScan()});
  action('saveScan',()=>{
    if(V.busy)return toast('请等当前操作结束');
    const rows=selected().map(el=>{
      const i=el.dataset.read,r=V.readings[i],target=$('read-ship-'+i);
      if(!target)return r;
      if(target.value==='')throw Error('请为 '+r.data.name+' 核对同名记录，或选择新增副本');
      return {...r,match:+target.value};
    });
    if(!rows.length)return toast('请勾选已经核对的读数');
    const next=R.merge(S,rows);
    if(V.readonly)return toast('原数据校验失败，请先在设置里恢复备份');
    localStorage.setItem('lady.lex.v1',L.backup(next));
    Object.assign(S,next);V.readings=[];refresh();
    if(rows.every(r=>r.area==='shop')){close();UI.go('ops','shop')}
    else if(!UI.returnFromScan?.(rows))afterScan();
    toast('已保存 '+rows.length+' 项，其他记录保留');
  });
  function matchHull(r){
    if(r.kind!=='ship')return '';
    const d=r.data;
    const matches=S.port.ships.map((s,i)=>({...s,i})).filter(v=>v.name===d.name&&
      (!v.lock||v.lock==='unknown'||d.lock==='unknown'||v.lock===d.lock));
    if(!matches.length)return '';
    const exact=matches.filter(x=>x.level===d.level);
    const picked=r.fromGrid&&d.lock!=='main'?'':exact.length===1?exact[0].i:d.lock==='main'&&matches.length===1?matches[0].i:'';
    const opts=[['','请核对同名舰'],...matches.map(x=>[x.i,'更新第 '+(x.i+1)+' 条 · Lv.'+x.level+(x.lock==='main'?' · 主力':x.trainCopy?' · 临时培养':'')])];
    if(d.lock!=='main')opts.push([-1,'新增一艘同名舰']);
    return select('read-ship-'+r.i,opts,picked,'匹配 '+d.name);
  }
  UI.onRelease('核对识别结果',()=>{if(V.readings?.length)V.readings=[]});
  function showScan(raw){
    let rows,abbreviated;
    try{({rows,abbreviated}=R.audit(S,raw))}
    catch(e){toast(e.message||'识别失败');return}
    const rounded=abbreviated?note('顶栏有 K 或 M 缩写，请点开资源栏查看明细，再读完整数值。','TriangleAlert','warm'):'';
    if(!rows.length){
      modal('还没找到可登记的资料',rounded+note('请确认截图包含完整的中文名称与数量。仅有图标、无文字的锁、百分比进度条或模糊数字需要手动核对。')+scanButtons(),act('profile','返回港区','','btn secondary'));
      return;
    }
    const shelf=rows.every(r=>r.area==='shop');
    if(shelf)rows.sort((a,b)=>Number(a.checked)-Number(b.checked)||Number(b.kind==='bank')-Number(a.kind==='bank'));
    V.readings=rows;
    const uncertain=rows.filter(row=>!row.checked).length;
    const info=uncertain?'有 '+uncertain+' 条需要核对。相互冲突的读数仅可选择一条。':'请和游戏核对数值。重复页面按当前数量更新，未勾选的项目保持原状。';
    const shipTip=rows.some(x=>x.kind==='ship')?note('七列选船页按卡片区分金锁、灰锁。仅建议勾选可信的金锁舰。灰锁不等于可分解。同名副本请核对序号，重叠截图中的副本可能合并。'):'';
    const batch=Array.isArray(raw)&&raw.length>1;
    const details=r=>[batch?(r.pages.length>5?'共 '+r.pages.length+' 页读数相同':'第 '+r.pages.join('、')+' 页'):'',r.conflict?'读数冲突':'',r.unchanged?'与上次相同':r.previous!=null?'上次 '+r.previous:'',r.hint,r.score<.84?'需要核对':''].filter(Boolean).join(' · ');
    modal('核对识别结果','<p>读到 '+rows.length+' 项 · 尚未保存</p>'+rounded+note(info,uncertain?'TriangleAlert':'Info',uncertain?'warm':'')+shipTip+
      Object.entries(H.areas).map(([id,name])=>{
        const group=rows.map((v,i)=>({...v,i})).filter(x=>x.area===id);
        if(!group.length)return '';
        return '<h3>'+name+'</h3>'+group.map(r=>`<label class="read-line check"><input type="checkbox" data-read="${r.i}" ${r.checked?'checked':''}><i>${ic('Check',14)}</i><span class="fill"><b>${esc(r.label)}</b><small>${esc(details(r))}</small></span><strong>${esc(r.display)}</strong></label>${matchHull(r)}`).join('');
      }).join(''),act('discardScan','放弃','','btn secondary')+act('saveScan','保存','','btn primary'),true);
    estimate();
  }
  UI.showScan=window.onLadyScan=showScan;
  window.onLadyNotice=msg=>toast(String(msg).slice(0,130));
})(window.PortReader,window.Harbor);
