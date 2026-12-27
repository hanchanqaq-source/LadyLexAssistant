"""No game screenshots. Simulate both currency chips and different display densities."""
import unittest
import numpy as np
from lady import trophies


class TrophyTest(unittest.TestCase):
    def test_shelf_can_only_scroll_on_a_stable_page_and_keeps_the_last_unique_observation(self):
        screen=np.zeros((1080,1920,3),np.uint8)
        screen[27:71,506:695]=(217,134,34)
        screen[208:281,1832:1838]=255
        def sample(n,amount='52',modal=False,second='370'):
            lines=[('剩余1次兑换',684,350),('剩余2次兑换',684,576),('剩余1次兑换',684,798),
                   ('A'+str(n),685,249),('B',685,476),('C',685,702),('50',1660,350),('95',1660,576),
                   (amount,1611,128),(second,1410,128),('识别中',30,240)]
            if modal:lines.append(('立即兑换',780,620))
            page=dict(width=1920,height=1080,loot=dict(balance=True,prices=[370,596],medals=dict(balance=True,prices=[])),
                      lines=[dict(text=t,score=.98,box=[x,y,78,40]) for t,x,y in lines])
            image=screen.copy()
            image[:,1832:1838]=np.roll(image[:,1832:1838],n*3,axis=0)
            return page,image
        def run(frames):
            outputs=[];sent=[]
            message=trophies.inspect(lambda:next(frames),lambda *a:sent.append(a),outputs,lambda _:None,pause=lambda _:None)
            return outputs,sent,message
        a,b=sample(0),sample(1)
        pages,sent,reason=run(iter([a,a,b,b,b,b]))
        self.assertEqual(sent,[('swipe',1230,876,1230,602,1180)]*2)
        self.assertEqual(len(pages),2)
        self.assertTrue(all(x['shelf'] for x in pages))
        self.assertNotIn('识别中',str(pages))
        self.assertIn('不再移动',reason)
        for sequence in ([a,sample(0,'61')],[sample(0,modal=True)],[a,b]):
            self.assertFalse(run(iter(sequence))[1])
        self.assertEqual(len(run(iter([a,a,sample(1,'61')]))[1]),1)
        self.assertEqual(len(run(iter([a,a,sample(1,second='210')]))[1]),1)
        self.assertEqual(len(run(iter([a,a,sample(8)]))[1]),1)
        a[1][27:71,506:695]=0
        self.assertFalse(run(iter([a]))[1])

    def test_balance_price_and_modal(self):
        for w in (1920,1280):
            with self.subTest(w=w):
                k=w/1920
                screen=np.full((1080,1920,3),(65,55,46),np.uint8)
                screen[310:410,1554:1610]=(216,131,29)
                for x,y in ((1636,152),(1570,369)):
                    screen[y-10:y+10,x-10:x+10]=(40,20,15)
                    screen[y+10:y+14,x-6:x+6]=(25,35,191)
                im=screen[(np.arange(w*9//16)/k).astype(int)[:,None],(np.arange(w)/k).astype(int)]
                def box(text,x,y):
                    return dict(text=text,score=.94,box=[int(a*k) for a in (x,y-15,70,30)])
                rows=[box(t,300+248*i,45) for i,t in enumerate(['全部','装备','换装','舰船','其他'])]
                rows+=[box('类型',790,154),box('23',1607,154),box('43',1407,154),box('50',1668,369),box('35',1668,598)]
                self.assertEqual(trophies.read(im,rows),dict(balance=True,prices=[int(369*k)]))
                self.assertIsNone(trophies.read(im,rows+[box('是否兑换',845,551)]))
                self.assertIsNone(trophies.read(im,rows[1:]))
                self.assertIsNone(trophies.read(im,rows[:5]))
                self.assertIsNone(trophies.read(im[:450],rows))
                im[int(135*k):int(177*k),int(1616*k):int(1664*k)]=(10,195,242)
                im[int(350*k):int(380*k),int(1550*k):int(1590*k)]=(10,195,242)
                self.assertEqual(trophies.read(im,rows),dict(balance=False,prices=[]))

    def test_mixed_medal_and_trophy_prices_require_different_markers(self):
        screen=np.full((1080,1920,3),(65,55,46),np.uint8)
        screen[318:780,1554:1610]=(216,131,29)
        for x,y in ((1434,153),(1570,369)):
            screen[y-8:y+8,x-5:x+5]=(128,155,186)
            screen[y+8:y+12,x-5:x+5]=(50,153,212)
        screen[584:604,1560:1580]=(40,20,15)
        screen[604:608,1564:1576]=(25,35,191)
        def box(t,x,y):
            return dict(text=t,score=.95,box=[x,y-15,70,30])
        rows=[box(t,300+248*i,45) for i,t in enumerate(['全部','装备','换装','舰船','其他'])]
        rows+=[box('类型',790,154),box('400',1668,369),box('50',1668,594)]
        self.assertEqual(trophies.read(screen,rows),dict(balance=False,prices=[594],medals=dict(balance=True,prices=[369])))
