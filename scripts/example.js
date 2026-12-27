// This fixture is included only in the self-contained review page.
(function(L,H,C,R){
  const s=L.create(),p=s.port,now=Date.now();
  const ship=(name,level,slots,extra={})=>({
    name,type:C.shipNames[name],level,slots,busy:false,lock:'main',refit:'yes',skill:2,skillMax:3,...extra
  });
  const mainGun='英国双联15英寸炮';
  p.ships=[
    ship('胡德',120,3,{skill:3,full:true,verifiedGear:true,equipped:[mainGun,mainGun,mainGun]}),
    ship('列克星敦(CV-2)',112,4,{equipped:['F2A水牛','轰-5','','']}),
    ship('萨拉托加',96,4,{equipped:['F2A水牛','','','']}),
    ship('海伦娜',88,3),ship('吹雪',82,3),
    ship('U-81',117,2,{equipped:['G7esT5潜艇鱼雷','G7esT5潜艇鱼雷']}),
    ship('U-81',59,2,{lock:'copy',trainCopy:true,refit:'no',skill:null}),
    ship('U-81',60,2,{lock:'copy',trainCopy:true,refit:'no',skill:null}),
    ship('赤城',91,4)
  ];
  p.gear={'F-4B':2,'轰-5':3,'先进型声纳':1,'G7eT10线导鱼雷（潜艇）':2,'德国双联406毫米炮':3,'F2A水牛':1};
  p.expected={ships:p.ships.length,gear:Object.values(p.gear).reduce((a,b)=>a+b,0)};
  p.stocks=[32680,18540,47600,8900];p.cores=[56,21,38,42,8];p.commander=102;
  p.items={'建造图纸':38,'开发图纸':79,'快建':64};p.fast=33;p.reserve=30;
  p.stocks.forEach((v,i)=>R.touch(p,'stocks',now,'stock|'+i));
  p.cores.forEach((v,i)=>R.touch(p,'cores',now,'core|'+i));
  R.touch(p,'stocks',now,'item|快修');
  p.repairs=[{name:'赤城',at:now,minutes:17,needed:false,scrub:'todo'}];
  p.chapter=4;p.teams=2;p.leaders=[80,73,null,null];
  p.stage='E4';p.disks=3;p.limits={battle:2};R.touch(p,'daily',now,'limit|battle');
  s.cleared=C.maps.slice(0,C.maps.findIndex(m=>m.code==='4-1')).map(m=>m.code);
  p.currentMap='4-1';p.boss={'4-1':60};
  s.bank={'战利品':138,'功勋':50,'战备券':12};
  for(const a of ['ships','gear','expedition','maps','decisive','shop','repair']){
    R.touch(p,a,now);
    if(!['shop','repair'].includes(a))p.verified[a]=now;
  }
  L.set(s,'d_first',1,now);
  H.mark(s,'sign','done',now);
  localStorage.setItem('lady.lex.v1',L.backup(s));
})(window.Lex,window.Harbor,window.CATALOG,window.PortReader);
