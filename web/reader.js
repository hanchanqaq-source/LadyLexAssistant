'use strict';
// Convert one or more local frames to a review list. Only committed, typed fields go to storage.
window.PortReader=(function(C,G,L,H){
  const simple=s=>String(s??'').normalize('NFKC').replace(/[ \t\r\n　]/g,'').replace(/[—–−]/g,'-');
  const canon=s=>simple(s).toLowerCase().replace(/[-·“”"‘’.]/g,'');
  const privatePage=/登录|登入|验证码|账号|帐号|密码|隐私政策|用户协议|充值确认|实名认证|实名验证|实名认证|付款码/;
  const sensitive=/UID|用户ID|提督名|手机号|[0-9]{10,}|@|https?:|[<>]/i;
  const items={燃料:'燃料',燃油:'燃料',弹药:'弹药',钢材:'钢材',钢铁:'钢材',铝材:'铝材',铝土:'铝材',快速修理工具:'快修',快速修复工具:'快修',快速修理:'快修',快速修复:'快修',快修:'快修',快建:'快建',快速建造工具:'快建',建造图纸:'建造图纸',舰船蓝图:'建造图纸',装备蓝图:'开发图纸',开发图纸:'开发图纸',战利品:'战利品',功勋:'功勋',战备券:'战备券',决战磁盘:'磁盘',磁盘:'磁盘'};
  const reItem=new RegExp('^(?:持有|拥有|库存)?('+Object.keys(items).join('|')+')(?:数量)?[:×x*]?(\\d{1,7})$','i');
  const index=names=>{
    const map=new Map();
    for(const name of names){
      const key=canon(name);
      map.set(key,map.has(key)&&map.get(key)!==name?null:name);
    }
    return text=>map.get(canon(text));
  };
  const lookupShip=index(Object.keys(C.shipNames)),lookupGear=index(Object.keys(C.gear));
  const short=new Map();
  for(const name of Object.keys(C.shipNames)){
    const key=canon(name.split('(')[0]);short.set(key,short.has(key)?null:name);
  }
  const shipName=text=>lookupShip(text)||short.get(canon(text));
  const lookupShop=index([...new Set(C.shop.map(v=>v[2]))]);
  const tasks=[...G.daily,...G.weekly,...G.extra,...G.christmas].filter(t=>!t.random);
  const clean=v=>simple(v).replace(/^[:：]+|[。:：]+$/g,'').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1');
  function linesOf(raw){
    if(typeof raw==='string')return raw.slice(0,30000).split(/[\r\n;；]+/).map((text,i)=>({text,score:1,box:[0,i*38,600,24]}));
    if(!raw||!Array.isArray(raw.lines)||raw.lines.length>320)throw Error('请提供一张清晰的游戏截图');
    return raw.lines;
  }
  function frames(raw){
    const lines=linesOf(raw);
    if(lines.some(x=>privatePage.test(simple(x?.text))))throw Error('当前页面可能含登录、协议或支付信息，已跳过整页');
    return lines.filter(x=>x&&typeof x.text==='string'&&x.text.length<120&&Number.isFinite(x.score)&&x.score>=.6&&x.score<=1&&
      Array.isArray(x.box)&&x.box.length===4&&x.box.every(v=>Number.isFinite(v)&&v>=0&&v<20000))
      .map(({text,box:[x,y,w,h],score})=>({text:clean(text),x,y:y+h/2,w,h,score}))
      .filter(x=>x.text&&!sensitive.test(x.text)).sort((a,b)=>a.y-b.y||a.x-b.x);
  }
  function read(raw){
    const result=new Map();
    const batches=Array.isArray(raw)?raw:[raw];
    if(batches.length>32)throw Error('一次最多核对 32 页');
    for(const page of batches){
      const rows=frames(page),scale=(page.width||1280)/1280;
      const text=rows.map(x=>x.text).join('\n');
      const store=/兑换商店|兑换列表|战利品商店|功勋商店/.test(text);
      const gearPage=/装备仓库|装备管理|未装备|闲置装备|仓库装备/.test(text);
      const special=/限时任务|特殊任务|活动任务/.test(text);
      function emit(area,kind,key,data,label,display,score,hint='',candidate=false){
        const id=kind+'|'+key;
        const row={area,kind,key,id,data,label,display:String(display),score,hint,checked:score>=.84&&!candidate,conflict:false};
        if(!result.has(id))result.set(id,[]);
        const group=result.get(id);
        const same=group.find(v=>JSON.stringify(v.data)===JSON.stringify(data));
        if(same){if(row.score>same.score)Object.assign(same,row);return}
        group.push(row);
      }
      function parse(t,score,combined=false){
        let m,n;
        if((m=t.match(/^(驱逐|巡洋|战列|航母|潜艇)(?:舰)?(?:改造)?核心(?:持有|拥有|数量)?[:×x*]?(\d{1,7})$/i))){
          emit('cores','core',H.cores.indexOf(m[1]),+m[2],m[1]+'核心',+m[2],score);return true;
        }
        if(!store&&(m=t.match(reItem))){
          const k=items[m[1]],i=H.materials.indexOf(k);n=+m[2];
          if(i>=0)emit('stocks','stock',i,n,k,n,score);
          else if(L.money.includes(k)){if(n>999999)return false;emit('shop','bank',k,n,k,n,score)}
          else if(k==='磁盘')emit('decisive','disks',k,n,k,n,score);
          else emit('stocks','item',k,n,k,n,score);
          return true;
        }
        if((m=t.match(/^(舰船|舰娘|舰队仓库|装备)(?:数量|持有数|仓库|持有)?[:]?(\d{1,5})\/(\d{1,5})$/))&&+m[2]<=+m[3]){
          const k=m[1]==='装备'?'gear':'ships';
          emit(k,'expected',k,+m[2],m[1]+'总数',m[2]+' / '+m[3],score);return true;
        }
        if((m=t.match(/^(?:舰队决战|决战进度):?(E[1-6])(?:已通关|已开放|进行中)?$/i))){
          emit('decisive','stage','stage',m[1].toUpperCase(),'决战关卡',m[1],score);return true;
        }
        if((m=t.match(/^(?:当前)?远征(?:解锁至|第)?(10|[1-9])章(?:已开放|已解锁|已开启)$/))){
          emit('expedition','chapter','chapter',+m[1],'远征解锁','第 '+m[1]+' 章',score);return true;
        }
        if((m=t.match(/^第?([5678])(?:舰队|编队|队)旗舰(?:等级|Lv\.?)?:?(\d{1,3})$/i))&&+m[2]>0&&+m[2]<=130){
          emit('expedition','leader',+m[1]-5,+m[2],'第 '+m[1]+' 队旗舰','Lv.'+m[2],score);return true;
        }
        if((m=t.match(/^(当前海域|当前关卡|海域|地图)?((?:10|[1-9])-[1-6])(?:(?:进度|攻略进度|完成度)?:?(\d{1,3})%|(已通关|已压制|通关|压制完成))?$/))&&L.mapBy(m[2])){
          const [,prefix,code,percent,state]=m;
          if(percent&&+percent>100)return false;
          if(state){
            const sup=state.includes('压制');
            emit('maps',sup?'suppress':'clear',code,true,code,sup?'已压制':'已通关',score);
          }else if(percent||prefix?.startsWith('当前')){
            if(prefix?.startsWith('当前'))emit('maps','current','current',code,'当前海域',code,score);
            if(percent)emit('maps','boss',code,+percent,code+' 进度',percent+'%',score);
          }else return false;
          return true;
        }
        if((m=t.match(/^(?:浴室)?(.+?)(?:入浴|修理中?|剩余):?(\d{1,3}):([0-5]\d):([0-5]\d)$/))){
          const name=shipName(m[1]),minutes=+m[2]*60+(+m[3])+Number(+m[4]>0);
          if(name&&minutes>0){emit('repair','repair',name,minutes,name,minutes+' 分钟',score,'按当前剩余时间记录');return true}
        }
        if((m=t.match(/^(?:历史)?(战役|演习)剩余(?:次数|场次)?:?(\d{1,2})(?:\/\d+)?$/))){
          const key=m[1]==='战役'?'battle':'exercise';
          emit('daily','limit',key,+m[2],m[1]+'剩余',m[2]+' 次',score);return true;
        }
        if((m=t.match(/^(已签到|签到已完成|未签到|今日已签到|邮件已领取|邮件已领完|邮件未领取|邮件可领取|好友演习已完成|食堂料理已完成)$/))){
          const key=t.includes('签到')?'sign':t.includes('邮件')?'mail':t.startsWith('好友')?'friend':'cook';
          const done=t.includes('已');
          emit('daily','check',key,done?'done':'pending',H.dailyNames[key],done?'已完成':'待处理',score);return true;
        }
        if((m=t.match(/^(?:(日常任务|每日任务|周常任务|每周任务|限时任务|特殊任务|活动任务):?)?(.{2,64}?)[:(]?(\d{1,4})\/(\d{1,4})\)?(?:截止:?(\d{4}-\d\d-\d\d))?$/))&&+m[4]>0&&+m[3]<=+m[4]){
          const [,period,title,p,max,end='']=m;
          const matches=tasks.filter(t=>simple(t.title)===title&&t.max===+max);
          if(matches.length===1){
            const q=matches[0];
            emit(q.id.startsWith('x_')?'events':'daily','task',q.id,+p,title,p+' / '+max,score);return true;
          }
          if((/^(限时|特殊|活动)/.test(period||'')||special)&&!/(舰船|仓库|装备数量|容量|今日|次数|^进度$)/.test(title)&&
            (!end||(Number.isFinite(Date.parse(end))&&new Date(end).toISOString().slice(0,10)===end))){
            emit('events','special',title,{title,end,progress:+p,max:+max},title,p+' / '+max+(end?' · '+end:''),score);return true;
          }
        }
        if((m=t.match(/^(?:舰名:?)?(.{1,42}?)(改)?(?:Lv\.?|等级):?(\d{1,3})(已锁定|未锁定|上锁|未上锁)?(远征中|入浴中|出征中)?$/i))&&+m[3]>=1&&+m[3]<=130){
          const name=shipName(m[1]);
          if(!name)return false;
          const lock=!m[4]?'unknown':m[4].startsWith('未')?'copy':'main';
          const ship={name,level:+m[3],busy:!!m[5],lock,refit:m[2]?'yes':'unknown',type:C.shipNames[name]};
          emit('ships','ship',name+'|'+m[3],ship,name,'Lv.'+m[3]+' · '+({main:'已锁定',copy:'未锁定',unknown:'锁定待核对'})[lock],score,m[5]||'');return true;
        }
        if(store&&(m=t.match(/^(.+?)(战利品|功勋|战备券)[:×x*]?(\d{1,6})$/i))&&+m[3]>0){
          const name=lookupShop(m[1])||lookupGear(m[1])||m[1];
          if(name.length>72||/[|]/.test(name))return false;
          const exists=L.shopMap.has(m[2]+'|'+name);
          emit('shop','quote',m[2]+'|'+name,+m[3],name,m[2]+' × '+m[3],score,exists?'本次标价':'新商品，请核对全名',!exists);return true;
        }
        if(!store&&(m=t.match(/^(.{1,75}?)(?:×|x|\*|持有|数量|库存):?(\d{1,4})$/i))){
          const name=lookupGear(m[1]);
          if(name){emit('gear','gear',name,+m[2],name,m[2]+' 件',score,'只计可用的闲置件数',!gearPage);return true}
        }
        if(!combined&&t.includes('Lv')){
          const v=t.match(/^(Lv\.?\d+)([^\d].*)$/);
          if(v)return parse(v[2]+v[1],score,true);
        }
        return false;
      }
      for(const row of rows){
        if(parse(row.text,row.score)||/^[\d,×:]+$/.test(row.text))continue;
        const group=rows.filter(x=>x!==row&&x.x>=row.x+row.w-4*scale&&Math.abs(row.y-x.y)<=Math.min(row.h,x.h)*.53)
          .sort((a,b)=>a.x-b.x);
        let prev=row,t=row.text,score=row.score;
        for(const next of group.slice(0,3)){
          if(next.x-prev.x-prev.w>Math.max(90*scale,prev.h*3.8))break;
          t+=next.text;score=Math.min(score,next.score);prev=next;
          if(parse(t,score,true))break;
          if(gearPage&&lookupGear(row.text)&&/^\d{1,4}$/.test(next.text)){
            parse(row.text+'×'+next.text,Math.min(.81,score),true);break;
          }
        }
      }
      if(page.width>0&&page.height>0&&!rows.some(v=>reItem.test(v.text))){
        const strip=rows.filter(v=>v.y<page.height*.115&&/^\d{1,7}$/.test(v.text)&&v.x>page.width*.18).sort((a,b)=>a.x-b.x);
        if(strip.length===4&&strip.every((v,i)=>!i||Math.abs(v.y-strip[0].y)<v.h*.62&&v.x-strip[i-1].x>page.width*.065)){
          strip.forEach((v,i)=>emit('stocks','stock',i,+v.text,H.materials[i],+v.text,v.score,'按顶栏顺序推测，请对照图标',true));
        }
      }
    }
    return [...result.values()].flatMap(group=>group.map(row=>group.length>1?{...row,conflict:true,checked:false}:row));
  }
  function touch(p,area,now=Date.now(),field){
    p.seen[area]=now;delete p.verified[area];
    if(field)p.observed[field]=now;
  }
  function merge(s,rows,now=Date.now()){
    const v=L.restore(L.backup(s));v.exitGame=s.exitGame;
    const p=v.port,used=new Set();
    for(const {kind,key,data:d,id,area} of rows){
      if(used.has(id))throw Error('同一项有不同读数，请只保留正确的一条');
      used.add(id);
      touch(p,area,now,kind==='ship'?'ship|'+d.name:id);
      switch(kind){
        case 'core':p.cores[key]=d;p.coreDate=L.clock(now).day;break;
        case 'stock':p.stocks[key]=d;break;
        case 'item':if(key==='快修')p.fast=d;else p.items[key]=d;break;
        case 'gear':p.gear[key]=d;break;
        case 'bank':v.bank[key]=d;break;
        case 'quote':p.quotes[key]={price:d,at:now};break;
        case 'stage':p.stage=d;break;
        case 'disks':p.disks=d;break;
        case 'chapter':p.chapter=d;break;
        case 'leader':p.leaders[key]=d;p.teams=Math.max(p.teams,key+1);break;
        case 'expected':p.expected[key]=d;break;
        case 'current':p.currentMap=d;break;
        case 'boss':p.boss[key]=d;break;
        case 'suppress':if(!p.suppressed.includes(key))p.suppressed.push(key);break;
        case 'clear':if(!v.cleared.includes(key))v.cleared.push(key);break;
        case 'limit':p.limits[key]=d;break;
        case 'check':H.mark(v,key,d,now);break;
        case 'task':L.set(v,key,d,now);break;
        case 'special':{
          const i=v.missionNotes.findIndex(x=>x.title===d.title&&(!d.end||x.end===d.end));
          if(i>=0)v.missionNotes[i]={...d,end:d.end||v.missionNotes[i].end};
          else v.missionNotes.push({...d});break;
        }
        case 'ship':{
          const same=p.ships.filter(x=>x.name===d.name);
          const existing=d.lock==='main'?same.find(x=>x.lock==='main')||same.find(x=>x.level===d.level&&(!x.lock||x.lock==='unknown')):
            same.find(x=>x.level===d.level&&(d.lock==='unknown'||x.lock===d.lock||!x.lock||x.lock==='unknown'));
          if(existing){
            existing.level=d.level;
            if(d.busy)existing.busy=true;
            if(d.lock!=='unknown')existing.lock=d.lock;
            if(d.refit!=='unknown')existing.refit=d.refit;
          }else p.ships.push({...d});
          break;
        }
        case 'repair':{
          const bath=p.repairs.find(x=>x.name===key);
          const data={name:key,minutes:d,at:now,scrub:'actual',needed:bath?.needed||false};
          if(bath)Object.assign(bath,data);else p.repairs.push(data);break;
        }
        default:throw Error('不支持的识别项');
      }
    }
    L.restore(L.backup(v));return v;
  }
  function summary(s,now=Date.now()){
    const p=s.port,i=p.stocks.filter(v=>v!==null).length,c=p.cores.filter(v=>v!==null).length;
    const day=L.clock(now).day;
    const isToday=t=>t&&L.clock(t).day===day;
    const fresh=(k,n)=>Array.from({length:n},(_,j)=>isToday(p.observed[k+'|'+j])).every(Boolean);
    const shipCount=p.ships.length,gearCount=Object.values(p.gear).reduce((a,b)=>a+b,0);
    const desc={
      stocks:i+' / 4 项资源 · 快修 '+(p.fast??'未知'),cores:c+' / 5 种核心',maps:'已通关 '+H.progress(s).count+' / '+C.maps.length+(p.currentMap?' · 当前 '+p.currentMap:''),
      expedition:p.seen.expedition?'第 '+p.chapter+' 章 · '+p.teams+' 队':'已开放章节和编队条件',
      ships:shipCount+(p.expected.ships!=null?' / '+p.expected.ships:'')+' 艘登记',gear:gearCount+(p.expected.gear!=null?' / '+p.expected.gear:'')+' 件闲置',
      repair:p.repairs.length+' 条修理记录',daily:'今日完成 '+L.summary(s,G.daily,now).done+' / '+G.daily.length,
      events:s.missionNotes.length+' 条自录 · '+L.events(now).length+' 条日历任务',shop:Object.keys(p.quotes).length+' 条实测标价',
      decisive:(p.stage||'关卡未知')+' · 磁盘 '+(p.disks??'未知')
    };
    return Object.entries(H.areas).map(([id,name])=>{
      const at=p.seen[id]||0,checked=p.verified[id]&&p.verified[id]>=at;
      const ready=id==='cores'?c===5&&fresh('core',5):id==='stocks'?i===4&&fresh('stock',4):!!checked;
      const has=at||({ships:shipCount,gear:gearCount,stocks:i,cores:c,maps:s.cleared.length,events:s.missionNotes.length,repair:p.repairs.length})[id];
      const aged=at&&(!isToday(at)||id==='repair'&&now-at>1800000);
      return {id,name,desc:desc[id],at,state:!has?'empty':aged?'stale':ready?'ready':'partial'};
    });
  }
  return {read,merge,summary,touch,shipName,lookupGear};
})(window.CATALOG,window.GUIDE,window.Lex,window.Harbor);
