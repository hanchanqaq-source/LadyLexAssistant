"""The fixtures are synthetic shapes and labels, without any game artwork."""
import unittest

import numpy as np

from lady import scrub


def frame(*lines, width=1920):
    k=width/1920
    return {'width':width,'height':round(1080*k),'lines':[
        {'text':label,'box':[round(n*k) for n in [x,y,w,46]],'score':score}
        for label,x,y,w,score in lines]}


def room(*extra, width=1920):
    return frame(('选择舰船',1688,50,170,.98),('更换装饰',1780,271,122,.97),
                 ('1号浴场',74,200,138,.97),('2号浴场',74,315,138,.97),
                 ('3号浴场',72,429,154,.96),*extra,width=width)


def game(*extra,width=1920):
    return room(('请按照箭头提示滑屏进行搓背',790,974,357,.99),
                ('放棄',1724,982,85,.94),*extra,width=width)


def board(order='RULDLR',width=1920,include_bar=True):
    k=width/1920
    img=np.full((round(1080*k),width,3),32,np.uint8)
    if include_bar:
        img[round(805*k):round(818*k),round(326*k):round(1422*k)]=[15,147,245]
    y,x=np.mgrid[:img.shape[0],:width]
    for i,d in enumerate(order):
        if d=='?':continue
        a,b=x/k-1920*(i+2)/9,y/k-665
        for _ in range('RDLU'.index(d)):a,b=b,-a
        shaft=(abs(b)<7)&(abs(a)<45)
        head=(abs(a+abs(b)-44)<10)&(a>0)&(abs(b)<45)
        img[shaft|head]=85
        img[((abs(b)>9)&(abs(b)<15)&(abs(a)<45)&~head)|((abs(a+abs(b)-44)>13)&(abs(a+abs(b)-44)<20)&(a>0)&(abs(b)<46)&~shaft)]=5
    return img


class ScrubTest(unittest.TestCase):
    def test_new_timer_may_flicker_but_needs_two_consecutive_matches_before_one_tap(self):
        old=('00:33:00',320,720,133,.99)
        timer=('01:21:10',768,720,168,.96)
        flicker=room(old,(*timer[:4],.68))
        pool=room(old,timer)
        done=room(('搓背成功！',782,611,364,.98),('舰船修理时间减少10%',810,738,313,.95))
        img=board()
        def play(*pages):
            it=iter(pages)
            calls=[]
            count=scrub.play(lambda:(next(it),img),lambda *a:calls.append(a),lambda _:None,
                             pause=lambda _:None,allowed=[(853,889)])
            return count,calls
        for frames in ([flicker,pool,pool],[pool,flicker,pool,pool]):
            count,calls=play(*frames,game(),done,done,pool)
            self.assertEqual(count,1)
            self.assertEqual([a for a in calls if a[0]=='tap'],[('tap',853,889),('tap',960,634)])
        self.assertEqual(play(*([flicker]*6)),(0,[]))
        self.assertEqual(play(pool,room(('是否快速修理',320,720,232,.99)),pool,pool),(0,[]))
        self.assertEqual(play(pool,pool,pool,pool),(0,[('tap',853,889)]))

    def test_driver_rechecks_pool_exits_on_mismatch_and_counts_only_confirmed_results(self):
        timer=('00:13:55',289,712,137,.95)
        other=('00:13:53',724,702,142,.96)
        pool=room(timer)
        done=room(('搓背成功！',782,611,364,.98),('舰船修理时间减少10%',810,738,313,.95))
        img=board()
        def play(*pages):
            it=iter(pages)
            calls=[]
            num=scrub.play(lambda:(next(it),img),lambda *a:calls.append(a),lambda _:None,pause=lambda _:None)
            return num,calls
        num,calls=play(pool,pool,game(),done,done,pool)
        self.assertEqual(num,1)
        self.assertEqual([a[0] for a in calls],['tap']+['swipe']*6+['tap'])
        self.assertEqual(calls[1],('swipe',800,527,1120,527,94))
        self.assertEqual(play(pool,room(other)),(0,[]))
        with self.assertRaises(ValueError):
            play(pool,pool,game(('是否使用',519,162,127,.95)))
        with self.assertRaises(ValueError):
            play(pool,pool,game(),done,room(('确认',718,712,110,.98)))

    def test_arrows_are_read_from_each_independent_unlabelled_position(self):
        for seq,width in [('RULDLR',1920),('LLDDRU',1280),('UDRLDU',1600)]:
            self.assertEqual(scrub.directions(board(seq,width),game(width=width)),seq)

    def test_no_action_on_partial_board_short_timer_overlay_or_untrusted_page(self):
        img=board()
        page=game()
        page['lines'][-1]['score']=.75
        self.assertEqual(scrub.directions(img,page),'RULDLR')
        page['lines'][-2]['score']=.75
        self.assertIsNone(scrub.directions(img,page))
        for pic,page in ((img,room()),(img,game(('确认',850,827,143,.71))),
                         (img,game(('快速修理',501,721,124,.96))),
                         (board('RUD?DL'),game()),(board(include_bar=False),game()),
                         (img,game(width=1280)),(img[:890],game())):
            self.assertIsNone(scrub.directions(pic,page))

    def test_pool_timer_targets_use_only_safe_water_position_below_stable_time(self):
        one=('01:03:04',753,711,176,.92)
        two=('00:07:44',289,712,137,.95)
        calls=scrub.targets(room(one,two))
        self.assertEqual(len(calls),2)
        self.assertTrue(all(299<x<933 and 836<y<933 for x,y in calls))
        for bad in [room(('快速修理',815,173,145,.96),one),room(one,('购买',288,146,81,.69)),
                    room(('00:18:00',1430,696,120,.96)),room(('01:15:06',751,291,167,.91)),
                    room(('00:00:01',741,728,157,.94)),room(('01:04:40',741,728,157,.41))]:
            self.assertEqual(scrub.targets(bad),[])
        self.assertEqual(scrub.targets(room(one,one)),[])
        self.assertEqual(scrub.targets(game(one)),[])
        for t in ('01:45:12.','01:45:12。','01.45.12','1:44:25.','0:44:25'):
            self.assertEqual(scrub.targets(room((t,298,720,160,.918))),[(375,889)])
        for t in ('01:45:12.5','01:45:12..','01:45:12?','01:45:12.购买','01:60:12.','01:45:6.','001:45:12'):
            self.assertEqual(scrub.targets(room((t,298,720,160,.918))),[])

    def test_only_a_verified_success_not_a_passive_countdown_counts(self):
        def result(*extra):
            return scrub.result(room(*extra))
        win=('搓背成功！',782,611,364,.98)
        credit=('舰船修理时间减少10%',810,738,313,.95)
        self.assertEqual(result(win,credit),'ok')
        self.assertEqual(result(('搓背失败！',780,605,363,.98)),'miss')
        for bad in [(win,),(credit,),(win,credit,('是否使用',700,340,171,.94))]:
            self.assertIsNone(result(*bad))
