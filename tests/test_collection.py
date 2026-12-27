import unittest
from lady.plan import validate,compile_plan
from lady.collection import decide, collect


def frame(*labels):
    return dict(width=1280,height=720,lines=[dict(text=x if type(x) is str else x[0],
        score=.99 if type(x) is str else x[1],box=[1199,662,70,34] if x=='出征'
        else [30+125*i,180+50*i,105,28]) for i,x in enumerate(labels)])


class Collection(unittest.TestCase):
    def test_weekly_sign_grid_needs_aligned_days_and_a_unique_button(self):
        words=['每日签到','第一天','第二天','第三天','第四天','第五天','第六天','第七天','领取奖励','出征']
        grid=frame(*words)
        hits=grid['lines']
        hits[0]['box']=[130,192,123,31]
        for i in range(1,8):
            hits[i]['box']=[195+(i-1)*120 if i<7 else 967,273,56,26]
        hits[8]['box']=[588,466,96,28]
        self.assertEqual(decide('sign','start',grid),('take',636,480))
        self.assertEqual(decide('sign','take',grid)[0],'stop')
        popup=frame('获得','燃料','弹药','确认')
        for r,box in zip(popup['lines'],[[388,181,50,22],[420,333,54,24],[546,333,54,24],[607,388,67,26]]):
            r['box']=box
        receipt=dict(grid,lines=hits+popup['lines'])
        self.assertEqual(decide('sign','start',receipt)[0],'stop')
        self.assertEqual(decide('sign','take',receipt)[0],'done')
        for extra in ('补签','获得','确认','领取奖励','消耗'):
            self.assertEqual(decide('sign','start',{**grid,'lines':hits+frame(extra)['lines']})[0],'stop')
        self.assertEqual(decide('mail','start',grid)[0],'stop')
        hits[8]['box']=[1110,590,90,30]
        self.assertEqual(decide('sign','start',grid)[0],'stop')
        self.assertEqual(decide('sign','start',frame('每日签到','领取奖励','出征'))[0],'stop')
    def test_claims_can_skip_signed_in_and_never_ack_a_generic_confirmation(self):
        signed=frame('每日签到','已签到','返回母港')
        mail=frame('收件箱','没有未领取的附件')
        shots=iter([signed,signed,mail])
        taps=[];receipts=[]
        collect(['sign','mail'],lambda:next(shots),lambda x,y:taps.append((x,y)),receipts.append,lambda ms:None)
        self.assertEqual(receipts,['sign','mail'])
        self.assertEqual(len(taps),1)
        self.assertEqual(decide('sign','back',frame('每日签到','已签到','确定'))[0],'stop')
    def test_ordered_opt_in_fields_and_cannot_be_combined_with_rotation(self):
        base=dict(items=[],exitGame=False,collect=['sign','mail'])
        self.assertEqual(compile_plan(base),[])
        for content in ([],['buy'],['sign','sign'],['mail','sign'],[False],None,'mail'):
            with self.assertRaises(ValueError):validate({**base,'collect':content})
        with self.assertRaises(ValueError):validate({**base,'exitGame':True})
        self.assertEqual(len(compile_plan(dict(items=[dict(kind='claim')],exitGame=False,collect=['mail']))),1)

    def test_unique_token_pairs_only_no_transaction_pages_or_unrequested_rewards(self):
        self.assertEqual(decide('mail','start',frame('邮件','出征'))[0],'enter')
        self.assertEqual(decide('sign','start',frame('签到','出征'))[0],'enter')
        self.assertEqual(decide('sign','enter',frame('每日签到','今日未签到','立即签到'))[0],'take')
        self.assertEqual(decide('mail','enter',frame('收件箱','有附件','全部领取'))[0],'take')
        self.assertEqual(decide('mail','enter',frame('收件箱','已全部领取'))[0],'done')
        self.assertEqual(decide('mail','take',frame('邮件领取成功'))[0],'done')
        for x in [frame('收件箱','有附件','全部领取','确认删除'),frame('每日任务','有附件','全部领取'),
                  frame('邮件','有附件','全部领取','全部领取'),frame('邮箱','未领取',('全部领取',.84)),
                  frame('出征','邮箱','钻石'),frame('邮件','全部领取'),frame('出征','只有图标')]:
            self.assertEqual(decide('mail','start',x)[0],'stop')
        self.assertEqual(decide('sign','enter',frame('每日签到','补签','今日未签到','立即签到'))[0],'stop')
        self.assertEqual(decide('mail','take',frame('收件箱','有附件','全部领取'))[0],'stop')

    def test_confirmed_state_before_and_after_and_no_repeated_claim(self):
        port=frame('出征','邮件')
        mail=frame('邮件','有附件','领取全部附件')
        done=frame('邮件','已全部领取')
        shots=iter([port,port,mail,mail,done])
        taps=[];receipts=[]
        collect(['mail'],lambda:next(shots),lambda x,y:taps.append((x,y)),receipts.append,lambda ms:None)
        self.assertEqual(len(taps),2);self.assertEqual(receipts,['mail'])
        for images in ([port,frame('邮箱','登录')],[mail,mail,mail],[mail,frame('邮件','有附件','领取全部附件','付费确认')]):
            shots=iter(images);taps=[];receipts=[]
            with self.assertRaises(ValueError):
                collect(['mail'],lambda:next(shots),lambda x,y:taps.append((x,y)),receipts.append,lambda ms:None)
            self.assertLessEqual(len(taps),1)
            self.assertFalse(receipts)
