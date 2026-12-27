import json
import subprocess
from pathlib import Path
import unittest
from lady import native


class NativeTest(unittest.TestCase):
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
