'use strict';
(function(H,D,R){
  const {L,G,C,S,V,$,esc,ic,btn,act,tag,badge,note,empty,title,panel,duration,bar,link,select,field,num,val,fromNum,nullNum,check,renderers,on,action,toast,save,toggle,close,modal,go,navButton,draw,refresh}=UI;
  const mark=(k)=>{if(!S.selected.includes(k))S.selected.push(k)};
  const plain=(id,value,placeholder='',max=50)=>`<input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="${max}">`;
  const n=(id,v,label,max=9999999,min=0)=>num(id,v??'',max,min,label);
  const opts={sign:'可在签到页核对领取状态',mail:'默认保留邮件，快满时再查看',friend:'与常规演习分开计数，每天最多记录 3 次经验',develop:'与建造一起核对，配方和消耗请在游戏中确认',enhance:'只考虑你指定的主力，禁止自动消耗副本',cook:'检查食堂，当前菜单和食材以游戏为准',shop:'只读价格和余额，不购买'};
  const groups=[['收取与仓库',['sign','mail','shop']],['演习与后勤',['friend','cook']],['建造与培养',['develop','enhance']]];
  const stateNames={done:'已完成',pending:'待处理',unknown:'未识别'};
  const extras=()=>D.specials(S).filter(x=>x.active);
  UI.dailyChecks=()=>{
    const p=S.port;
    const row=k=>{
      const status=H.stateOf(S,k);
      return `<div class="optional-row">${check('data-optional="'+k+'"',p.daily[k],H.dailyNames[k])}${btn('data-mark="'+k+'"',stateNames[status],'ChevronRight','link '+(status==='done'?'ok':'subdued'))}</div>`;
    };
    let tasks=extras();
    const external=tasks.map(q=>`<div class="optional-row">${check('data-special="'+esc(q.key)+'"',q.selected,q.title)}${tag(q.done?'已完成':q.progress+' / '+q.max,q.done?'green':'')}</div>`).join('');
    return panel(title('日常与限时任务',navButton('home','quests','全部任务'),'勾选后加入核对清单。已完成的自动跳过，未识别的保留待查。'),
      groups.map(([name,ls])=>`<h3 class="small-title">${name}</h3><div class="check-grid">${ls.map(row).join('')}</div>`).join('')+
      `<div class="row spread"><h3 class="small-title">活动任务</h3>${navButton('ops','events','管理')}</div>
      <div class="check-grid">${external||'<small>暂无进行中的限时任务。</small>'}</div>${note(UI.win||UI.linked?'签到和邮件可在本轮确认后尝试领取。领邮件需额外确认。其他勾选仅用于跟踪，领取任务奖励不包括邮件。':'这里的勾选只用于跟踪。领取任务奖励不包括邮件。')}`);
  };
  on('change','[data-optional]',el=>{
    const key=el.dataset.optional;
    S.port.daily[key]=el.checked;
    if(el.checked&&['sign','mail'].includes(key))S.exitGame=false;
    refresh();
  });
  on('change','[data-special]',el=>{toggle(S.port.special,el.dataset.special);refresh()});
  on('click','[data-mark]',b=>{
    const k=V.dailyEdit=b.dataset.mark;
    modal(H.dailyNames[k],note(opts[k])+field('本日状态',select('opt-state',Object.entries(stateNames),H.stateOf(S,k),'任务完成状态'))+
      (k==='enhance'?field('强化对象',select('train-main',[['','尚未指定'],...S.port.ships.filter(v=>v.lock==='main').map(v=>v.name)],S.port.train,'指定主力'))+btn('data-manage="ships"','查看舰船档案','Ship','link'):'')+
      (k==='shop'?navButton('ops','shop','查看兑换建议'):'')+(k==='friend'?btn('data-counter="friend"','好友经验 '+L.get(S,'friend')+' / 3','Pencil','link'):''),
      act('profile','识别港区','ScanLine','btn secondary')+act('markDaily','保存','Check','btn primary'));
  });
  action('markDaily',()=>{
    if($('train-main'))S.port.train=val('train-main');
    H.mark(S,V.dailyEdit,val('opt-state'));R.touch(S.port,'daily');close();refresh();
  });
  action('smartDay',()=>{
    if(V.busy)return toast('请先等当前任务结束');
    const plan=D.suggest(S);
    const rows=R.summary(S),p=S.port;
    const list=plan.selected.map(k=>`<div class="menurow">${badge(G.operations[k][1])}<span class="fill"><b>${G.operations[k][0]}</b><small>${esc(k==='battle'?plan.core+'核心 · '+(p.mode==='manual'?'手选':'已核对库存 '+p.cores[H.cores.indexOf(plan.core)])+' · 最多 '+Math.min(D.remaining(S,'battle',Date.now()),S.config.battle.count)+' 次':UI.describe(k))}</small></span></div>`).join('');
    const missing=rows.filter(x=>['stocks','cores','ships','gear'].includes(x.id)&&x.state!=='ready');
    modal('按进度安排',list+(plan.reasons.length?note(plan.reasons.join('、')):'')+
      (missing.length?note('尚未核对齐 · '+missing.map(x=>x.name).join('、')+'。不会根据缺失资料换队、换装或追加建造。','Info','warm'):'')+
      '<p>应用后替换本轮勾选，保留日常跟踪开关。先核对编队和资源，再从底部开始任务。</p>',
      act('profile','更新资料','ScanLine','btn secondary')+act('adoptDay','采用安排','Check','btn primary'));
  });
  action('adoptDay',()=>{
    const plan=D.suggest(S);S.selected=plan.selected;
    if(plan.core)S.config.battle.core=plan.core;
    S.exitGame=false;close();refresh();toast('已安排 '+plan.selected.length+' 项，尚未启动');
  });

  function coreSettings(){
    const p=S.port;
    const count=$('op-count')&&$('op-core')?$('op-count').value:S.config.battle.count;
    const manual=$('op-core')?.value||S.config.battle.core;
    modal('按库存选核心',field('选择规则',select('core-mode',[['lowest','从库存最少的开始'],['target','优先补最大缺口'],['manual','指定一种核心']],p.mode,'选择规则'))+
      `<div class="core-grid core-head"><span>参与排序</span><span>现有</span><span>目标</span></div>
       ${H.cores.map((k,i)=>`<div class="core-grid">${check('id="core-on-'+i+'"',p.enabled[i],k)}${n('core-'+i,p.cores[i],k+'现有')}${n('goal-'+i,p.targets[i],k+'目标')}</div>`).join('')}
       <div class="formgrid">${field('手动指定',select('manual-core',H.cores,manual,'指定核心'))}${field('战役次数',num('core-count',count,8,1,'战役次数'))}</div>
       <div id="core-rank"></div>${note('空白代表未知，不参与排序。缺口为目标减库存。只影响本轮优先选择，不会连打五类。')}`,
       act('profile','识别港区','ScanLine','btn secondary')+act('useCore','保存并选择','Check','btn primary'));
    rankPreview();
  }
  function coreValues(){
    return {...S.port,mode:val('core-mode'),cores:H.cores.map((k,i)=>nullNum('core-'+i)),targets:H.cores.map((k,i)=>fromNum('goal-'+i)),enabled:H.cores.map((k,i)=>$('core-on-'+i).checked)};
  }
  function rankPreview(){
    try{
      const p=coreValues(),rows=H.coreRank(p);
      $('core-rank').innerHTML=p.mode==='manual'?tag('已指定 '+val('manual-core'),'blue'):rows.length?`<div class="row wraprow gap">${rows.map((r,i)=>tag((i+1)+'. '+r.core+(p.mode==='target'?' 缺 '+r.gap:' '+r.n),i===0?'green':'')).join('')}</div>`:note('暂无可推荐的核心，请补录库存或调整目标');
      $('manual-core').disabled=p.mode!=='manual';
    }catch{$('core-rank').textContent='请检查数量'}
  }
  on('change','[id^="core-"],[id^="goal-"],#manual-core',rankPreview);
  on('input','input[id^="core-"],[id^="goal-"]',rankPreview);
  UI.sections.cores=coreSettings;
  UI.returnFromScan=rows=>{
    if(UI.backTo('入浴和快修')){
      const draft={name:val('bath-name'),mins:val('bath-minutes'),needed:$('bath-needed').checked};
      const recorded=rows.some(x=>x.kind==='item'&&x.key==='快修');
      if(recorded)$('bath-fast').value=S.port.fast;
      bathUpdate();
      const p=V.bath;
      for(const row of rows.filter(x=>x.kind==='repair')){
        const scan=S.port.repairs.find(x=>x.name===row.key),old=p.repairs.find(x=>x.name===row.key);
        if(old)Object.assign(old,{minutes:scan.minutes,at:scan.at,scrub:scan.scrub});
        else if(p.repairs.length<12)p.repairs.push({...scan});
      }
      bathEditor();
      $('bath-name').value=draft.name;$('bath-minutes').value=draft.mins;$('bath-needed').checked=draft.needed;
      return true;
    }
    if(!UI.backTo('按库存选核心'))return false;
    for(const row of rows)if(row.kind==='core')$('core-'+row.key).value=row.data;
    rankPreview();return true;
  };
  action('coreSettings',coreSettings);
  action('useCore',()=>{
    const p=coreValues(),count=fromNum('core-count');
    const core=p.mode==='manual'?val('manual-core'):H.coreRank(p)[0]?.core;
    for(let i=0;i<5;i++)R.touch(p,'cores',Date.now(),'core|'+i);
    p.coreDate=L.clock().day;S.port=H.read(p);
    if(core){
      S.config.battle={...S.config.battle,core,count};mark('battle');
    }else S.selected=S.selected.filter(k=>k!=='battle');
    if(UI.backTo(G.operations.battle[0]+'设置')){
      if(core)$('op-core').value=core;
      $('op-count').value=String(count);
    }else UI.backSheet();
    refresh();toast(core?'已选 '+core+' · '+G.cores[core]:'无符合条件的核心，本轮不排战役');
  });

  const scrubModes=[['todo','待搓澡'],['done','已成功减时'],['skip','未成功或跳过'],['actual','已是实际剩余时间']];
  function bathEditor(){
    const p=V.bath,rows=H.baths(p);
    const input=(id,v,m,max=9999999)=>field(m,n(id,v,m,max));
    const due=p.depart?Math.max(0,Math.ceil((p.depart-Date.now())/60000)):null;
    const list=rows.map(r=>`<article class="card"><div class="row spread"><b>${esc(r.name)}</b><span id="advice-${r.i}">${tag(!r.remaining?'核对舰况':r.recommend?'建议快修':r.scrub==='todo'?'先搓澡':r.substitute?'先轮换':'等候',r.recommend?'gold':'green')}</span>
        ${btn('data-delbath="'+r.i+'"','','X','iconbtn','移除此条记录')}</div>
        <p id="bath-info-${r.i}">${esc(bathReason(r))}</p>
        <div class="row wraprow gap">${select('scrub-'+r.i,scrubModes,r.scrub,'搓澡状态')}${check('id="need-'+r.i+'"',r.needed,'下次出击需要')}${check('id="substitute-'+r.i+'"',!!r.substitute,'有可用替补')}</div></article>`).join('');
    modal('入浴和快修',`<div class="formgrid">${input('bath-fast',p.fast,'快修库存')+input('bath-reserve',p.reserve,'最低保留')+input('bath-cap',p.cap,'每轮最多用几次',12)+input('bath-due',due,'几分钟后要出击',2880)+input('bath-natural',p.natural,'自然修理上限（分钟）',2880)}</div>
      <div class="row wraprow gap">${[15,30,60,120].map(m=>btn('data-natural="'+m+'"',duration(m),'','btn secondary')).join('')}</div>
      <div class="row spread">${check('id="bath-pick"',V.bathPick,'本轮全部入浴')}${link('浴室','搓澡规则')}</div>
      ${note('成功搓澡后按剩余时间判断。上限以内自然修理，有替补先换人。超时、急用且赶不上出发时，才按剩余时间从长到短安排快修。')}
      <div class="stack">${list}</div>
      <h3>登记待修舰船</h3><div class="formgrid">${field('舰名',plain('bath-name','','如 胡德',40))}${field('修理分钟数',n('bath-minutes',null,'修理时长',43200,1))}</div>
      <div class="row wraprow spread">${check('id="bath-needed"',false,'下次出击需要')}${act('addBath','添加记录','Plus','btn secondary')}</div>
      ${note('电脑端和安卓端会先核对快修已关，再安排自然入浴。只对本轮新入浴、计时清晰的舰船尝试免费搓澡。仅舰队决战可使用快修预算，库存需在半小时内核对，扣除保留量后默认仍为 0 次。','ShieldAlert','warm')}`,
      act('profile','识别快修库存','ScanLine','btn secondary')+act('bathApply','保存安排','Check','btn primary'),true);
  }
  function bathReason(r){
    return '剩余约 '+duration(r.remaining)+(r.scrub==='todo'?' · 搓澡成功后约 '+r.estimate+' 分钟':'')+' · '+r.reason;
  }
  function bathUpdate(){
    const p=V.bath,fast=nullNum('bath-fast'),due=nullNum('bath-due');
    if(fast!==p.fast)R.touch(p,'stocks',Date.now(),'item|快修');
    p.fast=fast;p.reserve=fromNum('bath-reserve');p.cap=fromNum('bath-cap');
    p.natural=fromNum('bath-natural');
    if(due===null)p.depart=0;
    else if(Math.ceil((p.depart-Date.now())/60000)!==due)p.depart=Date.now()+due*60000;
    p.repairs.forEach((r,i)=>{r.scrub=val('scrub-'+i);r.needed=$('need-'+i).checked;r.substitute=$('substitute-'+i).checked});
    V.bathPick=$('bath-pick').checked;
  }
  function updateAdvice(){
    bathUpdate();
    for(const r of H.baths(V.bath)){
      $('advice-'+r.i).innerHTML=tag(!r.remaining?'核对舰况':r.recommend?'建议快修':r.scrub==='todo'?'先搓澡':r.substitute?'先轮换':'等候',r.recommend?'gold':'green');
      $('bath-info-'+r.i).textContent=bathReason(r);
    }
  }
  on('change','#bath-fast,#bath-reserve,#bath-cap,#bath-due,#bath-natural,[id^="scrub-"],[id^="need-"],[id^="substitute-"]',updateAdvice);
  on('click','[data-natural]',b=>{$('bath-natural').value=b.dataset.natural;updateAdvice()});
  UI.sections.repair=()=>{
    V.bath=JSON.parse(JSON.stringify(S.port));V.bathPick=S.selected.includes('repair');bathEditor();
  };
  action('addBath',()=>{
    bathUpdate();
    if(!val('bath-name')||V.bath.repairs.length>=12)throw Error('请填写舰名，最多记录 12 艘');
    V.bath.repairs.push({name:val('bath-name'),at:Date.now(),minutes:fromNum('bath-minutes'),needed:$('bath-needed').checked,scrub:'todo'});
    bathEditor();
  });
  on('click','[data-delbath]',b=>{bathUpdate();V.bath.repairs.splice(+b.dataset.delbath,1);bathEditor()});
  action('bathApply',()=>{
    bathUpdate();const draft=V.bath;
    const p=H.read({...S.port,repairs:draft.repairs,fast:draft.fast,reserve:draft.reserve,cap:draft.cap,natural:draft.natural,depart:draft.depart});
    if(p.fast!==S.port.fast)R.touch(p,'stocks',Date.now(),'item|快修');
    R.touch(p,'repair');S.port=p;V.bath=null;
    if(V.bathPick)mark('repair');else S.selected=S.selected.filter(k=>k!=='repair');
    const number=H.baths(p).filter(x=>x.recommend).length;
    UI.backSheet();refresh();toast(number?'建议快修 '+number+' 艘，未消耗道具':'已保存，自然修理优先');
  });
})(window.Harbor,window.DayPlan,window.PortReader);
