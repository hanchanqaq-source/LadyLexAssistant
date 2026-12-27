"""Validate first. Only the local, pinned MRA resource describes runnable operations."""
from copy import deepcopy
from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MRA = ROOT / 'runtime' / 'MRA'
NUM = '零一二三四五六七八九十'
CORES = dict(zip('驱逐 巡洋 战列 航母 潜艇'.split(), '纳尔维克海战 马塔潘角海战 丹麦海峡海战 珊瑚海海战 海峡伏击战'.split()))
FORM = ('单纵阵','复纵阵','轮型阵','梯形阵','单横阵')
SESSION_MINUTES = (45, 120, 240, 480)
RECIPES = dict(low=(30,30,60,30),small=(120,30,120,30),medium=(400,30,500,201),
               large=(500,30,600,201),carrier=(500,30,600,300),missile=(301,130,301,200))
LABELS = dict(expedition='收发远征', exercise='本轮演习', battle='历史战役', map='常规出征',
              decisive='舰队决战', build='建造', claim='领取任务奖励', repair='入浴修理', finish='港区收尾')
MAPS = tuple(f'{c}-{s}' for c, n in enumerate([5,6,4,4,5,4,5,5,5],1) for s in range(1,n+1))
TEAM = dict(fleet=(1,2,3,4), formation=FORM)
RULES = {
    'expedition':{}, 'exercise':TEAM, 'repair':{}, 'claim':{},
    'battle':dict(core=tuple(CORES),count=range(1,9),hard=(False,True),formation=FORM),
    'build':dict(count=range(1,5),recipe=tuple(RECIPES)),
    'map':dict(**TEAM,code=MAPS,count=range(1,21),nodes=range(1,7),detour=(False,True)),
    'decisive':dict(stage=('E4','E5','E6'),count=range(1,4),kearsarge=(True,False))
}


def validate(plan):
    if (type(plan) is not dict or set(plan)-{'fastBudget','buildReserve','rotation','collect','sessionMinutes'} != {'items','exitGame'} or type(plan['exitGame']) is not bool
            or type(plan['items']) is not list or not (0 if 'collect' in plan else 1) <= len(plan['items']) <= len(RULES)):
        raise ValueError('请选择要执行的任务')
    if 'sessionMinutes' in plan and (type(plan['sessionMinutes']) is not int or plan['sessionMinutes'] not in SESSION_MINUTES):
        raise ValueError('本轮执行时限无效')
    if 'collect' in plan and (plan['collect'] not in (['sign'],['mail'],['sign','mail']) or 'rotation' in plan or plan['exitGame']):
        raise ValueError('请确认签到和邮件，领取后请手动核对结果')
    result = {}
    for item in plan['items']:
        if type(item) is not dict or type(item.get('kind')) is not str:
            raise ValueError('任务格式不正确')
        kind = item['kind']
        if kind not in RULES or kind in result or set(item)-{'kind'}-RULES[kind].keys():
            raise ValueError('存在重复或不支持的任务选项')
        if kind == 'map' and 'code' not in item:
            raise ValueError('请选择常规海域')
        chosen = {}
        for key, choices in RULES[kind].items():
            val = item.get(key,choices[0])
            if type(val) is not type(choices[0]) or val not in choices:
                raise ValueError(f'{LABELS[kind]}的选项无效，检查次数和关卡')
            chosen[key] = val
        result[kind] = chosen
    if 'fastBudget' in plan and ('decisive' not in result or type(plan['fastBudget']) is not int or not 0<=plan['fastBudget']<=12):
        raise ValueError('决战快修预算无效')
    if 'buildReserve' in plan and ('build' not in result or type(plan['buildReserve']) is not int or not 1<=plan['buildReserve']<=9999999):
        raise ValueError('舰船蓝图保留数量无效')
    if 'rotation' in plan:
        rotation=plan['rotation']
        if type(rotation) is not dict or set(rotation)!={'fleets','startAt','until'}:
            raise ValueError('轮换设置不完整')
        fleets=rotation['fleets']
        if (set(result)!={'map'} or plan['exitGame'] or result['map']['nodes']<2
                or result['map']['code'].startswith('1-') or result['map']['code']=='5-5'
                or type(fleets) is not list or not 1<=len(fleets)<=4
                or not all(type(i) is int and 1<=i<=4 for i in fleets) or len(set(fleets))!=len(fleets)
                or result['map']['fleet']!=fleets[0] or type(rotation['startAt']) is not int
                or type(rotation['until']) is not int or not 0<=rotation['startAt']<rotation['until']<=8*10**12):
            raise ValueError('请核对打捞轮换、时限与已选编队')
    return {k:result[k] for k in RULES if k in result}


@dataclass
class Job:
    label: str
    entry: str
    pipeline: dict
    name: str
    options: dict
    build_reserve: int = 1


@lru_cache(maxsize=1)
def resources():
    tasks, options = {}, {}
    for path in sorted((MRA/'resource/tasks').glob('*.json')):
        spec = json.loads(path.read_text('utf-8'))
        tasks.update((task['name'],task) for task in spec['task'])
        options.update(spec.get('option',{}))
    if not tasks:
        raise ValueError('本机缺少 MRA v3.2.7 运行组件')
    return tasks,options


def merge(base, extra):
    for k,v in extra.items():
        if isinstance(v,dict) and isinstance(base.get(k),dict):
            merge(base[k],v)
        else:
            base[k] = deepcopy(v)


def compile_job(label, name, choices):
    tasks,options = resources()
    task = tasks[name]
    output = deepcopy(task.get('pipeline_override',{}))
    used = set()

    def include(field):
        option = options[field]
        used.add(field)
        value = choices[field]
        if option.get('type') == 'input':
            inp, = option['inputs']
            if inp['pipeline_type'] != 'int' or type(value) != int:
                raise ValueError('不支持自定义输入')
            raw = json.dumps(option['pipeline_override'],ensure_ascii=False)
            marker = '"{' + inp['name'] + '}"'
            if marker not in raw:
                raise ValueError('次数选项与资源版本不匹配')
            merge(output,json.loads(raw.replace(marker,str(value))))
        else:
            case, = (c for c in option['cases'] if c['name'] == value)
            merge(output,case.get('pipeline_override',{}))
            for suboption in case.get('option',[]):
                include(suboption)

    for key in task.get('option',[]):
        include(key)
    if set(choices) != used:
        raise ValueError('执行组件与选项不匹配，请检查版本')
    # No reconnect, scrapping, enhancement, closing or paid build shortcuts.
    for key in ('重新连接','开始拆船','开始强化','点击快速建造','点击批量建造按钮'):
        output.setdefault(key,{})['enabled'] = False
    return Job(label,task['entry'],output,name,choices)


def toggle(value):
    return 'Yes' if value else 'No'


def compile_plan(plan):
    actions = validate(plan)
    if 'rotation' in plan:
        fleets=plan['rotation']['fleets']
        jobs=[]
        for index in range(actions['map']['count']):
            team=fleets[index%len(fleets)]
            one=dict(actions['map'],kind='map',fleet=team,count=1)
            job,=compile_plan(dict(items=[one],exitGame=False))
            job.label+=f' · 第 {team} 队 · 第 {index+1} 轮'
            jobs.append(job)
        return jobs
    jobs = []
    for kind, a in actions.items():
        label = LABELS[kind]
        team = '第' + NUM[a.get('fleet',1)] + '编队'
        if kind == 'expedition':
            jobs.append(compile_job(label,'自动远征',{'远征等待模式':'No','强制启动远征':'No'}))
        elif kind == 'exercise':
            jobs.append(compile_job(label,'自动演习',{'演习编队':team,'演习选择阵型':a['formation'],'演习刷新策略':'不刷新'}))
        elif kind == 'battle':
            core = a['core']
            jobs.append(compile_job(label+' · '+core,'自动战役',{
                '战役困难难度':toggle(a['hard']),'战役选择关卡':core+'改造核心-'+CORES[core],
                '战役选择阵型':a['formation'],'战役大破/中破舰船处理':'存在中破终止战斗',
                '战役打完次数':'No','战役次数':a['count']}))
        elif kind == 'build':
            materials=dict(zip(('燃料','弹药','钢材','铝材'),map(str,RECIPES[a['recipe']])))
            jobs.append(compile_job(label,'自动造船',{
                **materials,'造满空位':'No','建造次数':a['count'],
                '若无空位使用快速建造工具':'No','使用批量建造十连':'No','建造船舱满拆船（危险功能）':'No'}))
            jobs[-1].build_reserve=plan.get('buildReserve',1)
        elif kind == 'map':
            c,s = map(int,a['code'].split('-'))
            settings = {
                '选择章节':'第'+NUM[c]+'章','选择关卡':'第'+NUM[s]+'关','选择编队':team,
                '使用预设编队':'不使用','简化战斗无限次数':'No','战斗指定次数':a['count'],
                '战斗自动补给':'Yes','战斗大破/中破舰船处理':'存在中破终止战斗',
                '船舱满后操作（危险功能）':'停止','战斗使用军阶buff':'不使用',
                '简化战斗节点数':str(a['nodes']),'简化战斗索敌失败重开':'No',
                '战斗检测目标舰种1':'No','战斗迂回':toggle(a['detour']),
                '战斗阵型':a['formation'],'最终节点强制梯形阵':'No','战斗追击':'夜战追击'}
            if a['detour']:
                settings['战斗迂回失败后重开'] = 'No'
            jobs.append(compile_job(label+' · '+a['code'],'自动出征Lite',settings))
        elif kind == 'decisive':
            jobs.append(compile_job(label+' · '+a['stage'],'自动决战',{
                '决战选择关卡':a['stage'],'第一关指定开局潜艇':'No','第二关指定开局潜艇':'No',
                '决战打完次数':'No','决战指定次数':a['count'],'决战船舱满自动拆船（危险功能）':'No',
                '决战使用奇尔沙治':toggle(a['kearsarge'])}))
    if 'repair' in actions or 'claim' in actions:
        jobs.append(compile_job('、'.join(LABELS[k] for k in ('repair','claim') if k in actions),
            '结束前任务',{'自动入浴':toggle('repair' in actions),'自动领取任务奖励':toggle('claim' in actions),
                          '拆船与强化（危险功能）':'关','结束后关闭游戏':'No'}))
    return jobs
