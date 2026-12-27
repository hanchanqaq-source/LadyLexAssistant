'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;

  const calendar=G.calendar;
  function eventCard(q){
    const n=L.get(S,q.id);
    const goto=q.id==='x_bb'?btn('data-find-enemy="战列"','找战列','Crosshair','link'):q.id==='x_cook'?tag('手动料理'):btn('data-edit="'+q.metric+'"','加入日常','Plus','link');
    return `<article class="card"><div class="row gap">${badge(q.icon,'blue')}<div class="fill"><b>${esc(q.title)}</b><small>${esc(q.goal)} ${q.max} 次</small></div>${tag(n+' / '+q.max,n===q.max?'green':'')}</div>
      ${bar(n,q.max)}<p>${esc(q.hint)}</p><div class="row spread">${btn('data-counter="'+q.id+'"','校准进度','Pencil','link subdued')}${goto}</div></article>`;
  }
  function extraMissions(){
    const now=L.clock().date;
    return panel(title('自定义活动与任务',act('newMission','添加','Plus','link'),'记录新活动、战前准备、限时建造或一次性任务。'),
      S.missionNotes.map((m,i)=>`<button class="menurow" data-mission="${i}"><span class="fill"><b>${esc(m.title)}</b><small>${m.end?esc(m.end)+(m.end<now?' · 已结束':' 截止'):'长期目标'}</small></span>${tag(m.progress+' / '+m.max,m.progress===m.max?'green':'')}${ic('Pencil')}</button>`).join('')||'<p class="muted">还没有自定义任务。</p>');
  }
  function mission(i=-1){
    const m=S.missionNotes[i]||{title:'',progress:0,max:1,end:''};
    V.missionEdit=i;
    modal(i<0?'新建任务':'编辑任务',
      `<div class="formgrid">${field('任务或目标','<input id="mission-title" placeholder="如活动海域 EX-1 首通" maxlength="80" value="'+esc(m.title)+'">','span2')}
      ${field('已完成',num('mission-now',m.progress,9999))}${field('目标',num('mission-max',m.max,9999,1))}
      ${field('最后一天（可选）','<input type="date" id="mission-end" value="'+esc(m.end)+'">','span2')}</div>`,
      (i>=0?act('deleteMission','删除','Trash2','link warning'):'')+act('saveMission','保存','Check','btn primary'));
  }
  action('newMission',()=>mission());
  on('click','[data-mission]',b=>mission(+b.dataset.mission));
  action('deleteMission',()=>{S.missionNotes.splice(V.missionEdit,1);close();refresh()});
  action('saveMission',()=>{
    const m={title:val('mission-title'),progress:fromNum('mission-now'),max:fromNum('mission-max'),end:val('mission-end')};
    if(!m.title||m.progress>m.max)return toast('请输入标题，已完成数量不能超过目标');
    if(V.missionEdit<0){if(S.missionNotes.length>=80)return toast('最多记录 80 个自定义目标');S.missionNotes.unshift(m)}
    else S.missionNotes[V.missionEdit]=m;
    close();refresh();
  });
  renderers.events=()=>{
    const tasks=L.events();
    const remaining=tasks.filter(q=>q.loot&&!L.done(S,q.id)).reduce((n,t)=>n+t.loot,0);
    const active=tasks.length?panel(title('圣诞节限时任务',tag('进行中','green'),'12 月 24 日更新后至 12 月 31 日 24 时 · 北京时间'),
      `<div class="row spread highlight"><div><b>${remaining?'未完成目标可得 '+remaining+' 个战利品':'战利品目标已完成'}</b><p>先做料理与建造，远征同时进行。战列击沉可用 7-2、7-3 的 A 点核对。</p></div>${act('record','登记进度','Plus','btn primary')}</div>
      <div class="cardgrid pair">${tasks.map(eventCard).join('')}</div>
      <details><summary>同期换装 · 4 款</summary><p>哥萨克人「星光坠入的那一夜」、让·巴尔「献给你的夜之诗」、U-3008「铃儿响叮当」、布里斯托尔「星愿绮想曲」。</p></details>
      <div class="row gap tail">${link('圣诞公告','官网公告')}${link('官方动态','官方动态')}</div>`):
      panel(title('限时活动',link('官网','查看最新公告')),empty('这份本地日历没有覆盖今天的限时任务，请核对最新公告。','CalendarDays'));
    return `<div class="split rightwide"><div>${active}${extraMissions()}</div>
      <aside>${panel(title('活动日历',link('官网','官网')),
        calendar.map(ev=>`<div class="timeline"><span>${tag(L.isActive(ev)?'进行中':Date.now()<Date.parse(ev.start)?'待开启':'已结束',L.isActive(ev)?'green':'')}</span><div><b>${esc(ev.name)}</b><small>${ev.start.slice(0,10)} 至 ${L.clock(Date.parse(ev.end)-1).date}</small>${link(ev.source,'公告')}</div></div>`).join('')+
        note('收录至 '+C.updated+'，按本地时间判断。新公告请在官网核实，可在此自行补充任务。'))}
      ${panel(title('其他作战模式'),
        [[ 'home','today','历史战役','每日核心和次数'],['ops','decisive','舰队决战','磁盘、舰船箱与装备'],['ops','loot','战利品活动','打捞路线与实测效率'],['ops','shop','兑换商店','装备、功勋与战备券']].map(([p,t,n,d])=>`<button class="menurow" data-go="${p}/${t}"><span><b>${n}</b><small>${d}</small></span>${ic('ChevronRight')}</button>`).join('')+
        `<details><summary>活动海域与特殊玩法</summary><p>闯关活动先分普通和困难，记录首通与附加条件。防御战看波次和补给，立体强袭看难度、积分与可用船。复刻和功勋目标另记截止日。只在开放时参加。</p>${link('海域','历次活动')} ${link('往期攻略','周年攻略示例')}</details>`)}
      </aside></div>`;
  };
  function chestResults(){
    const hits=L.chestGear(V.chest).filter(r=>V.chestStage==='全部'||r.stages.includes(V.chestStage));
    const boxes=C.chests.filter(([k])=>V.chestStage==='全部'||k.includes(V.chestStage)).map(([k,v])=>{
      const names=v.split('，').filter(n=>L.matching(n,V.chest));
      return names.length?`<details ${V.chest?'open':''}><summary>${k.replace(/E(\d)E/,'E$1 / E')} 随机舰娘箱 · ${names.length} 艘</summary><p class="names">${esc(names.join('、'))}</p></details>`:'';
    }).join('');
    return (hits.length?hits.map(r=>`<div class="menurow"><span class="fill"><b>${esc(r.item)}</b><small>${esc(r.ship)} · ${esc(r.stages)}</small></span>
      ${L.gearFor(r.item)?btn('data-gearq="'+esc(r.item)+'"','属性','','link'):''}
      ${btn('data-stage="'+r.stages.split(' ').slice(-1)[0]+'"','选关','ChevronRight','link')}</div>`).join(''):'')+
       (boxes?'<h3>舰船箱目录</h3>'+boxes:'')||empty('未查到对应来源，试试缩短装备名或选全部关卡。');
  }
  renderers.decisive=()=>{
    const k=V.chestStage;
    return `<div class="split rightwide"><div>${panel(title('舰队决战 · 沉默战士',link('决战','关卡资料'),'输入想要的装备或舰名，按随舰装备反查关卡。'),
      `<div class="row filters">${search('chest-query',V.chest,'搜 MK6、早春、穿甲弹…')}${select('chest-stage',['全部',...G.stages.map((n,i)=>['E'+(i+1),'E'+(i+1)+' '+n])],k,'筛选关卡')}</div>
      ${note('奖励是随机舰娘箱。表中装备由对应舰船携带，不能指定掉落。箱子分组与已核实的装备来源分开展示。')}
      <div id="chest-results">${chestResults()}</div>`)}</div>
      <aside>${panel(title('我的决战',act('profile','更新','ScanLine','link')),`<p class="muted">进度 ${S.port.stage||'未核对'} · 磁盘 ${S.port.disks??'未知'} · 本轮快修最多 ${DayPlan.budget(S)} 次</p>
        <div class="stack">${act('copies','潜艇副本轮换','Ship','btn secondary')}${btn('data-manage="repair"','管理快修预算','Bath','link')}</div>`)}
        ${panel(title('选择重打关卡'),
        G.stages.map((name,i)=>`<button data-stage="E${i+1}" class="mapbtn ${k==='E'+(i+1)?'sel':''}"><b>E${i+1}</b><span class="fill">${name}</span>${i<3?tag('手动'):i>=4?tag('困难','gold'):tag('普通','blue')}</button>`).join('')+
        (['E1','E2','E3'].includes(k)?note('E1 至 E3 仅提供资料，请手动挑战。'):
        btn('data-edit="decisive" data-from="decisive"','配置 '+(k==='全部'?S.config.decisive.stage:k)+' 决战','Flag','btn primary full')))}
      ${panel(title('重打前检查'),`<ul class="tips"><li>先手动通关。再次进入消耗 1 张磁盘，每 48 小时恢复 1 张，资源兑换每周最多 3 张。</li><li>每个分段打到第 3 个小关时注意 Boss 的 S 胜要求。先检查船舱余量和快修。</li><li>按已选副官设置奇尔沙治选项。保留手动调好的选船配置，避免中途改动。</li></ul>
        <details><summary>执行组件的选船建议</summary><p>大型优先 6 费，中型优先 5 费再补 4 费。小型优先 5 至 6 费潜艇，尽量只留 1 艘 4 费潜艇。4 费船超过 3 艘时再带 1 艘 2 或 3 费中型船。</p>${link('执行组件','MRA v3.2.7')}</details>
        ${btn('data-counter="disk"','本周已换磁盘 '+L.get(S,'disk')+' / 3','Box','btn secondary full')}`)}
      </aside></div>`;
  };
  on('input','#chest-query',el=>{V.chest=el.value.trim();$('chest-results').innerHTML=chestResults()});
  on('change','#chest-stage',el=>{V.chestStage=el.value;draw()});
  on('click','[data-stage]',b=>{V.chestStage=b.dataset.stage;draw();if(matchMedia('(max-width: 840px)').matches&&['E4','E5','E6'].includes(V.chestStage))UI.config('decisive','decisive')});

  renderers.loot=()=>{
    const active=L.farming(),rows=L.compare(S.sessions);
    const logged=S.sessions.filter(s=>s.date===L.clock().date).reduce((n,r)=>n+r.drops,0);
    return `${UI.farmStatus()}<div class="split rightwide"><div>${panel(title('战利品打捞',tag(active?'已收录开放期':'未收录当前开放期',active?'green':'')),
      note(active?'开始前到游戏里确认本期规则和剩余次数。':'上期打捞已于 12 月 20 日结束。以下路线供下次开放参考，当前可查周常与节日奖励。','Info',active?'':'warm')+
      `<div class="cardgrid pair">${G.routes.map(([code,name,tip])=>{
        const m=L.mapBy(code);
        return `<article class="card route"><div class="row spread"><b>${code} · ${name}</b>${tag('经验 '+m.xp,'blue')}</div><p>${esc(tip)}</p>
          <small>百科权重 ${esc(m.weight)}</small><div class="row spread tail">${btn('data-map="'+code+'"','看海域','Map','link')}${code==='9-2'?link('下路参考','路线视频'):link('推荐','路线资料')}</div></article>`;
      }).join('')}</div>
      <h3>哪些战斗可能有胖次</h3>
      <ul class="tips"><li>仅活动期间。排除第一章、每张图的首节点和 5-5 的固定 Boss。单刷首点不会遇到运输舰。</li><li>遇到迷路的运输舰，取得 B 及以上评价可得 1 个，不要求击沉该运输舰。</li><li>常规上限每天 50 个，零点刷新。当天舰船掉落达 500 艘也会受限，特殊技能及当期规则以游戏为准。</li></ul>
      ${link('商店','战利品机制')}`)}</div>
      <aside>${panel(title('实测效率',act('addRun','记一轮','Plus','link')),
        `<div class="row spread"><span>今日已记录</span><b>${logged} / 50</b></div>${bar(logged,50)}
        <p class="muted">按出击与等修总时长计算效率。油弹成本包含修理用油，钢铝另列。请把零掉落的轮次也记上。</p>`+
        (rows.map(r=>`<div class="menurow"><span><b>${r.code} · ${r.perHour} 个 / 小时</b><small>${r.n} 轮 · 出击 ${r.active} 分 · 等修 ${r.wait} 分 · ${r.drops} 个</small>
          <small>${r.perDrop===null?'尚无掉落':'油弹合计 '+r.perDrop+' / 个'}</small>${r.steel||r.alum?`<small>钢 ${r.steel} · 铝 ${r.alum}</small>`:''}</span></div>`).join('')||empty('还没有记录。可对比同一时长的几组数据。','Gauge'))+
        (rows.length?act('manageRuns','查看原始记录','History','link'):'')+navButton('ops','shop','看看能换什么','ShoppingBag','btn primary full'))}</aside></div>`;
  };
  action('addRun',()=>{
    modal('记录打捞结果',field('海域',select('run-code',C.maps.filter(m=>!m.code.startsWith('1-')).map(m=>[m.code,m.code+' '+m.name]),G.routes.some(r=>r[0]===V.code)?V.code:'7-4','海域'))+
      `<div class="formgrid">${field('出击时间（分）',num('run-min',10,1440,1))}${field('实际战利品',num('run-gain',0,500))}
      ${field('出击燃料',num('run-fuel',0))}${field('弹药消耗',num('run-ammo',0))}
      ${field('停队等修（分）',num('run-wait',0,1440))}${field('修理燃料',num('run-repair',0))}
      ${field('修理钢材',num('run-steel',0))}${field('补给铝材',num('run-alum',0))}</div>`+
      field('记录日期','<input id="run-date" type="date" value="'+L.clock().date+'" max="'+L.clock().date+'">')+
      note('有替补照常出击时，等修填 0。多艘同时修理只记整队实际停下的时间。出击时间和燃料不要重复填修理部分。此处不改商店余额。'),
      act('close','取消','','btn secondary')+act('saveRun','记入统计','Plus','btn primary'));
  });
  action('saveRun',()=>{
    const row={code:val('run-code'),drops:fromNum('run-gain'),minutes:fromNum('run-min'),fuel:fromNum('run-fuel'),ammo:fromNum('run-ammo'),
      wait:fromNum('run-wait'),repairFuel:fromNum('run-repair'),steel:fromNum('run-steel'),alum:fromNum('run-alum'),date:val('run-date')};
    if(!row.date||row.date>L.clock().date)return toast('请选择有效的历史日期');
    if(S.sessions.length>=500)return toast('已记录 500 轮，请先备份并清理旧记录');
    S.sessions.unshift(row);close();refresh();
  });
  function runs(){
    modal('打捞记录',S.sessions.map((r,i)=>`<div class="menurow"><span><b>${esc(r.date)} · ${r.code} · ${r.drops} 个</b><small>出击 ${r.minutes} 分 · 油 ${r.fuel} · 弹 ${r.ammo} · 铝 ${r.alum||0}</small><small>等修 ${r.wait||0} 分 · 修理油 ${r.repairFuel||0} · 钢 ${r.steel||0}</small></span>${btn('data-delrun="'+i+'"','','Trash2','iconbtn','删除本条')}</div>`).join('')||empty('没有记录'));
  }
  action('manageRuns',runs);
  on('click','[data-delrun]',b=>{S.sessions.splice(+b.dataset.delrun,1);refresh();runs()});
  function categories(){
    return ['全部',...L.uniq(shopRows().filter(r=>r[0]===V.coin).map(r=>r[1]))];
  }
  function shopRows(){
    const ids=Object.keys(S.port.quotes).filter(k=>!L.shopMap.has(k));
    return [...ids.map(id=>L.listing(S,id)).filter(Boolean),...C.shop.map(r=>L.listing(S,r[0]+'|'+r[2]))];
  }
  function product(row,reason=''){
    const [coin,type,name,price,cap]=row;
    const id=coin+'|'+name,owned=S.owned[id]||0,limit=L.exchangeRoom(S,id),n=Math.min(S.wish[id]||0,limit);
    const maxed=n>=limit;
    const inventory=Fitting.count(S,name),live=L.quote(S,id),canonical=PortReader.lookupGear(name)||name;
    const quote=live?' · 已核价 '+L.clock(live.at).date.slice(5)+(live.left===undefined?'':' · 剩余 '+live.left+' 次'):' · 图鉴标价';
    return `<article class="card product"><div class="row spread"><b>${esc(name)}</b><strong class="price">${ic('Coins',16)}${price}</strong></div>
      <small>${esc(type==='装备'?L.gearFor(canonical)?.[0]||type:type)} · ${cap?'限 '+cap:'限额请查游戏'}${owned?' · 已兑 '+owned:''}${quote}</small>
      ${inventory.total?tag('已登记 '+inventory.total+' 件 · 闲置 '+inventory.idle+' · 已装备 '+inventory.used,'green'):''}
      ${type==='装备'?'<p>'+esc(L.stats(canonical)||'属性请看游戏内图鉴')+'</p>':''}${reason?'<p class="why">'+esc(reason)+'</p>':''}
      <div class="row spread tail">${btn('data-owned="'+esc(id)+'"','已兑 '+owned,'Pencil','link subdued')}
      ${btn('data-wish="'+esc(id)+'"'+(maxed?' disabled':''),n?'计划中 × '+n:limit===0?'已兑满':'加入计划',maxed?'Check':'Plus','link')}</div></article>`;
  }
  function shopList(){
    const measured=([coin,,name])=>!V.onlyQuoted||L.quote(S,coin+'|'+name);
    const rows=shopRows().filter(measured).filter(([coin,category,name])=>coin===V.coin&&(V.category==='全部'||V.category===category||V.shopQ&&category==='新商品')&&L.matching(name,V.shopQ));
    const compare=V.coin==='战利品'&&['全部','装备'].includes(V.category)&&!V.shopQ;
    const gains=compare?Fitting.upgrades(S,S.goal,V.forShip??-1).slice(0,4):[];
    const rec=compare?Fitting.exchange(S,S.goal,V.forShip??-1,Date.now(),V.onlyQuoted).filter(r=>!gains.some(x=>x.name===r[2])):[];
    const budget=S.bank[V.coin]-L.budget(S,V.coin).cost;
    const ranked=[...rec].sort((a,b)=>Number(b[3]<=budget)-Number(a[3]<=budget));
    const upgrade=x=>product(L.listing(S,x.id),'比已登记的'+x.best.name+'（闲置 '+x.best.idle+'、上舰 '+x.best.used+'）'+x.stat+' +'+x.gain+
      '，'+x.best.value+' → '+x.value+(x.afford?'':' · 按现有计划还差 '+(x.price-budget)));
    return `${gains.length?'<h3>实测可提升 · '+esc(S.goal)+'</h3><p class="muted">对比全港已登记的同类最高单项，只列核过价格和余量的商品。特殊效果与装配限制请在游戏中确认。</p><div class="cardgrid pair">'+gains.map(upgrade).join('')+'</div>':''}
      ${ranked.length?'<h3>按「'+esc(S.goal)+'」补缺</h3><p class="muted">尚未登记的型号，适合补数量，单项属性未必更高。</p><div class="cardgrid pair">'+ranked.map(r=>product(r,r[5])).join('')+'</div>':''}
      <h3>商品目录 <span class="muted">${rows.length} 项</span></h3>
      <div class="cardgrid pair">${rows.slice(0,V.shopLimit).map(r=>product(r)).join('')||empty('没有匹配商品，试试其他分类。')}</div>
      ${rows.length>V.shopLimit?act('moreShop','再看 24 项','ChevronDown','btn secondary full'):''}`;
  }
  function budget(){
    const b=L.budget(S,V.coin);
    return `<div class="highlight budgetbox"><span>计划总计 ${b.cost} ${V.coin}</span><strong>${b.short?'还差 '+b.short:!b.cost?'尚未选择商品':'可兑换 · 余 '+(S.bank[V.coin]-b.cost)}</strong></div>
      ${b.adjusted.map(r=>`<div class="menurow"><span class="fill"><b>${esc(r.name)}</b><small>原选 ${r.wanted} 件 · ${r.expired?'标价过期':'余量有限'} · 计入 ${r.qty} 件</small></span>
      ${btn('data-reducewish="'+esc(r.id)+'"',r.qty?'按余量调整':'移出计划','Check','link')}</div>`).join('')}
      ${b.rows.map(r=>`<div class="menurow"><span class="fill"><b>${esc(r.name)}</b><small>${r.price} × ${r.qty} = ${r.price*r.qty}</small></span>
      ${btn('data-lesswish="'+esc(r.id)+'"','','Minus','iconbtn','减少一件')}</div>`).join('')}
      <p class="muted tail">计划取游戏剩余次数和图鉴剩余额度中的较小值。实测保留 7 天，过期后按图鉴标价和手填已兑数重算。仅截图收录的过期商品不计合计，请先更新。</p>`;
  }
  function redrawShop(){ $('budget').innerHTML=budget();$('shop-results').innerHTML=shopList() }
  renderers.shop=()=>`<div class="split rightwide shop-layout">
    <div class="shop-browser">${panel(title('兑换商店',link('商店','价格参考')),segment('coin',Object.fromEntries(L.money.map(x=>[x,x])),V.coin)+
      `<div class="row filters">${search('shop-query',V.shopQ,'搜装备或商品名')}${select('category',categories(),V.category,'商品类型')}</div>
      ${V.coin==='战利品'?'<div class="formgrid">'+field('配装需求',select('role',Object.keys(G.priorities),S.goal,'配装目标'))+field('目标舰船',select('shop-for',[[-1,'按全港库存'],...S.port.ships.map((s,i)=>[i,s.name+' · Lv.'+s.level])],V.forShip??-1,'为哪艘舰补装备'))+'</div>':''}${check('id="only-quoted"',!!V.onlyQuoted,'只看近 7 天实测商品')}<div id="shop-results">${shopList()}</div>`)}</div>
    <aside>${panel(title('兑换计划',tag(V.coin,'gold')),field('持有'+V.coin,num('balance',S.bank[V.coin],999999,0,'余额'))+
      `<div id="budget">${budget()}</div>`+navButton('ops','loot','查看打捞路线','Route','link'))}
      ${panel(title('商店与仓库'),`<div class="stack">${win||UI.linked?act('shelf','连续核价','ScanLine','btn primary'):''}${act('profile','识别本期标价','ScanLine','btn secondary')}${act('gearStock','查看已登记库存','Boxes','btn secondary')}</div>${note('战利品请打开「活动 → 战利品 → 装备」，横屏保留右上角余额、完整商品名、剩余次数和单价。这里只计算，不会兑换。')}`)}</aside></div>`;
  on('input','#shop-query',el=>{V.shopQ=el.value.trim();V.shopLimit=24;redrawShop()});
  on('input','#balance',el=>{const n=L.bounded(el.value);if(S.bank[V.coin]!==n){S.bank[V.coin]=n;S.port.observed['bank|'+V.coin]=Date.now()}save();redrawShop()});
  on('change','#balance',el=>{el.value=S.bank[V.coin]});
  on('change','#only-quoted',el=>{V.onlyQuoted=el.checked;V.shopLimit=24;redrawShop()});
  on('change','#category',el=>{V.category=el.value;V.shopLimit=24;redrawShop()});
  on('change','#role',el=>{S.goal=el.value;save();redrawShop()});
  on('change','#shop-for',el=>{V.forShip=+el.value;redrawShop()});
  on('click','[data-coin]',b=>{V.onlyQuoted=false;V.coin=b.dataset.coin;V.category=V.coin==='战利品'?'装备':'全部';V.shopLimit=24;V.shopQ='';draw()});
  action('moreShop',()=>{V.shopLimit+=24;redrawShop()});
  on('click','[data-wish]',b=>{
    const id=b.dataset.wish,room=L.exchangeRoom(S,id);
    if(room<=0)return toast('已经达到限购');
    S.wish[id]=Math.min(room,(S.wish[id]||0)+1);save();redrawShop();
    const budget=L.budget(S,V.coin);toast(budget.short?'已加入，合计还差 '+budget.short+' '+V.coin:'余额足够，已加入兑换计划');
  });
  on('click','[data-reducewish]',b=>{const id=b.dataset.reducewish;S.wish[id]=Math.min(L.exchangeRoom(S,id),S.wish[id]||0);save();redrawShop()});
  on('click','[data-lesswish]',b=>{const id=b.dataset.lesswish;S.wish[id]=Math.max(0,Math.min(L.exchangeRoom(S,id),S.wish[id]||0)-1);save();redrawShop()});
  on('click','[data-owned]',b=>{
    V.ownedId=b.dataset.owned;const r=L.listing(S,V.ownedId);
    modal(r[2],field('已在游戏中兑换的数量',num('owned-num',S.owned[V.ownedId]||0,r[4]||99))+note('用于计算剩余限购，余额请另外填写。'),act('saveOwned','保存','Check','btn primary'));
  });
  action('saveOwned',()=>{
    const id=V.ownedId;
    S.owned[id]=fromNum('owned-num');S.wish[id]=Math.min(S.wish[id]||0,L.exchangeRoom(S,id));
    save();close();redrawShop();
  });

})();
