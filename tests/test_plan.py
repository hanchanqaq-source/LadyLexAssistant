import unittest
from unittest.mock import patch

from lady.plan import compile_plan, validate
from lady.device import bound_to_device, focused, foreground, target_from_info, PACKAGE


def plan(*items, **extra):
    return {"items":list(items), "exitGame":False, **extra}


class TestPlan(unittest.TestCase):
    def test_blueprint_reserve_must_be_a_positive_integer_for_build_only(self):
        item=dict(kind='build',recipe='low',count=3)
        for n in (1,15,9999999):
            job,=compile_plan(plan(item,buildReserve=n))
            self.assertEqual(job.build_reserve,n)
            self.assertEqual(job.options['建造次数'],3)
        self.assertEqual(compile_plan(plan(item))[0].build_reserve,1)
        for n in (True,0,-1,1.5,'1',None,10000000):
            with self.assertRaises(ValueError):validate(plan(item,buildReserve=n))
        with self.assertRaises(ValueError):validate(plan(dict(kind='claim'),buildReserve=1))

    def test_build_presets_are_independent_of_count_and_never_use_speedups(self):
        for k,amount in [('low','30 30 60 30'),('small','120 30 120 30'),('medium','400 30 500 201'),
                         ('large','500 30 600 201'),('carrier','500 30 600 300'),('missile','301 130 301 200')]:
            [job]=compile_plan(plan(dict(kind='build',recipe=k,count=1)))
            self.assertEqual([job.options[n] for n in ('燃料','弹药','钢材','铝材')],amount.split())
            self.assertEqual(job.options['建造次数'],1)
            for key in ('若无空位使用快速建造工具','使用批量建造十连','建造船舱满拆船（危险功能）','造满空位'):
                self.assertEqual(job.options[key],'No')
        for k in (True, '随便', 'last', [], [999,999,999,999]):
            with self.assertRaises(ValueError):validate(plan(dict(kind='build',recipe=k)))

    def test_confirmed_session_lengths_are_discrete(self):
        item=dict(kind='claim')
        for minutes in (45,120,240,480):
            self.assertEqual(validate(plan(item,sessionMinutes=minutes)),validate(plan(item)))
        for invalid in (False,None,'120',120.0,30,60,481,999999):
            with self.assertRaises(ValueError):validate(plan(item,sessionMinutes=invalid))

    def test_bounded_rotation_expands_one_sortie_at_a_time(self):
        base=dict(kind='map',code='8-5',nodes=2,count=5,fleet=2)
        rotating=dict(fleets=[2,4],startAt=0,until=1798270030000)
        series=compile_plan(plan(base,rotation=rotating))
        self.assertEqual([x.options['选择编队'] for x in series],['第二编队','第四编队']*2+['第二编队'])
        self.assertEqual([x.options['战斗指定次数'] for x in series],[1]*5)
        for bad in [dict(rotating,fleets=a) for a in ([],[1,1],[2,2],[2,5],[True,2])]+[
                dict(rotating,startAt=True),dict(rotating,startAt=1798270040000),dict(rotating,until=0),
                dict(rotating,extra=True),{}]:
            with self.assertRaises(ValueError):compile_plan(plan(base,rotation=bad))
        for job in [dict(base,nodes=1),dict(base,code='1-4'),dict(base,code='5-5'),dict(kind='build')]:
            with self.assertRaises(ValueError):compile_plan(plan(job,rotation=rotating))
        with self.assertRaises(ValueError):compile_plan(plan(base,dict(kind='claim'),rotation=rotating))
    def test_optional_repair_budget_is_limited_to_decisive(self):
        for n in (0,1,12):
            self.assertIn('decisive',validate(plan({'kind':'decisive'},fastBudget=n)))
        for n in (False,13,-1,'2',None):
            with self.assertRaises(ValueError):validate(plan({'kind':'decisive'},fastBudget=n))
        with self.assertRaises(ValueError):validate(plan({'kind':'map','code':'3-4'},fastBudget=2))
    def test_requires_explicit_bounded_selection(self):
        for bad in (plan(), None, plan({"kind":"exit"}), plan({"kind":"map","code":"1-6"}),
                    plan({"kind":"map","code":"10-1"}), plan({"kind":"map","code":"2-4","nodes":0}),
                    plan({"kind":"build","count":5}), plan({"kind":"decisive","stage":"E3"}),
                    plan({"kind":"battle","count":True}), plan({"kind":"battle","count":9}),
                    plan({"kind":"decisive","count":0}), plan({"kind":"exercise","fleet":5}),
                    plan({"kind":"map","code":"3-4","count":-1}), plan({"kind":"map","code":"3-4","count":100}),
                    plan({"kind":"expedition","options":{"强制启动远征":"Yes"}}),
                    plan({"kind":"exercise"},{"kind":"exercise"}), plan({"kind":"repair"},serial="0"),
                    plan({"kind":"map","code":"3-4","formation":"bad"}),plan({"kind":"claim"},exitGame=1)):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                validate(bad)

    def test_compile_map_overrides_chapter_stage_nodes_limit_and_avoids_damage(self):
        job, = compile_plan(plan({"kind":"map","code":"3-4","nodes":2,"count":5,"detour":True,
                                  "fleet":2,"formation":"复纵阵"}))
        p = job.pipeline
        self.assertEqual(job.entry,"开始出征")
        self.assertIn("第三章",p["开始导航"]["next"])
        self.assertEqual(p["进入关卡"]["expected"],r"\d+-4")
        self.assertEqual(p["战斗次数"]["max_hit"],5)
        self.assertIn("战斗回港",p["节点2战斗舰队补给"]["next"])
        self.assertTrue(p["节点1战术迂回检测"]["enabled"])
        self.assertIn("战斗退出",p["战斗修理检测中破"]["next"])
        self.assertIn("战斗退出",p["战斗修理检测大破"]["next"])
        self.assertNotIn("拆船点击添加", str(p))
        self.assertFalse(p["重新连接"]["enabled"])

    def test_daily_jobs_and_finish_are_not_multiplied(self):
        jobs = compile_plan(plan(*[{"kind":s} for s in ["claim","exercise","expedition","repair","battle","build"]]))
        self.assertEqual({j.entry for j in jobs},{"开始自动演习","开始自动远征","开始自动战役","开始自动建造","收尾工作"})
        self.assertEqual(len(jobs),5)
        self.assertEqual(jobs[-1].entry,"收尾工作")
        for j in jobs:
            self.assertNotIn("拆船点击添加", str(j.pipeline))
            if j.entry in ("开始自动战役","开始自动建造"):
                self.assertEqual(j.pipeline[j.entry]["max_hit"],1)
        self.assertFalse(compile_plan(plan({"kind":"claim"}))[0].pipeline["点击船坞"]["enabled"])
        self.assertFalse(compile_plan(plan({"kind":"repair"}))[0].pipeline["点击任务"]["enabled"])

    def test_decisive_never_enables_scrapping(self):
        for stage in ("E4","E5","E6"):
            job, = compile_plan(plan({"kind":"decisive","stage":stage,"count":2}))
            self.assertEqual(job.pipeline["开始自动决战"]["max_hit"],2)
            self.assertNotIn("拆船点击添加",str(job.pipeline))

    def test_normal_not_default_hard_core_and_bounded(self):
        job, = compile_plan(plan({"kind":"battle","core":"潜艇","count":4}))
        self.assertIn("潜艇改造核心",job.pipeline["选择战役"]["expected"])
        self.assertEqual(job.pipeline["开始自动战役"]["max_hit"],4)
        self.assertIn("战斗退出",job.pipeline["战役修理检测中破"]["next"])


class DeviceGuard(unittest.TestCase):
    def setUp(self):
        self.good = dict(index=0,created_timestamp=7654321,adb_port=16384,is_android_started=True)
        stamp=patch('lady.device.CREATED',7654321)
        stamp.start()
        self.addCleanup(stamp.stop)

    def test_unbound_install_never_attaches_by_port_alone(self):
        with patch('lady.device.CREATED',None):
            self.assertFalse(bound_to_device({**self.good,'created_timestamp':None}))
            self.assertFalse(bound_to_device(self.good))

    def test_other_instances_or_recreated_instance_rejected(self):
        self.assertTrue(bound_to_device(self.good))
        self.assertEqual(target_from_info(self.good),"127.0.0.1:16384")
        for changes in [dict(index=3),dict(created_timestamp=123),dict(adb_port=16480),dict(is_android_started=False)]:
            with self.assertRaises(ValueError):
                target_from_info({**self.good,**changes})

    def test_no_background_or_lookalike_app(self):
        self.assertTrue(focused("mCurrentFocus=Window{b u0 "+PACKAGE+"/.Main}"))
        for s in ["","mCurrentFocus=null", "mFocusedApp="+PACKAGE+"/.Main",
                  "mCurrentFocus=Window{b u0 "+PACKAGE+".fake/.Main}","mCurrentFocus=Window{b u0 fake"+PACKAGE+"/.Main}"]:
            self.assertFalse(focused(s))

    @patch('lady.device.shell')
    def test_focus_needs_one_unambiguous_display_and_no_window_dump(self,shell):
        game='mCurrentFocus=Window{b u0 '+PACKAGE+'/.Main}'
        shell.return_value='  '+game
        self.assertTrue(foreground())
        shell.assert_called_once_with('dumpsys','window','displays')
        for extra in ('mCurrentFocus=null',game,'mCurrentFocus=Window{d u0 another.app/.Home}'):
            self.assertFalse(focused(game+'\r\n  '+extra))
        shell.side_effect=ValueError('timeout')
        with self.assertRaisesRegex(ValueError,'timeout'):
            foreground()
