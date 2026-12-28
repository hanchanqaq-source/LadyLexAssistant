const {test}=require('node:test')
const assert=require('node:assert/strict')
global.window=global
for(const moduleName of ['catalog','guide','harbor','model','reader','day','fitting','sortie'])require('../web/'+moduleName+'.js')
const H=Harbor,L=Lex,D=DayPlan,T=Sortie,C=CATALOG
const t=Date.parse('2026-12-27T17:00:00+08:00')
test('sortie selects equipped locked members, keeps unknown readings separate and rejects stale or blocked teams',()=>{
  const s={port:H.create(),cleared:[],fleets:Array.from({length:4},()=>Array.from({length:6},()=>({ship:''})))}
  for(let j=0;j<6;j++){
    const v={name:'测试舰'+j,type:'航母',level:87,lock:'main',slots:4,busy:false,equipped:['烈风','烈风','F4U-7','F4U-7']}
    s.fleets[2][j].ship=v.name;s.port.ships.push(v)
    Fitting.observeMounts(s.port,v,2,j,['烈风',null,'F4U-7','F4U-7'],t)
  }
  const read=()=>T.crews(s,'2-5',t)
  assert.equal(read()[0].team,3)
  assert.equal(read()[0].ready,true)
  assert.equal(read()[0].seen,18)
  assert.equal(read()[0].expected,24)
  assert.equal(T.crews(s,'2-5',t+3600001)[0].ready,false)
  const v=s.port.ships[0]
  v.busy=true;assert.equal(read().some(c=>c.ready),false);v.busy=false
  v.lock='copy';assert.equal(read().some(c=>c.ready),false);v.lock='main'
  v.sighting.gear[1]='海毒牙';assert.equal(read().some(c=>c.ready),false)
  v.sighting.gear[1]=null
  assert.equal(T.crews(s,'2-6',t).some(c=>c.ready),false)
  s.cleared.push('2-5')
  assert.equal(read().some(c=>c.ready),false)
})
test('construction sources are normal hulls with a known clock, never a blind complement of the roster',()=>{
  assert.ok(Object.keys(C.buildable).length>=190)
  assert.equal(C.buildable['赤城'],undefined)
  assert.ok(C.buildable['U-505'])
  assert.equal(D.recipeFor('U-505'),'low')
  assert.equal(D.recipeFor('U-96'),'small')
  assert.equal(D.recipeFor('H43'),'large')
  assert.equal(D.recipeFor('大凤'),'carrier')
  const p=H.create()
  assert.deepEqual(D.draw(p).pending,[])
  assert.equal(D.draw(p).target,null)
  p.wishes=['U-505','U-96']
  assert.equal(D.draw(p).target.name,'U-505')
  assert.deepEqual(D.draw(p).target.cost,[30,30,60,30])
  p.ships=[{name:'U-505',lock:'copy'}]
  assert.equal(D.draw(p).target.name,'U-96')
  D.rememberShips(p)
  p.ships=[]
  assert.equal(D.draw(p).target.name,'U-96')
  p.album.push('U-96')
  assert.equal(D.draw(p).target,null)
})
test('missing evidence, unknown names and insufficient reserves never dispatch a draw',()=>{
  const s=L.create(),p=s.port
  p.wishes=['U-505'];p.items['建造图纸']=10;p.stocks=[900,900,900,900]
  p.pursue=true
  assert.equal(D.drawRequest(s,t).name,'U-505')
  assert.equal(D.drawRequest(s,t).count,1)
  p.buildRequestedAt=t
  assert.equal(D.drawRequest(s,t),null)
  p.buildRequestedAt=0;p.buildReserve=10
  assert.equal(D.drawRequest(s,t),null)
  p.buildReserve=1;p.stocks[2]=59
  assert.equal(D.drawRequest(s,t),null)
  p.stocks[2]=null
  assert.equal(D.drawRequest(s,t),null)
  for(const bad of [{wishes:['赤城']},{album:['no such card']},{wishes:['U-505','U-505']},{pursue:2},{skipSubs:0},{sortieCap:501},{sortieCap:-1},{sortieCap:'500'},{sortieCap:0.5}]){
    assert.throws(()=>H.read({...H.create(),...bad}))
  }
  assert.deepEqual(H.read({}).wishes,[])
  assert.equal(H.read({}).sortieCap,0)
  assert.equal(H.read({sortieCap:500}).sortieCap,500)
})
test('a single map, main progress and filling old gaps choose different starts and honour prerequisites',()=>{
  const s=L.create()
  s.port.currentMap='7-4'
  s.port.mapLocks={'7-5':'7-4','8-1':'7-5','2-6':'2-5'}
  s.cleared=C.maps.filter(m=>C.maps.indexOf(m)<C.maps.findIndex(q=>q.code==='7-4')&&!['2-5','2-6'].includes(m.code)).map(m=>m.code)
  assert.equal(T.route(s,'gaps').queue[0],'2-5')
  assert.equal(T.route(s,'main').queue[0],'7-4')
  assert.deepEqual(T.route(s,'single','2-5').queue,['2-5'])
  assert.equal(T.route(s,'single','2-6').blocked,'2-5')
  assert.equal(T.route(s,'gaps').queue.includes('7-3'),false)
  assert.equal(T.route(s,'single','7-3').queue.length,0)
  s.cleared.push('7-4')
  assert.equal(T.route(s,'main').queue[0],'7-5')
  s.cleared=C.maps.map(m=>m.code)
  assert.equal(T.route(s,'gaps').queue.length,0)
  assert.equal(T.route(L.create(),'main').queue.length,0)
})
test('a single badly damaged or unknown ship blocks the whole fleet before continuing',()=>{
  const s=L.create(),p=s.port
  p.fast=12;p.sortieCap=5;p.reserve=10;p.natural=30
  const inputs={atPort:false,ships:['正常','大破','正常'],minutes:60,substitute:false,spent:0,allowFast:true,stock:12}
  const decide=options=>T.repairChoice(p,{...inputs,...options}).action
  assert.equal(decide({}),'retreat')
  assert.equal(decide({ships:['正常','待识别']}),'stop')
  assert.equal(decide({ships:[]}), 'stop')
  assert.equal(decide({ships:['正常','正常']}),'continue')
  assert.equal(decide({atPort:true,minutes:30}),'natural')
  assert.equal(decide({atPort:true,minutes:65,substitute:true}),'rotate')
  assert.equal(decide({atPort:true,minutes:65,stock:null}),'wait')
  assert.equal(decide({atPort:true,minutes:65,allowFast:false}),'wait')
  assert.equal(decide({atPort:true,minutes:65,stock:10}),'wait')
  assert.equal(decide({atPort:true,minutes:65,spent:5}),'wait')
  assert.equal(T.repairChoice(p,{...inputs,atPort:true}).remaining,2)
  assert.equal(decide({atPort:true}),'quick')
  assert.equal(decide({atPort:true,minutes:null}),'stop')
  assert.equal(decide({atPort:true,minutes:20,substitute:true}),'rotate')
  p.sortieCap=500
  assert.equal(decide({atPort:true,stock:1398,spent:500}),'wait')
  assert.equal(T.repairChoice(p,{...inputs,atPort:true,stock:1398,spent:499}).remaining,1)
  assert.equal(decide({atPort:true,stock:1398,spent:460,minutes:30}),'natural')
  assert.equal(decide({atPort:true,stock:1398,spent:460,substitute:true}),'rotate')
})
