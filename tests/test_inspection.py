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


class InspectionTests(unittest.TestCase):
    def test_campaign_footer_is_only_an_explanation_on_confirmed_battle_page(self):
        line='战役中获得B胜及以上结算评分将消耗战役挑战次数以及获得奖励'
        self.assertEqual(action('backFromBattle',extend(BATTLE,(line,52,988))),('tap',61,57))
        self.assertIsNone(action('backFromBattle',extend(BATTLE,(line,319,550))))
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
