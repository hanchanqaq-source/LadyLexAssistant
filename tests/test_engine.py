"""Run under runtime/MRA/python/python.exe. No device connection is made."""
import importlib.util
import struct
import subprocess
import unittest

from lady.plan import compile_plan
from pathlib import Path

MAA = importlib.util.find_spec('maa') is not None
if MAA:
    import numpy as np
    from maa.tasker import Tasker
    from lady.engine import (Controller,check_port,load_resources,decode,NodeWatch,
                             Abort,Guard,NotificationType)


@unittest.skipUnless(MAA, 'Use embedded Python to test the native engine')
class EngineTest(unittest.TestCase):
    def test_one_screenshot_retry_rechecks_game_and_never_repeats_input(self):
        events=[]
        good=np.full((720,1280,3),78,dtype=np.uint8)
        def slow():
            events.append('read')
            if events.count('read')==1:raise subprocess.TimeoutExpired('screencap',7)
            return good
        guard=Guard(check=lambda:events.append('check'),send=lambda *a:self.fail('unexpected input'))
        screen=Controller(guard,frame=slow)
        self.assertIs(screen.screencap(),good)
        self.assertEqual(events.count('read'),2)
        self.assertIn('check',events[2:events.index('read',2)])
        self.assertIsNone(guard.error)
        self.assertEqual(guard.inputs,0)
        events.clear()
        def drift():
            if events:raise Abort('已离开游戏')
        guard=Guard(check=drift)
        self.assertFalse(Controller(guard,frame=slow).screencap().any())
        self.assertEqual(events.count('read'),1)
        self.assertTrue(guard.error)
        events.clear()
        def unavailable():
            events.append('read')
            raise subprocess.TimeoutExpired('screencap',7)
        guard=Guard(check=lambda:None)
        self.assertFalse(Controller(guard,frame=unavailable).screencap().any())
        self.assertEqual(len(events),2)
        self.assertTrue(guard.error)
    def test_extended_wait_is_bounded_by_session_and_event(self):
        from lady.engine import check_rotation
        g=Guard(check=lambda:None,session_minutes=120)
        self.assertAlmostEqual(g.deadline-g.started,7200)
        with self.assertRaises(Abort):Guard(session_minutes=800)
        now=[100]
        def tick(seconds):now[0]+=seconds
        check_rotation(dict(startAt=3700000,until=6000000),g,lambda *x:None,lambda:now[0],tick)
        self.assertEqual(now[0],3700)
        for start,end in [(5800000,6000000),(2500000,1500000)]:
            with self.assertRaises(Abort):
                check_rotation(dict(startAt=start,until=end),g,lambda *x:None,lambda:100,tick)

    def test_rotation_wait_rechecks_foreground_and_deadline(self):
        from lady.engine import check_rotation
        now=[10]
        checked=[]
        wait=dict(startAt=13000,until=24000)
        guard=Guard(check=lambda:checked.append(now[0]))
        def tick(dt):now[0]+=dt
        check_rotation(wait,guard,lambda *x:None,lambda:now[0],tick)
        self.assertEqual(checked,[10,11,12])
        with self.assertRaises(Abort):check_rotation(wait,guard,lambda *x:None,lambda:25,tick)
        with self.assertRaises(Abort):check_rotation(dict(startAt=1200000,until=1500000),guard,lambda *x:None,lambda:10,tick)
        guard.abort('离开游戏')
        with self.assertRaises(Abort):check_rotation(wait,guard,lambda *x:None,lambda:10,tick)
    def test_only_budgeted_decisive_repairs_are_allowed_once_per_action(self):
        from types import SimpleNamespace
        for cap in (0,2):
            guard=Guard(check=lambda:None,send=lambda *args:None)
            guard.active=True
            guard.fast_budget=cap
            watch=NodeWatch(guard)
            for i in range(cap+1):
                detail=SimpleNamespace(name=('决战修理舰船','决战大破修理BOSS2','决战中破修理BOSS4')[i])
                watch.on_node_recognition(None,NotificationType.Succeeded,detail)
                self.assertEqual(guard.fast_budget,cap-i)
                watch.on_node_action(None,NotificationType.Starting,detail)
                self.assertEqual(guard.active,i<cap)
            self.assertIn('快修',guard.error)
            self.assertEqual(guard.fast_budget,0)
    @classmethod
    def setUpClass(cls):
        cls.res = load_resources()

    def test_debug_file_not_written_with_legacy_toolkit_settings(self):
        # A previous SDK setup may have enabled disk logging. The read-only
        # check must never append game or OCR diagnostics to that profile.
        log=Path('.local/engine/debug/maafw.log')
        before=log.stat().st_size if log.exists() else 0
        probe="from lady.engine import load_resources; r=load_resources(); print(len(r.node_list))"
        import sys
        subprocess.run([sys.executable,'-X','utf8','-c',probe],check=True,timeout=20,capture_output=True)
        self.assertEqual(log.stat().st_size if log.exists() else 0,before)

    def test_real_pipeline_accepted_for_every_operation(self):
        for item in [dict(kind=x) for x in ['battle','exercise','repair','expedition','claim','build']] + [
                dict(kind='map',code='3-4',count=3,detour=True,nodes=3),dict(kind='map',code='9-5',nodes=6),
                dict(kind='decisive',stage='E4'),dict(kind='decisive',stage='E5'),dict(kind='decisive',stage='E6')]:
            with self.subTest(item=item):
                job, = compile_plan(dict(exitGame=False,items=[item]))
                self.assertIn(job.entry,self.res.node_list)
                self.assertTrue(self.res.override_pipeline(job.pipeline))

    def test_native_natural_repair_and_optional_claim_run_separately(self):
        from lady.engine import split_finish
        for kinds,result in [(['repair'],[True,False]),(['claim'],[False,True]),
                             (['repair','claim'],[True,True]),(['map'],[False,True])]:
            job,=compile_plan(dict(exitGame=False,items=[dict(kind=k,code='1-1') if k=='map' else dict(kind=k) for k in kinds]))
            take_bath,remaining=split_finish(job)
            self.assertEqual([take_bath,remaining is not None],result)
            if remaining:
                self.assertNotEqual(remaining.options.get('自动入浴'),'Yes')
                if 'claim' in kinds:
                    self.assertEqual(remaining.options['自动领取任务奖励'],'Yes')

    def test_frames_bgr_and_reject_bad_or_vertical_frame(self):
        src = struct.pack('<4I',1280,720,1,0)+bytes([9,80,120,255])*(1280*720)
        self.assertEqual(decode(src)[0,0].tolist(),[120,80,9])
        for raw in [src[:-5],b'',struct.pack('<4I',720,1280,1,0)+src[16:],src[:8]+b'\0'*4+src[12:]]:
            with self.assertRaises(ValueError):
                decode(raw)

    def test_no_actions_until_verified_port_every_click_checks_foreground(self):
        events = []
        def fg():
            if len(events)>0:
                raise ValueError("switched")
        guard = Guard(check=fg, send=lambda *args:events.append(args))
        with self.assertRaises(Abort):
            guard.send('tap',1,2)
        self.assertEqual(events,[])
        guard = Guard(check=fg, send=lambda *args:events.append(args))
        guard.active=True
        guard.send('tap',10,20)
        with self.assertRaises(Abort):
            guard.send('tap',10,22)
        self.assertEqual(events,[('input','tap','10','20')])
        self.assertFalse(guard.active)

    def test_abort_on_ship_capacity_or_damage_not_task_success(self):
        for key in ['战斗船舱满','决战解装','建造解装','任务出错','战斗修理检测大破','战役修理检测中破']:
            guard=Guard()
            guard.active=True
            NodeWatch(guard).on_node_action(None,NotificationType.Starting,type('Node',(),dict(name=key)))
            self.assertFalse(guard.active)
            self.assertTrue(guard.error)

    def test_ocr_on_blank_screen_never_sends_an_input(self):
        events = []
        guard = Guard(check=lambda:None,send=lambda *args:events.append(args))
        screen = Controller(guard,frame=lambda:np.full((720,1280,3),80,dtype=np.uint8))
        self.assertTrue(screen.post_connection().wait().succeeded)
        tasker=Tasker()
        self.assertTrue(tasker.bind(self.res,screen))
        self.assertFalse(check_port(tasker,guard))
        self.assertFalse(guard.active)
        self.assertEqual(events,[])

    def test_ocr_accepts_port_text_without_acting(self):
        # Render only the two test characters, never a game login or account.
        cmd = """
        Add-Type -AssemblyName System.Drawing
        $b = New-Object Drawing.Bitmap(72,38)
        $g = [Drawing.Graphics]::FromImage($b)
        $g.Clear([Drawing.Color]::Black)
        $font=New-Object Drawing.Font('Microsoft YaHei',19)
        $g.DrawString('出征',$font,[Drawing.Brushes]::White,4,0)
        $pixels=foreach($y in 0..37){foreach($x in 0..71){$b.GetPixel($x,$y).R}}
        [Convert]::ToBase64String([byte[]]$pixels)
        """
        import base64
        mask=base64.b64decode(subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command',cmd]))
        img=np.zeros((720,1280,3),dtype=np.uint8)
        img[661:699,1198:1270,:]=np.frombuffer(mask,dtype=np.uint8).reshape((38,72,1))
        events=[]
        guard=Guard(check=lambda:None,send=lambda *args:events.append(args))
        screen=Controller(guard,frame=lambda:img)
        self.assertTrue(screen.post_connection().wait().succeeded)
        tasker=Tasker()
        self.assertTrue(tasker.bind(self.res,screen))
        self.assertTrue(check_port(tasker,guard))
        self.assertFalse(guard.active)
        self.assertEqual(events,[])
        from lady.engine import scan_frame
        result=scan_frame(tasker,img)
        self.assertTrue(any('出征' in r['text'] for r in result['lines']))
        self.assertEqual(result['width'],1280)
        self.assertEqual(events,[])

    def test_recognizer_does_not_forward_sensitive_screen_or_low_confidence(self):
        from lady.engine import screen_lines
        from types import SimpleNamespace
        def hit(text,score=.99):return SimpleNamespace(text=text,score=score,box=[2,8,30,16])
        self.assertEqual(screen_lines([hit('远征'),hit('模糊',.22)])[0]['text'],'远征')
        self.assertEqual(len(screen_lines([hit('远征'),hit('模糊',.22)])),1)
        for phrase in ['账号登录','短信验证码','请输入密码','充值确认','用户协议与隐私政策']:
            with self.assertRaises(ValueError):screen_lines([hit('远征'),hit(phrase)])

    def test_capacity_event_is_delivered_by_real_engine(self):
        events=[]
        guard=Guard(check=lambda:None,send=lambda *args:events.append(args))
        screen=Controller(guard,frame=lambda:np.zeros((720,1280,3),dtype=np.uint8))
        self.assertTrue(screen.post_connection().wait().succeeded)
        tasker=Tasker()
        self.assertTrue(tasker.bind(self.res,screen))
        self.assertIsNotNone(tasker.add_context_sink(NodeWatch(guard)))
        guard.active=True
        name='战斗船舱满'
        tasker.post_task(name,{name:dict(recognition='DirectHit',action='DoNothing',next=[],on_error=[])}).wait()
        self.assertFalse(guard.active)
        self.assertTrue(guard.error)
        self.assertEqual(events,[])

    def test_screen_after_disconnect_returns_empty_frame_not_stale_pixels(self):
        def lost():
            raise ValueError('lost')
        guard=Guard(check=lost)
        guard.active=True
        screen=Controller(guard,frame=lambda:np.ones((720,1280,3),dtype=np.uint8))
        result=screen.screencap()
        self.assertIsInstance(result,np.ndarray)
        self.assertFalse(result.any())
        self.assertFalse(guard.active)
