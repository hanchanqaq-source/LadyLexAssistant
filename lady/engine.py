"""Isolated MAA adapter. Screens live in RAM. Only taps and swipes are implemented."""
import struct
import re
import subprocess
import time

import numpy as np
from maa.context import ContextEventSink, NotificationType
from maa.controller import CustomController
from maa.custom_action import CustomAction
from maa.define import LoggingLevelEnum
from maa.resource import Resource
from maa.tasker import Tasker

from . import device
from .plan import SESSION_MINUTES
from .plan import MRA


class Abort(ValueError):
    pass


class ResetBattleNotice(CustomAction):
    def run(self,context,argv):
        # The only hit counter reset by the selected MRA v3.2.7 tasks is its
        # once-per-battle information message. Never clear task repetition limits.
        context.clear_hit_count('识别战斗优劣')
        return True


def load_resources():
    # Do not initialize the toolkit's persisted debug profile. It can override
    # defaults from previous sessions and enable automatic image/text logs.
    Tasker.set_stdout_level(LoggingLevelEnum.Off)
    Tasker.set_recording(False)
    Tasker.set_save_draw(False)
    Tasker.set_save_on_error(False)
    Tasker.set_debug_mode(False)
    res = Resource()
    res.set_cpu()
    # Native AgentServer and the in-process SDK use different DLL bindings.
    # Keep the informational node's unconditional hit without logging OCR.
    if not (res.register_custom_action('clear_node_hit',ResetBattleNotice()) and
            res.post_bundle(MRA/'resource').wait().succeeded and
            res.override_pipeline({'识别战斗优劣':{'recognition':'DirectHit'}})):
        raise Abort('识别组件未能加载，请检查安装目录')
    return res


def decode(raw):
    if len(raw) < 16:
        raise ValueError('模拟器没有返回画面')
    w,h,fmt = struct.unpack_from('<3I',raw)
    offset = len(raw)-w*h*4
    if fmt not in (1,2) or offset not in (12,16) or not (640 <= h <= 2160) or abs(w/h-16/9) > 0.018:
        raise ValueError('需要横屏 16∶9 画面，建议 1920 × 1080')
    rgba = np.frombuffer(raw,dtype=np.uint8,offset=offset).reshape(h,w,4)
    return np.ascontiguousarray(rgba[:,:,2::-1])


def grab():
    data = subprocess.check_output([device.ADB,'-s',device.SERIAL,'exec-out','screencap'],
                                    timeout=7,creationflags=device.QUIET,stderr=subprocess.DEVNULL)
    return decode(data)


def sortie_supply(bgr):
    """Regular-sortie cards. -1 unknown, 0 ready, 1..6 supply, 7..12 HP."""
    h,w=bgr.shape[:2]
    if h<640 or abs(w/h-16/9)>.018:
        return -1
    # Read the green HP band separately. A full band can accompany empty fuel.
    # Require two blue cells on both gauges. Empty formation slots have no band.
    seen=False
    for i in range(6):
        off=223*i
        def area(x,y,dx,dy):
            return bgr[round(y*h/1080):round((y+dy)*h/1080),
                       round((x+off)*w/1920):round((x+off+dx)*w/1920)].astype(np.int16)
        b,g,r=area(101,638,186,12).transpose(2,0,1)
        health=((g>r+25)&(g>b+12)&(g>120)).mean()
        if health<.5:
            # Repairing ships still display fuel and ammo. The pale label panel
            # also distinguishes a depleted ship from a genuinely empty slot.
            panel=area(100,685,96,72)
            b,g,r=area(211,700,10,12).transpose(2,0,1)
            blue=((b>r+56)&(b>g+10)&(b>136)).mean()
            if health>=.12 or blue>=.39 or (panel.min(axis=2)>170).mean()>.45:
                return i+7
            if not i:
                return -1
            continue
        seen=True
        for y in (700,739):
            for x in (211,228):
                b,g,r=area(x,y,10,12).transpose(2,0,1)
                if ((b>r+56)&(b>g+10)&(b>136)).mean()<.39:
                    return i+1
    return 0 if seen else -1


class Guard:
    def __init__(self,check=device.require_game, send=device.shell, report=lambda s:None,session_minutes=45,progress=lambda:None):
        if type(session_minutes) is not int or session_minutes not in SESSION_MINUTES:
            raise Abort('本轮执行时限无效')
        self.session_minutes = session_minutes
        self.check = check
        self._send = send
        self.report = report
        self.error = None
        self.active = False
        self.size = None
        self.inputs = 0
        self.fast_budget = 0
        self.build_budget = 0
        self.sortie_supply = -1
        self.started = time.monotonic()
        self.deadline = self.started+session_minutes*60
        self._progress = progress
        self._health_at = self.started

    def observed(self):
        """Notify the host of actual foreground work, never a polling timer alone."""
        now = time.monotonic()
        if now-self._health_at >= 20:
            self._health_at = now
            self._progress()

    def abort(self,reason):
        self.active = False
        if not self.error:
            self.error = reason

    def ensure(self):
        if time.monotonic() > self.deadline:
            self.abort(f'已达到本轮 {self.session_minutes} 分钟保护时限')
        if self.error:
            raise Abort(self.error)

    def capture(self,frame=grab):
        # A slow emulator may time out while streaming a frame. Only retry
        # the read, with a fresh foreground check. Never replay a gesture.
        for attempt in range(2):
            self.ensure()
            self.check()
            try:
                img=frame()
            except subprocess.TimeoutExpired as exc:
                if attempt:
                    raise Abort('连续两次读屏超时，已停止，请检查模拟器') from exc
                continue
            self.check()
            self.ensure()
            self.observed()
            return img

    def send(self,mode,*points):
        try:
            self.ensure()
            if not self.active or mode not in ('tap','swipe'):
                raise Abort('未通过母港确认，已锁定操作')
            if self.inputs >= 2400:
                raise Abort('已达到本轮操作上限')
            if self.size:
                w,h = self.size
                for x,y in zip(points[0::2],points[1::2]):
                    if not (0 <= x < w and 0 <= y < h):
                        raise Abort('坐标越界，已停止')
            self.check()
            self.ensure()
            self.inputs += 1
            self._send('input',mode,*map(str,points))
            return True
        except Exception as exc:
            self.abort(str(exc) if isinstance(exc,ValueError) else '发送操作失败')
            raise Abort(self.error) from exc


class Controller(CustomController):
    def __init__(self,guard,frame=grab):
        self.guard,self.frame=guard,frame
        super().__init__()

    def connect(self):
        try:
            self.guard.check()
            return True
        except Exception as exc:
            self.guard.abort(str(exc))
            return False

    def get_features(self):
        return 0

    def request_uuid(self):
        return 'LadyLex-local-0'

    def screencap(self):
        self.guard.sortie_supply=-1
        try:
            img = self.guard.capture(self.frame)
            size = (img.shape[1],img.shape[0])
            if self.guard.size and self.guard.size != size:
                raise Abort('画面尺寸发生变化，已暂停')
            self.guard.size = size
            if self.guard.active:
                self.guard.sortie_supply=sortie_supply(img)
            return img
        except Exception as exc:
            self.guard.abort(str(exc) if isinstance(exc,ValueError) else '读取游戏画面失败')
            # Native callback needs an ndarray even during post_stop(). No stale frame.
            w,h = self.guard.size or (1280,720)
            return np.zeros((h,w,3),dtype=np.uint8)

    def _invoke(self,method,*args):
        try:
            return self.guard.send(method,*args)
        except Abort:
            return False

    def click(self,x,y):
        return self._invoke('tap',x,y)

    def swipe(self,x1,y1,x2,y2,duration):
        return self._invoke('swipe',x1,y1,x2,y2,max(1,min(duration,5000)))

    def rejected(self,*args):
        self.guard.abort('请求了计划外的控制方式，已停止')
        return False

    start_app = stop_app = click_key = input_text = key_down = key_up = rejected
    touch_down = touch_move = touch_up = scroll = relative_move = rejected

    def shell(self,*args):
        self.rejected()
        return None


class NodeWatch(ContextEventSink):
    """No OCR content is returned to the local client. Only fixed resource node names."""
    def __init__(self,guard):
        super().__init__()
        self.guard=guard
        self.recent=''

    def inspect(self,name):
        if name in ('建造解装','决战解装','战斗船舱满','决战船舱满退出'):
            self.guard.abort('船舱已满，请手动整理')
        elif name in ('战役修理检测中破','战役修理检测大破','战斗修理检测中破','战斗修理检测大破'):
            self.guard.abort('发现中破或大破，请手动检查舰队')
        elif name in ('任务出错','重新连接','决战异常报错退出','放弃撤退'):
            self.guard.abort('页面异常，请核实游戏进度')
        elif name.startswith(('拆船','强化','开始拆船','开始强化','点击快速建造','点击批量建造','批量建造','战役快速修理','战斗快速修理')):
            self.guard.abort('拦截计划外操作')

    def on_node_recognition(self,context,noti_type,detail):
        if noti_type == NotificationType.Succeeded:
            self.inspect(detail.name)

    def on_node_action(self,context,noti_type,detail):
        if noti_type == NotificationType.Starting:
            self.inspect(detail.name)
            if self.guard.active and detail.name in ('点击开始建造','点击建造按钮'):
                if self.guard.build_budget<=0:
                    self.guard.abort('未授权建造或本轮次数已用完，已停止')
                    return
                if detail.name=='点击建造按钮':
                    self.guard.build_budget-=1
                    self.guard.report(f'本轮剩余建造次数 {self.guard.build_budget}')
            if self.guard.active and detail.name=='战斗开始出征':
                slot=self.guard.sortie_supply
                self.guard.sortie_supply=-1
                if slot:
                    if slot>6:
                        self.guard.abort(f'第 {slot-6} 位耐久异常或正在修理，请核对或换舰')
                    else:
                        self.guard.abort((f'第 {slot} 位油弹不足或读数不清' if slot>0 else '未读到出征油弹')+'，请核对补给或换舰')
                    return
            if self.guard.active and re.fullmatch(r'决战(?:修理舰船|[中大]破修理BOSS)[2-4]?',detail.name):
                if self.guard.fast_budget<=0:
                    self.guard.abort('本轮快修额度已用完或未授权，已停止')
                    return
                self.guard.fast_budget-=1
                self.guard.report(f'快修已预扣 1 次，本轮剩余 {self.guard.fast_budget} 次')
            if self.guard.active and self.recent != detail.name:
                self.recent=detail.name
                self.guard.report(detail.name)


def wait_for(tasker,job,guard):
    try:
        while not job.done:
            guard.ensure()
            time.sleep(0.15)
        guard.ensure()
        return job.succeeded
    except BaseException:
        guard.active=False
        tasker.post_stop().wait()
        raise


def check_port(tasker,guard):
    guard.active = False
    # Restrict the only preflight node to OCR only. No fallback to login or app start.
    name='结束开始唤醒'
    safe = {name:dict(action='DoNothing',timeout=2600,next=[],on_error=[],post_wait_freezes=0)}
    return wait_for(tasker,tasker.post_task(name,safe),guard)


def screen_lines(hits):
    result=[]
    labels=set()
    reward=False
    for hit in hits:
        line=''.join(hit.text.split())
        if line=='登录奖励':
            reward=True
        elif re.search('登录|登入|验证码|账号|帐号|密码|隐私政策|用户协议|充值确认|实名认证|实名验证|付款码',line):
            raise Abort('账号、协议或支付界面不做识别，请回到游戏内的资料页')
        if hit.score>=.83:
            labels.add(line)
        if not line or hit.score<.53 or len(line)>86 or re.search(r'UID|用户ID|提督名|手机号|[0-9]{10,}|@',line,re.I):
            continue
        result.append(dict(text=line,score=round(hit.score,3),box=[int(x) for x in hit.box]))
    if reward:
        # Discard this entire navigation screen in continuous mode.
        if {'商城','活动','建造','图鉴','好友','战备券','战利品','登录奖励','升级奖励'}<=labels:
            return []
        raise Abort('账号、协议或支付界面不做识别，请回到游戏内的资料页')
    return result[:210]


def _read_lines(tasker,image):
    from maa.pipeline import JOCR
    height,width=image.shape[:2]
    job=tasker.post_recognition('OCR',JOCR(roi=(0,0,width,height),threshold=.53),image).wait()
    result=job.get()
    hits=[hit for node in result.nodes if node.recognition for hit in node.recognition.all_results] if result else []
    return screen_lines(hits)


def scan_frame(tasker,image):
    from . import cards, trophies
    height,width=image.shape[:2]
    lines=_read_lines(tasker,image)
    frame=dict(width=width,height=height,lines=lines)
    grid=cards.read(image,lines,lambda strip:_read_lines(tasker,strip))
    if grid is not None:
        frame['cards']=grid
    loot=trophies.read(image,lines)
    if loot is not None:
        frame['loot']=loot
    return frame


def guarded_io(tasker,guard):
    def read():
        image=guard.capture(grab)
        size=(image.shape[1],image.shape[0])
        if guard.size and guard.size!=size:
            raise Abort('画面尺寸发生变化，已停止')
        guard.size=size
        result=scan_frame(tasker,image)
        guard.check()
        guard.ensure()
        return result,image
    def send(mode,*points):
        guard.active=True
        try:
            guard.send(mode,*points)
        finally:
            guard.active=False
    return read,send


def tour(emit,*,supplies=False):
    from .inspection import inspect, TourPaused
    guard=Guard(progress=lambda:emit('heartbeat',''))
    tasker=connect(guard)
    read,send=guarded_io(tasker,guard)
    pages=[]
    try:
        def report(message):
            emit('step',message)
        inspect(lambda:read()[0],send,pages,report,supplies=supplies)
        if supplies:
            from .repair import inspect_stock
            inspect_stock(read,send,pages,report)
    except TourPaused as exc:
        if not pages:
            raise
        emit('info',str(exc)+'，仅返回已核实的页面')
    finally:
        if pages:
            emit('recognition',pages)


def shelf(emit):
    from . import trophies
    guard=Guard(progress=lambda:emit('heartbeat',''))
    read,send=guarded_io(connect(guard),guard)
    pages=[]
    try:
        message=trophies.inspect(read,send,pages,lambda text:emit('step',text))
        emit('info',message)
    finally:
        if pages:
            emit('recognition',pages)


def scan():
    guard=Guard()
    tasker=connect(guard)
    frame=guard.capture(grab)
    result=scan_frame(tasker,frame)
    guard.check()
    return result


def connect(guard):
    guard.check()
    res=load_resources()
    screen=Controller(guard)
    screen.set_screenshot_target_short_side(720)
    if not screen.post_connection().wait().succeeded:
        raise Abort(guard.error or '仅能连接已绑定的专用模拟器')
    tasker=Tasker()
    if not tasker.bind(res,screen) or not tasker.inited:
        raise Abort('识别组件未就绪')
    tasker.add_context_sink(NodeWatch(guard))
    return tasker


def check_rotation(rotation,guard,report,clock=time.time,pause=time.sleep):
    if not rotation:
        return
    now=int(clock()*1000)
    start,end=rotation['startAt'],rotation['until']
    if start>now+(guard.session_minutes-30)*60000 or start>=end or end<=now or end>now+86400000:
        raise Abort('活动已结束或等待时间超出范围')
    if start>now:
        report('info','等待休整结束，保持游戏前台，随后重新检查母港')
    while start>now:
        guard.ensure()
        guard.check()
        guard.observed()
        pause(min(1,(start-now)/1000))
        now=int(clock()*1000)
    if now>=end:
        raise Abort('已过活动截止时间，本轮不再出征')


def split_finish(job):
    """Native repair owns the bath. Never repeat it through a generic finish job."""
    if job.options.get('自动入浴')!='Yes':
        return False,job
    if job.options.get('自动领取任务奖励')!='Yes':
        return True,None
    from .plan import compile_plan
    claim,=compile_plan({'items':[{'kind':'claim'}],'exitGame':False})
    return True,claim


def execute(jobs,report,exit_game=False,fast_budget=0,rotation=None,collect_items=(),session_minutes=45):
    guard=Guard(report=lambda node:report('node',node),session_minutes=session_minutes,
                progress=lambda:report('heartbeat',''))
    if type(fast_budget) is not int or not 0<=fast_budget<=12:
        raise Abort('快修上限无效')
    guard.fast_budget=fast_budget
    check_rotation(rotation,guard,report)
    report('info','校验实例与游戏画面')
    tasker=connect(guard)
    if jobs and not check_port(tasker,guard):
        raise Abort('没有识别到母港的「出征」，请手动登录并关掉弹窗')
    for i,job in enumerate(jobs):
        guard.ensure()
        if rotation:
            if i and not check_port(tasker,guard):
                raise Abort('轮换前未确认回港，已停止')
            check_rotation(rotation,guard,report)
        take_bath,job=split_finish(job)
        if take_bath:
            from . import repair
            read,send=guarded_io(tasker,guard)
            report('step','自然入浴与免费搓澡')
            repair.run(read,send,lambda line:report('node',line))
            report('done','浴场检查')
            if job is None:
                continue
        report('step',job.label)
        if job.name=='自动造船':
            from .inspection import blueprints
            read,send=guarded_io(tasker,guard)
            report('node','建造前再次核对舰船蓝图')
            stock=blueprints(lambda:read()[0],send)
            count=job.options['建造次数']
            if stock-count<job.build_reserve:
                report('info',f'现有蓝图 {stock} 张，需保留 {job.build_reserve} 张，已跳过建造')
                continue
            guard.build_budget=count
        guard.active=True
        try:
            if not wait_for(tasker,tasker.post_task(job.entry,job.pipeline),guard):
                raise Abort(job.label+'未正常结束，请检查游戏画面')
        finally:
            guard.active=False
            guard.build_budget=0
        report('done',job.label)
    if collect_items:
        from .collection import collect
        read,send=guarded_io(tasker,guard)
        report('step','只检查本轮勾选的签到和邮件')
        collect(collect_items,lambda:read()[0],lambda x,y:send('tap',x,y),lambda key:report('receipt',key))
    if exit_game:
        if not check_port(tasker,guard):
            raise Abort('未确认已回到母港，保留游戏窗口')
        report('info',device.exit_game())
    report('complete','流程已结束，请按游戏结果核对任务与掉落')
