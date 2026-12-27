// 手工维护的国服资料快照。数据来源和改编说明见 docs/SOURCES.md。
'use strict';
window.GUIDE = (function(){
  const wiki='https://www.zjsnrwiki.com/wiki/';
  const sources={
    官网:'https://www.jianniang.com/',圣诞公告:'https://www.jianniang.com/2026-12-23/1798020720d7044.html',
    官方动态:'https://www.taptap.cn/moment/884858696830550858',
    上期公告:'https://www.jianniang.com/2026-11-26/1795688194d7036.html',
    任务:wiki+'任务',新手:wiki+'新手入门',推荐:wiki+'新手入门/推荐角色与游戏技巧',
    决战:wiki+'舰队决战——沉默战士',装备:wiki+'装备',商店:wiki+'战利品与功勋',远征:wiki+'远征',
    海域:wiki+'海域资料',浴室:wiki+'浴室',鱼雷:wiki+'G7eT10线导鱼雷(潜艇)',往期攻略:'https://www.taptap.cn/moment/854569262600162352',
    下路参考:'https://www.bilibili.com/video/BV1eFP5zWEAB',
    用户协议:'https://www.moefantasy.com/yhxy.html',执行组件:'https://github.com/Saratoga-Official/MRA/releases/tag/v3.2.7',
    免Root:'https://shizuku.rikka.app/zh-hans/guide/setup/',安卓框架:'https://github.com/Aliothmoon/MaaFwApp'
  };
  const targets={驱逐:10,轻巡:10,重巡:5,战列:5,轻母:10,航母:5,战巡:5,潜艇:10};
  const slots=['早间','午间','晚间'];
  const formations=['单纵阵','复纵阵','轮型阵','梯形阵','单横阵'];
  const cores={驱逐:'纳尔维克海战',巡洋:'马塔潘角海战',战列:'丹麦海峡海战',航母:'珊瑚海海战',潜艇:'海峡伏击战'};
  const operations={
    expedition:['收发远征','Ship','取回已完成的远征，按原配置再出发一次'],
    exercise:['舰队演习','Swords','打当前时段的剩余对手，不刷新阵容。请先在游戏中编好队。'],
    battle:['历史战役','Shield','按所需改造核心选择战役。使用游戏内的战役编队，识别到中破或大破即停。'],
    build:['建造舰船','Hammer','每次消耗 1 张舰船蓝图和所选资源。先收完工舰船，再用空位单次建造。无空位就停，不快建、不十连。'],
    map:['常规出征','Map','会收发远征、补给并追击夜战。按战斗节点数回港，中破、大破或满舱时停。撤退可能不计次数。'],
    decisive:['舰队决战','Flag','仅供已通关后重复挑战。可能消耗磁盘、快修及决战内资源。先按攻略完成编组。'],
    repair:['入浴修理','Bath','使用船坞的全部入浴功能，占用空闲修理位。'],
    claim:['领取任务奖励','Gift','尝试领取可领的任务奖励，结束后请查看链式任务是否更新。']
  };
  function q(id,title,max,metric,prev='',hint=''){return {id,title,max,metric,prev,hint}}
  const daily=[
    q('d_first','出征首胜',1,'win','','完成后再查看出征、补给和修理的后续任务'),
    q('d_boss','击破任意关卡最终节点',1,'boss','d_first'),
    q('d_wins','出征胜利',10,'win','d_first'),
    ...['核心','资源一','资源二'].map((name,i)=>({...q('d_enemy'+i,'随机讨伐 · '+name,1,'random',i?'d_wins':'d_boss','按游戏发放的目标选择舰种'),random:true})),
    q('d_exercise','演习首胜',1,'exerciseWin'),q('d_exercise2','继续赢得演习',3,'exerciseWin','d_exercise'),
    q('d_expedition','完成远征',3,'expedition'),q('d_great','远征大成功',3,'great','d_expedition'),
    q('d_supply','舰队补给',10,'supply','d_first'),q('d_develop','开发装备',3,'develop','d_supply'),
    q('d_repair','修理舰船',5,'repair','d_first'),q('d_build','建造舰船',1,'build','d_repair'),
    q('d_enhance','强化舰船',5,'enhance','d_build'),q('d_cook','食堂制作料理',1,'cook')
  ];
  const weekly=[
    q('w_wins','出征胜利',20,'win'),q('w_sinks','击沉任意敌舰',60,'sink','w_wins'),
    ...window.CATALOG.chapters.map((name,i)=>q('w_'+(i+1),'第'+(i+1)+'章 · 击沉终点旗舰',3,'flag'+(i+1),i?'w_'+i:'w_sinks',name+(i>=8?' · 战利品 × '+(i===8?7:14):''))),
    q('w_exercise','参加演习',20,'exercise','d_exercise'),q('w_expedition','完成远征',50,'expedition','d_expedition'),
    q('w_develop','开发装备',7,'develop','d_develop'),q('w_build','建造舰船',7,'build','d_build'),
    q('w_enhance','强化舰船',30,'enhance','d_enhance'),q('w_cook','食堂制作料理',5,'cook','d_cook')
  ];
  const extra=[
    q('battle','历史战役',8,'battle','','常规每日 8 次，特殊加成以游戏为准'),
    q('friend','好友演习经验',3,'friend'),q('sign','签到',1,'sign'),
    q('shop','查看商店与资源',1,'shop','','可选检查，不自动购买'),
    ...slots.map((name,i)=>q('slot'+i,name+'演习',5,'round'+i)),
    q('disk','资源兑换磁盘',3,'disk','','周一零点重置，按需兑换')
  ];
  const christmas=[
    {...q('x_build','让港区更热闹',12,'build','','燃料、弹药各 2026 · 战利品 12'),goal:'建造',loot:12,icon:'Hammer'},
    {...q('x_expedition','食材全带走',25,'expedition','','钢材、铝材各 2026 · 快修 25'),goal:'远征',icon:'Ship'},
    {...q('x_cook','享用盛宴',12,'cook','','大胃王藏品 12 · 战利品 25'),goal:'制作料理',loot:25,icon:'CookingPot'},
    {...q('x_bb','餐后运动',25,'kill战列','','插画「逍遥野马」 · 损害管制小组 1'),goal:'击沉战列',icon:'Crosshair'}
  ];
  const calendar=[
    {type:'christmas',name:'圣诞节限时任务',start:'2026-12-24T16:00:00+08:00',end:'2027-01-01T00:00:00+08:00',source:'圣诞公告'},
    {type:'loot',name:'第 86 期战利品活动',start:'2026-11-27T16:00:00+08:00',end:'2026-12-21T00:00:00+08:00',source:'上期公告'}
  ];
  const stages=['群岛反击','激战海空','熔炉','反攻','猎火鸡','进攻方向'];
  const chestGear=[
    ['E6','美国战列舰（部分）','美国三联16英寸炮(MK6)'],['E6','黎塞留','法国四联380毫米炮'],
    ['E6','纽波特纽斯','MK.16三联8英寸自动炮'],['E6','纽波特纽斯','美国双联3英寸防空炮'],
    ['E6','虎','英国双联MK.N5型6英寸高平速射炮'],['E6','大黄蜂','B-25(杜立特队)'],['E6','大淀','改良型声纳'],
    ['E5','长门','91式穿甲弹'],['E5','早春','日本六联61厘米鱼雷'],['E5','大凤','彗星'],
    ['E5','鞍山','上游-1发射器'],['E5','鞍山','上游-1导弹'],
    ['E4','查尔斯·F·亚当斯','MK-10导弹发射器'],['E4','查尔斯·F·亚当斯','鞑靼人防空导弹'],
    ['E3 E4 E5 E6','德国潜艇（部分）','533毫米磁性鱼雷(潜艇)'],['E1','燕八哥','刺猬弹深弹投射器']
  ].map(([stages,ship,item])=>({stages,ship,item}));
  const routes=[
    ['7-4','潜艇队专刷','6 潜艇。已有稳定潜艇队时先测这条，记录修理与耗时，不必为一次活动临时凑齐。'],
    ['8-5','兼顾潜艇练级','走 A、I，6 潜艇，可带 U-1206。A 点有反潜较强的阵容，先观察损伤。'],
    ['9-1','兼顾驱逐练级','走 B、F，装母不超过 1，驱逐至少 2，最高航速至少 40。'],
    ['9-2','高速多轮开幕','下路可尝试 5 次迂回。85 工程、AIII、炽热、基阿特、不挠、大凤是一组参考，先核实带路与迂回率。']
  ];
  const priorities={
    制空:[['F-4B','制空吃紧时优先，兼有轰炸属性'],['米格19K','需要第二架高对空战斗机时再补']],
    轰炸:[['轰-5','预算较低时先补轰炸机'],['A-3B','想提高单格轰炸属性时再存']],
    反潜:[['阿尔法反潜武器','已有声纳时搭配反潜武器'],['先进型声纳','缺声纳时先补一件'],['SQS-23声纳','有额外预算并需要索敌时考虑']],
    鱼雷机:[['XTB2D空中海盗','先补低价鱼雷机'],['图-91（火箭鱼雷）','鱼雷与对潜兼顾']],
    炮击:[['MK8炮弹','已有合适主炮且缺炮弹时'],['试制51厘米三联主炮','缺超长射程重炮且能装备时']],
    导弹:[['“白蛉”反舰导弹','先确认舰种与发射器兼容']]
  };
  const training=[
    ['航母','列克星敦(CV-2) 萨拉托加 埃塞克斯','先练能提供制空与开幕输出的主力，留意技能生效的相邻舰位。'],
    ['战列','维托里奥·维内托 俄亥俄 A150 武藏 鲁莽','重炮队优先确保命中、射程与续航，留一艘负责终点输出。'],
    ['战巡','胡德 星座 卡萨诺方案 无敌','高速路线可优先练胡德，兼顾旗舰技能。'],
    ['巡洋','海伦娜 昆西 欧根亲王 巴尔的摩','索敌不足先看海伦娜，易破损时考虑欧根亲王。'],
    ['驱逐','空想 T-23 岛风 高波','保留高速和反潜成员，应付带路与小船限定。'],
    ['轻母','瓜达卡纳尔 普林斯顿','用于反潜与低消耗练级，先核对舰载机对潜属性。'],
    ['潜艇','大青花鱼 U-47 U-459 U-3008 351','潜艇队要看对面反潜，练级可补 U-1206。'],
    ['装母','珊瑚海 皇家方舟(R09) 罗斯福 中途岛','高压环境补装母，优先现有高练度。'],
    ['导弹','济南 密苏里 让巴尔 不惧 布里斯托尔','有成套发射器和导弹后再投入，区分反舰与防空。'],
    ['后勤','埃姆登 希佩尔海军上将 兰利','按远征或练级需求补齐，主力未成型先练输出。']
  ];
  const presets=[
    ['常规开荒','胡德 海伦娜 昆西 列克星敦(CV-2) 萨拉托加 空想','先检查航速、舰种和旗舰要求，遇高防终点可换战列。'],
    ['潜艇练级','U-47 U-1206 大青花鱼 U-96 U-459 鹦鹉螺','仅在低反潜路线试跑，先看第一战损伤。'],
    ['反潜练习','海伦娜 空想 高波 瓜达卡纳尔 普林斯顿 萤火虫','驱逐与轻巡装声纳配反潜武器，轻母装有对潜能力的飞机。'],
    ['9-2 下路','85工程 AIII 炽热 基阿特 不挠 大凤','高练度参考队，实机核实迂回率和带路。']
  ];
  const loadouts=[
    ['航母与装母','先满足制空，剩余格按需求上轰炸机或鱼雷机。根据每格载量、技能与航空战损耗调整。','常规战斗机','对空'],
    ['战列与战巡','先按出手顺序定射程，再比火力与命中。穿甲弹、雷达和主炮要看具体舰种限制。','大型主炮','火力'],
    ['驱逐与轻巡','反潜用声纳搭配反潜装备，水面战按目标换炮、鱼雷或雷达。','声纳','对潜'],
    ['潜艇','先筛选潜艇鱼雷，比鱼雷和命中，生存不足时换图或调整编队。','潜艇鱼雷','鱼雷'],
    ['导弹舰','先核对发射器类型和可用弹种，再比较火力和命中。','反舰导弹','火力']
  ];
  const recipes={
    low:{label:'日常低耗',cost:[30,30,60,30]},
    small:{label:'小船 · 轻巡与驱逐',cost:[120,30,120,30]},
    medium:{label:'中型 · 战巡与重巡',cost:[400,30,500,201]},
    large:{label:'大船 · 战列',cost:[500,30,600,201]},
    carrier:{label:'航母与装母',cost:[500,30,600,300]},
    missile:{label:'导驱与防驱',cost:[301,130,301,200]}
  };
  return {sources,slots,formations,targets,cores,operations,recipes,daily,weekly,extra,christmas,calendar,stages,chestGear,routes,priorities,training,presets,loadouts};
})();
