'use strict';
(function(H,R){
  const {L,G,C,S,V,$,esc,ic,btn,act,tag,badge,note,empty,title,panel,duration,link,select,field,num,val,fromNum,nullNum,renderers,on,action,toast,close,modal,draw,refresh}=UI;
  const listTeams=[5,6,7,8],times=[15,30,45,60,90,120,180,240,360,480,720,1440,2880].map(n=>[n,duration(n)]);
  const fieldset=(k,v,items,name)=>field(name,select(k,items,v,name));
  const targets=p=>H.resources.indexOf(p.resource)>=6;
  function setup(){
    const p=S.port;
    modal('远征条件',`<div class="formgrid">${fieldset('ex-chapter',p.chapter,C.chapters.map((n,i)=>[i+1,'第 '+(i+1)+' 章']),'开放至')}
      ${fieldset('ex-teams',p.teams,[1,2,3,4].map(n=>[n,n+' 队']),'可用远征队')}
      ${fieldset('ex-interval',p.interval,[[0,'到点就收'],...times],'大约多久收一次')}
      ${fieldset('ex-horizon',p.horizon,times,'单趟最长')}</div>
      ${note('旗舰等级、舰种留空时只给出待核对的方案。请确认每队补给已满。')}
      ${listTeams.map((id,i)=>`<div id="ex-group-${i}" class="formgrid" ${i>=p.teams?'hidden':''}>${field('第 '+id+' 队旗舰等级',num('ex-lv'+i,p.leaders[i]??'',130,1,'第 '+id+' 队等级'))}
      ${field('舰种与数量','<input id="ex-comp'+i+'" maxlength="55" placeholder="如 1轻巡2驱逐" value="'+esc(p.comps[i])+'">')}</div>`).join('')}`,
      act('profile','识别港区','ScanLine','btn secondary')+act('routeApply','重新推荐','Check','btn primary'));
  }
  on('change','#ex-teams',el=>listTeams.forEach((t,i)=>{$('ex-group-'+i).hidden=i>=+el.value}));
  action('routeSetup',setup);
  action('routeApply',()=>{
    const p={...S.port,chapter:+val('ex-chapter'),teams:+val('ex-teams'),horizon:+val('ex-horizon'),interval:+val('ex-interval'),
      leaders:listTeams.map((_,i)=>nullNum('ex-lv'+i)),comps:listTeams.map((_,i)=>val('ex-comp'+i))};
    p.comps.forEach(H.parseComp);p.assigned=[];
    R.touch(p,'expedition');S.port=H.read(p);close();refresh();
  });
  const teamList=(p,r)=>listTeams.filter(id=>H.canRun(p,r,id-5));
  function rate(p,r){
    const w=H.weights(p);
    if(targets(p))return '最多 '+r.rate+' 件/时';
    return (p.resource==='自动'&&w.some(n=>n!==1)?'补缺评分 ':'每小时 ')+r.rate;
  }
  function bonuses(r){
    return tag('每艘经验 '+r.xp,'green')+r.values.map((v,i)=>v?tag(H.materials[i]+' '+v,'blue'):'').join('')+(r.bonus?tag(r.item+' 0～'+r.bonus,'gold'):'');
  }
  function experience(){
    const rows=H.recentExperience(S.runs);
    if(!rows.length)return '';
    return panel(title('最近带练经验',tag('近 7 天','green')),rows.map(r=>{
      const at=new Date(L.clock(r.at).t).toISOString().slice(5,16).replace('T',' ');
      return '<article class="assignment"><b>'+esc(r.id)+' · 每艘 +'+r.xp+'</b><p class="muted">普通成功 '+r.base+' · '+at+'</p></article>';
    }).join('')+'<small>取每条路线最近一次已核实的续派记录。大成功可能额外加成，推荐仍按普通成功计算。</small>');
  }
  function received(p){
    const total=H.returnStats(p);
    if(!total.count)return '';
    const materials=total.stocks.map((n,i)=>H.materials[i]+' '+n).join(' · ');
    const itemLine=Object.entries(total.items).map(([k,n])=>k+' × '+n).join(' · ');
    return panel(title('实收记录',tag(total.count+' 趟 · 大成功 '+total.great+' 趟','green')),
      '<p>'+esc(materials)+'</p><p>'+esc(itemLine||'未记录道具掉落')+'</p>'+
      [...p.returns].sort((a,b)=>b.at-a.at).slice(0,8).map(r=>{
        const at=new Date(L.clock(r.at).t).toISOString().slice(5,16).replace('T',' ');
        return '<p class="muted">'+at+' · '+r.team+' 队 '+r.id+' · '+(r.great?'大成功':'成功')+' · '+esc(r.item?r.item+' × '+r.qty:'无道具')+'</p>';
      }).join('')+'<small>仅统计已登记回报。少量样本无法推算稳定掉率。</small>');
  }
  function evidence(p,id){
    const a=H.returnStats(p,id);
    if(!a.count)return '';
    return '<p>实收 '+a.count+' 趟 · '+esc(Object.entries(a.items).map(([k,n])=>k+' × '+n).join('、')||'未掉道具')+'</p>';
  }
  on('click','[data-route-focus]',el=>{
    const fast=el.dataset.routeFocus==='快修',p=S.port;
    p.resource=fast?'快修':'快建';p.interval=fast?30:60;
    p.horizon=Math.max(p.interval,p.horizon);refresh();
  });
  function supportTeams(){
    const p=S.port;
    const rows=H.support(S,H.assign(p));
    const intro=UI.check('id="expTrain"',p.expTrain,'空位带练未满 120 级的上锁主力','consent')+
      (p.expTrain?act('nextSupport','换一批','RefreshCw','link'):'')+note('按当前推荐路线拟队。只用已登记的唯一上锁舰，避开已编入前四队、养成清单、占用和入浴中的舰船。请核对同名舰、在途远征和补给。');
    const body=rows.map(r=>'<article class="assignment"><b>第 '+r.teamNumber+' 队 · '+esc(r.id+' '+r.name)+'</b><p>'+
      esc(r.team||'不限舰种')+' · 旗舰 ≥ '+r.level+' 级</p><p>'+esc(r.members.join('、'))+'</p>'+(r.ready?'<p>每艘 '+r.xp+' 经验 · 按收取间隔每小时约 '+r.rateXP+' · 全队每趟 '+r.crewXP+'</p>':'')+'<small>'+esc(r.why)+'</small></article>').join('');
    modal('远征配队建议',intro+body+note('首次派遣时按上面的顺序在游戏中选舰。本机保存的是路线，收发远征沿用游戏原队。'),
      act('close','返回远征','','btn secondary')+act('copySupport','复制名单','ClipboardCopy','btn primary'));
  }
  action('supportTeams',supportTeams);
  on('change','#expTrain',b=>{S.port.expTrain=b.checked;S.port.expTurn=0;UI.save();supportTeams()});
  action('nextSupport',()=>{S.port.expTurn=(S.port.expTurn+1)%100001;UI.save();supportTeams()});
  action('copySupport',()=>UI.copy(H.support(S,H.assign(S.port)).map(r=>'第 '+r.teamNumber+' 队 '+r.id+' '+(r.members.join('、')||r.why)).join('\n')));
  function chosen(p,r){
    const index=r.teamNumber-5,unsure=p.leaders[index]===null||r.team&&!p.comps[index];
    return `<div class="assignment"><div class="row spread"><b>第 ${r.teamNumber} 队 · ${r.id}</b>${tag(unsure?'待核对':'条件匹配',unsure?'gold':'green')}</div>
      <p>${esc(r.name)} · ${duration(r.minutes)}</p>
      <p>旗舰 ≥ ${r.level} 级 · ${esc(r.team||'不限舰种')}</p>
      <div class="row gap wraprow">${bonuses(r)}</div>${p.notes[r.id]?'<p>'+esc(p.notes[r.id])+'</p>':''}</div>`;
  }
  renderers.expeditions=()=>{
    const p=S.port,rows=H.routes(p).filter(r=>teamList(p,r).length),best=H.assign(p);
    const current=p.assigned.map(x=>({...rows.find(r=>r.id===x.id),teamNumber:x.team})).filter(r=>r.id&&H.canRun(p,r,r.teamNumber-5));
    const known=p.stocks.every(n=>n!==null),expected=p.resource==='自动'?(known?'按四项库存的相对缺口加权。':'资源未读全，先按四项基础资源合计。'):'';
    const hint=expected+(p.interval?'按每 '+duration(p.interval)+' 收一次计算空等。':'按准点收取计算。')+(targets(p)?'道具为概率掉落，按每小时上限排序。':'未计大成功及技能、装备加成。');
    const saved=current.map(r=>r.teamNumber+' 队 '+r.id).join('、');
    const cards=rows.map((r,i)=>{
      const active=p.assigned.some(v=>r.id===v.id);
      return `<article class="card ${active?'picked':''}"><div class="row spread"><b>${esc(r.id+' '+r.name)}</b>${tag(rate(p,r),'blue')}</div>
        <p>${duration(r.minutes)}${r.wait?' · 空等 '+duration(r.wait):''} · 旗舰 ≥ ${r.level} 级</p>
        <p>${esc(r.team||'不限舰种')} · 候选 ${teamList(p,r).join('、')} 队</p>
        <div class="row gap wraprow">${bonuses(r)}</div>${evidence(p,r.id)}
        ${p.notes[r.id]?'<p>'+esc(p.notes[r.id])+'</p>':''}
        <div class="row spread">${link('远征','百科条件')}${btn('data-route="'+r.id+'"',active?'调整安排':'选择与备注','Pencil','link')}</div></article>`;
    }).join('');
    return `<div class="split expedition-layout"><aside>${panel(title('我的远征',act('routeSetup','条件','SlidersHorizontal','link')),
      `<div class="row wraprow gap">${tag('至第 '+p.chapter+' 章','blue')+tag(p.teams+' 支队伍')+tag('最长 '+duration(p.horizon))}</div>
      ${!p.seen.expedition?note('尚未核对解锁进度，先只显示第一章。请在「条件」里确认或识别。'):''}
      ${fieldset('route-resource',p.resource,H.resources,'优先补什么')}
      <div class="row gap wraprow">${btn('data-route-focus="快修"','半小时收快修','Bath','btn secondary')}${btn('data-route-focus="快建"','每小时收快建','Hammer','btn secondary')}</div>
      <p class="muted">出发需要满补给。远征本身不扣油弹，经验按普通成功估算。</p>
      <div class="row gap wraprow">${act('waitVoyage','等待远征','Clock3','btn secondary')}${link('远征','远征规则')}</div>
      <p class="muted">1-2 作战演练有机会掉快修，1-4 反潜演练有机会掉快建。道具数量按资料上限估算。</p>
      <div class="row gap wraprow">${btn('data-manage="stocks"','核对资源','Layers','link')}${act('profile','识别港区','ScanLine','link')}</div>
      <p class="muted">${H.materials.map((m,i)=>m.slice(0,1)+' '+(p.stocks[i]??'—')).join(' · ')}</p>`)}
      ${panel(title('推荐组合',tag(best.length+' / '+p.teams+' 队')),best.map(r=>chosen(p,r)).join('')+(best.length?act('adoptRoutes','保存推荐组合','Check','btn primary full'):empty('放宽条件后再试'))+
        (best.length?act('supportTeams','一键推荐舰船','Ship','btn secondary full'):'')+
        (saved?'<p class="muted">已安排 '+esc(saved)+'</p>':'')+note('首次请在游戏里派出对应队伍。「收发远征」只按原路线续派，不会直接换线。'))}${experience()}${received(p)}</aside>
      <div>${panel(title('可选路线',tag(rows.length+' / '+C.expeditions.length),hint),`<div class="cardgrid routes">${cards||empty('暂无匹配的远征，请调整队伍、时长或目标。')}</div>`)}</div></div>`;
  };
  on('change','#route-resource',el=>{S.port.resource=el.value;S.port.assigned=[];refresh()});
  action('adoptRoutes',()=>{
    const p=S.port;
    p.assigned=H.assign(p).map(x=>({team:x.teamNumber,id:x.id}));
    if(!S.selected.includes('expedition'))S.selected.push('expedition');
    refresh();toast('已保存，请在游戏中首次派出。续派只沿用原路线');
  });
  on('click','[data-route]',b=>{
    const id=V.routeId=b.dataset.route,p=S.port,r=H.routes(p).find(v=>v.id===id);
    const team=teamList(p,r),chosen=p.assigned.find(x=>x.id===id)?.team||team.find(t=>!p.assigned.some(x=>x.team===t))||team[0];
    modal(r.id+' · '+r.name,`<div class="row gap wraprow">${bonuses(r)}</div><p>${duration(r.minutes)} · 旗舰 ≥ ${r.level} 级 · ${esc(r.team||'不限舰种')}</p>
      ${fieldset('route-team',chosen,team.map(t=>[t,'第 '+t+' 队']),'安排给')}
      ${field('攻略备注','<textarea id="route-note" rows="3" maxlength="250" placeholder="记下队伍、实际掉落或攻略要点">'+esc(p.notes[id]||'')+'</textarea>')}
      ${note('将更新所选队的本地记录。同一路线不会重复安排给两队。')}${link('远征','查看远征条件')}`,
      act('saveRouteNote','只存备注','','btn secondary')+act('pickRoute','保存安排','Check','btn primary'));
  });
  function saveRoute(pick){
    const p=S.port,id=V.routeId,team=+val('route-team');
    p.notes[id]=val('route-note');
    if(pick){
      p.assigned=p.assigned.filter(x=>x.team!==team&&x.id!==id).concat({team,id});
      if(!S.selected.includes('expedition'))S.selected.push('expedition');
    }
    close();refresh();toast('已保存到本机');
  }
  action('pickRoute',()=>saveRoute(true));action('saveRouteNote',()=>saveRoute(false));
})(window.Harbor,window.PortReader);
