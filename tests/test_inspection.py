import copy
import json
import unittest
from lady.inspection import inspect, action, cleaned, TourPaused


def screen(*items):
    return dict(width=1920,height=1080,lines=[
        dict(text=t,box=[x,y,66,35],score=s[0] if s else .98) for t,x,y,*s in items])


def extend(frame,*items):
    page=copy.deepcopy(frame)
    page['lines'].extend(screen(*items)['lines'])
    return page


PORT=screen(('任务',1328,998),('船坞',1542,997),('出征',1815,992),
            ('61789',956,20),('175.7K',1140,18),('79105',1361,20),('82882',1558,21),
            ('特定用户',40,22),('188',1769,18))
STOCK=extend(PORT,('资源产量',962,91),*[(str(52000+i)+'/60500',1226,87+60*i) for i in range(4)])
TABS=screen(*[(s,300+i*248,19) for i,s in enumerate(['全部','主线','日常','周常','限时'])])
def quests(title,full=True):
    p=copy.deepcopy(TABS)
    for n in range(3 if full else 1):
        y=148+270*n
        p=extend(p,(title+str(n),498,y),('任务目标:进行5次修理',496,y+81),
                 ('任务完成度:',1478,y+18),('40%',1649,y+18),('前往',1628,y+157),('奖励',184,y+143))
    return p
SEA=screen(*[(s,300+i*248,19) for i,s in enumerate(['出征','演习','远征','战役','决战'])],
           ('1-1/母港附近海域',1430,197),('已通关',1608,270))
BATTLE=extend(SEA,('重置',1718,136),('>>困难难度',1412,133),
              *[(s+'改造核心',182+i*366,822) for i,s in enumerate('驱逐 巡洋 战列 航母 潜艇'.split())],
              *[('4/8',317+i*368,900) for i in range(5)])
FIRST=quests('首轮')
DAY=quests('日常任务')
WEEK=quests('周常任务')
EVENT=quests('限时任务',False)
YARD=screen(('建造',298,15),('解装',548,21),('开发',788,15),('废弃',1040,21),
            ('28',1320,125),('16',1532,127),('100',1740,121))
SHIP=extend(YARD,('点击开始建造',1464,226),('开始建造',1504,309),('测试账户',311,220))
GEAR=extend(YARD,('点击开始开发',1464,240),('开始开发',1506,325),('未开放',1516,692))
MENU=extend(PORT,('商城',100,63),('活动',102,208),('建造',102,345),('图鉴',100,619),('好友',100,762))
SUB=extend(MENU,('建造',730,375),('特别船坞',696,488))


class InspectionTests(unittest.TestCase):
    def test_before_construction_two_equal_live_readings_without_start_or_develop(self):
        from lady.inspection import blueprints
        for tail in ([PORT],[MENU,PORT],[SUB,PORT]):
            frames=[PORT,MENU,SUB,SHIP]+tail
            taps=[]
            n=blueprints(lambda:frames[len(taps)],lambda *a:taps.append(a),pause=lambda _:None)
            self.assertEqual(n,28)
            self.assertEqual([m[1:] for m in taps],[(86,975),(152,363),(780,397),(61,57)]+([(73,988)] if len(tail)>1 else []))
        other=copy.deepcopy(SHIP)
        other['lines'][4]['text']='20'
        for wrong in [other,GEAR,extend(SHIP,('确认',710,480)),extend(SHIP,('29',1321,120))]:
            frames=iter([PORT,PORT,MENU,MENU,SUB,SUB,SHIP,wrong])
            taps=[]
            with self.assertRaises(TourPaused):
                blueprints(lambda:next(frames),lambda *a:taps.append(a),pause=lambda _:None)
            self.assertEqual(len(taps),3)

    def test_extended_route_only_reads_inventory_tabs_then_returns(self):
        self.assertIsNone(action('enterYard',MENU))
        self.assertIsNone(action('yardPanel',SUB))
        self.assertIsNone(action('closeMenu',PORT))
        self.assertIsNone(action('yardPanel',extend(MENU,('特别船坞',696,488))))
        self.assertIsNone(action('enterYard',extend(SUB,('登录',310,516))))
        base=[PORT,STOCK,PORT,FIRST,DAY,DAY,WEEK,WEEK,EVENT,PORT,SEA,BATTLE,PORT]
        for last in ([SUB,PORT],[MENU,PORT],[PORT]):
            frames=base+[MENU,SUB,SHIP,GEAR,SHIP]+last
            calls=[];pages=[]
            inspect(lambda:frames[len(calls)],lambda *a:calls.append(a),pages,lambda m:None,
                    pause=lambda _:None,supplies=True)
            self.assertEqual(len(pages),7)
            self.assertEqual([c[1:] for c in calls[12:18]],
                             [(86,975),(152,363),(780,397),(837,46),(343,46),(61,57)])
            self.assertEqual(len(calls),17+len(last))
            if len(last)==2:self.assertEqual(calls[-1][1:],(73,988))
        for wrong in [extend(SHIP,('购买',718,385)),GEAR,extend(SHIP,('开始建造',1504,309))]:
            frames=base+[MENU,SUB,wrong]
            calls=[];pages=[]
            with self.assertRaises(TourPaused):
                inspect(lambda:frames[len(calls)],lambda *a:calls.append(a),pages,lambda m:None,
                        pause=lambda _:None,supplies=True)
            self.assertEqual(len(pages),5)
            self.assertEqual(len(calls),15)
        changed=copy.deepcopy(SHIP)
        changed['lines'][4]['text']='27'
        calls=[];pages=[]
        frames=iter([f for f in base+[MENU,SUB] for _ in range(2)]+[SHIP,changed])
        with self.assertRaisesRegex(TourPaused,'前后不同'):
            inspect(lambda:next(frames),lambda *a:calls.append(a),pages,lambda m:None,
                    pause=lambda _:None,supplies=True)
        self.assertEqual(len(pages),5)
        self.assertEqual(len(calls),15)

    def test_yard_done_tag_only_normalizes_in_its_tab(self):
        for base,step,kind in [(SHIP,'develop','shipStock'),(GEAR,'buildTab','gearStock')]:
            page=extend(base,('建造完成',1508,525))
            badge=page['lines'][0]
            badge.update(text='建造完成',box=[294,1,211,62])
            self.assertEqual(action(step,page),action(step,base))
            self.assertEqual(cleaned(kind,page)['lines'][0]['text'],'建造')
            self.assertEqual(badge['text'],'建造完成')
            for changes in [dict(score=.65),dict(box=[474,2,230,58]),dict(text='建造完成请点击'),dict(text='开发完成')]:
                bad=copy.deepcopy(page)
                bad['lines'][0].update(changes)
                self.assertIsNone(action(step,bad))
            self.assertIsNone(action('startBuild',page))

    def test_yard_inventory_is_read_only_and_excludes_unrelated_labels(self):
        self.assertEqual(action('develop',SHIP),('tap',837,46))
        self.assertEqual(action('buildTab',GEAR),('tap',343,46))
        self.assertEqual(action('backFromYard',SHIP),('tap',61,57))
        self.assertIsNone(action('develop',GEAR))
        self.assertIsNone(action('buildTab',SHIP))
        self.assertIsNone(action('startBuild',SHIP))
        for label,frame in [('shipStock',SHIP),('gearStock',GEAR)]:
            review=cleaned(label,frame)
            self.assertEqual(len(review['lines']),8)
            self.assertNotIn('测试账户',str(review))
            self.assertNotIn('未开放',str(review))
            self.assertNotIn('点击开始',str(review))
        for item in [('是否购买',633,529),('点击开始建造',684,480),('点击开始开发',1464,432),
                     ('开始开发',1506,538),('开始建造',600,530),('开始建造',1504,309),
                     ('点击开始建造',1464,432,.61),('101',1753,127),('钻石',1104,507)]:
            self.assertIsNone(action('develop',extend(SHIP,item)),item)
        self.assertIsNone(action('develop',YARD))
        self.assertIsNone(action('quests',extend(PORT,('点击开始建造',1464,226))))

    def test_campaign_footer_is_only_an_explanation_on_confirmed_battle_page(self):
        line='战役中获得B胜及以上结算评分将消耗战役挑战次数以及获得奖励'
        self.assertEqual(action('backFromBattle',extend(BATTLE,(line,52,988))),('tap',61,57))
        self.assertIsNone(action('backFromBattle',extend(BATTLE,(line,319,550))))
        for line in ('战役挑战次数会在每日0：00刷新，每日可使用钻石重置一次','战役挑战次数会在每日0:00刷新,每日可使用钻石重置一次'):
            self.assertEqual(action('backFromBattle',extend(BATTLE,(line,52,988))),('tap',61,57))
            self.assertIsNone(action('backFromBattle',extend(BATTLE,(line,52,660))))
            self.assertIsNone(action('backFromBattle',extend(BATTLE,(line+'，确认',52,988))))
            self.assertIsNone(action('resources',extend(PORT,(line,52,988))))
        for prefix in ('当日','当'):
            warning=prefix+'连续消耗七次战役挑战次数都没有获得核心时，第八次挑战成功必定获得一个改造核心'
            page=extend(BATTLE,(warning,52,988))
            self.assertEqual(action('backFromBattle',page),('tap',61,57))
            self.assertNotIn(warning,str(cleaned('battle',page)))
            self.assertIsNone(action('resources',extend(PORT,(warning,52,988))))
            self.assertIsNone(action('backFromBattle',extend(page,('消耗钻石',300,620))))
            for msg,x,y in [(warning,52,440),(warning,471,986),('消耗资源',52,988),(warning+'确认',52,988)]:
                self.assertIsNone(action('backFromBattle',extend(BATTLE,(msg,x,y))))
    def test_fixed_route_and_compact_review_pages(self):
        frames=[PORT,STOCK,PORT,FIRST,DAY,DAY,WEEK,WEEK,EVENT,PORT,SEA,BATTLE,PORT]
        calls=[]
        pages=[]
        def read():
            return frames[len(calls)]
        inspect(read,lambda *args:calls.append(args),pages,lambda m:None,pause=lambda _:None)
        self.assertEqual(len(pages),5)
        self.assertEqual(len(calls),12)
        self.assertEqual(sum(v[0]=='swipe' for v in calls),2)
        self.assertEqual(calls[0],calls[1])
        self.assertEqual(calls[2][1:],(1358,1009))
        self.assertEqual(calls[3][1:],(841,47))
        self.assertEqual(calls[-1][1:],(61,57))
        data=json.dumps(pages,ensure_ascii=False)
        for secret in ['特定用户','前往','188','175.7K']:
            self.assertNotIn('"'+secret+'"',data)
        for key in ['资源产量','日常任务0','周常任务0','限时任务0','驱逐改造核心']:
            self.assertIn(key,data)
    def test_clipped_daily_list_only_accepts_matching_columns(self):
        page=extend(TABS,*[item for n in range(3) for item in [
            ('任务目标:完成3次远征',496,156+n*270),('任务完成度：',1476,359+n*270),
            ('前往',1628,226+n*270)]])
        self.assertEqual(action('scroll',page)[-1],957)
        self.assertIsNone(action('scroll',extend(page,('购买',1500,150))))
        self.assertIsNone(action('scroll',extend(page,('领取奖励',1570,284))))
        for slot in (5,6,7):
            bad=copy.deepcopy(page)
            bad['lines'][slot]['box'][1]+=53
            self.assertIsNone(action('scroll',bad))

    def test_no_unrecognized_or_ambiguous_navigation(self):
        for bad in [extend(PORT,('确认',870,711)),extend(PORT,('任务',1308,984)),
                    extend(PORT,('快速修理',1567,923)),extend(PORT,('公告',841,73)),
                    dict(PORT,width=2160),dict(PORT,height=580),FIRST,SEA]:
            self.assertIsNone(action('resources',bad))
        self.assertIsNone(action('scroll',EVENT))
        self.assertIsNone(action('backFromQuest',extend(EVENT,('购买',885,511))))
        self.assertIsNone(action('battle',BATTLE))
        self.assertIsNone(action('closeResources',PORT))
        self.assertIsNone(action('run',PORT))
        self.assertIsNone(action('resources',STOCK))
        self.assertIsNone(action('resources',extend(PORT,('强制更新',790,574,.63))))
    def test_two_frames_must_agree_and_partial_result_survives(self):
        for frames,n in [([PORT,FIRST],0),([PORT,PORT,STOCK,extend(STOCK,('支付',600,700))],1)]:
            got=[];pages=[]
            it=iter(frames)
            with self.assertRaises(TourPaused):
                inspect(lambda:next(it),lambda *args:got.append(args),pages,lambda m:None,pause=lambda _:None)
            self.assertEqual(len(got),n)
            self.assertLessEqual(len(pages),1)
        with self.assertRaises(TourPaused):
            cleaned('quests',extend(DAY,('密码',593,249)))
    def test_rotation_change_and_fuzzy_stock_rejected(self):
        small=copy.deepcopy(PORT)
        small['width']=1280;small['height']=720
        for r in small['lines']:r['box']=[round(v*2/3) for v in r['box']]
        self.assertEqual(action('quests',small),('tap',905,673))
        mixed=iter([PORT,small])
        with self.assertRaises(TourPaused):
            inspect(lambda:next(mixed),lambda *a:self.fail('gesture'),[],lambda m:None,pause=lambda _:None)
        for r in small['lines']:
            if r['text']=='61789':r['score']=.72
        self.assertIsNone(action('resources',small))

    def test_random_quest_evidence_is_preserved_without_collecting_rewards(self):
        p=extend(DAY,('1',392,317),('领取奖励',1582,311),('2',1078,584))
        texts=[r['text'] for r in cleaned('quests',p)['lines']]
        for key in ['奖励','1','领取奖励','2']:
            self.assertIn(key,texts)
        self.assertNotIn('前往',texts)
        self.assertIsNone(action('claim',p))
