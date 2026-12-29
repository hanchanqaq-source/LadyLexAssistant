'use strict';
(function(P){
  const {android,win,L,V,S,act,modal,note,esc,toast,action,on,go}=UI;
  const key='lady.lex.v1',undo='lady.lex.undo-port';
  let file='',prior='',shownWarnings='';
  UI.onRelease('核对本机盘点',()=>{file='';prior='';shownWarnings=''});
  const confirmWarnings=warnings=>!warnings.length?'':note(warnings.join('。'),'TriangleAlert','warm')+
    UI.check('id="replacePort"',false,'我已核对这些变化，按本机手动记录保留原装','consent');
  on('change','select[data-port-hull]',()=>{if(UI.$('replacePort'))UI.$('replacePort').checked=false});
  function canUndo(){try{return !!localStorage.getItem(undo)}catch{return false}}
  UI.portFileButtons=()=>{
    if(android&&!android.portFile)return '';
    const input=android?'':'<input id="port-file-source" type="file" accept="application/json,.json" hidden>';
    return `<div class="row gap wraprow">${input}${act('pickPort','导入本机盘点','Upload','link')}${canUndo()?act('undoPort','撤回上次盘点','','link'):''}</div>`;
  };
  function available(){
    if(V.readonly||V.busy){toast('请先检查本机存储并停止执行');return false}
    return true;
  }
  action('pickPort',()=>{
    if(!available())return;
    if(android){if(!android.portFile?.())toast('请先等待读取结束');return}
    UI.$('port-file-source').click();
  });
  on('change','#port-file-source',async target=>{
    const f=target.files?.[0];target.value='';
    if(!f)return;
    if(f.size>4500000)return toast('盘点数据太大，请选择太太的 JSON 盘点');
    try{window.onPortFile(await f.text())}catch{toast('无法读取本机盘点')}
  });
  window.onPortFile=raw=>{
    if(!available())return;
    file='';prior='';
    try{
      const {ships,gear,at,changes,tasks,data,warnings,delta,unresolved}=P.preview(S,raw);
      const stamp=new Date(L.clock(at).t).toISOString().slice(0,16).replace('T',' ');
      file=raw;prior=L.backup(S);shownWarnings=JSON.stringify(warnings);
      const shop=L.money.map(coin=>{
        const recent=Object.keys(data.port.quotes).filter(id=>id.startsWith(coin+'|')&&L.quote(data,id)).length;
        if(!recent)return '';
        const amount=data.port.observed['bank|'+coin]?' '+data.bank[coin]:'';
        return esc(coin+amount+' · '+recent+' 项实测标价');
      }).filter(Boolean);
      const main=data.port.ships.filter(x=>x.lock==='main').length;
      const copies=data.port.ships.filter(x=>x.lock==='copy').length;
      const shared=data.port.sharedMounts.reduce((n,r)=>n+r.qty,0);
      const mounted=Object.values(data.port.mounted).reduce((n,q)=>n+q,0);
      const describe=(v,i)=>esc('第 '+(i+1)+' 条 · '+v.name+' · Lv.'+v.level+' · '+
        (v.lock==='main'?'金锁':v.lock==='copy'?'灰锁':'锁标不清')+(v.equipped?.length?' · '+v.equipped.filter(Boolean).join('、'):''));
      const missing=unresolved.some(r=>!r.candidates.length);
      const review=unresolved.length?'<h3>手动记录待核对 · '+unresolved.length+' 艘</h3>'+
        note('原装和临时培养标记会随你选中的那一艘保留。同名、同级仍看不清时请取消，原档案不变。','TriangleAlert','warm')+
        unresolved.map(({i,candidates})=>'<label class="stack">'+describe(S.port.ships[i],i)+
          (candidates.length?'<select style="min-width:0;width:100%" data-port-hull="'+i+'"><option value="">选择新盘点中的对应舰船</option>'+
          candidates.map(k=>'<option value="'+k+'">'+describe(data.port.ships[k],k)+'</option>').join('')+'</select>':
          '<small>没有可核对的同名、同舰种、同锁标记录，请检查等级与改造状态后重新盘点。</small>')+'</label>').join(''):'';
      modal('核对本机盘点',`<p>北京时间 ${esc(stamp)}</p><div class="statgrid">${UI.tile('舰船',ships+' 艘')}${UI.tile('已锁',main+' 艘')}${UI.tile('未锁',copies+' 艘')}${UI.tile('闲置装备',gear+' 件')}</div>
        ${S.port.ships.length?'<p>较本机新增 '+delta.added+' 条，未匹配 '+delta.missing+' 条，等级提升 '+delta.levels+' 艘，闲置数量变化 '+delta.gear+' 种。已保留 '+delta.kits+' 艘手配原装。</p>':''}
        ${review}
        ${mounted?'<p>已识别上舰装备 '+mounted+' 件。'+(shared?'其中 '+shared+' 件只核对到同名舰，暂不分配到具体舰船。':'')+'</p>':''}
        ${shop.length?'<p>'+shop.join('<br>')+'<br>保留原有兑换计划，按剩余次数计算。</p>':''}
        <p>替换当前舰船和装备档案，更新有时间记录的新资源和核心。${tasks?'同步本期 '+tasks+' 项任务进度。':''}${changes.length?'补入空白的第 '+changes.join('、')+' 队。':'保留已有编队。'}</p>
        <div id="port-review-warnings">${confirmWarnings(warnings)}</div>
        ${note('只保存本机资料，不启动任务。勾选、消耗上限与手配队伍保留。导入前自动存一份可撤回的备份。') }`,
        act('close','取消','','btn secondary')+(missing?'':act('applyPort','保存盘点','Check','btn primary')));
    }catch(e){file='';prior='';toast('未能核对盘点，请检查格式、总数和时间')}
  };
  action('applyPort',()=>{
    if(!available()||!file)return;
    if(prior!==L.backup(S))return window.onPortFile(file);
    const matches={};
    for(const el of document.querySelectorAll('select[data-port-hull]')){
      if(!el.value)return toast('请为每条手动记录选择相应舰船');
      matches[el.dataset.portHull]=Number(el.value);
    }
    let result;
    try{result=P.preview(S,file,Date.now(),matches)}catch(error){return toast(error.message)}
    const {data,warnings,unresolved}=result;
    if(unresolved.length)return toast('还有未核对的手动记录，原档案未改动');
    if(shownWarnings!==JSON.stringify(warnings)){
      shownWarnings=JSON.stringify(warnings);
      UI.$('port-review-warnings').innerHTML=confirmWarnings(warnings);
      if(warnings.length)return toast('发现配装差异，请先核对提示');
    }
    if(warnings.length&&!UI.$('replacePort')?.checked)return toast('有较旧的读数或保护记录发生变化，请先核对');
    const raw=L.backup(data);
    try{localStorage.setItem(undo,prior);localStorage.setItem(key,raw)}
    catch{toast('本机空间不足，未写入新盘点');return}
    if(UI.linked)window.Sortie.clearHolds(S);
    Object.assign(S,data);file='';prior='';
    go('fleet','yard');toast('已保存本机盘点，可在识别港区撤回');
  });
  action('undoPort',()=>modal('撤回上次盘点',note('恢复到导入前的本机备份。此后做的本机编辑也会撤回，游戏内状态保持不变。','TriangleAlert','warm'),
    act('close','保留','','btn secondary')+act('confirmUndoPort','确认撤回','Check','btn primary')));
  action('confirmUndoPort',()=>{
    if(!available())return;
    try{
      const data=L.restore(localStorage.getItem(undo));
      localStorage.setItem(key,L.backup(data));
      if(UI.linked)window.Sortie.clearHolds(S);
      Object.assign(S,data);
      localStorage.removeItem(undo);file='';prior='';
      go('home','today');toast('已撤回上次导入');
    }catch{toast('恢复失败，请核对本机存储')}
  });
})(window.PortFile);
