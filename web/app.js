'use strict';
(function(){
  const {L,G,C,S,V,$,win,android,esc,ic,btn,act,tag,badge,note,empty,title,panel,fmt,duration,bar,link,opts,select,field,num,val,fromNum,search,check,segment,tile,renderers,on,action,toast,save,toggle,close,modal,go,navButton,header,subnav,dock,draw,refresh,listen}=UI;
  const D=window.DayPlan,linked=UI.linked;
  const native=!!(win||linked);
  const requestPlan=()=>D.request(S,Date.now(),native);
  window.onLadyReceipt=(key,at=Date.now())=>{
    const now=Date.now();
    const period=key==='sign'?'date':'day';
    if(!native||!Number.isSafeInteger(at)||at<=0||at>now||L.clock(at)[period]!==L.clock(now)[period])return;
    const confirmed=linked&&!V.readonly&&typeof key==='string'&&/^quest:([dw]_[a-z0-9]{2,12}):([1-9][0-9]?)$/.exec(key);
    if(confirmed){
      const id=confirmed[1],task=[...G.daily,...G.weekly].find(q=>q.id===id);
      if(!task||task.random||task.max!==Number(confirmed[2])||L.progressKey(id,at)!==L.progressKey(id,now))return;
      const seen=S.port.observed['task|'+id];
      if(seen>at||seen&&L.done(S,id,at)&&L.progressKey(id,seen)===L.progressKey(id,at))return;
      L.set(S,id,task.max,at);PortReader.touch(S.port,'daily',at,'task|'+id);
      const label='已核实领奖 · '+task.title+'（'+task.max+' 次）';
      rememberRun(label);addLog(label);draw();return;
    }
    if(linked&&!V.readonly&&['d_first','d_exercise'].includes(key)){
      L.set(S,key,1,at);PortReader.touch(S.port,'daily',at,'task|'+key);save();
      addLog(key==='d_first'?'已核实出征首胜奖励':'已核实演习首胜奖励');
      draw();return;
    }
    if(!['sign','mail'].includes(key))return;
    Harbor.mark(S,key,'done',at);PortReader.touch(S.port,'daily',at);save();
    addLog(key==='mail'?'邮件已确认无待领附件或领取成功':'已确认今日签到状态');
    draw();
  };
  const connected=()=>!!(linked&&android.connected?.());
  const needAccess=()=>note('如需联动，请手动开启「太太助手 · 战舰少女R 联动」。返回后仍须确认本轮。可随时在系统设置里关闭。','ShieldAlert','warm')+
    act('accessSettings','打开系统无障碍设置','Settings','btn secondary');
  action('accessSettings',()=>{if(linked)android.settings()});
  function lastPractice(){
    const {fleet,formation}=S.config.exercise;
    const lead=S.fleets[fleet-1]?.[0]?.ship?.trim();
    if(!lead||!/(未能核对演习开战页|演习阵型未能确认|未确认演习阵型与旗舰|演习结算未完成核对)/.test(S.runs[0]||''))return null;
    return {fleet,formation,lead};
  }
  function dailyRound(){
    if(!linked)return;
    const ready=connected(),stock=S.port.items['建造图纸'];
    const target=S.port.pursue?D.draw(S.port).target:null;
    const item=(name,k,label,enabled=true)=>check('id="round'+name+'"'+(enabled?'':' disabled'),enabled&&!!k&&S.selected.includes(k),label);
    const reserve=Math.max(S.port.buildReserve,(stock||0)-1);
    const fleet=S.config.exercise;
    const order=android.todayOrder?.(),held=order==='sent'||order==='pending';
    const building=held?(order==='sent'?'今天已建造，自动跳过':'上次建造待核对，暂停下单'):S.port.pursue?target?'补图鉴 · '+target.name:'补图鉴 · 请先确认缺船':'低耗建造';
    const recipe=!held&&(target?.cost||(!S.port.pursue&&G.recipes.low.cost));
    const receipt=order==='sent'?android.orderBalance?.():null;
    const blueprintNote=held?(Number.isInteger(receipt)&&receipt>=0&&receipt<10000000?
      '本次建造后图纸余 '+receipt+' 张。':'图纸数量请以新识别的库存为准。'):
      (Number.isInteger(stock)?'上次记录 '+stock+' 张，':'')+'至少留 '+reserve+' 张。';
    modal('一键日常',`<p>从母港或已登录的原区服开始。先读任务，做过的跳过，做完即停。切走或锁屏会中断，自动操作有账号风险。</p>
      ${ready?`<div class="check-grid">
        ${item('Expedition','expedition','收取已到港远征，原队续派')}
        ${item('Repair','repair','受损时自然入浴')}
        ${item('Exercise','exercise','演习 · '+fleet.fleet+' 队 · '+fleet.formation)}
        ${check('id="roundSkipSubs"',S.port.skipSubs,'不打含潜艇的队伍')}
        ${check('id="roundRefreshSubs"',S.port.refreshSubs,'遇潜艇先免费换一次，仍有就跳过','span2')}
        ${item('Claim','claim','领任务奖励，不领邮件')}
        ${item('Supply','','快速补给 · 选择舰队')}
        ${item('Build','',building,!!recipe)}
        ${act('drawBook','每日补图鉴','Ship','link')}
      </div>
      <div hidden id="round-topup">
        ${field('补给队伍',select('supply-team',[1,2,3,4].map(i=>[i,'第 '+i+' 队']),3,'补给队伍'))}
        <p class="muted">只在确认补给任务还没做完时检查本队一次。通过 1-1 准备页按实际缺口补油、弹和铝，不会出征。单次最多用油 600、弹 750、铝 600。</p>
      </div>
      <p class="muted">${recipe?'油弹钢铝 '+recipe.join(' / ')+'。':''}每天最多建一艘，重试共用上限。${blueprintNote}演习看不清舰种就跳过。不花钻石，不用快修、快建。</p>
      ${check('id="roundMirror"',false,'黑屏时用系统临时共享。系统可能共享整屏，仅游戏前台读图，结束即关闭。','consent')}`:needAccess()}
      ${ready&&lastPractice()?act('unfinishedExercise','继续上次演习','Swords','btn secondary'):''}
      <div class="row gap wraprow">${act('smartDay','按进度安排','ListChecks','link')}${ready&&android.testCard?act('testCard','读屏自检','ScanLine','link'):''}</div>`,
      act('close','取消','','btn secondary')+(ready?act('checkRound','只检查','ScanLine','btn secondary')+act('runRound','开始日常','Play','btn primary'):''));
    if(ready)syncPractice();
  }
  function syncPractice(){
    $('roundRefreshSubs').disabled=!$('roundExercise').checked||!$('roundSkipSubs').checked;
  }
  on('change','#roundExercise,#roundSkipSubs',syncPractice);
  UI.dailyRound=dailyRound;
  on('change','#roundSupply',el=>{
    const panel=$('round-topup');
    if(panel)panel.hidden=!el.checked;
  });
  action('unfinishedExercise',()=>{
    const prior=lastPractice();
    if(!connected()||!prior)return;
    modal('继续上次演习',`<p>请确认游戏仍停在本场演习的选阵或结算画面。</p>
      <p>${prior.fleet} 队 · 旗舰 ${esc(prior.lead)} · ${esc(prior.formation)}</p>
      <p>本场结算后核对任务与快修库存，不追击、不开新场、不花道具。普通出征不能用这个入口。</p>
      ${check('id="exerciseConfirm"',false,'游戏仍在本场演习的选阵或结算页','consent')}
      ${check('id="practiceMirror"',false,'本轮允许系统临时共享，仅游戏前台读图，完成即关闭','consent')}`,
      act('close','返回','','btn secondary')+act('resumeExercise','完成本场','Play','btn primary'));
  });
  action('resumeExercise',()=>{
    const prior=lastPractice();
    if(V.busy||!connected()||!prior||$('sheet-title')?.textContent!=='继续上次演习')return;
    if(!$('exerciseConfirm')?.checked)return toast('请先核对当前画面');
    const plan={count:0,reserve:1,target:'',exercise:true,skipSubs:true,fleet:prior.fleet,formation:prior.formation,
      supply:false,repair:false,expedition:false,claim:false,resume:prior.lead};
    if(android.startLocal(JSON.stringify({type:'daily',confirmed:true,plan,...($('practiceMirror').checked?{mirror:true}:{})})))close();
    else toast('演习未启动，请核对联动服务');
  });
  action('waitVoyage',()=>{
    modal('等待远征',`<p>单独等一批远征回港。只收已经到港的队伍并原队续派，收完或超时即结束。不会取消远征或改队。</p>
      ${field('最多等待',select('waitLimit',[[15,'15 分钟'],[30,'30 分钟'],[60,'1 小时'],[120,'2 小时'],[240,'4 小时']],30,'等待远征时长'))}
      ${connected()?check('id="waitMirror"',false,'黑屏时用系统临时共享。系统可能共享整屏，离开游戏即停。','consent'):
        linked?needAccess():note('在安卓端中可单独等待远征。')}
      ${note('请保持游戏亮屏且在前台。不会在后台定时唤醒。','Clock3')}`,
      act('close','返回','','btn secondary')+(connected()?act('beginWait','开始等待','Clock3','btn primary'):''));
  });
  action('beginWait',()=>{
    if(V.busy||!connected()||$('sheet-title')?.textContent!=='等待远征')return;
    const minutes=Number(val('waitLimit'));
    if(![15,30,60,120,240].includes(minutes))return;
    const ask={type:'waitVoyage',confirmed:true,plan:{minutes},...($('waitMirror').checked?{mirror:true}:{})};
    if(android.startLocal(JSON.stringify(ask)))close();
    else toast('等待未启动，请核对联动服务');
  });
  action('dailyRound',dailyRound);
  action('testCard',()=>{
    if(!connected()||!android.testCard)return;
    close();android.testCard();
  });
  action('checkRound',()=>{
    if(V.busy||!connected()||$('sheet-title')?.textContent!=='一键日常')return;
    const mirror=$('roundMirror')?.checked?{mirror:true}:{};
    if(android.startLocal(JSON.stringify({type:'portCheck',confirmed:true,plan:{},...mirror})))close();
    else toast('未能开始检查，请核对游戏和联动服务');
  });
  action('runRound',()=>{
    if(V.busy||!connected()||$('sheet-title')?.textContent!=='一键日常')return;
    const on=name=>!!$('round'+name)?.checked;
    if(on('Build')&&['pending','sent'].includes(android.todayOrder?.()))return toast('已有建造记录，本次不会重复提交');
    const draw=on('Build')&&S.port.pursue?D.drawRequest(S):null;
    if(on('Build')&&S.port.pursue&&!draw)return toast('请先核实目标、资源、图纸和今天是否已建造');
    const {fleet,formation}=S.config.exercise;
    const plan={count:on('Build')?1:0,reserve:Math.max(S.port.buildReserve,(S.port.items['建造图纸']||0)-1),
      target:draw?.name||'',exercise:on('Exercise'),skipSubs:on('SkipSubs'),fleet,formation,
      supply:on('Supply'),repair:on('Repair'),expedition:on('Expedition'),claim:on('Claim')};
    if(plan.exercise&&plan.skipSubs&&on('RefreshSubs'))plan.refreshSubs=true;
    if(plan.supply){
      plan.supplyFleet=Number(val('supply-team'));
      if(![1,2,3,4].includes(plan.supplyFleet))return toast('请核对补给队伍');
    }
    if(!plan.count&&!plan.exercise&&!plan.repair&&!plan.claim&&!plan.expedition&&!plan.supply)return toast('请勾选要做的项目，或选择只检查');
    if(android.startLocal(JSON.stringify({type:'daily',confirmed:true,plan,...(on('Mirror')?{mirror:true}:{})})))close();
    else toast('日常未启动，请确认联动服务已连接');
  });
  const linkedInfo=()=>`<div class="callout">${badge('Smartphone')}<span><b>安卓本机联动</b><small>${connected()?'服务已连接 · 等待本轮确认':'无障碍服务未开启'}</small></span></div>
    <p>本机运行，不需要电脑或 Root。仅支持国服官网版。画面在本机识别，离开游戏或锁屏后停止。请先登录并关闭弹窗。</p>
    ${connected()?act('accessSettings','查看或关闭授权','Settings','link'):needAccess()}
    ${note('自动执行要求全屏 16∶9 横屏。请保留停止按钮，勿离开设备。游戏更新或遮挡都可能导致误点。','ShieldAlert','warm')}
    <div class="stack">${act('tour','一键检查日常','ListChecks','btn primary')}${act('liveRead','进游戏逐页识别','ScanLine','btn secondary')}${act('open','只打开游戏','Play','btn secondary')}${act('stopLocal','停止当前联动','Square','btn secondary')}</div>`;
  action('stopLocal',()=>android?.stopLocal?.());
  function liveRead(){
    if(!linked)return;
    modal('进游戏逐页识别',`<p>回到游戏后，在左侧点「读本页」。开启「连续读」后，你可以自行翻页，太太会合并重复页面。点「完成」回到这里核对。</p>
      <p>每轮最多 32 页，图片仅在内存中识别。未保存的识别结果暂存 15 分钟。盘点期间不会发送点击或滑动。请避免打开私人聊天。</p>
      ${connected()?check('id="readAgree"',false,'同意本轮读取游戏前台页面，知道切换应用或锁屏会中断','consent'):needAccess()}`,
      act('profile','返回港区','','btn secondary')+(connected()?act('beginScan','开始盘点','ScanLine','btn primary'):''));
  }
  action('liveRead',liveRead);
  function tour(){
    if(!native)return;
    const ready=win||connected();
    modal('一键检查日常',`<p>请从母港开始，关闭弹窗，保持游戏 16∶9 横屏。</p>
      <div class="stack"><b>先看港区资源</b><span>查看燃料、弹药、钢材和铝材的精确数量。</span>
      <b>读日常、周常和限时</b><span>每类最多翻 4 页。合并重复的任务，读不清的留给你核对。</span>
      <b>查看五种核心和战役次数</b><span>完成后返回母港。保存前可以取消勾选。</span></div>
      ${ready?check('id="tourStock"',false,'顺便查看舰船蓝图、装备蓝图、快建和快修库存','consent')+note('加查库存会打开建造、开发和浴场页面。不会启动建造、开发或修理。若受损名单不为空，将停在名单上。'):''}
      ${note('仅自动切页和滑动，不领奖、不出战、不建造。自动操作有账号风险，遇到异常请立即停止。','ShieldAlert','warm')}
      ${ready?check('id="tourAgree"',false,'允许本轮在游戏前台读屏、点击和翻页','consent'):needAccess()}`,
      act('backSheet','返回','','btn secondary')+(ready?act('beginTour','开始检查','ListChecks','btn primary'):''));
  }
  action('tour',tour);
  function shelf(){
    if(!native)return;
    const ready=win||connected();
    modal('连续核价',`<p>请在游戏里打开「活动 → 战利品 → 装备」，选择全部类型，滚到列表顶端。保持 16∶9 横屏，再回来开始。</p>
      <p>从当前页往下读，核对战利品和功勋的余额、单价和剩余次数。每轮最多 280 页，列表停住或读数异常就停止。中途启动只会读到后半段。</p>
      ${note('只滑动名称区，不点击价格。全程保持游戏前台，模拟操作有账号风险。确认保存前不会改动本机档案。','ShieldAlert','warm')}
      ${ready?check('id="shelf-agree"',false,'本轮允许读取装备商店并向下翻页','consent'):needAccess()}`,
      act('backSheet','返回','','btn secondary')+(ready?act('beginShelf','开始核价','ScanLine','btn primary'):''));
  }
  action('shelf',shelf);
  action('beginShelf',()=>{
    if(V.busy)return toast('上一项操作正在进行');
    if(!win&&!connected())return shelf();
    if(!$('shelf-agree')?.checked)return toast('请先确认本轮核价');
    if(win){close();request('shelf',{confirmed:true});log();return}
    if(android.startLocal(JSON.stringify({type:'shelf',confirmed:true,plan:{}})))UI.backSheet();
    else toast('未能开始，请检查游戏和联动服务');
  });
  action('beginTour',()=>{
    if(V.busy)return toast('上一项操作正在进行');
    if(!win&&!connected())return tour();
    if(!$('tourAgree')?.checked)return toast('请先确认本轮翻页检查');
    const type=$('tourStock')?.checked?'supplies':'tour';
    if(win){close();request(type,{confirmed:true});log();return}
    if(android.startLocal(JSON.stringify({type,confirmed:true,plan:{}})))UI.backSheet();
    else toast('未能开始检查，请核对游戏和联动服务');
  });
  action('beginScan',()=>{
    if(!connected())return liveRead();
    if(!$('readAgree')?.checked)return toast('请先确认本轮读屏');
    if(android.startLocal(JSON.stringify({type:'scan',confirmed:true,plan:{}})))UI.backSheet();
    else toast('无法开始盘点，请检查服务和当前任务');
  });
  function rememberRun(text){
    const when=new Date(L.clock().t).toISOString().slice(0,19).replace('T',' ');
    S.runs.unshift(when+' · '+String(text).slice(0,278));
    S.runs=S.runs.slice(0,50);save();
  }
  window.onLadyResult=text=>{
    if(linked&&!V.readonly)window.Sortie.observeBusy(S,text);
    addLog(text);
    if(!String(text).includes('页待核对')){
      rememberRun(text);
    }
    draw();toast(text);
  };
  window.onLadyResume=()=>{
    if(android){
      header();
      if(V.tab==='today'&&!$('sheet').open)draw();
    }
    if(!linked||!$('sheet').open||!$('sheet').querySelector('[data-action="accessSettings"]'))return;
    const key=$('sheet-title')?.textContent;
    if(key==='进游戏逐页识别')liveRead();
    if(key==='一键检查日常')tour();
    if(key==='连续核价')shelf();
    if(key==='确认本机任务')review();
    if(key==='设备与游戏')modal('设备与游戏',linkedInfo());
  };

  const logText=()=>V.logs.length?V.logs.join('\n'):'本次启动还没有执行记录。';
  function addLog(text){
    const now=new Date(L.clock().t).toISOString().slice(11,19);
    V.last=String(text);
    V.logs.unshift(now+'  '+V.last);V.logs=V.logs.slice(0,80);
    if($('log-lines'))$('log-lines').textContent=logText();
  }
  function request(cmd,body={}){
    if(!win)return;
    if(V.busy&&cmd!=='stop')return toast('上一项操作正在进行');
    if(cmd!=='stop'){
      V.busy=cmd;
      if(cmd!=='status')addLog({check:'只读检查母港',scan:'正在识别当前游戏画面',tour:'检查母港资源和任务',supplies:'检查日常和道具库存',shelf:'正在核对装备商店',run:'准备执行任务',open:'正在打开游戏',exit:'请求退出游戏'}[cmd]||'检查设备');
    }
    win.postMessage({cmd,...body});dock();
  }
  function receive({data}){
    const {type,text}=data;
    if(type==='receipt'){
      if(V.busy==='run')window.onLadyReceipt(text);
    }else if(type==='recognition'){
      if(['scan','tour','supplies','shelf'].includes(V.busy))UI.showScan(text);
    }else if(type==='device'){
      V.device=text;
      if(V.device.state!=='front')V.ready=false;
      header();if($('deviceStatus'))$('deviceStatus').textContent=text.text;
    }else if(type==='idle'){
      const command=V.busy;
      if(command==='run'){
        rememberRun(V.last);
        S.exitGame=false;V.ready=false;
      }
      V.busy='';
      if(V.tab==='today')draw();else{dock();header()}
      if($('logButton'))$('logButton').innerHTML=act('close','关闭','','btn secondary');
    }else{
      if(type==='port'){V.ready=true;header()}
      if(['stopped','error'].includes(type)){V.ready=false;header()}
      addLog(type==='done'?text+'流程已结束':text);
      if(['error','stopped','port','complete'].includes(type))toast(text);
      if($('log-status'))$('log-status').textContent=V.last;
      dock();
    }
  }
  if(win)win.addEventListener('message',receive);
  action('scanDesktop',()=>{if(!V.busy)request('scan');else toast('上一项操作正在进行')});
  function copy(text){
    if(android&&text.length>250000)return textDialog(text);
    if(android){android.copy(text);toast('已复制到剪贴板');return}
    if(win){win.postMessage({cmd:'copy',text});toast('已复制到剪贴板');return}
    navigator.clipboard?.writeText(text).then(()=>toast('已复制到剪贴板')).catch(()=>textDialog(text));
    if(!navigator.clipboard)textDialog(text);
  }
  function textDialog(text){
    modal('请复制以下内容','<textarea id="clipboard" rows="10" readonly>'+esc(text)+'</textarea>');$('clipboard').select();
  }
  UI.copy=copy;
  function log(){
    const running=!!V.busy;
    modal('执行记录',`<div class="note"><span id="log-status">${esc(V.last||'等待开始')}</span></div>
      <pre id="log-lines">${esc(logText())}</pre>${S.runs.length?'<h3>最近执行结果</h3>'+S.runs.map(v=>'<p>'+esc(v)+'</p>').join(''):''}`,
      `<div id="logButton">${running?act('stop','停止操作','Square','btn danger'):act('close','关闭','','btn secondary')}</div>`);
  }
  action('log',log);
  action('stop',()=>{if(V.busy)request('stop')});
  action('open',()=>{
    if(android){if(!android.open('game'))toast('未找到国服官网版，请先安装');return}
    if(win){close();request('open');log()}
    else toast('请使用电脑端太太助手.exe 或安卓版打开游戏');
  });
  action('check',()=>{close();request('check');log()});
  action('status',()=>request('status'));
  action('device',()=>{
    const explanation=win?`<div class="callout">${badge('Monitor')}<span><b>MuMu · 0 号专用实例</b><small id="deviceStatus">${esc(V.device.text)}</small></span></div>
      <p>仅使用「战舰少女R · 太太」专用实例。首次绑定请看项目目录里的 docs/BUILD.md。请手动登录国服官网版，回到母港并关闭弹窗，再只读检查画面。</p>
      <div class="stack">${act('open','启动专用实例和游戏','Play','btn primary')}${act('check','只读识别母港','ScanLine','btn secondary')}
      ${act('status','重新检查连接','RefreshCw','btn secondary')}${act('exitPrompt','退出游戏，保留 MuMu','Power','btn secondary')}</div>
      ${note('只连接本机指定的 0 号实例。不会切换到其他模拟器、输入账号、修改分辨率或隐藏 MuMu。')}`:
      linked?linkedInfo():android?`<div class="callout">${badge('Smartphone')}<div><b>手动模式 · 截图识别</b><small>只读取你选中或分享的游戏截图</small></div></div>
        <div class="stack">${act('open','打开游戏','Play','btn primary')}${act('review','查看执行方案','ListChecks','btn secondary')}</div>
        <div class="row gap tail">${link('免Root','Shizuku 指南')}${link('执行组件','MRA 版本')}</div>`:
      `<p>当前是本地离线版，可使用全部攻略与手动进度功能。电脑上双击项目根目录的「太太助手.exe」可使用专用实例，手机请安装安卓版。</p>`;
    modal('设备与游戏',explanation+(win?act('quit','退出太太助手','Power','link warning'):''));
  });
  action('exitPrompt',()=>modal('退出游戏？',note('将停止专用实例中的《战舰少女R》进程，未保存的战斗可能中断。MuMu 主页和其他实例保持原状。','TriangleAlert','warm'),
    act('close','取消','','btn secondary')+act('exitNow','退出游戏','Power','btn danger')));
  action('exitNow',()=>{close();request('exit',{confirmed:true});log()});
  action('quit',()=>{if(win)win.postMessage({cmd:'quit'})});

  const modeNames={expedition:'自动远征',exercise:'自动演习',battle:'自动战役',map:'自动出征Lite',decisive:'自动决战',build:'自动造船',repair:'结束前任务 · 自动入浴',claim:'结束前任务 · 自动领取任务奖励'};
  function mobileText(){
    let lines=D.request(S).items.map((a,i)=>(i+1)+'. '+modeNames[a.kind]+'　'+UI.describe(a.kind,a)+
      (a.kind==='battle'?' · '+a.formation:'')+(a.kind==='map'?' · '+(a.detour?'迂回':'不迂回'):''));
    return ['太太 · 本轮配置',...lines,'演习不刷新，远征不等待。战役与出征中破停，船舱满停。禁用全部自动拆船、强化、十连和无限次数。先编队并手动登录。'].join('\n');
  }
  action('copyPlan',()=>copy(mobileText()));
  action('copyCode',async()=>{
    try{copy(await window.LadyShare.make(D.legacy(S).state))}
    catch(err){toast(err.message||'生成配置失败，请核对勾选项')}
  });
  action('launchMRA',async()=>{
    if(!$('agree')?.checked)return toast('请先阅读并勾选风险提示');
    try{
      if(V.preview!==JSON.stringify(D.request(S)))return review();
      const code=await window.LadyShare.make(D.legacy(S).state);
      if(!$('agree')?.checked)return;
      android.copy(code);
      if(!android.open('mra'))toast('分享码已复制。未找到已验签的 MRA 安卓版，请检查配套安装包');
      else toast('已复制，在 MRA 里选「粘贴 MXU 分享码」');
    }catch(err){toast('生成分享码失败，请核对配置')}
  });
  function review(){
    if(V.busy)return log();
    const round=D.legacy(S);
    const wantsSmart=(S.port.skipSubs&&S.selected.includes('exercise'))||(S.port.pursue&&S.selected.includes('build'));
    if(linked&&wantsSmart&&!S.exitGame&&!D.collection(S).length&&
      S.selected.every(k=>['expedition','exercise','build','claim','repair'].includes(k)))return dailyRound();
    const collect=native?D.collection(S):[];
    const pending=round.checks.filter(q=>!collect.includes(q.key));
    const extras=(wantsSmart&&linked?act('dailyRound','用一键日常处理过滤演习和补图鉴','ScanLine','btn secondary'):'')+(round.skip.length?note('自动跳过 · '+round.skip.join('、'),'CheckCheck'):'')+(pending.length?note('另需核对，尚未加入点击流程 · '+pending.map(v=>v.title+(v.state==='unknown'?'（未识别）':'')).join('、'),'ListChecks','warm'):'');
    if(!round.state.selected.length&&!collect.length){
      modal('本轮没有可执行任务',extras||note('请先在今日安排勾选要做的任务。'),act('close','返回','','btn secondary')+act('profile','识别港区','ScanLine','btn primary'));return;
    }
    const plan=requestPlan();
    V.preview=JSON.stringify(plan);
    const tasks=plan.items.map((a,i)=>{const k=a.kind;return `<div class="reviewrow"><span class="slotnumber">${i+1}</span><span class="fill"><b>${esc(android&&!linked?modeNames[k]:G.operations[k][0])}</b><small>${esc(UI.describe(k,a))}</small><small>${esc(G.operations[k][2])}</small></span>${btn('data-edit="'+k+'"','','Pencil','iconbtn','修改'+G.operations[k][0])}</div>`}).join('');
    const risk=note('个人开发，仅供个人使用。模拟操作可能违反游戏协议，存在封号、误操作和资源损失风险，免 Root 也有风险。使用者自行承担相关风险。在适用法律允许的范围内，开发者不承担责任。','ShieldAlert','warm');
    const collectInfo=collect.length?note('最后检查'+collect.map(k=>k==='mail'?'邮件并领取全部附件':'今日签到').join('、')+'。仅在状态明确且按钮唯一时领取。单独执行可先打开对应页面。为核对领取结果，本轮不退出游戏。','Gift','warm'):'';
    const body=tasks+collectInfo+extras+(plan.fastBudget!==undefined?(win||linked?note('本轮决战快修最多 '+plan.fastBudget+' 次。需要快修但没有额度时会停止。再次执行前请重新核对库存。','Bath','warm'):note('MRA 分享码不包含快修上限，决战可能连续消耗快修。请先在执行组件中确认。','ShieldAlert','warm')):'')+
      (plan.items.some(x=>x.kind==='build')?(native?note('到建造时会再读两次数量，至少保留 '+S.port.buildReserve+' 张蓝图。余额不够就跳过建造。实际消耗请在工厂核对。','Hammer'):
        android?note('MRA 分享码只带公式和次数，不能核对实时库存或保证保留量。请在启动前自行确认。','TriangleAlert','warm'):''):'')+
      (native?(D.timed(plan)?UI.sessionField():note('日常做完就结束。远征只收已到港的队伍，没有到港就跳过。','CheckCheck')):'')+
      (win?`<p>仅限 MuMu 0 号。本轮${plan.exitGame?'全部流程正常回港后将退出游戏':'结束后保留游戏窗口'}。船舱满、切到其他应用或画面异常时停止。</p>`:
       linked?note('仅在游戏前台读屏、点按和滑动。请先回到母港并保持 16∶9 全屏横屏。点屏幕左侧的停止或切换应用即可结束。')+(connected()?'':needAccess()):
       android?note('点下方按钮复制方案并打开 MRA。在其设置中选择「粘贴 MXU 分享码」，核对预览后导入。需要你手动启动、看护并在 MRA 中停止。电脑端的时限和画面保护不随配置转移。'):note('这里是离线计划。用电脑端或安卓配套组件才能操作游戏。'))+
      (win||android?risk+`<div class="row gap wraprow">${link('用户协议','游戏用户协议')}${act('disclaimer','个人使用与免责声明','','link')}</div>`+(linked&&!connected()?'':check('id="agree"',false,win||linked?'已核对游戏内编队、资源和上述风险，确认执行本轮':'已了解风险，继续打开配套组件','consent')):'');
    const foot=win?act('close','取消','','btn secondary')+act('run','确认执行','Play','btn primary'):
      linked?act('close','取消','','btn secondary')+(connected()?act('runLocal','本机开始','Play','btn primary'):act('accessSettings','查看授权','Settings','btn primary')):
      act('copyPlan','复制清单','ClipboardCopy','btn secondary')+(android?act('launchMRA','复制并打开 MRA','ExternalLink','btn primary'):act('close','完成','Check','btn primary'));
    modal(win?'确认本轮任务':linked?'确认本机任务':android?'本机执行方案':'本轮计划',body+
      (collect.includes('mail')?check('id="mailAgree"',false,'本轮允许领取全部邮件附件，包括原本留存的资源','consent'):''),foot);
  }
  action('review',review);
  UI.sessionField=(id='session-minutes')=>field('作战最长时间',select(id,[[45,'45 分钟'],[120,'2 小时'],[240,'4 小时'],[480,'8 小时']],S.port.sessionMinutes,'作战最长时间'))+
    '<small class="muted">含等待时间。任务完成就停，次数和快修上限保持不变。请保持游戏前台并看护。</small>';
  on('change','#session-minutes',el=>{
    const n=Number(el.value);
    if(V.busy||![45,120,240,480].includes(n))return;
    S.port.sessionMinutes=n;save();
    review();
  });
  UI.runRotation=plan=>{
    if(V.busy||!plan?.rotation||plan.exitGame||!$('farm-consent')?.checked)return false;
    if(win){close();request('run',{plan,confirmed:true});log();return true}
    if(connected()&&android.startLocal(JSON.stringify({type:'run',confirmed:true,plan}))){
      close();return true;
    }
    return false;
  };
  action('runLocal',()=>{
    if(!connected())return review();
    if(!$('agree')?.checked)return toast('请先核对编队与风险提示');
    const plan=requestPlan();
    if(plan.collect?.includes('mail')&&!$('mailAgree')?.checked)return toast('领取全部邮件附件需要本轮单独确认');
    if(V.preview!==JSON.stringify(plan)||plan.exitGame)return review();
    if(!android.startLocal(JSON.stringify({type:'run',confirmed:true,plan})))return toast('未能开始，请检查服务与本轮设置');
    D.consume(S,plan);close();refresh();
  });
  action('run',()=>{
    if(!win||!$('agree')?.checked)return toast('请先核对编队与风险提示');
    const plan=requestPlan();
    if(plan.collect?.includes('mail')&&!$('mailAgree')?.checked)return toast('领取全部邮件附件需要本轮单独确认');
    if(JSON.stringify(plan)!==V.preview)return review();
    D.consume(S,plan);save();close();request('run',{plan,confirmed:true});log();
  });

  action('disclaimer',()=>{
    modal('个人使用与免责声明',`<p><b>太太助手由个人开发，仅供个人学习、测试和个人使用。</b> 本项目为非官方工具，与游戏开发商和运营方无关。</p>
      <p>请遵守游戏及平台规则。模拟用户操作可能违反游戏协议，即使免 Root 或只在本机运行，也可能造成账号限制或封号。</p>
      <p>使用者自行决定是否使用并承担风险。本工具按现状提供，不保证识别准确、运行稳定或账号安全。在适用法律允许的范围内，开发者对因使用或无法使用本工具造成的封号、误操作、资源损耗、数据丢失等后果不承担责任。法律规定不得免除的责任除外。</p>
      <p>不接受风险时，可仅使用离线资料和手动记录，不启用执行功能。请勿公开个人账号、登录凭证和未脱敏的截图。</p>${link('用户协议','游戏用户协议')}`,act('close','关闭','','btn secondary'));
  });
  action('settings',()=>{
    modal('设置与资料',`<div class="callout"><img class="appmark" src="assets/emblem.svg" alt=""><div><b>太太助手 · 战舰少女R</b><small>1.3.1　${win?'Windows':android?'Android':'离线版'} · 本地数据 ${C.updated}</small></div></div>
      <p>个人开发，仅供个人使用。使用前请阅读风险说明。</p>
      <div class="stack">${act('disclaimer','个人使用与免责声明','ShieldAlert','btn secondary')}${act('device','设备与游戏',win?'Monitor':'Smartphone','btn secondary')}${act('log','执行记录','History','btn secondary')}</div>
      <h3>显示大小</h3><div class="density-options">${segment('density',UI.densities,document.documentElement.dataset.density)}</div>
      <small>选择后立即生效，保存在这台设备上。拖动窗口会自动调整分栏。</small>
      <div class="stack">${act('drawBook','每日补图鉴','Ship','btn secondary')}${act('forgetFaces','清理本机头像','Trash2','btn secondary')}</div>
      <h3>我的数据</h3><p>保存在当前设备。电脑与手机可通过备份文字迁移，不需要账号。导入不会触发执行。</p>
      <div class="row gap wraprow">${act('export','复制备份','ClipboardCopy','btn secondary')}${act('import','恢复备份','Upload','btn secondary')}</div>
      ${UI.protectedCopy?'<p>已在本机保留首次升级到统一版之前的档案。后续保存不会覆盖它。卸载或清除应用数据会一并删除。</p>'+act('exportBefore','复制升级前备份','ClipboardCopy','btn secondary'):UI.copyFailed?note('本机空间不足或无法保存升级前副本。请先复制当前备份。','TriangleAlert','warm'):''}
      <h3>导出安卓执行方案</h3>
      <p>基于当前勾选项生成 MXU 分享码，仅传递任务和选项。请在 MRA 里手动粘贴并核对导入预览，确认没有选项丢失。请勿向他人发送个人数据。</p>
      ${act('copyCode','复制 MXU 分享码','ClipboardCopy','btn secondary')}
      <h3>遇到问题或有新想法？</h3>
      <p>请写明助手版本、设备、卡在哪一步和预期结果。反馈会公开，请遮住账号、昵称和个人信息，不要上传港区备份。</p>
      <div class="row gap wraprow">${link('https://github.com/hanchanqaq-source/LadyLexAssistant/issues','查看已知问题')}${link('https://github.com/hanchanqaq-source/LadyLexAssistant/issues/new/choose','去 GitHub 反馈')}</div>
      <h3>资料与授权</h3>
      <p>非官方个人工具。列克星敦 CV-2 为二创插画。公告按北京时间判断，数据可能滞后，请以游戏为准。</p>
      <div class="refs">${['官网','任务','海域','新手','推荐','装备','商店','决战','远征','用户协议','执行组件','安卓框架'].map(k=>link(k)).join('')}</div>
      <p>${esc(C.credit)} · ${link(C.license,'许可协议')}。桌面端使用 MRA v3.2.7 和 MaaFramework。</p>
      ${act('licenses','第三方许可','FileText','link')}${win?act('quit','退出太太助手','Power','btn secondary full'):''}`);
  });
  action('licenses',()=>modal('第三方许可',`<pre>${esc(window.LICENSES||'项目目录 docs 中附有许可说明。')}</pre>`));
  action('export',()=>copy(L.backup(S)));
  action('exportBefore',()=>{
    try{
      const raw=UI.beforeUpdate();
      if(raw)copy(raw);
    }catch{toast('升级前备份暂时无法读取，当前记录不受影响')}
  });
  action('import',()=>modal('恢复备份',note('将用备份替换本机清单、配队和记录，建议先复制现有备份。','TriangleAlert','warm')+
    '<textarea id="backup-input" aria-label="备份数据" placeholder="粘贴太太导出的备份文字" rows="7" maxlength="1500000"></textarea>',
    act('close','取消','','btn secondary')+act('restore','确认替换','Upload','btn primary')));
  action('restore',()=>{
    try{
      const updated=L.restore(val('backup-input'));
      if(V.busy)return toast('请先停止执行');
      localStorage.setItem('lady.lex.v1',L.backup(updated));
      if(linked)window.Sortie.clearHolds(S,localStorage);
      Object.assign(S,updated);V.readonly=false;V.code=S.config.map.code;go('home','today');toast('已恢复进度');
    }catch{toast('无法读取备份，请检查格式、版本和本机存储')}
  });
  window.ladyBack=()=>{
    if($('sheet').open)UI.backSheet();
    else if(V.tab!=='today')go('home','today');
    else return false;
    return true;
  };
  listen();draw();
  if(win)request('status');

})();
