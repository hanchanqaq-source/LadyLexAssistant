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
  // Use the same complete-name aliases for storage and the exchange catalog.
  // Cyrillic model numbers are sometimes recognized in Latin script.
  function equipmentIndex(names){
    const exact=index(names),aliases=new Map();
    const groups=[...Object.entries(window.ARSENAL?.aliases||{}),
      ['be-6水上飞机(轰炸)','Бе-6水上飞机（轰炸）'],['PBY-6000火箭深弹','РБУ-6000火箭深弹'],
      ['PBY-1000反潜深弹','РБУ-1000反潜深弹'],['E国三联9.2寸主炮','英国三联9.2寸主炮'],
      ['P5y-2500反潜火箭弹','PBY-2500反潜火箭弹','РБУ-2500反潜火箭弹'],
      ['U国双联背负式12/8英寸炮','美国双联背负式12/8英寸炮','美国双联背负式12/8英寸主炮'],
      ['单装试制30厘米主炮','单装试制30厘米炮'],['干扰弹发射器','干扰弹发射装置'],
      ['ЯК-9战斗机','AK-9战斗机','Yak-9战斗机'],['MK37火控','MK37火控雷达'],
      ['AK-725','АК-725'],['AK-630','АК-630'],['AK-230','АК-230'],['Ka-15','Ка-15'],['5P-482炮弹','БР-482炮弹'],
      ['XFV-1垂直起降战斗机','XFV-1垂直起降战机'],
      ['Ar国双联24厘米炮','奥匈帝国双联24厘米炮','奥匈双联24厘米炮'],
      ['喷火.9374','喷火P9374'],['海怒','海怒战斗机'],['海流星','海流星战斗机'],
      ['A-2野人','A-2'],['日本72厘米三连装鱼雷','72厘米三连装鱼雷'],
      ['no-2（588航空团）','по-2（588航空团）'],['YTA-53-1135鱼雷发射器','ЧТА-53-1135鱼雷发射器'],['呼呼炮（282）','呯呯炮（282）'],
      ['SBD（百斯特）','SBD（百思特）'],['18英寸超重穿甲弹（Mark8）','18英寸超重穿甲弹'],
      ['三联高平两用主炮（六英寸）','三联高平两用炮（六英寸）'],
      ['E国18英寸主炮（M）','英国18英寸主炮（M）','英国三联18英寸主炮（M）']];
    for(const group of groups){
      const matches=new Set(group.map(exact).filter(Boolean));
      if(matches.size!==1)continue;
      const [resolved]=matches;
      for(const s of group){
        const key=canon(s);
        aliases.set(key,aliases.has(key)&&aliases.get(key)!==resolved?null:resolved);
      }
    }
    return text=>{
      const title=simple(text).replaceAll('毀','毁').replaceAll('釐','厘').replaceAll('・','·')
        .replaceAll('潛','潜').replaceAll('減','减').replaceAll('盜','盗');
      const found=exact(title);
      return found===undefined?aliases.get(canon(title)):found;
    };
  }
  const lookupShip=index(Object.keys(C.shipNames)),lookupGear=equipmentIndex(Object.keys(C.gear));
  const short=new Map(),variants=new Map();
  for(const name of Object.keys(C.shipNames)){
    const key=canon(name.split('(')[0]);short.set(key,short.has(key)?null:name);
    if(!variants.has(key))variants.set(key,[]);
    variants.get(key).push(name);
  }
  // The same glyph may be both a display alias and a different ship's full name.
  // Keep both until the roster supplies the class. An alias is always a suggestion.
  const alias=new Map(Object.entries({
    犬:'爱宕',獒:'高雄',柿:'敷波',祥:'龙凤',鹰:'神鹰',末:'信浓',獜:'近江',忞:'土佐',獙:'骏河',
    昔:'武藏',鲞:'陆奥',妱:'榛名',歆:'天城',犽:'鞍马',鬣:'妙高',猋:'鸟海',猨:'最上',狻:'三隈',
    猁:'熊野',犿:'伊吹',犾:'羽黑',凊:'川内',狔:'香取',淀:'大淀',泂:'阿贺野',狑:'多摩',汄:'仁淀',
    汏:'大淀(苍青幻影)',浟:'本明',池:'长田',弁:'矢矧',鲕:'吕-34',鲏:'伊-25',蜩:'伊-17',蛠:'伊-400',
    椛:'秋月',栎:'凉月',萩:'阳炎',莲:'雪风',槁:'高波',松:'睦月',汀:'白露',汐:'村雨',鹃:'初夏',
    芒:'岛风(岛风型驱逐舰)',杙:'宵月',杺:'初月',雾:'天雾',枮:'冬月',桫:'野分',栩:'雉',栌:'长波',
    馨:'花信风',樰:'丛云',莹:'岛风(峰风型驱逐舰)',桤:'若月',霁:'初春',杞:'夕雾',析:'狭雾'
  }));
  for(const [label,name] of alias){
    if(!C.shipNames[name])continue;
    const key=canon(label),names=variants.get(key)||[];
    if(!names.includes(name))variants.set(key,[...names,name]);
  }
  function shipName(text){
    if(simple(text)==='大鳳')return '大凤';
    const key=canon(text);
    if(!alias.has(simple(text)))return lookupShip(text)||short.get(key);
    const names=variants.get(key);
    return names?.length===1?names[0]:undefined;
  }
  const lookupShop=index([...new Set(C.shop.map(v=>v[2]))]);
  const trophyGear=equipmentIndex([...new Set(C.shop.filter(r=>r[0]==='战利品'&&r[1]==='装备').map(r=>r[2]))]);
  const medalGear=equipmentIndex([...new Set(C.shop.filter(r=>r[0]==='功勋'&&r[1]==='装备').map(r=>r[2]))]);
  const tasks=[...G.daily,...G.weekly,...G.extra,...G.christmas].filter(t=>!t.random);
  // The game prints percentages separately from the goal. Never infer them from
  // a reward quantity or a "前往" button, even on a familiar task.
  const questCards=[
    ['击退敌军舰队','舰队出征,获得一次胜利','d_first'],
    ['击破敌军主力','舰队出征,击破任意关卡最终节点敌军舰队','d_boss'],
    ['击退敌军舰队10次','舰队出征,获得10次战斗胜利','d_wins'],
    ['舰队补给','进行10次补给','d_supply'],['舰队休整','进行5次修理','d_repair'],
    ['[开发]新装备','进行3次装备开发','d_develop'],['[建造]新船只','进行1次船只建造','d_build'],
    ['[强化]船只','进行5次船只强化','d_enhance'],
    ['常规[演习]','获得1次舰队演习胜利','d_exercise'],
    ['胜利的滋味','获得3次舰队演习胜利','d_exercise2'],
    ['常规[远征]','完成3次远征','d_expedition'],
    ['[远征]大成功!','获得3次远征大成功','d_great'],
    ['食堂开饭','在生活区的食堂制作1次料理','d_cook'],
    ['大获全胜','舰队出征,获得20场战斗胜利(任意关卡)','w_wins'],
    ['打击敌军','舰队出征,在战斗中击沉60艘敌军任意船只(任意关卡)','w_sinks'],
    ['补充舰队装备','进行7次装备开发','w_develop'],['补充舰队船只','进行7次船只建造','w_build'],
    ['[强化]舰队','进行30次船只强化','w_enhance'],['港区食神','在生活区的食堂制作5次料理','w_cook'],
    ['大规模远征作战','进行50次远征','w_expedition'],
    ['大规模[演习]','进行20次舰队演习','w_exercise'],
    ['让港区更热闹','进行12次建造','x_build'],
    ['食材全带走','进行25次远征','x_expedition'],
    ['享用盛宴','进行12次料理','x_cook'],
    ['餐后运动','舰队出征,击沉25艘敌军舰队中的战列舰','x_bb'],
    ...Object.entries({驱逐:'驱逐舰',轻巡:'轻巡洋舰',重巡:'重巡洋舰',战列:'战列舰',战巡:'战列巡洋舰',
      航母:'航空母舰',轻母:'轻型航空母舰',潜艇:'潜水艇'}).map(([key,name])=>[
      '[出征]作战:'+name,'舰队出征,击沉'+G.targets[key]+'艘敌军舰队中的'+(key==='轻母'?'轻航空母舰':name),'d_enemy0',key])
  ];
  function readBattleStock(rows,k,emit){
    if(!['出征','演习','远征','战役','决战'].every(tab=>rows.some(r=>r.text===tab&&r.y<76*k)))return false;
    const difficulty=rows.find(r=>/^(?:普通|困难)难度$/.test(r.text)&&r.x>876*k&&r.y<150*k);
    const reset=rows.find(r=>r.text==='重置'&&r.x>1050*k&&r.y<150*k);
    if(!difficulty||!reset)return false;
    if(rows.some(r=>/确认|取消|支付|是否|购买|钻石|确定/.test(r.text)))return true;
    const labels=H.cores.map((key,i)=>rows.find(r=>r.text===key+'改造核心'&&Math.abs(r.x/k-123-i*245)<54&&Math.abs(r.y/k-556)<48));
    const values=rows.filter(r=>Math.abs(r.y-difficulty.y)<22*k&&r.x>108*k&&r.x<854*k&&/^\d{1,6}$/.test(r.text)).sort((a,b)=>a.x-b.x);
    if(labels.some(r=>!r)||values.length!==5||values.some((v,i)=>Math.abs(v.x/k-150-i*150)>42))return true;
    values.forEach((r,i)=>emit('cores','core',i,+r.text,H.cores[i]+'核心',+r.text,
      Math.min(r.score,labels[i].score,difficulty.score,reset.score),'战役 · 顶部库存'));
    // All five maps share one counter. Never add them together.
    const slots=rows.filter(r=>Math.abs(r.y/k-610)<31&&/^[0-8]\/8$/.test(r.text)).sort((a,b)=>a.x-b.x);
    if(slots.length===5&&slots.every((r,i)=>Math.abs(r.x/k-211-i*247)<33&&r.text===slots[0].text)){
      const left=Number(slots[0].text[0]);
      emit('daily','limit','battle',left,'历史战役','还可打 '+left+' 次',Math.min(...slots.map(r=>r.score)),'五张战役卡共用次数');
    }
    return true;
  }
  function readCoreList(rows,k,emit){
    const title=rows.find(r=>r.text==='核心列表'&&r.y<92*k&&r.x<240*k);
    if(!title)return false;
    if(rows.some(r=>/确认|确定|分解数量|选择数量|取消|是否|钻石/.test(r.text)))return true;
    const labels=rows.filter(r=>r.x>218*k&&r.x<319*k&&r.y>139*k&&/^(驱逐|巡洋|战列|航母|潜艇)改造核心$/.test(r.text));
    for(const label of labels){
      const values=rows.filter(r=>Math.abs(r.y-label.y)<21*k&&r.x>921*k&&r.x<1120*k&&/^拥有:?\d{1,6}$/.test(r.text));
      if(values.length!==1||labels.some(r=>r!==label&&Math.abs(r.y-values[0].y)<21*k))continue;
      const value=values[0],key=label.text.slice(0,2);
      const n=Number(value.text.match(/\d+$/)[0]);
      emit('cores','core',H.cores.indexOf(key),n,key+'核心',n,Math.min(title.score,label.score,value.score),'核心列表 · 同一行的拥有数量');
    }
    return true;
  }
  function readBath(rows,k,emit){
    if(rows.some(r=>/^(?:确认|取消|购买|是否使用)/.test(r.text)))return;
    const anchors=[['选择受损舰船',52,68],['快速修理',484,120],['全部入浴',817,120],['全部修理',1020,120]]
      .map(([label,x,y],i)=>{
        const hits=rows.filter(r=>r.text===label&&Math.abs(r.y/k-y)<20&&
          (Math.abs(r.x/k-x)<49||i>=2&&Math.abs(r.x/k-x-51)<12));
        return hits.length===1?hits[0]:null;
      });
    if(anchors.some(r=>!r))return;
    const values=rows.filter(r=>r.x>78*k&&r.x<458*k&&Math.abs(r.y-anchors[1].y)<12*k&&/^\d{1,7}$/.test(r.text)).sort((a,b)=>a.x-b.x);
    if(values.length!==3||values.some((r,i)=>Math.abs(r.x/k-[107,246,359][i])>32))return;
    const score=Math.min(...anchors.map(r=>r.score));
    for(const [i,num] of values.entries()){
      const key=[0,2,'快修'][i];
      emit('stocks',i===2?'item':'stock',key,+num.text,i===2?'快修':H.materials[key],+num.text,Math.min(num.score,score),'浴场 · 选择受损舰船');
    }
  }
  function readYard(rows,k,emit){
    if(!['建造','解装','开发','废弃'].every((name,i)=>rows.filter(r=>{
      const dx=Math.abs(r.x/k-200-165*i);
      return r.text===name&&r.score>=.84&&r.y<46*k&&dx<48||
        (i===0||i===2)&&r.text===name+'完成'&&r.score>=.92&&r.y-r.h/2<=24*k&&r.y<46*k&&dx<=24;
    }).length===1))return false;
    if(rows.some(r=>/确认|确定|消耗|取消|购买|是否|立即|付费|钻石/.test(r.text)))return true;
    const buttons=rows.filter(r=>/^开始(建造|开发)$/.test(r.text)&&r.x>948*k&&r.y>145*k);
    if(!buttons.length||!buttons.every(r=>r.text===buttons[0].text&&r.score>=.84))return true;
    const slots=rows.filter(r=>r.y>66*k&&r.y<124*k&&r.x>791*k&&/^\d{1,6}$/.test(r.text)).sort((a,b)=>a.x-b.x);
    if(slots.length!==3||slots.some((r,i)=>Math.abs(r.x/k-879-140*i)>41))return true;
    const kind=buttons[0].text.slice(-2);
    for(const [i,key] of [kind+'图纸','快建'].entries()){
      const r=slots[i];
      emit('stocks','item',key,+r.text,key,+r.text,Math.min(r.score,buttons[0].score),kind+'页库存');
    }
    return true;
  }
  function readDecisive(rows,k,emit){
    const header=rows.find(r=>r.text==='沉默战士'&&r.x<320*k&&r.y<85*k);
    if(!header||!['显示','奖励','说明'].every(t=>rows.some(r=>r.text===t&&r.x>910*k&&r.y<124*k)))return false;
    const names=rows.filter(r=>r.x>965*k&&r.y>552*k&&r.y<636*k&&/^EX-[1-6]/i.test(r.text));
    if(names.length===1){
      const r=names[0],i=Number(r.text[3]);
      if(r.text.slice(4)===G.stages[i-1])
        emit('decisive','stage','stage','E'+i,'决战当前选中','E'+i+' '+G.stages[i-1],Math.min(header.score,r.score),'只表示正在浏览这一关，不能据此推断通关情况');
    }
    const disks=rows.filter(r=>r.x>278*k&&r.x<446*k&&r.y>613*k&&r.y<707*k&&/^[二-]?(\d{1,2})\/12[+⊕]?$/.test(r.text));
    if(disks.length===1){
      const r=disks[0],n=Number(r.text.match(/\d+/)[0]);
      if(n<=12)emit('decisive','disks','磁盘',n,'磁盘',n+'/12',Math.min(header.score,r.score));
    }
    return true;
  }
  function readMapBrowser(rows,k,emit){
    if(!['出征','演习','远征','战役','决战'].every(t=>rows.some(r=>r.y<76*k&&r.text===t)))return;
    const titles=rows.filter(r=>r.x>775*k&&r.y>88*k&&r.y<175*k&&/^(?:10|[1-9])-[1-6]\//.test(r.text));
    if(titles.length!==1)return;
    const title=titles[0],[key,name]=title.text.split('/');
    if(!L.mapBy(key)||(simple(L.mapBy(key).name)!==name&&!(key==='1-5'&&name==='乌兰托附近水域')))return;
    const done=rows.find(r=>r.text==='已通关'&&r.x>948*k&&r.y>title.y&&r.y<title.y+97*k);
    const lock=rows.find(r=>r.x>430*k&&r.x<825*k&&r.y>245*k&&r.y<446*k&&/^通关(?:10|[1-9])-[1-6]/.test(r.text));
    if(lock){
      const required=C.maps.find(m=>'通关'+m.code+simple(m.name)===lock.text);
      if(!done&&required&&C.maps.indexOf(required)<C.maps.findIndex(m=>m.code===key))
        emit('maps','mapLock',key,required.code,key+' '+name,'未开放，需通关 '+required.code,Math.min(title.score,lock.score));
      return;
    }
    if(done)emit('maps','clear',key,true,key+' '+name,'已通关',Math.min(title.score,done.score));
  }
  const huntRewards={驱逐:[200,100],轻巡:[150,150],重巡:[100,250],战列:[200,300],轻母:[150,100],航母:[300,150],战巡:[300,300]};
  const questText=t=>t.replace('帯','带').replace('重型巡洋舰','重巡洋舰').replace('轻型巡洋舰','轻巡洋舰').replace('轻航空母舰','轻型航空母舰');
  function* questLabels(rows,k){
    for(const [title,goal,slot,enemy] of questCards){
      const labels=rows.filter(r=>r.x>240*k&&r.x<500*k&&questText(r.text)===title);
      // One core and one resource hunt can be on screen together. Reject
      // overlapping OCR labels. Validate goal, progress and reward per card.
      if(labels.length!==1&&!(enemy&&labels.length===2&&labels[1].y-labels[0].y>145*k))continue;
      for(const label of labels)yield {label,title,goal,slot,enemy};
    }
  }
  const progressLabel=(n,max)=>+n===+max?'已完成':+max===1?'未完成':+n?'已做 '+n+' / '+max:'还差 '+max;
  function readQuestCards(rows,k,emit,resourceHunts){
    for(const {label,title,goal,slot,enemy} of questLabels(rows,k)){
      let key=slot;
      const objectives=[];
      for(const r of rows){
        if(Math.abs(r.x-label.x)>=45*k||r.y<=label.y+22*k||r.y>=label.y+92*k)continue;
        const text=questText(r.text.replace(/^任务目标:?/,''));
        if(text===questText(goal))objectives.push(r);
        else if(key==='d_first'&&text==='舰队出征,获得'){
          const tail=rows.filter(t=>t.x>490*k&&t.x<560*k&&Math.abs(t.y-r.y)<10*k&&t.text==='一次胜利');
          if(tail.length===1&&tail[0].score>=.90)objectives.push({score:Math.min(r.score,tail[0].score)});
        }
      }
      const bars=rows.filter(r=>r.x>870*k&&r.x<1110*k&&Math.abs(r.y-label.y)<34*k&&/^任务完成度:?(?:\d{1,3}%)?$/.test(r.text));
      const rewards=rows.filter(r=>r.text==='领取奖励'&&r.x>945*k&&r.x<1150*k&&Math.abs(r.y-label.y-106*k)<26*k);
      if(objectives.length!==1||bars.length+rewards.length!==1)continue;
      const max=enemy?G.targets[enemy]:tasks.find(t=>t.id===key).max;
      const evidence=[label.score,objectives[0].score];
      if(enemy){
        // The two resource quests can have the same title as the core quest.
        const rewardsLine=rows.filter(r=>Math.abs((r.y-label.y)/k-110)<20&&r.x<883*k);
        const reward=rewardsLine.find(r=>r.text==='奖励'&&r.x>85*k&&r.x<182*k);
        const amounts=rewardsLine.filter(r=>r.x>209*k&&/\d/.test(r.text)).sort((a,b)=>a.x-b.x);
        if(!reward||!amounts.length||Math.abs(amounts[0].x/k-260)>24)continue;
        if(amounts.length===3){
          const expected=huntRewards[enemy];
          if(!expected||!expected.every((n,i)=>String(n)===amounts[i].text)||
             Math.abs(amounts[1].x/k-379)>24||Math.abs(amounts[2].x/k-491)>35||
             !/^(国|囗)?1$/.test(amounts[2].text))continue;
          if(!resourceHunts.has(enemy)){
            const available=[1,2].find(n=>![...resourceHunts.values()].includes(n));
            if(!available)continue;
            resourceHunts.set(enemy,available);
          }
          key='d_enemy'+resourceHunts.get(enemy);
          // The blueprint icon can touch its number. Keep a weak or merged reading for review.
          evidence.push(amounts[2].score);
        }else if(amounts.length!==1||amounts[0].text!=='1')continue;
        evidence.push(reward.score,...amounts.slice(0,2).map(a=>a.score));
      }
      const result=n=>enemy?{enemy,n}:n;
      const displayTitle=enemy?title+' · '+(key==='d_enemy0'?'核心':'资源'+(key==='d_enemy1'?'一':'二')):title;
      if(rewards.length){
        emit(key.startsWith('x_')?'events':'daily','task',key,result(max),displayTitle,'已完成，奖励可领',
          Math.min(...evidence,rewards[0].score),'该任务旁有单独的领取按钮');
        continue;
      }
      const bar=bars[0],numbers=rows.filter(r=>r.x>bar.x&&r.x<bar.x+245*k&&Math.abs(r.y-bar.y)<20*k&&/^\d{1,3}%$/.test(r.text));
      if(bar.text.endsWith('%'))numbers.push(bar);
      if(numbers.length!==1)continue;
      const pct=Number(numbers[0].text.match(/(\d+)%/)[1]);
      const possible=Array.from({length:max+1},(_,i)=>i).filter(i=>{
        const value=i*100/max;
        return Math.floor(value)===pct||Math.round(value)===pct;
      });
      if(possible.length!==1)continue;
      const count=possible[0];
      emit(key.startsWith('x_')?'events':'daily','task',key,result(count),displayTitle,progressLabel(count,max),
        Math.min(...evidence,bar.score,numbers[0].score),'游戏任务完成度 '+pct+'%');
    }
  }
  const clean=v=>simple(v).replace(/^[>»]{1,2}(?=(?:普通|困难)难度$)/,'').replace(/^[:：]+|[。:：]+$/g,'').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1');
  function linesOf(raw){
    if(typeof raw==='string')return raw.slice(0,30000).split(/[\r\n;；]+/).map((text,i)=>({text,score:1,box:[0,i*38,600,24]}));
    if(!raw||!Array.isArray(raw.lines)||raw.lines.length>320)throw Error('请提供一张清晰的游戏截图');
    return raw.lines;
  }
  function frames(raw){
    const lines=linesOf(raw);
    const privateRows=lines.filter(x=>privatePage.test(simple(x?.text)));
    if(privateRows.length){
      const menu=['商城','活动','建造','图鉴','好友','战备券','战利品','登录奖励','升级奖励'];
      if(privateRows.every(r=>simple(r.text)==='登录奖励')&&menu.every(k=>lines.some(r=>r?.score>=.83&&simple(r.text)===k)))return [];
      throw Error('当前页面可能含登录、协议或支付信息，已跳过整页');
    }
    return lines.filter(x=>x&&typeof x.text==='string'&&x.text.length<120&&Number.isFinite(x.score)&&
      (x.score>=.6||x.score>=.53&&/^(国|囗)1$/.test(x.text))&&x.score<=1&&
      Array.isArray(x.box)&&x.box.length===4&&x.box.every(v=>Number.isFinite(v)&&v>=0&&v<20000))
      .map(({text,box:[x,y,w,h],score})=>({text:clean(text),x,y:y+h/2,w,h,score}))
      .filter(x=>x.text&&!sensitive.test(x.text)).sort((a,b)=>a.y-b.y||a.x-b.x);
  }
  // Rows slide independently of the fixed balance strip. Match only whole rows
  // with a verified trophy icon. The adjacent counter belongs to another currency.
  function readTrophies(page,rows,emit){
    const k=page.width/1920;
    if(!k||!page.height||Math.abs(page.width/page.height-16/9)>.018)return false;
    const top=['全部','装备','换装','舰船','其他'];
    if(!top.every((s,i)=>rows.some(r=>r.text===s&&Math.abs(r.x/k-300-i*248)<62&&
       r.y/k<99&&r.score>=.83)))return false;
    const marks=page.loot;
    if(!marks||!Array.isArray(marks.prices)||marks.prices.length>5||
        !rows.some(r=>r.text==='类型'&&Math.abs(r.x/k-790)<65&&Math.abs(r.y/k-154)<32&&r.score>=.83)||
        rows.some(r=>/购买|确认|支付|是否|取消|确定|不足|充值|立即兑换|兑换数量|钻石|重置/.test(r.text)))return true;
    const medals=marks.medals||{prices:[]};
    if(!Array.isArray(medals.prices)||medals.prices.length+marks.prices.length>5)return true;
    for(const [mark,coin,x] of [[marks,'战利品',1588],[medals,'功勋',1388]]){
      const hits=rows.filter(r=>r.x/k>x&&r.x/k<x+122&&Math.abs(r.y/k-154)<32&&/^(0|[1-9]\d{0,5})$/.test(r.text));
      if(mark.balance===true&&hits.length===1&&hits[0].score>=.84){
        const r=hits[0];
        emit('shop','bank',coin,+r.text,coin,r.text,r.score,'按右上角'+coin+'图标核对');
      }
    }
    const labels=[...marks.prices.map(y=>[y,'战利品']),...medals.prices.map(y=>[y,'功勋'])];
    for(const [y,coin] of labels){
      if(!Number.isFinite(y)||y/k<310||y/k>1004)continue;
      if(labels.some(([py,c])=>coin!==c&&Number.isFinite(py)&&Math.abs(py-y)<26*k))continue;
      const prices=rows.filter(r=>r.x/k>1610&&r.x/k<1764&&Math.abs(r.y-y)<13*k&&/^[1-9]\d{0,4}$/.test(r.text));
      const limits=rows.filter(r=>r.x/k>646&&r.x/k<766&&Math.abs(r.y-y)<23*k&&/^剩[余餘]\d{1,3}次[兑兌][换換]$/.test(r.text));
      if(prices.length!==1||limits.length!==1)continue;
      const parts=rows.filter(r=>r.x/k>645&&(r.x+r.w)/k<1458&&Math.abs((r.y-y)/k+99)<23).sort((a,b)=>a.x-b.x);
      if(!parts.length||parts.length>4||parts[0].x/k>766||parts.some((r,i)=>i&&
          (r.x<parts[i-1].x+parts[i-1].w-15*k||r.x>parts[i-1].x+parts[i-1].w+75*k)))continue;
      const title=parts.map(r=>r.text).join('').replaceAll('・','·');
      const lookup=coin==='战利品'?trophyGear:medalGear;
      let name=lookup(title),why='';
      if(!name&&/^[^()]+\([^()]+$/.test(simple(title))){
        name=lookup(title+')');
        if(name)why='名称缺右括号，请核对型号';
      }
      if(!name&&!trophyGear(title)&&!medalGear(title)&&parts.every(r=>r.score>=.92)){
        name=lookupGear(title);
        if(name)why='可能新上架，请核对名称和货币';
      }
      if(!name)continue;
      const price=+prices[0].text,left=+limits[0].text.match(/\d+/)[0],key=coin+'|'+name;
      const entry=L.shopMap.get(key),score=Math.min(prices[0].score,limits[0].score,...parts.map(r=>r.score));
      if(entry&&entry[3]!==price)why='图鉴 '+entry[3]+'，实测 '+price+'，请核对';
      else if(entry?.[4]&&left>entry[4])why='与图鉴限额不同，请核对';
      emit('shop','quote',key,price,name,coin+' × '+price,score,
        '剩余 '+left+' 次'+(why?' · '+why:''),!!why,left);
    }
    return true;
  }
  // Read a separately segmented roster. Only a clear lock symbol is evidence.
  function readRoster(page,rows,emit){
    if(!Array.isArray(page.cards)||![7,14].includes(page.cards.length))return false;
    if(!['选择舰船','快速编队','排列顺序','显示切换','船坞容量','全部舰船'].every(label=>
      rows.some(r=>(r.text===label||label==='选择舰船'&&r.text.startsWith('选择舰船点击右侧星标'))&&r.score>=.8)))return false;
    if(rows.some(r=>/确定|确认|取消|是否|立即|钻石|重置|强化素材|删除|解除|支付|购买/.test(r.text)))return true;
    const caps=rows.filter(r=>r.x>page.width*.84&&r.y<page.height*.095&&/^\d{1,5}\/\d{1,5}$/.test(r.text));
    if(caps.length===1){
      const [n,max]=caps[0].text.split('/').map(Number);
      if(n>0&&n<=max)emit('ships','expected','ships',n,'船坞容量',n+' / '+max,caps[0].score,'包括当前编队中的舰船');
    }
    const seen=new Map(),fields=x=>x&&typeof x.text==='string'&&x.text.length<=44&&x.score>=.6&&x.score<=1&&
      Number.isFinite(x.score)&&!privatePage.test(simple(x.text))&&!sensitive.test(x.text);
    const kindLabels={潜:'潜艇',战舰:'战列',轻型航母:'轻母',装甲航母:'装母'};
    for(const [i,card] of page.cards.entries()){
      if(!card||![card.level,card.name,card.type].every(fields))continue;
      // The edge of the first star can be segmented as a final slash.
      // Keep the card in the review list, without automatically saving that level.
      const level=simple(card.level.text).match(/^LV\.?([1-9]\d{0,2})(\/?)$/i);
      if(!level||+level[1]>130)continue;
      const value=+level[1],shown=clean(card.name.text).replaceAll('鳳','凤');
      const label=clean(card.type.text).split('(')[0],type=kindLabels[label]||label;
      const id=shipName(shown),possible=variants.get(canon(shown));
      const names=(possible?.length?possible:(id?[id]:[])).filter(n=>type===C.shipNames[n]||type===C.retros?.[n]);
      if(!names.length)continue;
      const lock=['main','copy'].includes(card.lock)?card.lock:'unknown';
      const group=(names.length===1?names[0]:shown)+'|'+lock+(lock==='main'?'':'|'+value);
      const position=1+(seen.get(group)||0);
      seen.set(group,position);
      const key=group+(position>1&&lock!=='main'?'|'+position:'');
      const score=Math.min(card.name.score,card.level.score,card.type.score);
      const state={main:'金锁 · 保留',copy:'灰锁 · 核对副本',unknown:'锁标待核对'}[lock];
      const activity=H.activities.includes(card.activity)?card.activity:'';
      const hint=['第 '+(Math.floor(i/7)+1)+' 行第 '+(i%7+1)+' 格',type,level[2]&&'等级末尾有斜杠，请核对数字',
        activity&&activity+'，暂不配队',
        alias.has(shown)?'别名「'+shown+'」，请核对':names.length>1?'同名舰，请选舰号':''].filter(Boolean).join(' · ');
      for(const name of names){
        const ship={name,level:value,type,busy:!!activity,lock,refit:'unknown'};
        if(activity)ship.activity=activity;
        const row=emit('ships','ship',key,ship,name,'Lv.'+value+' · '+state,score,hint,
          !!level[2]||lock!=='main'||names.length!==1||alias.has(shown)||score<.90);
        row.fromGrid=true;
        if(position>1){
          if(lock==='main'){row.checked=false;row.hint='同页出现多艘同名金锁舰，请逐艘核对'}
          else{row.match=-1;row.checked=false;row.hint=hint+' · 本页同名同等级第 '+position+' 艘'}
        }
      }
    }
    return true;
  }
  function read(raw,info={}){
    const result=new Map();
    const resourceHunts=new Map(info.hunts||[]);
    const batches=Array.isArray(raw)?raw:[raw];
    if(batches.length>32&&(batches.length>280||!batches.every(p=>p?.shelf===true&&p?.loot&&p.lines?.length<=38)))
      throw Error('一次最多核对 32 页，连续核价专用批次最多 280 页');
    for(const [index,page] of batches.entries()){
      const rows=frames(page),scale=(page.width||1280)/1280;
      const bathPanel=rows.some(r=>r.text==='选择受损舰船'||r.text==='全部入浴');
      const abbreviated=rows.some(v=>(v.y<page.height*.115||/燃油|燃料|弹药|钢材|铝材/.test(v.text))&&/\d(?:\.\d+)?[KM]$/i.test(v.text));
      const hullHits=[],paired=new Set();
      const text=rows.map(x=>x.text).join('\n');
      const store=/兑换商店|兑换列表|战利品商店|功勋商店/.test(text);
      const gearPage=/装备仓库|装备管理|未装备|闲置装备|仓库装备/.test(text);
      const special=/限时任务|特殊任务|活动任务/.test(text);
      function emit(area,kind,key,data,label,display,score,hint='',candidate=false,left){
        const id=kind+'|'+key;
        const row={area,kind,key,id,data,label,display:String(display),score,hint,checked:score>=.84&&!candidate,conflict:false,pages:[index+1]};
        if(!result.has(id))result.set(id,[]);
        const group=result.get(id);
        if(left!==undefined)row.left=left;
        const same=group.find(v=>v.left===left&&JSON.stringify(v.data)===JSON.stringify(data));
        if(same){
          const pages=same.pages;
          if(!pages.includes(index+1))pages.push(index+1);
          if(row.score>same.score)Object.assign(same,row,{pages});
          return same;
        }
        group.push(row);
        return row;
      }
      function parse(t,score,combined=false){
        let m,n;
        if((m=t.match(/^提督(?:等级|Lv\.?):?(\d{1,3})$/i))&&+m[1]>=1&&+m[1]<=300){
          emit('stocks','commander','level',+m[1],'提督等级','Lv.'+m[1],score);return true;
        }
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
          if(name&&minutes>0){
            const alternate=alias.has(m[1]);
            emit('repair','repair',name,minutes,name,minutes+' 分钟',score,
              alternate?'别名「'+m[1]+'」，请核对舰船和时间':'按当前剩余时间记录',alternate);
            return true;
          }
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
            emit(q.id.startsWith('x_')?'events':'daily','task',q.id,+p,title,progressLabel(p,max),score);return true;
          }
          if((/^(限时|特殊|活动)/.test(period||'')||special)&&!/(舰船|仓库|装备数量|容量|今日|次数|^进度$)/.test(title)&&
            (!end||(Number.isFinite(Date.parse(end))&&new Date(end).toISOString().slice(0,10)===end))){
            emit('events','special',title,{title,end,progress:+p,max:+max},title,p+' / '+max+(end?' · '+end:''),score);return true;
          }
        }
        if((m=t.match(/^(?:舰名:?)?(.{1,42}?)(改)?(?:Lv\.?|等级):?(\d{1,3})(已锁定|未锁定|上锁|未上锁)?(远征中|修理中|入浴中|出征中)?$/i))&&+m[3]>=1&&+m[3]<=130){
          const match=shipName(m[1]),names=match?[match]:variants.get(canon(m[1]));
          if(!names?.length)return false;
          const lock=!m[4]?'unknown':m[4].startsWith('未')?'copy':'main';
          for(const name of names){
            const ship={name,level:+m[3],busy:!!m[5],lock,refit:m[2]?'yes':'unknown',type:C.shipNames[name]};
            if(m[5])ship.activity=m[5];
            const key=(match||m[1])+'|'+(lock==='main'?'main':m[3]);
            const alternate=alias.has(m[1]);
            const hint=alternate?'别名「'+m[1]+'」，请核对舰种和锁标':names.length>1?'同名舰，请选择舰号':m[5]||'';
            hullHits.push(emit('ships','ship',key,ship,name,'Lv.'+m[3]+' · '+({main:'已锁定',copy:'未锁定',unknown:'锁定待核对'})[lock],score,hint,names.length>1||alternate));
          }
          return true;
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
      if(typeof page!=='string'){
        if(page.shelf===true){readTrophies(page,rows,emit);continue}
        if(readRoster(page,rows,emit)||readTrophies(page,rows,emit))continue;
        if(readCoreList(rows,scale,emit)||readBattleStock(rows,scale,emit)||readDecisive(rows,scale,emit)||readYard(rows,scale,emit))continue;
        readQuestCards(rows,scale,emit,resourceHunts);
        readBath(rows,scale,emit);
        readMapBrowser(rows,scale,emit);
      }
      for(const row of rows){
        // The toggle to the right of 快速修理 is sometimes recognized as a zero.
        if(bathPanel&&/^快速修理(?:工具)?\d*$/.test(row.text))continue;
        if(parse(row.text,row.score)||/^[\d,×:]+$/.test(row.text))continue;
        const group=rows.filter(x=>x!==row&&x.x>=row.x+row.w-4*scale&&Math.abs(row.y-x.y)<=Math.min(row.h,x.h)*.53)
          .sort((a,b)=>a.x-b.x);
        if(/每日任务|日常任务|周常任务|每周任务/.test(text)&&tasks.some(q=>simple(q.title)===row.text)){
          const counter=group.filter(x=>/^\d{1,4}\/\d{1,4}$/.test(x.text));
          if(counter.length===1&&parse(row.text+counter[0].text,Math.min(row.score,counter[0].score),true))continue;
        }
        let prev=row,t=row.text,score=row.score;
        for(const next of group.slice(0,3)){
          if(next.x-prev.x-prev.w>Math.max(90*scale,prev.h*3.8))break;
          t+=next.text;score=Math.min(score,next.score);prev=next;
          if(parse(t,score,true)){paired.add(row);paired.add(next);break;}
          if(gearPage&&lookupGear(row.text)&&/^\d{1,4}$/.test(next.text)){
            parse(row.text+'×'+next.text,Math.min(.81,score),true);break;
          }
        }
      }
      // A nearby unlabelled number is only a suggestion. Do not cross cards or consume it twice.
      if(typeof page!=='string')for(const row of rows){
        if(paired.has(row))continue;
        const ship=shipName(row.text.replace(/改$/,''))||variants.has(canon(row.text));
        const gear=gearPage&&lookupGear(row.text),core=/^(驱逐|巡洋|战列|航母|潜艇)(舰)?(改造)?核心$/.test(row.text);
        if(!ship&&!gear&&!core)continue;
        const near=rows.filter(x=>{
          const delta=Math.abs(x.y-row.y),mid=Math.abs(x.x+x.w/2-row.x-row.w/2);
          return !paired.has(x)&&x!==row&&delta>row.h*.48&&delta<Math.max(row.h,x.h)*3.9&&mid<Math.max(76*scale,row.w*.84)&&
            (ship?/^(?:Lv\.?|等级)\d{1,3}$/i:/^[×x*]?\d{1,5}$/i).test(x.text);
        });
        if(near.length!==1)continue;
        const x=near[0];
        if(parse(row.text+(ship?'':'×')+x.text.replace(/^[×x*]/i,''),Math.min(.82,x.score,row.score),true)){
          paired.add(row);paired.add(x);
        }
      }
      const single=new Set(hullHits);
      if(single.size===1&&/舰船详情|舰娘详情|舰船属性|装备详情|技能等级/.test(text)){
        const [hit]=single,d=hit.data,parts=[];
        for(const row of rows){
          if(row.score<.84)continue;
          const m=row.text.match(/^技能等级:?(\d)\/([1-3])$/),slots=row.text.match(/^装备格(?:数)?:?([1-5])$/);
          const pos=row.text.match(/^第([1-5])格:?(.+)$/);
          if(m&&+m[1]<=+m[2]){
            d.skill=+m[1];d.skillMax=+m[2];parts.push('技能 '+m[1]+'/'+m[2]);
          }else if(/^(强化已满|已强化满|强化未满)$/.test(row.text)){
            d.full=!row.text.includes('未');parts.push(row.text);
          }else if(slots){d.slots=+slots[1];parts.push(d.slots+' 个装备格')}
          else if(pos&&lookupGear(pos[2])){
            const name=lookupGear(pos[2]);
            d.equipped=d.equipped||[];
            while(d.equipped.length<+pos[1])d.equipped.push('');
            d.equipped[+pos[1]-1]=name;parts.push('格 '+pos[1]+' '+name);
          }
        }
        if(parts.length)hit.hint=[hit.hint,...parts].filter(Boolean).join(' · ');
      }
      const balances=rows.filter(v=>/^\d{1,7}\/[1-9]\d{2,6}$/.test(v.text));
      const production=rows.find(v=>v.text==='资源产量'&&v.score>=.84);
      const detail=production&&balances.length===4&&balances.every((v,i)=>{
        const dy=i?v.y-balances[i-1].y:0;
        return v.x>production.x&&(!i||dy>17*scale&&dy<65*scale)&&
          Math.abs(v.x+v.w-balances[0].x-balances[0].w)<30*scale&&
          v.text.split('/')[1]===balances[0].text.split('/')[1];
      });
      if(detail)balances.forEach((v,i)=>{
        const balance=Number(v.text.split('/')[0]);
        emit('stocks','stock',i,balance,H.materials[i],balance,Math.min(production.score,v.score),'母港资源明细');
      });
      else if(abbreviated)info.abbreviated=true;
      if(page.width>0&&page.height>0&&!production&&!abbreviated&&!rows.some(v=>reItem.test(v.text))){
        const strip=rows.filter(v=>v.y<page.height*.115&&/^\d{1,7}$/.test(v.text)&&v.x>page.width*.18).sort((a,b)=>a.x-b.x);
        if([4,5].includes(strip.length)&&strip.every((v,i)=>!i||Math.abs(v.y-strip[0].y)<v.h*.62&&v.x-strip[i-1].x>page.width*.065)){
          strip.slice(0,4).forEach((v,i)=>emit('stocks','stock',i,+v.text,H.materials[i],+v.text,v.score,'按顶栏顺序推测，请对照图标',true));
        }
      }
    }
    return [...result.values()].flatMap(group=>group.map(row=>group.length>1?{...row,conflict:true,checked:false}:row));
  }
  function protectedKit(ship){
    return !!(ship?.keepKit||ship?.verifiedGear);
  }
  function differsFromKit(ship,read){
    return protectedKit(ship)&&(
      read.slots!==undefined&&ship.slots!==undefined&&ship.slots!==read.slots||
      read.equipped?.some((gear,n)=>gear&&gear!==ship.equipped?.[n]));
  }
  function audit(s,raw,now=Date.now()){
    const p=s.port,report={abbreviated:false};
    report.hunts=[1,2].map(n=>[L.task(s,'d_enemy'+n,now).enemy,n]).filter(([enemy])=>enemy);
    report.rows=read(raw,report);
    delete report.hunts;
    // An open client can still return yesterday's cards just after the reset.
    // Keep event observations and all non-quest readings independent.
    const at=+new Date(now),clock=L.clock(at),previous=at-3600000;
    const stale=new Set();
    if(clock.hour===3){
      const restarted=new Set();
      for(const row of report.rows){
        if(row.kind!=='task'||!/^([dw])_/.test(row.key)||!row.checked)continue;
        const {key,data}=row,n=data?.n??data;
        if(L.progressKey(key,previous)===L.progressKey(key,at))continue;
        if(n<L.get(s,key,previous))restarted.add(key[0]);
        if(n>0&&!L.questState(s,key,at).known&&L.get(s,key,previous)===n
          &&(!data?.enemy||L.task(s,key,previous).enemy===data.enemy))stale.add(key[0]);
      }
      for(const key of restarted)stale.delete(key);
    }
    for(const row of report.rows){
      const {kind,key,data}=row;
      let last,next=data,guard=false;
      switch(kind){
        case 'commander':last=p.commander;guard=true;break;
        case 'core':last=p.cores[key];break;
        case 'stock':last=p.stocks[key];break;
        case 'item':last=key==='快修'?p.fast:p.items[key];break;
        case 'gear':last=p.gear[key];break;
        case 'bank':if(s.bank[key]||p.observed[row.id])last=s.bank[key];break;
        case 'quote':last=p.quotes[key]?.price;break;
        case 'boss':last=p.boss[key];guard=true;break;
        case 'chapter':if(p.seen.expedition)last=p.chapter;guard=true;break;
        case 'leader':last=p.leaders[key];break;
        case 'expected':last=p.expected[key];break;
        case 'stage':last=p.stage;break;
        case 'disks':last=p.disks;break;
        case 'current':last=p.currentMap;break;
        case 'task':{
          row.period=L.progressKey(key,now);
          if(stale.has(key[0])){
            row.checked=false;
            row.hint='与刷新前的任务相同，请回港更新后核对';
          }
          const prior=L.task(s,key,now).enemy;
          if(data?.enemy&&prior&&prior!==data.enemy){
            row.checked=false;row.hint='已选'+prior+'，目标不同，请核对任务奖励';
          }
          next=data?.n??data;last=L.get(s,key,now)||null;guard=true;break;
        }
        case 'ship':{
          // Only a unique, explicitly locked main ship is a stable identity.
          const main=p.ships.filter(x=>x.name===data.name&&x.lock==='main');
          if(data.lock==='main'&&main.length===1){
            last=main[0].level;next=data.level;guard=true;
            if(differsFromKit(main[0],data)){
              row.hint=[row.hint,'实装与手动确认不同，保留原装，只更新舰船资料'].filter(Boolean).join(' · ');
              row.checked=false;row.kitConflict=true;
            }
          }else if(main.length>1||p.ships.some(x=>x.name===data.name)&&data.lock!=='main'){
            row.checked=false;row.needsIdentity=true;
            row.hint=[row.hint,'请指定这艘的记录，未确认前不并入同名舰'].filter(Boolean).join(' · ');
          }
          break;
        }
      }
      if(last==null||last==='')continue;
      row.previous=String(last);
      row.unchanged=next===last&&kind!=='ship'&&!(kind==='quote'&&row.left!==p.quotes[key]?.left);
      if(guard&&next<last){
        row.checked=false;
        row.hint=[row.hint,'低于原记录，请核对账号和页面'].filter(Boolean).join(' · ');
      }
    }
    return report;
  }
  function touch(p,area,now=Date.now(),field){
    p.seen[area]=now;delete p.verified[area];
    if(field)p.observed[field]=now;
  }
  function merge(s,rows,now=Date.now()){
    const v=L.restore(L.backup(s));v.exitGame=s.exitGame;v.port.lootEnd=s.port.lootEnd;
    const p=v.port,used=new Set();
    const changedShips=new Set(),original=p.ships.slice();
    for(const {kind,key,data:d,id,area,match,period,left} of rows){
      if(kind==='task'&&period&&period!==L.progressKey(key,now))throw Error('任务已经刷新，请重新识别任务页');
      if(used.has(id))throw Error('同一项有不同读数，请只保留正确的一条');
      used.add(id);
      touch(p,area,now,kind==='ship'?'ship|'+d.name:id);
      switch(kind){
        case 'core':p.cores[key]=d;p.coreDate=L.clock(now).day;break;
        case 'stock':p.stocks[key]=d;break;
        case 'commander':p.commander=d;break;
        case 'item':if(key==='快修')p.fast=d;else p.items[key]=d;break;
        case 'gear':p.gear[key]=d;break;
        case 'bank':v.bank[key]=d;break;
        case 'quote':p.quotes[key]={price:d,at:now,...(left===undefined?{}:{left})};break;
        case 'stage':p.stage=d;break;
        case 'disks':p.disks=d;break;
        case 'chapter':p.chapter=d;break;
        case 'leader':p.leaders[key]=d;p.teams=Math.max(p.teams,key+1);break;
        case 'expected':p.expected[key]=d;break;
        case 'current':p.currentMap=d;break;
        case 'boss':p.boss[key]=d;break;
        case 'suppress':if(!p.suppressed.includes(key))p.suppressed.push(key);break;
        case 'mapLock':if(!v.cleared.includes(key)&&!v.cleared.includes(d))p.mapLocks[key]=d;break;
        case 'clear':
          if(!v.cleared.includes(key))v.cleared.push(key);
          for(const [k,parent] of Object.entries(p.mapLocks))if(k===key||parent===key)delete p.mapLocks[k];
          break;
        case 'limit':
          p.limits[key]=d;
          if(key==='battle'&&d<=8){
            L.set(v,'battle',Math.max(L.get(v,'battle',now),8-d),now);
            p.observed['task|battle']=now;
          }
          break;
        case 'check':H.mark(v,key,d,now);break;
        case 'task':
          if(d?.enemy)L.chooseEnemy(v,key,d.enemy,now);
          L.set(v,key,d?.n??d,now);break;
        case 'special':{
          const i=v.missionNotes.findIndex(x=>x.title===d.title&&(!d.end||x.end===d.end));
          if(i>=0)v.missionNotes[i]={...d,end:d.end||v.missionNotes[i].end};
          else v.missionNotes.push({...d});break;
        }
        case 'ship':{
          const same=original.filter(x=>x.name===d.name);
          const mains=same.filter(x=>x.lock==='main');
          const candidates=d.lock==='main'&&mains.length?mains:same.filter(x=>x.level===d.level&&
            (d.lock==='unknown'||x.lock===d.lock||!x.lock||x.lock==='unknown'));
          if(match===undefined&&candidates.length>1)throw Error('多艘同名舰符合条件，请核对档案序号');
          let existing=candidates[0];
          if(match!==undefined){
            if(match===-1){
              if(d.lock==='main'&&mains.length)throw Error('已有同名上锁主力，请先核对');
              existing=null;
            }
            else{
              existing=Number.isInteger(match)?original[match]:null;
              if(!existing||existing.name!==d.name||existing.lock&&existing.lock!=='unknown'&&d.lock!=='unknown'&&existing.lock!==d.lock)
                throw Error('请核对同名舰的锁定状态和记录');
            }
          }
          if(existing&&match===undefined&&d.lock==='unknown'&&existing.lock&&existing.lock!=='unknown')
            throw Error('锁标不清，请核对同名舰');
          if(existing){
            if(changedShips.has(existing))throw Error('多条读数指向同一艘舰，请分别确认');
            changedShips.add(existing);
            existing.level=d.level;
            if(d.busy)existing.busy=true;
            if(d.activity)existing.activity=d.activity;
            if(d.lock!=='unknown')existing.lock=d.lock;
            if(d.refit!=='unknown')existing.refit=d.refit;
            for(const field of ['full','skill','skillMax'])if(d[field]!==undefined)existing[field]=d[field];
            if(d.slots!==undefined&&!protectedKit(existing))existing.slots=d.slots;
            if(d.equipped&&!protectedKit(existing)){
              const eq=[...(existing.equipped||[])];
              d.equipped.forEach((k,i)=>{while(eq.length<=i)eq.push('');if(k)eq[i]=k});
              if(JSON.stringify(eq)!==JSON.stringify(existing.equipped))existing.verifiedGear=false;
              existing.equipped=eq;
            }
          }else p.ships.push({...d});
          break;
        }
        case 'repair':{
          const bath=p.repairs.find(x=>x.name===key);
          const data={name:key,minutes:d,at:now,scrub:'actual',needed:bath?.needed||false,substitute:bath?.substitute||false};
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
    const isToday=t=>t&&t<=now&&L.clock(t).day===day;
    const shipCount=p.ships.length,waiting=p.pendingGear?.reduce((n,g)=>n+g.qty,0)||0;
    const gearCount=Object.values(p.gear).reduce((a,b)=>a+b,0)+waiting;
    const desc={
      stocks:(p.commander?'提督 Lv.'+p.commander+' · ':'')+i+' / 4 项资源 · 快修 '+(p.fast??'未知'),cores:c+' / 5 种核心',maps:'已通关 '+H.progress(s).count+' / '+C.maps.length+(p.currentMap?' · 当前 '+p.currentMap:''),
      expedition:p.seen.expedition?'第 '+p.chapter+' 章 · '+p.teams+' 队':'已开放章节和编队条件',
      ships:shipCount+(p.expected.ships!=null?' / '+p.expected.ships:'')+' 艘登记',gear:gearCount+(p.expected.gear!=null?' / '+p.expected.gear:'')+' 件闲置'+(waiting?' · '+waiting+' 件待核型':''),
      repair:p.repairs.length+' 条修理记录',daily:'今日完成 '+L.summary(s,G.daily,now).done+' / '+G.daily.length,
      events:s.missionNotes.length+' 条自录 · '+L.events(now).length+' 条日历任务',shop:Object.keys(p.quotes).length+' 条实测标价',
      decisive:(p.stage||'关卡未知')+' · 磁盘 '+(p.disks??'未知')
    };
    return Object.entries(H.areas).map(([id,name])=>{
      const at=p.seen[id]||0,checked=p.verified[id]&&p.verified[id]>=at&&p.verified[id]<=now;
      const total=id==='ships'?shipCount:id==='gear'?gearCount:null;
      const gap=total!==null&&p.expected[id]!=null?p.expected[id]-total:null;
      const fields=id==='cores'?H.cores:id==='stocks'?H.materials:null;
      const missing=fields?fields.filter((_,j)=>p[id][j]===null||!isToday(p.observed[(id==='cores'?'core':'stock')+'|'+j])):[];
      const ready=fields?!missing.length:!!checked&&!gap&&!(id==='gear'&&waiting);
      const has=at||({ships:shipCount,gear:gearCount,stocks:i,cores:c,maps:s.cleared.length,events:s.missionNotes.length,repair:p.repairs.length})[id];
      const aged=at&&(!isToday(at)||id==='repair'&&now-at>1800000);
      return {id,name,desc:desc[id],at,missing,gap,total,pending:id==='gear'?waiting:0,
        state:!has?'empty':aged?'stale':ready?'ready':'partial'};
    });
  }
  return {read,audit,merge,summary,touch,shipName,lookupGear};
})(window.CATALOG,window.GUIDE,window.Lex,window.Harbor);
