'use strict';
// Public MXU tab-sharing v1 wire format supported by the bundled MaaFwApp.
// No controller actions, account fields, schedules, script paths or global settings.
window.LadyShare=(function(L,O){
  function payload(state) {
    const {items}=L.plan(state);
    const finish=items.some(x=>x.kind==='claim')&&items.some(x=>x.kind==='repair');
    const tasks=[];
    for(const {kind,...cfg} of items){
      if(finish&&kind==='repair')continue;
      const rule=O[finish&&kind==='claim'?'finish':kind];
      const values={...rule.base};
      for(const [field,choices] of Object.entries(rule.options)){
        const value=String(cfg[field]);
        if(!L.own(choices,value))throw Error('此选项无法导出，请重新检查任务设置');
        Object.assign(values,choices[value]);
      }
      tasks.push({tn:rule.task,e:true,ov:values});
    }
    return {cn:'安卓端',rn:'国服',t:tasks};
  }
  async function pack(bytes){
    if(typeof CompressionStream==='function'){
      try{
        const pipe=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(pipe).arrayBuffer());
      }catch{/* Older Android WebViews support gzip but not raw DEFLATE. */}
    }
    // Single final stored block (RFC 1951 §3.2.4). Plans are a few KiB.
    if(bytes.length>65535)throw Error('配置太大，请减少任务');
    const block=new Uint8Array(bytes.length+5);
    block[0]=1;
    const header=new DataView(block.buffer);
    header.setUint16(1,bytes.length,true);
    header.setUint16(3,65535-bytes.length,true);
    block.set(bytes,5);
    return block;
  }
  async function make(state){
    const profile=payload(state);
    const bytes=await pack(new TextEncoder().encode(JSON.stringify(profile)));
    let binary='';
    for(const b of bytes)binary+=String.fromCharCode(b);
    const name='太太 · '+profile.t.map(t=>t.tn.replace('自动','').replace('Lite','')).join('、');
    return 'MRA://tab-sharing/v1/'+encodeURIComponent(name)+'/'+btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  return {payload,make};
})(window.Lex,window.MOBILE_OPTIONS);
