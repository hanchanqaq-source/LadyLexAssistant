"""Synthetic cards. A missing or ambiguous icon never means an unlocked ship."""
import unittest
import numpy as np
from lady import cards


def ui(*more):
    return [{'text':s,'box':[x,y,168,30],'score':.98} for s,x,y in
             [('选择舰船',216,27),('排列顺序',1677,527),('船坞容量',1506,39),('快速编队',1677,311),
              ('显示切换',1670,146),('全部舰船',1661,204),('类型',1720,674),('22/1000',1707,37),*more]]


def sample():
    image=np.zeros((1080,1920,3),np.uint8)
    for y in [563,994]:
        for j in range(7):
            x=86+round(j*211.9)
            image[y-44:y,x:x+190]=[170,102,23]
            image[y-81:y-55,x:x+75]=[20,230,244]
            image[y-116:y-84,x:x+144]=[180,180,180]
            b=image[y-114:y-87,x+156:x+190]
            if j in (1,2):
                color=[19,185,239] if j==1 else [170,170,170]
                b[5:12,10:12]=color
                b[5:12,18:20]=color
                b[5:7,11:19]=color
                b[12:15,8:23]=color
                b[15:22,8:11]=color
                b[15:22,20:23]=color
                b[20:23,8:23]=color
            if j==3:b[:]=[166,166,166]
            if j==4:b[13:23,8:23]=[18,167,237]
            if j==5:b[14:16,10:19]=[172,172,172]
    return image


class CardTest(unittest.TestCase):
    def test_current_activity_requires_a_unique_label_in_the_same_slot(self):
        marks=[('修理中',604,792),('远征中',816,793),('远征中',393,361),
               ('出征中',710,360),('修理中',1241,156),('修理中',1452,360)]
        for w,h in [(1920,1080),(1280,720)]:
            frame=sample()[(np.arange(h)*1080//h)[:,None],np.arange(w)*1920//w]
            labels=ui()+[{'text':name,'box':[round((x-48)*w/1920),round((y-15)*h/1080),
                                                round(96*w/1920),round(30*h/1080)],
                           'score':.79 if x==1452 else .97} for name,x,y in marks]
            data=cards.read(frame,labels,lambda _:[])
            self.assertEqual({i:r['activity'] for i,r in enumerate(data) if 'activity' in r},
                             {1:'远征中',9:'修理中',10:'远征中'})
            self.assertNotIn('activity',cards.read(frame,labels+[labels[-4]],lambda _:[])[1])

    def test_two_rows_are_read_in_order_with_separate_fields(self):
        seen=[]
        def recognize(b):
            seen.append(b)
            return [{'text':text,'box':[x,y,60,18],'score':.97} for x,y,text in
                    [(239,6,'战巡(E国)'),(239,52,'LV.101'),(268,91,'胡德'),(466,235,'Z31')]]
        labels=ui()
        labels[0]['text']='选择舰船点击右侧星标可切换显示全部舰船和标记的舰船'
        data=cards.read(sample(),labels,recognize)
        self.assertEqual(len(seen),1)
        self.assertEqual(seen[0].shape,(292,1554,3))
        self.assertEqual(len(data),14)
        self.assertEqual([r['lock'] for r in data[:7]],['unknown','main','copy']+['unknown']*4)
        self.assertEqual(data[1]['level']['text'],'LV.101')
        self.assertEqual(data[1]['name']['text'],'胡德')
        self.assertEqual(data[1]['type']['text'],'战巡(E国)')
        self.assertEqual(data[9]['name']['text'],'Z31')
        self.assertNotIn('level',data[9])

    def test_reject_unrecognized_layout_dialog_and_duplicate_field(self):
        img=sample()
        for labels in [ui(('是否更换',830,487)),ui(('确定',810,557)),ui()[1:],ui()[2:]]:
            self.assertIsNone(cards.read(img,labels,lambda _:self.fail('unknown screen')))
        self.assertIsNone(cards.read(img[:819],ui(),lambda _:self.fail('aspect')))
        self.assertIsNone(cards.read(img*0,ui(),lambda _:self.fail('missing bands')))
        hits=[{'text':s,'box':[250,91,71,21],'score':.97} for s in ('胡德','无敌')]
        self.assertNotIn('name',cards.read(img,ui(),lambda b:hits)[1])
