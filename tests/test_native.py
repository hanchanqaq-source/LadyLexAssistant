import json
import subprocess
from pathlib import Path
import unittest
from unittest.mock import patch
from lady import native


class NativeTest(unittest.TestCase):
    def test_tour_can_only_start_from_a_fixed_confirmed_request(self):
        self.assertEqual(native.parse({'cmd':'tour','confirmed':True}),'tour')
        self.assertEqual(native.parse({'cmd':'supplies','confirmed':True}),'supplies')
        self.assertEqual(native.parse({'cmd':'shelf','confirmed':True}),'shelf')
        for params in [{},{'confirmed':1},{'confirmed':True,'click':'build'},{'confirmed':True,'plan':{}}]:
            with self.assertRaises(ValueError):
                native.parse({'cmd':'shelf',**params})
            with self.assertRaises(ValueError):
                native.parse({'cmd':'supplies',**params})
        for raw in [{'cmd':'tour'},{'cmd':'tour','confirmed':1},{'cmd':'tour','confirmed':False},
                    {'cmd':'tour','confirmed':True,'x':7},{'cmd':'tour','confirmed':True,'plan':{}}]:
            with self.assertRaises(ValueError):
                native.parse(raw)

    def test_no_device_access_from_unconfirmed_or_extra_parameters(self):
        for raw in [{'cmd':'shell'},{'cmd':'run','plan':{}},{'cmd':'exit'},{'cmd':'status','device':'3'},
                    {'cmd':'run','confirmed':1,'plan':{'items':[{'kind':'repair'}],'exitGame':True}},
                    {'cmd':'status','serial':'3'},{'cmd':'open','args':['launch']},[]]:
            with self.subTest(data=raw), self.assertRaises(ValueError):
                native.parse(raw)

    def test_preview_matches_real_operations_without_touching_device(self):
        events=[]
        native.dispatch({'cmd':'preview','plan':{'items':[{'kind':'map','code':'7-4','nodes':2},
            {'kind':'exercise'},{'kind':'claim'}],'exitGame':False}},lambda *args:events.append(args))
        self.assertTrue(any('7-4' in v and '演习' in v and '领奖' in v.replace('领取任务奖励','领奖') for k,v in events))
        self.assertTrue(all(k!='step' for k,v in events))

    def test_bundled_interpreter_handles_native_one_line_protocol(self):
        data={'cmd':'preview','plan':{'items':[{'kind':'battle','core':'驱逐'}],'exitGame':False}}
        command=[Path('runtime/MRA/python/python.exe'),'-I','-X','utf8','-u','desktop.py']
        result=subprocess.run(command,input=json.dumps(data).encode()+b'\n',capture_output=True,timeout=15)
        self.assertEqual(result.returncode,0,result.stderr)
        out=json.loads(result.stdout.splitlines()[0])
        self.assertEqual(out['type'],'preview')
        self.assertIn('驱逐',out['text'])

    def test_status_for_other_device_fails_closed(self):
        with self.assertRaises(ValueError):
            native.parse({'cmd':'check','plan':{'items':[]}})

    def test_open_and_exit_only_target_the_bound_foreground_game(self):
        d=native.device
        current=dict(index=0,created_timestamp=20260101,adb_port=16384,adb_host_ip='127.0.0.1',
                     is_android_started=True,is_process_started=True)
        with patch.object(d,'CREATED',current['created_timestamp']),patch.object(d,'info',return_value=current), \
                patch.object(d,'_cmd') as cmd,patch.object(d,'probe',return_value={'state':'idle'}):
            d.open_game()
            cmd.assert_called_once_with(d.MANAGER,'control','-v','0','app','launch','-pkg',d.PACKAGE,timeout=15)
            cmd.reset_mock()
            with patch.object(d,'foreground',return_value=False):
                with self.assertRaises(ValueError):
                    native.dispatch({'cmd':'exit','confirmed':True},lambda *args:None)
            cmd.assert_not_called()
            with patch.object(d,'foreground',return_value=True):
                native.dispatch({'cmd':'exit','confirmed':True},lambda *args:None)
            cmd.assert_called_once_with(d.ADB,'-s','127.0.0.1:16384','shell','am','force-stop',d.PACKAGE)
            cmd.reset_mock()
            current['index']=3
            for action in [d.open_game,d.exit_game]:
                with self.assertRaises(ValueError):action()
            cmd.assert_not_called()
