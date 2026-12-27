"""Synthetic observations for the natural repair workflow. No connection to a device."""
import unittest
from unittest.mock import patch
import numpy as np
from test_scrub import room,frame
from lady import repair


def selector(*extras):
    return frame(('选择受损舰船',78,71,266,.97),('快速修理',724,158,172,.96),
                 ('全部入浴',1226,150,214,.98),('全部修理',1532,148,206,.97),*extras)


def screen(off=True):
    b=np.zeros((1080,1920,3),np.uint8)
    b[165:198,872:952]=[196,194,194] if off else [125,196,64]
    b[140:212,1206:1458]=[215,121,35]
    b[51:140,1760:1880]=[173,101,29]
    for k in range(-17,18):
        for j in (-1,1):
            b[94+k:99+k,1833+j*k:1838+j*k]=250
    return b


TIMER=('00:58:57',311,715,147,.96)
HULL=[('耗时：00:58:57',114,949,244,.97),('32/69',290,773,76,.94)]
PORT=frame(('任务',1328,998,64,.98),('船坞',1540,996,71,.98),('出征',1814,998,71,.97),
           ('51348',956,19,92,.99),('133.2K',1144,17,84,.99),('65108',1358,19,94,.99),('92340',1557,19,95,.99))
LINE=frame(('编队',296,23,98,.99),('补给',548,23,98,.99),('装备',792,23,98,.99),
           ('修理舰船',1706,27,141,.99),('第一舰队',1082,145,128,.97),('火力',224,810,70,.99))
class RepairTests(unittest.TestCase):
    def test_supply_scan_retains_only_the_header_and_never_starts_a_repair(self):
        data=[('61237',166,170,90,.99),('72123',365,174,90,.99),('1368',540,171,91,.99)]
        pic=screen()
        for empty in (True,False):
            page=selector(*data,*([] if empty else HULL))
            seq=[PORT,PORT,LINE,LINE,room(),room(),page,page]
            if empty:seq.extend([page,room(),room(),LINE,LINE,PORT])
            taps=[];pages=[]
            def scan():
                repair.inspect_stock(lambda:(seq.pop(0),pic),lambda *a:taps.append(a),pages,lambda m:None,pause=lambda x:None)
            with patch('lady.repair.scrub.play') as play:
                if empty:scan()
                else:
                    with self.assertRaisesRegex(repair.inspection.TourPaused,'受损'):
                        scan()
                play.assert_not_called()
            self.assertEqual(len(taps),6 if empty else 3)
            self.assertNotIn(('tap',1340,182),taps)
            self.assertEqual(len(pages),1)
            self.assertEqual({r['text']for r in pages[0]['lines']},{'快速修理','全部入浴','全部修理','选择受损舰船','61237','72123','1368'})
            self.assertFalse(seq)
    def test_inventory_disagreement_cannot_change_plan_or_report_stock(self):
        data=[('600',163,173,70,.99),('300',364,171,70,.99)]
        pages=[];taps=[]
        seq=[PORT,PORT,LINE,LINE,room(),room(),selector(*data,('77',540,171,50,.99)),selector(*data,('70',540,171,50,.99))]
        with self.assertRaises(repair.inspection.TourPaused):
            repair.inspect_stock(lambda:(seq.pop(0),screen()),lambda *a:taps.append(a),pages,lambda m:None,pause=lambda x:None)
        self.assertEqual(len(taps),3)
        self.assertEqual(pages,[])
    def test_must_see_the_close_cross_and_empty_list(self):
        img=screen()
        self.assertEqual(repair.dismiss(selector(),img),(1835,96))
        self.assertIsNone(repair.dismiss(selector(*HULL),img))
        img[51:140,1760:1880]=[173,101,29]
        self.assertIsNone(repair.dismiss(selector(),img))
    def test_never_touch_quick_or_unidentified_selection(self):
        active=selector(*HULL)
        self.assertEqual(repair.panel(active,screen()),'normal')
        self.assertEqual(repair.panel(selector(),screen()),'empty')
        for page,image in [(active,screen(False)),(active,screen()[:715]),(selector(HULL[0]),screen()),
                           (selector(*HULL,('确认',881,630,141,.66)),screen()),
                           (selector(*HULL,('全部入浴',1290,150,122,.99)),screen()),
                           (selector(*HULL,('使用快速修理工具',441,325,238,.99)),screen()),
                           (active,np.zeros_like(screen()))]:
            self.assertIsNone(repair.panel(page,image))

    def test_empty_selection_returns_without_touching_either_repair_button(self):
        pic=screen()
        pool=room(TIMER)
        seq=[PORT,PORT,LINE,LINE,pool,pool,selector(),selector(),pool,pool,LINE,LINE,PORT]
        inputs=[]
        repair.run(lambda:(seq.pop(0),pic),lambda *a:inputs.append(a),lambda s:None,pause=lambda _:None)
        self.assertEqual([p[1:]for p in inputs],[(1574,1012),(1760,43),(1769,77),(1835,96),(91,72),(65,60)])
        self.assertFalse(seq)

    def test_changed_quick_switch_before_action_stops(self):
        seq=iter([(f,screen()) for f in [PORT,PORT,LINE,LINE,room(),room(),selector(*HULL)]]+
                 [(selector(*HULL),screen(False))])
        calls=[]
        with self.assertRaises(ValueError):
            repair.run(lambda:next(seq),lambda *a:calls.append(a),lambda m:None,pause=lambda _:None)
        self.assertEqual(len(calls),3)
        self.assertNotIn(('tap',1340,182),calls)

    def test_only_new_occupied_places_are_allowed_for_scrubbing(self):
        previous=room(TIMER)
        new=room(TIMER,('01:10:26',751,714,141,.97))
        self.assertEqual(repair.new_places([previous],new),[(809,883)])
        self.assertEqual(repair.new_places([previous],previous),[])
        self.assertEqual(repair.new_places([room(),previous],new),[(809,883)])
        self.assertEqual(repair.new_places([room(('00:01:01',317,715,147,.66))],previous),[])

    def test_waits_for_both_new_timers_before_scrub(self):
        before=room(TIMER)
        second=('00:20:00',751,714,141,.97)
        third=('00:15:00',920,596,141,.96)
        one=room(TIMER,second)
        both=room(TIMER,second,third)
        selected=selector(*HULL,('耗时：00:15:00',443,946,221,.98),('48/62',591,772,78,.97))
        seq=[PORT,PORT,LINE,LINE,before,before,selected,selected,one,one,both,both,both,LINE,LINE,PORT]
        seen=[]
        image=screen()
        with patch('lady.repair.scrub.play',return_value=2) as play:
            result=repair.run(lambda:(seq.pop(0),image),lambda *a:seen.append(a),lambda _:None,pause=lambda _:None)
        self.assertFalse(seq)
        self.assertEqual(result,2)
        self.assertEqual(play.call_args.kwargs['allowed'],[(809,883),(978,765)])
        self.assertEqual(seen.count(('tap',1340,182)),1)
