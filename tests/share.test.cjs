const {test}=require('node:test')
const assert=require('node:assert/strict')
const zlib=require('node:zlib')
global.window=global
for(const f of ['catalog','guide','harbor','model','bridge-data','share'])require('../web/'+f+'.js')
function decode(link){
  assert.match(link,/^MRA:\/\/tab-sharing\/v1\//)
  const tail=link.split('/')
  assert.ok(decodeURIComponent(tail[4]).includes('太太'))
  return JSON.parse(zlib.inflateRawSync(Buffer.from(tail[5],'base64url')))
}
test('daily construction preview and export match the exact same resource preset',()=>{
  const s=Lex.create();s.selected=['build']
  for(const [k,amounts] of Object.entries({low:[30,30,60,30],small:[120,30,120,30],medium:[400,30,500,201],large:[500,30,600,201],carrier:[500,30,600,300],missile:[301,130,301,200]})){
    s.port.recipe=k
    const ov=LadyShare.payload(s).t[0].ov
    assert.equal(Lex.plan(s).items[0].recipe,k)
    assert.deepEqual(GUIDE.recipes[k].cost,amounts)
    assert.deepEqual(Harbor.materials.map(n=>Number(ov[n].c)),amounts)
    assert.equal(ov.若无空位使用快速建造工具.v,false)
    assert.equal(ov.使用批量建造十连.v,false)
  }
  s.port.recipe='__proto__'
  assert.throws(()=>Lex.plan(s))
})
test('share transfers checked operations only, without credentials or a schedule',async()=>{
  const s=Lex.create()
  s.selected=['exercise','map','claim','repair']
  s.config.exercise.fleet=3
  s.config.map={fleet:4,code:'3-4',nodes:4,detour:true,formation:'单横阵',count:2}
  s.exitGame=true
  const payload=decode(await LadyShare.make(s))
  assert.equal(payload.rn,'国服')
  assert.equal(payload.cn,'安卓端')
  assert.deepEqual(Object.keys(payload).sort(),['cn','rn','t'])
  assert.deepEqual(payload.t.map(t=>t.tn),['自动演习','自动出征Lite','结束前任务'])
  assert.ok(payload.t.every(t=>t.e===true))
  assert.equal(payload.t[0].ov.演习编队.c,'第三编队')
  const map=payload.t[1].ov
  assert.equal(map.选择章节.c,'第三章')
  assert.equal(map.选择关卡.c,'第四关')
  assert.equal(map.战斗迂回.v,true)
  assert.equal(map.战斗迂回失败后重开.v,false)
  assert.equal(map.战斗阵型.c,'单横阵')
  assert.deepEqual(map.战斗指定次数,{t:'in',v:{战斗指定次数:'2'}})
  assert.equal(map.简化战斗无限次数.v,false)
  assert.equal(map['船舱满后操作（危险功能）'].c,'停止')
  assert.equal(payload.t[2].ov.结束后关闭游戏.v,false)
  assert.equal(payload.t[2].ov.自动入浴.v,true)
  assert.equal(payload.t[2].ov.自动领取任务奖励.v,true)
})
test('share on Android WebViews without CompressionStream is valid',async()=>{
  const real=global.CompressionStream
  try{
    global.CompressionStream=undefined
    const s=Lex.create();s.selected=['decisive','battle','build','repair']
    s.config.decisive.stage='E5';s.config.decisive.count=2
    s.config.battle.core='战列';s.config.battle.hard=true;s.config.battle.count=5
    const tasks=decode(await LadyShare.make(s)).t
    assert.equal(tasks[0].ov.战役选择关卡.c,'战列改造核心-丹麦海峡海战')
    assert.equal(tasks[0].ov.战役困难难度.v,true)
    assert.equal(tasks[0].ov.战役次数.v.战役次数,'5')
    assert.equal(tasks[1].ov.使用批量建造十连.v,false)
    assert.equal(tasks[2].ov.决战选择关卡.c,'E5')
    assert.equal(tasks[2].ov.决战指定次数.v.决战指定次数,'2')
    assert.equal(tasks[2].ov['决战船舱满自动拆船（危险功能）'].v,false)
    assert.equal(tasks[3].ov.自动领取任务奖励.v,false)
  }finally{global.CompressionStream=real}
})
