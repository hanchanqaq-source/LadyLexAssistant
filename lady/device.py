"""Private, fixed MuMu player binding for this installation. No default ADB device."""
import json
from pathlib import Path
import re
import subprocess
from threading import Lock

CONFIG = Path(__file__).resolve().parents[1]/'.local'/'mumu.json'


def binding():
    try:
        data=json.loads(CONFIG.read_text('utf-8-sig'))
        path=Path(data['native'])
        if path.is_absolute() and type(data['created']) is int and data['created'] > 0:
            return path,data['created']
    except (OSError,TypeError,KeyError,ValueError):
        pass
    return CONFIG.parent/'unbound',None


NATIVE,CREATED = binding()
ADB = NATIVE/'adb.exe'
MANAGER = NATIVE/'MuMuManager.exe'
INDEX = '0'
PORT = 16384
SERIAL = '127.0.0.1:' + str(PORT)
PACKAGE = 'com.huanmeng.zhanjian2'
QUIET = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_lock = Lock()


def bound_to_device(info):
    return (CREATED is not None and isinstance(info,dict) and str(info.get('index')) == INDEX
            and info.get('created_timestamp') == CREATED and info.get('adb_port') == PORT
            and info.get('adb_host_ip','127.0.0.1') == '127.0.0.1' and info.get('error_code',0)==0)


def target_from_info(info):
    if not bound_to_device(info):
        raise ValueError('专用实例不匹配，已停止连接')
    if info.get('is_android_started') is not True:
        raise ValueError('请等待 0 号实例启动')
    return SERIAL


def focused(windows):
    current=[s.strip() for s in windows.splitlines() if s.lstrip().startswith('mCurrentFocus=')]
    return len(current)==1 and re.match(r'mCurrentFocus=Window\{[^}]*\su0 ' + re.escape(PACKAGE) + r'/',current[0]) is not None


def _cmd(*args, timeout=8):
    try:
        result = subprocess.run(args,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,
                                timeout=timeout,creationflags=QUIET)
    except subprocess.TimeoutExpired as exc:
        raise ValueError('MuMu 响应超时，请检查专用实例') from exc
    except OSError as exc:
        raise ValueError('找不到本机 MuMu 组件') from exc
    if result.returncode:
        raise ValueError('专用实例暂时没有响应')
    return result.stdout.decode('utf-8-sig','replace').strip()


def info():
    if CREATED is None:
        raise ValueError('尚未绑定本机专用实例，请查看使用说明')
    try:
        return json.loads(_cmd(MANAGER,'info','-v',INDEX))
    except json.JSONDecodeError as exc:
        raise ValueError('MuMu 实例信息不可用') from exc


def shell(*args):
    return _cmd(ADB,'-s',SERIAL,'shell',*args)


def foreground():
    return focused(shell('dumpsys','window','displays'))


def probe(connect=False):
    try:
        current = info()
        if not bound_to_device(current):
            raise ValueError('未找到绑定的 0 号实例')
        if not current.get('is_android_started'):
            return dict(state='booting' if current.get('is_process_started') else 'off',
                        text='启动中' if current.get('is_process_started') else '模拟器未启动')
        target_from_info(current)
        if connect:
            with _lock:
                _cmd(ADB,'connect',SERIAL)
        if not shell('pm','path',PACKAGE).startswith('package:'):
            return dict(state='missing',text='尚未安装国服版')
        if not foreground():
            return dict(state='idle',text='游戏未在前台')
        return dict(state='front',text='游戏在前台')
    except ValueError as err:
        return dict(state='offline',text=str(err))


def open_game():
    current = info()
    if not bound_to_device(current):
        raise ValueError('实例已改变，无法启动')
    if not current.get('is_process_started') and not current.get('is_android_started'):
        _cmd(MANAGER,'control','-v',INDEX,'launch',timeout=20)
        return '正在启动专用实例'
    target_from_info(current)
    status = probe(connect=True)
    if status['state'] == 'idle':
        _cmd(MANAGER,'control','-v',INDEX,'app','launch','-pkg',PACKAGE,timeout=15)
        return '正在打开战舰少女R'
    if status['state'] == 'front':
        return status['text']
    raise ValueError(status['text'])


def require_game():
    target_from_info(info())
    if not foreground():
        raise ValueError('游戏不在前台，已停止操作')


def exit_game():
    require_game()
    shell('am','force-stop',PACKAGE)
    return '已退出战舰少女R，MuMu 继续运行'
