'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;

  const color={expedition:'blue',exercise:'purple',battle:'orange',build:'green',map:'blue',decisive:'orange',repair:'teal',claim:'rose'};
  function describe(k,a=S.config[k]){
    const n='第 '+a.fleet+' 编队 · '+a.formation;
    switch(k){
      case 'expedition':return '收取已完成的远征，按原配置续派';
      case 'exercise':return G.slots[L.clock().slot]+'场 · '+n+(S.port.skipSubs?UI.linked&&S.port.refreshSubs?' · 遇潜艇先换一次':' · 跳过潜艇':'');
      case 'battle':return a.core+'核心 · '+(a.hard?'困难':'普通')+' · '+a.count+' 次';
      case 'build':{
        if(S.port.pursue){const {target}=DayPlan.draw(S.port);return target?'每日一建 · 补图鉴 · '+target.name:'每日一建 · 等待确认缺船'}
        const r=G.recipes[a.recipe||S.port.recipe];
        return r.label+' · '+r.cost.join(' / ')+' · '+a.count+' 次 · 至少留 '+S.port.buildReserve+' 张蓝图';
      }
      case 'map':return a.code+' · '+n+' · '+a.nodes+' 战斗节点 · '+a.count+' 次';
      case 'decisive':return a.stage+' '+G.stages[+a.stage[1]-1]+' · '+a.count+' 次'+(a.kearsarge?' · 奇尔沙治':'');
      case 'repair':return '自然入浴 · '+(S.port.repairs.length?'已登记 '+S.port.repairs.length+' 艘':'尝试免费搓澡');
      case 'claim':return '最后收取可领取的任务奖励';
    }
  }
  UI.describe=describe;
  function entry(k){
    const [name,icon]=G.operations[k],yes=S.selected.includes(k);
    return `<div class="job ${yes?'picked':''}">
      <label class="jobcontrol">
        ${badge(icon,color[k])}<span class="jobdesc"><b>${name}</b><small>${esc(describe(k))}</small></span>
        <span class="check"><input type="checkbox" data-pick="${k}" aria-label="选择${name}" ${yes?'checked':''}><i>${ic('Check',14)}</i></span>
      </label>
      ${btn('data-edit="'+k+'"','',Object.keys(S.config[k]).length?'SlidersHorizontal':'ChevronRight','iconbtn','设置'+name)}</div>`;
  }
  const brief=(t)=>`<button class="brief" data-counter="${t.id}"><span>${esc(t.goal||t.title)}</span><span class="fill">${bar(L.get(S,t.id),t.max)}</span><b>${L.get(S,t.id)}<i> / ${t.max}</i></b></button>`;
  function schedule(){
    const now=Date.now(),c=L.clock(now),sessions=Harbor.practiceSettlements(S.runs,now);
    const recent=Harbor.practiceNote(S.runs,now);
    const first=L.questState(S,'d_exercise',now),triple=L.questState(S,'d_exercise2',now),wins=L.get(S,'d_exercise2',now);
    const status=triple.known?wins===3?'三胜任务已完成':'三胜任务已赢 '+wins+' 场，还差 '+(3-wins)+' 场':
      first.known?first.key==='done'?'首胜已完成，三胜任务待核对':'首胜任务还差 1 场':'胜场请识别日常任务';
    return panel(title('演习时段',tag('北京时间')),`<div class="rounds">${G.slots.map((label,i)=>{
      const n=L.get(S,'slot'+i,now),settled=sessions[i];
      const count=settled>=n&&settled?'结算 '+settled+' 场':n?'登记 '+n+' 场':'';
      return `<button class="round ${i===c.slot?'now':''}" data-counter="slot${i}">
        ${ic(['Sunrise','Sun','Moon'][i],20)}<strong>${label}</strong><small>${['00–12 时','12–18 时','18–24 时'][i]}</small>
        <span>${count||(i<c.slot?'时段已过':i===c.slot?'本轮 · 5 人':'待刷新')}</span>
      </button>`}).join('')}</div>${recent?'<p class="muted">'+esc(recent)+'。</p>':''}<p class="muted">${status}。场次按本机结算记录或手动登记显示，胜场以任务页为准。</p><p class="muted tail">${ic('Clock3',15)}<span>下次刷新还有 <b id="next-time">${duration(c.until)}</b></span></p>`);
  }
  function seasonal(){
    const rows=L.events();
    if(!rows.length)return panel(title('限时活动',navButton('ops','events','活动页')),note('本地日历暂无进行中的限时任务。请查看最新公告。')+link('官网','查看官网'));
    return panel(title('圣诞节限时任务',navButton('ops','events','详情')),`<div class="row gap"><span class="caption">${ic('CalendarDays',15)} 12 月 31 日 24 时结束</span>${tag('战利品 × 37','gold')}</div>
      <div class="briefs">${rows.map(brief).join('')}</div>`,'holiday');
  }
  renderers.today=()=>{
    const c=L.clock(),d=L.summary(S,G.daily),w=L.summary(S,G.weekly);
    const hello=c.hour<5?'夜深了':c.hour<11?'早上好':c.hour<14?'中午好':c.hour<18?'下午好':'晚上好';
    const launch=UI.linked?act('liveRead','读游戏画面','ScanLine','btn hero-main'):act('profile',android?'截图识别':'识别港区','ScanLine','btn hero-main');
    const groups=L.list.filter(k=>!['map','decisive'].includes(k)||S.selected.includes(k));
    return `<div class="hero">
      <div class="herodata">
        <div class="date">${ic('CalendarDays',16)} ${c.month} 月 ${c.dom} 日 <span></span> 星期${c.weekday}</div>
        <h1>${hello}，提督</h1>
        <div class="hero-progress"><strong>已完成</strong><button data-progress="daily" aria-label="日常已完成 ${d.done} 项，共 ${d.all} 项">日常 <b>${d.done}</b> / ${d.all} ${ic('ChevronRight',15)}</button><span></span><button data-progress="weekly" aria-label="周常已完成 ${w.done} 项，共 ${w.all} 项">周常 <b>${w.done}</b> / ${w.all} ${ic('ChevronRight',15)}</button></div>
        <div class="hero-actions">${launch}${UI.connected()?act('dailyRound','一键日常','ListChecks','btn glass'):act('smartDay','按进度安排','ListChecks','btn glass')}</div>
      </div>
      <div class="signature">CV–2 &nbsp; / &nbsp; LEXINGTON</div>
    </div>
    ${UI.scanStatus()}
    <div class="dashboard">
      <div>${panel(`<div class="tasks-head">${subnav()}${act('presets','常用方案','Layers','link')}</div>`,
      `<div class="joblist">${groups.map(entry).join('')}</div>
        <div class="row spread jobbottom">${btn('data-go="maps/atlas"','添加推图','Plus','link')}${btn('data-go="ops/decisive"','添加决战','Plus','link')}<span class="fill"></span>${act('clearSelection','清空选择','','link subdued')}</div>`,'jobs')}
        ${panel(title('单独执行',act('waitVoyage','等待远征','Clock3','btn secondary')),'<p class="muted">只等一批远征回港，日常无需等待。</p>','special-job')}
        ${UI.dailyChecks()}
      </div>
      <aside>${UI.profileCard()}${schedule()}${seasonal()}${panel(title('执行记录',act('log','查看','ChevronRight','link')),`<p class="muted">${esc(V.last||S.runs[0]||'尚未执行任务')}</p>`)}</aside>
    </div>`;
  };
  on('change','[data-pick]',el=>{
    if(V.busy==='run'){el.checked=!el.checked;toast('执行期间无法修改这一轮');return}
    toggle(S.selected,el.dataset.pick);refresh();
  });
  on('change','[data-exit]',el=>{S.exitGame=el.checked;dock()});
  on('click','[data-progress]',el=>{V.period=el.dataset.progress;go('home','quests')});
  action('clearSelection',()=>{
    if(V.busy==='run')return toast('执行中，请先停止');
    S.selected=[];S.exitGame=false;S.port.daily.sign=false;S.port.daily.mail=false;refresh();
  });
  action('presets',()=>V.busy==='run'?toast('执行中，请先停止'):modal('常用日常方案',[
    ['轻量收菜','收发远征、领取奖励'],['常规日常','远征、演习、战役、修理、领奖'],['只做演习','当前时段的舰队演习'],['只收远征','收发一轮后停止']
  ].map(([name,desc],i)=>`<button class="menurow" data-presetdaily="${i}"><span><b>${name}</b><small>${desc}</small></span>${ic('ChevronRight')}</button>`).join('')+note('只会更改勾选项，沿用各项设置。不会立即开始执行。')));
  on('click','[data-presetdaily]',b=>{
    S.selected=['expedition claim','expedition exercise battle repair claim','exercise','expedition'][+b.dataset.presetdaily].split(' ');
    S.exitGame=false;close();refresh();
  });
  function config(k,from,hunt){
    if(V.busy==='run')return toast('执行中，请先停止');
    if(k==='repair')return UI.sections.repair();
    if(k==='expedition')return go('home','expeditions');
    V.edit=k;V.from=from;
    const a={...S.config[k]};
    if(from==='map')a.code=V.code;
    if(k==='map'&&from==='hunt')Object.assign(a,{code:hunt.code,fleet:hunt.fleet,nodes:1,count:1,detour:false});
    if(from==='decisive'&&['E4','E5','E6'].includes(V.chestStage))a.stage=V.chestStage;
    const [name,icon,about]=G.operations[k];
    let fields='';
    if(k==='map')fields+=field('常规海域',select('op-code',C.maps.filter(m=>!m.code.startsWith('10-')).map(m=>[m.code,m.code+' '+m.name]),a.code,'海域'),'span2');
    if(k==='battle')fields+=field('战役与核心',select('op-core',Object.entries(G.cores).map(([k,n])=>[k,k+' · '+n]),a.core,'战役核心'),'span2');
    if(k==='decisive')fields+=field('重打关卡',select('op-stage',[4,5,6].map(n=>['E'+n,'E'+n+' · '+G.stages[n-1]]),a.stage,'关卡'),'span2');
    if(a.fleet)fields+=field('出战编队',select('op-fleet',[1,2,3,4].map(n=>[n,'第 '+n+' 编队 · '+(S.fleets[n-1].some(x=>x.ship)?Fitting.origins[S.port.fleetSource[n-1]]:'无草案')]),a.fleet,'编队'),'span2');
    if(a.formation)fields+=field('阵型',select('op-formation',G.formations,a.formation,'阵型'));
    if(a.nodes)fields+=field('战斗节点数',select('op-nodes',[1,2,3,4,5,6],a.nodes,'战斗节点数'));
    if(k==='build')fields+=act('drawBook','每日补图鉴','Ship','btn secondary span2')+field('每日一建 · 选择目标',select('op-recipe',Object.entries(G.recipes).map(([k,v])=>[k,v.label]),S.port.recipe,'建造公式'),'span2');
    if(a.count)fields+=field('重复次数 · 最多 '+L.maxCount[k],num('op-count',a.count,L.maxCount[k],1,'次数'));
    if(k==='build')fields+=field('至少保留几张蓝图',num('op-reserve',S.port.buildReserve,9999999,1,'蓝图至少保留'))+
      field('最新库存（留空沿用盘点）',num('op-stock','',9999999,0,'手动核对舰船蓝图'));
    if('hard' in a)fields+=check('id="op-hard"',a.hard,'困难难度','span2');
    if('detour' in a)fields+=check('id="op-detour"',a.detour,'末节点前优先迂回，失败不重开','span2');
    if('kearsarge' in a)fields+=check('id="op-kearsarge"',a.kearsarge,'使用奇尔沙治','span2');
    if(k==='build')fields+='<div id="op-cost" class="span2">'+buildCost(S.port.recipe,a.count)+'</div>'+
      check('id="op-repeat"',S.port.repeatBuild,'今天已建造也要追加这一轮','span2');
    if(k==='battle')fields+=act('coreSettings','按库存选核心','SlidersHorizontal','btn secondary span2');
    if(k==='decisive')fields+=btn('data-manage="repair"','快修上限 · 本轮最多 '+DayPlan.budget(S)+' 次','Bath','btn secondary span2');
    if(k==='exercise'){
      fields+=check('id="op-skipSubs"',S.port.skipSubs,'对方有一艘潜艇也不打','span2');
      if(UI.linked)fields+=check('id="op-refreshSubs"'+(S.port.skipSubs?'':' disabled'),S.port.refreshSubs,'遇潜艇先免费换一次，换后仍有就跳过','span2')+
        '<div class="span2 muted">同一时段每个位置最多换一次。首位不换，剩余次数不清也不换。</div>';
      fields+=field('按当前对手看建议',select('op-enemy',Object.entries(Fitting.opponents),'mixed','对手舰种'),'span2')+
        '<div id="op-team-note" class="span2">'+exerciseNote(a.fleet,'mixed')+'</div>'+
        '<div class="span2">'+note('本轮使用保存的同一队号和阵型。换队请先核对游戏中的实际队员。好友对战另计，需自行发起。')+'</div>';
    }
    modal(name+'设置',`<div class="callout">${badge(icon,color[k])}<p>${esc(about)}</p></div>${fields?'<div class="formgrid">'+fields+'</div>':''}
      ${k==='map'&&from==='hunt'?note('已填入第 '+hunt.fleet+' 队，目标为 '+hunt.code+' '+hunt.node+' 点的'+hunt.enemy+'。默认只试一场，沿用原阵型。分支由游戏判定，助手不能保证走到目标点。先核对实际编队与阵型。','TriangleAlert','warm'):
        k==='map'?note('节点数只计算可能进入战斗的节点。1 表示只打第一战，带路、船型和练度须在游戏中确认。'):''}
      ${k==='decisive'?note('决战有独立的修理、招募和出战规则。初次通关请手动进行。','TriangleAlert','warm'):''}`,
      act('close','取消','','btn secondary')+act('saveConfig','保存并勾选','Check','btn primary'));
  }
  UI.config=config;
  function exerciseNote(team,enemy){
    const {teams,best}=Fitting.exercise(S,enemy),r=teams[team-1];
    const head='第 '+team+' 队 · '+r.role+' · '+(r.names.length?r.source:'无草案');
    return '<div class="assignment"><b>'+esc(head)+'</b><p>'+esc(r.names.join('、')||'先在舰队编成登记游戏内队员')+'</p>'+
      (!r.ready?'<small>'+esc(r.why)+'</small>':'')+
      (best?'<p>推荐第 '+best.team+' 队 · '+esc(best.formation+' · '+best.source)+'</p><small>'+esc(best.why)+'</small>'+
        '<div class="row gap wraprow tail">'+act('useExercise','套用队号和阵型','Check','btn secondary')+'</div>':note('现有记录不足，暂不推荐换队。'))+
      navButton('fleet','lineup','查看编队或创建养成队','Ship','link')+'</div>';
  }
  on('change','#op-enemy,#op-fleet',()=>{
    if($('op-team-note'))$('op-team-note').innerHTML=exerciseNote(+val('op-fleet'),val('op-enemy'));
  });
  action('useExercise',()=>{
    const {best}=Fitting.exercise(S,val('op-enemy'));
    if(!best)return toast('没有可用建议，请核对港区档案');
    $('op-fleet').value=String(best.team);$('op-formation').value=best.formation;
    $('op-team-note').innerHTML=exerciseNote(best.team,val('op-enemy'));
    toast('已填入建议，核对后再保存');
  });
  function buildCost(key,n,stockText='',reserve=S.port.buildReserve){
    const r=G.recipes[key],checked=stockText===''?undefined:Number(stockText);
    if(!r||!Number.isInteger(n)||n<1||n>L.maxCount.build)return note('请核对公式和次数');
    if(!Number.isInteger(reserve)||reserve<1||reserve>9999999||
       checked!==undefined&&(!Number.isInteger(checked)||checked<0||checked>9999999))return note('请核对库存与保留数量，至少保留 1 张蓝图。');
    const {stock,held,available}=DayPlan.blueprints(S,checked,reserve);
    const detail=stock===undefined?'库存未知，先跳过建造。请识别或填写舰船蓝图数量。':
      '已核对 '+stock+' 张，'+(held?'上轮已预扣 '+held+' 张，':'')+'保留 '+reserve+' 张。'+
      (available<n?'本轮最多可用 '+available+' 张，跳过建造。':'本轮后预计剩 '+(stock-held-n)+' 张。');
    const labels=['油','弹','钢','铝'];
    return note('每次 '+r.cost.join(' / ')+'（油、弹、钢、铝）。本轮共需 '+r.cost.map((v,i)=>labels[i]+' '+v*n).join('、')+' 和蓝图 '+n+' 张。'+
      detail+'建造结果随机，目标舰种不保证出现。');
  }
  function previewBuild(){
    if(V.edit==='build'&&$('op-cost'))$('op-cost').innerHTML=buildCost(val('op-recipe'),+val('op-count'),val('op-stock'),+val('op-reserve'));
  }
  on('change','#op-skipSubs',el=>{if($('op-refreshSubs'))$('op-refreshSubs').disabled=!el.checked});
  on('change','#op-recipe',previewBuild);
  on('input','#op-count,#op-stock,#op-reserve',previewBuild);
  on('click','[data-edit]',b=>config(b.dataset.edit,b.dataset.from));
  action('saveConfig',()=>{
    const k=V.edit,a={};
    for(const [key,v] of Object.entries(S.config[k])){
      const id='op-'+key;
      a[key]=typeof v==='boolean'?$(id).checked:typeof v==='number'?($(id).tagName==='SELECT'?+val(id):fromNum(id)):val(id);
    }
    L.validateConfig(k,a);
    if(k==='exercise'){
      S.port.skipSubs=$('op-skipSubs').checked;
      if($('op-refreshSubs'))S.port.refreshSubs=$('op-refreshSubs').checked;
    }
    if(k==='battle'&&a.core!==S.config.battle.core)S.port.mode='manual';
    if(k==='build'){
      const key=val('op-recipe');if(!L.own(G.recipes,key))throw Error('请重新选择建造公式');
      const reserve=fromNum('op-reserve');
      if(val('op-stock')!==''||$('op-stock').validity.badInput){
        S.port.items['建造图纸']=fromNum('op-stock');
        S.port.buildHeld=0;
        PortReader.touch(S.port,'stocks',Date.now(),'item|建造图纸');
      }
      S.port.buildReserve=reserve;
      S.port.recipe=key;S.port.repeatBuild=!S.port.pursue&&$('op-repeat').checked;
      if(S.port.pursue)a.count=1;
    }
    S.config[k]=a;
    if(!S.selected.includes(k))S.selected.push(k);
    if(k==='map')V.code=a.code;
    close();refresh();toast('已勾选'+G.operations[k][0]);
  });

  function bookRows(){
    const {seen,target,pending,completed}=DayPlan.draw(V.yard);
    const query=val('yardSearch'),show=val('yardFilter');
    const rows=Object.keys(C.buildable).filter(name=>{
      const [number]=C.buildable[name];
      return (show==='all'||(show==='unseen'?!seen.has(name)&&!V.yard.wishes.includes(name):
        show==='queued'?V.yard.wishes.includes(name):seen.has(name)))&&L.matching(name+' '+C.shipNames[name]+' '+number,query);
    }).sort((a,b)=>Number(seen.has(a))-Number(seen.has(b))||C.buildable[a][0]-C.buildable[b][0]);
    $('yardLead').innerHTML=`<div class="port-overview"><span><small>下一艘 · 每日最多 1 张</small>
      <b>${target?esc(target.name)+'　'+target.cost.join(' / '):'请核对图鉴后添加目标'}</b></span>${tag('待建 '+pending.length+'　已得 '+completed.length,'blue')}</div>
      ${pending.length?'<div class="yard-order">'+pending.map((r,i)=>btn('data-first="'+esc(r.name)+'"',(i+1)+' '+r.name,'',i?'pill':'pill selected','移到首位')).join('')+'</div>':''}`;
    $('yardList').innerHTML=(rows.slice(0,V.yardLimit).map(name=>{
      const r=DayPlan.shipInfo(name),yes=seen.has(name),inBook=V.yard.wishes.includes(name);
      const held=S.port.ships.some(x=>x.name===name);
      return `<div class="draw-option"><div><b>${esc(name)}</b> ${tag(r.type)} <small>图鉴 ${r.number} · ${r.time} · 油弹钢铝 ${r.cost.join(' / ')}</small></div>
        <div class="row wraprow">${yes?held?tag('船坞已见','green'):btn('data-album="'+esc(name)+'"','已点亮 · 撤回','','link'):
        btn('data-album="'+esc(name)+'"','已点亮','','link')}${yes&&!inBook?'':btn('data-yard-wish="'+esc(name)+'"',inBook?'移出队列':'确认缺少',inBook?'':'Plus',inBook?'link subdued':'btn secondary')}</div></div>`;
    }).join('')||empty('没有符合的舰船。可切换「全部」查看已有记录。'))+
      (rows.length>V.yardLimit?act('moreYard','再看 20 艘','','link full'):'');
  }
  action('drawBook',()=>{
    V.yard={...S.port,album:S.port.album.slice(),wishes:S.port.wishes.slice()};V.yardLimit=20;
    const {seen}=DayPlan.draw(V.yard);
    const unresolved=Object.keys(C.buildable).filter(name=>!seen.has(name)&&!V.yard.wishes.includes(name)).length;
    modal('每日补图鉴',`<div id="yardLead"></div>
      ${check('id="dailyPursue"',S.port.pursue,'用目标配方，每天只建一艘。获得后下一天换目标。','book-enabled')}
      <p>船坞里没找到的船可能早已点亮图鉴。只把核实过的缺船加入队列，点队列里的名字可移到首位。结果随机。</p>
      <div class="row filters">${search('yardSearch','','搜舰名、编号或舰种')}${select('yardFilter',[['unseen','待核对 '+unresolved],['queued','我的队列'],['seen','已点亮'],['all','全部']], 'unseen','图鉴范围')}</div>
      <div id="yardList"></div><p>按舰 R 百科有建造时间的 ${Object.keys(C.buildable).length} 艘筛选。当前可建名单以游戏预览为准。${link(C.sources['舰船获得方式'],'查看来源')}</p>`,
      act('close','返回','','btn secondary')+act('saveWishes','保存目标','Check','btn primary'),true);
    bookRows();
  });
  on('input','#yardSearch',()=>{V.yardLimit=20;bookRows()});
  on('change','#yardFilter',()=>{V.yardLimit=20;bookRows()});
  on('click','[data-yard-wish]',b=>{toggle(V.yard.wishes,b.dataset.yardWish);bookRows()});
  on('click','[data-album]',b=>{toggle(V.yard.album,b.dataset.album);bookRows()});
  on('click','[data-first]',b=>{
    const k=b.dataset.first;V.yard.wishes=[k,...V.yard.wishes.filter(x=>x!==k)];bookRows();
  });
  action('moreYard',()=>{V.yardLimit+=20;bookRows()});
  action('saveWishes',()=>{
    const p=V.yard;
    DayPlan.rememberShips(p);
    const data=Harbor.read({...S.port,wishes:p.wishes,album:p.album,pursue:$('dailyPursue').checked});
    Object.assign(S.port,{wishes:data.wishes,album:data.album,pursue:data.pursue});
    if(data.pursue){S.config.build.count=1;S.port.repeatBuild=false}
    UI.backSheet();refresh();
    if($('sheet-title')?.textContent==='一键日常')UI.dailyRound();
    if($('op-count')&&V.edit==='build'&&data.pursue){$('op-count').value='1';$('op-repeat').checked=false;previewBuild()}
    toast('图鉴队列已保存，未启动建造');
  });

  function quest(t){
    const q=L.task(S,t.id),n=L.get(S,t.id),full=n===q.max;
    let handler='';
    if(q.random){
      handler=select('enemy-'+q.id,[['','选舰种'],...Object.keys(G.targets)],q.enemy||'','随机目标');
      if(q.enemy)handler+=btn('data-find-enemy="'+q.enemy+'"','找图','Search','link');
    }else if(q.id.startsWith('w_')&&/^\d+$/.test(q.id.slice(2))){
      handler=btn('data-chapter="'+q.id.slice(2)+'"','选图','Map','link');
    }else if(q.id==='battle'){handler=btn('data-edit="battle"','选战役','Shield','link')}
    const status=L.questState(S,q.id);
    const locked=status.key==='blocked';
    const hint=locked?(q.id.startsWith('w_')&&q.prev.startsWith('d_')?'本周先完成每日任务「':'先完成「')+L.task(S,q.prev).title+'」':q.hint;
    return `<div class="quest status-${status.key} ${full?'completed':''}">
      ${btn('data-complete="'+q.id+'" aria-pressed="'+full+'"','',full?'CircleCheck':'Circle','iconbtn completion',full?'取消完成':'标为完成')}
      <div class="fill"><b>${esc(q.title)}</b>${status.detail?'<small class="count-detail">'+esc(status.detail)+'</small>':''}${hint?'<small>'+esc(hint)+'</small>':''}</div>
      <div class="row questopts">${handler}</div>
      <button class="count" data-counter="${q.id}" aria-label="${esc(q.title+' · '+status.label+' · 修改进度')}">${status.label}</button>
      ${btn('data-inc="'+q.id+'"','','Plus','iconbtn plus','增加一次')}</div>`;
  }
  function sharedHunts(period,filter){
    if(!['daily','events'].includes(period)||filter==='unknown')return '';
    const prefix=period==='daily'?'d_':'x_';
    return L.huntGoals(S).filter(x=>x.ids.length>1&&x.ids.some(id=>id.startsWith(prefix)))
      .map(({enemy,ids,remaining})=>`<div class="note shared-hunt wraprow">
        <div class="fill"><b>${esc(enemy)} · ${ids.length} 项一起做，还差 ${remaining} 艘</b>
          <small>${ids.map(id=>esc(L.task(S,id).title.replace('随机讨伐 · ','').replace(' · '+enemy,''))).join('、')}都计入。每次击沉只需登记一次。</small></div>
        <div class="row wraprow">${btn('data-find-enemy="'+esc(enemy)+'"','找图','Search','link')}
        ${btn('data-joint-hunt="'+esc(enemy)+'"','一起登记','Plus','btn secondary')}</div></div>`).join('');
  }
  renderers.quests=()=>{
    if(V.period==='events'&&!L.events().length)V.period='daily';
    const periods={daily:'每日',weekly:'每周',extra:'港区检查',...(L.events().length?{events:'限时'}:{})};
    const rows=V.period==='events'?L.events():G[V.period];
    const result=L.summary(S,rows);
    const filter=V.questFilter||'all',current=rows.map(q=>({q,...L.questState(S,q.id)}));
    const shown=current.filter(x=>filter==='all'||(filter==='open'?x.key!=='done':x.key===filter));
    const unknown=current.filter(x=>x.key==='unknown').length;
    const info={daily:'每日 03:00 刷新。随机讨伐要按游戏实际发放的舰种选择，前置任务完成后再开始计下一环。',
      weekly:'周一 03:00 刷新。先完成 20 胜、击沉 60 艘，再按章节顺序做终点旗舰。演习、远征等六项从本周首次完成对应日常后开始计数。若游戏已开放，可直接点数字校准。',
      extra:'演习于 00、12、18 时换对手，战役零点刷新，好友经验按日常时间记录。磁盘兑换于周一零点刷新。',events:'限时任务与日常独立，只有「登记进度」会同步更新同类目标。'};
    return panel(title('任务清单',act('record','登记进度','Plus','btn primary'),'先读任务页，再点状态校准。未识别的项目暂时没有记录。'),
      `<div class="row spread filters">${segment('period',periods,V.period)}${tag('已完成 '+result.done+' 项 · 共 '+result.all+' 项','blue')}</div>
      <div class="row spread wraprow questfilters">${segment('questfilter',{all:'全部',open:'只看未完成',unknown:'未识别 '+unknown},filter)}${act('profile','识别港区','ScanLine','link')}</div>
      ${note(info[V.period])}${sharedHunts(V.period,filter)}<div class="quests">${shown.map(x=>quest(x.q)).join('')||note(filter==='unknown'?'没有待识别项目':'本栏任务已完成','CircleCheck')}</div>
      <div class="row spread tail">${link('任务','任务与刷新规则')}${link('新手','演习规则')}</div>`);
  };
  on('click','[data-period]',b=>{V.period=b.dataset.period;draw()});
  on('click','[data-questfilter]',b=>{V.questFilter=b.dataset.questfilter;draw()});
  on('change','select[id^="enemy-"]',el=>{L.chooseEnemy(S,el.id.slice(6),el.value);refresh()});
  function allow(id){
    const q=L.task(S,id);
    if(q.random&&!q.enemy){toast('请先按游戏任务选择舰种');return false}
    return true;
  }
  on('click','[data-complete]',b=>{const id=b.dataset.complete;if(allow(id)){L.set(S,id,L.done(S,id)?0:L.task(S,id).max);refresh()}});
  on('click','[data-inc]',b=>{const id=b.dataset.inc;if(allow(id)){L.set(S,id,L.get(S,id)+1);refresh()}});
  on('click','[data-counter]',b=>{
    const id=b.dataset.counter;if(!allow(id))return;
    const q=L.task(S,id);V.counter=id;
    modal(q.title,field((q.goal||'当前进度')+' · 最多 '+q.max,num('new-count',L.get(S,id),q.max,0,q.title))+note('只校准这一项。若要同步记录同类日常和活动，请用「登记进度」。'),
      act('counterFull','全部完成','CheckCheck','btn secondary')+act('counterSave','保存进度','Save','btn primary'));
  });
  function countSave(full){const id=V.counter;L.set(S,id,full?L.task(S,id).max:fromNum('new-count'));close();refresh()}
  action('counterFull',()=>countSave(true));action('counterSave',()=>countSave(false));
  function record(what='win'){
    const list=[['win','出征胜利'],['boss','终点胜利'],['exerciseWin','演习胜利'],['exercise','参加演习（未胜）'],['expedition','完成远征'],['great','远征大成功'],['battle','历史战役'],['build','建造舰船'],['develop','开发装备'],['enhance','强化舰船'],['repair','修理'],['supply','补给'],['cook','制作料理'],['sink','击沉任意敌舰'],
      ...Object.keys(G.targets).map(n=>['kill'+n,'击沉'+n]),...C.chapters.map((n,i)=>['flag'+(i+1),'第 '+(i+1)+' 章 · 终点胜利且击沉旗舰'])];
    modal('登记实际进度',field('刚完成了什么',select('record-what',list,what,'完成事项'))+
      field('本次增加',num('record-num',1,500,1,'完成数量'))+
      note('按本轮已开放的目标一起记。远征大成功包含远征次数，演习胜利包含当期场数，指定舰种包含总击沉数。任务刚解锁时请分批登记。'),
      act('close','取消','','btn secondary')+act('recordSave','登记','Check','btn primary'));
  }
  action('record',()=>record());
  on('click','[data-joint-hunt]',b=>{
    const enemy=b.dataset.jointHunt;
    if(!L.huntGoals(S).some(g=>g.enemy===enemy&&g.ids.length>1))return toast('任务已变化，请先核对清单');
    record('kill'+enemy);
  });
  action('recordSave',()=>{
    const changed=L.record(S,val('record-what'),fromNum('record-num'));
    close();refresh();toast(changed.length?'已同步 '+changed.length+' 项进度':'该目标尚未解锁，或已经完成');
  });

})();
