"""The desktop bridge is one local JSON request per short-lived child process."""
import time
from . import device
from .plan import compile_plan

SCHEMA = {'status':set(),'open':set(),'check':set(),'scan':set(),'tour':{'confirmed'},'exit':{'confirmed'},
          'supplies':{'confirmed'},'shelf':{'confirmed'},'preview':{'plan'},'run':{'plan','confirmed'}}


def parse(data):
    if not isinstance(data,dict) or type(data.get('cmd')) is not str or data['cmd'] not in SCHEMA:
        raise ValueError('不支持的操作')
    cmd=data['cmd']
    if set(data) != {'cmd'}|SCHEMA[cmd]:
        raise ValueError('操作参数不完整')
    if 'confirmed' in data and data['confirmed'] is not True:
        raise ValueError('请先确认本轮操作')
    return cmd


def dispatch(data,emit):
    cmd=parse(data)
    if cmd in ('preview','run'):
        jobs=compile_plan(data['plan'])
        if cmd=='preview':
            labels=[j.label for j in jobs]+[{'sign':'签到','mail':'领取全部邮件附件'}[v] for v in data['plan'].get('collect',[])]
            emit('preview',' → '.join(labels))
            return
    if cmd=='status':
        emit('device',device.probe())
        return
    if cmd=='open':
        message=device.open_game()
        emit('info',message)
        if message=='正在启动专用实例':
            for _ in range(70):
                time.sleep(1.5)
                current=device.info()
                if not device.bound_to_device(current):
                    raise ValueError('专用实例发生变化，已停止')
                if current.get('is_android_started'):
                    emit('info',device.open_game())
                    break
            else:
                raise ValueError('模拟器启动超时，请在启动后重试')
        for _ in range(8):
            status=device.probe(connect=True)
            if status['state'] in ('front','missing'):
                break
            time.sleep(1)
        emit('device',status)
        return
    if cmd=='exit':
        emit('info',device.exit_game())
        emit('device',device.probe())
        return
    status=device.probe(connect=True)
    emit('device',status)
    if status['state']!='front':
        raise ValueError(status['text']+'，请先打开游戏')
    from . import engine
    if cmd=='scan':
        emit('recognition',engine.scan())
    elif cmd=='tour':
        engine.tour(emit)
    elif cmd=='supplies':
        engine.tour(emit,supplies=True)
    elif cmd=='shelf':
        engine.shelf(emit)
    elif cmd=='check':
        guard=engine.Guard()
        ok=engine.check_port(engine.connect(guard),guard)
        if not ok:
            raise ValueError('未看到母港的「出征」，请先完成登录并关闭弹窗')
        emit('port','已识别母港，未发送点击')
    elif cmd=='run':
        engine.execute(jobs,emit,data['plan']['exitGame'],data['plan'].get('fastBudget',0),
                       data['plan'].get('rotation'),data['plan'].get('collect',[]),data['plan'].get('sessionMinutes',45))
