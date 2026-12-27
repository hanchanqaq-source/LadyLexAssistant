"""Opt-in collection uses only reviewed text buttons, never a generic confirmation."""
import json
import time
from pathlib import Path

RULES=json.loads((Path(__file__).resolve().parents[1]/'web/pages.json').read_text('utf8'))
STOP=('stop',0,0)


def decide(kind,phase,frame):
    if kind not in ('sign','mail') or phase not in ('start','enter','take','back'):
        return STOP
    spec=RULES[kind]
    hits=frame['lines']
    if any(bad in h['text'] for h in hits for bad in RULES['stop']):
        return STOP
    strong=[r for r in hits if r['score']>=.92]
    def has(key):
        return any(h['text'] in spec[key] for h in strong)
    def target(key,op):
        options=[r for r in hits if r['text'] in spec[key]]
        if len(options)!=1 or options[0]['score']<.92:
            return STOP
        x,y,w,h=options[0]['box']
        if min(x,y)<0 or w<12 or h<9 or x+w>frame['width'] or y+h>frame['height']:
            return STOP
        return (op,x+w//2,y+h//2)
    if phase=='back':
        return target('back','back') if kind=='sign' and has('title') and has('done') and not has('pending') else STOP
    if kind=='sign' and any(h['text'] in spec['gridButton'] for h in hits):
        # The port below the sign-in dialog also says 出征. Never tap its heading.
        width,height=frame['width'],frame['height']
        def inside(h,l,t,r,b):
            x,y,w,a=h['box']
            return l*width<x+w/2<r*width and t*height<y+a/2<b*height
        if not any(h['text']=='每日签到' and inside(h,.08,.23,.25,.36) for h in strong):
            return STOP
        if phase=='take':
            won=any(h['text']=='获得' and inside(h,.25,.21,.42,.34) for h in strong)
            items={h['text'] for h in strong if h['text'] in spec['rewardItems'] and inside(h,.28,.35,.73,.55)}
            return ('done',0,0) if won and len(items)>=2 else STOP
        if any(k in h['text'] for h in hits for k in spec['gridBlock']):
            return STOP
        for i,day in enumerate(spec['days']):
            expected=.175+i*.094 if i<6 else .782
            if not any(h['text']==day and inside(h,expected-.04,.34,expected+.04,.46) for h in strong):
                return STOP
        choice=target('gridButton','take')
        return choice if .45*width<choice[1]<.55*width and .61*height<choice[2]<.76*height else STOP
    if phase=='take' and has('receipt'):
        return ('done',0,0)
    if has('title') and has('done') and not has('pending'):
        return ('done',0,0)
    if phase=='take':
        return STOP
    if has('title') and has('pending') and not has('done'):
        return target('take','take')
    if phase=='start' and any(r['text']=='出征' and r['box'][0]>.86*frame['width'] and
                              r['box'][1]>.82*frame['height'] for r in strong):
        return target('entry','enter')
    return STOP


def collect(kinds,read,tap,receipt,pause=time.sleep):
    for i,kind in enumerate(kinds):
        phase='start'
        for _ in range(3):
            page=read()
            decision=decide(kind,phase,page)
            op,x,y=decision
            if op=='done':
                receipt(kind)
                if i+1<len(kinds):
                    back=decide(kind,'back',page)
                    if back[0]=='back':
                        pause(.4)
                        if decide(kind,'back',read())!=back:
                            raise ValueError('页面发生变化，请检查下一项')
                        tap(*back[1:])
                        pause(1.1)
                break
            if op=='stop':
                raise ValueError(RULES[kind]['label']+'未找到清晰的状态或唯一按钮，请在对应页面核对')
            pause(.4)
            if decision!=decide(kind,phase,read()):
                raise ValueError('两次画面不同，停止领取')
            tap(x,y)
            phase=op
            pause(1.1)
        else:
            raise ValueError('无法核对领取结果，请回到游戏确认')
