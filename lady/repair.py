"""Confirmed natural repairs, followed by the free bath interaction on new timers only."""
import math
import re
import time
import numpy as np
from . import scrub,inspection

ANCHORS=(('选择受损舰船',81,74),('快速修理',724,158),('全部入浴',1226,150),('全部修理',1532,148))


def _panel_rows(frame):
    for r in frame['lines']:
        if r['text']!='快速修理' and inspection.STOP.search(r['text']):
            return []
    safe=dict(frame,lines=[dict(r,text='快修开关') if r['text']=='快速修理' else r for r in frame['lines']])
    try:
        return inspection._rows(safe)
    except ValueError:
        return []


def panel(frame,pic):
    w,h=frame['width'],frame['height']
    if pic.shape!=(h,w,3):
        return None
    rows=_panel_rows(frame)
    for label,px,py in ANCHORS:
        hits=[(x,y,r) for t,x,y,r in rows if t==('快修开关' if label=='快速修理' else label)]
        if len(hits)!=1:
            return None
        x,y,r=hits[0]
        if abs(px-x)>66 or abs(py-y)>38 or r['score']<.84:
            return None
    # A single grey switch is needed in addition to matching both distinct buttons.
    toggle=pic[round(165*h/1080):round(198*h/1080),round(872*w/1920):round(952*w/1920)]
    if toggle.mean()<=150 or (toggle.max(axis=2)-toggle.min(axis=2)).mean()>=11:
        return None
    elapsed=[r for t,x,y,r in rows if '耗时' in t and y>805]
    hp=[r for t,x,y,r in rows if re.fullmatch(r'\d{1,3}/\d{1,3}',t) and 690<y<835 and r['score']>.79]
    if not elapsed and not hp and not any(y>380 for _,_,y,_ in rows):
        return 'empty'
    if not 1<=len(elapsed)==len(hp)<=6:
        return None
    for r in hp:
        current,full=map(int,r['text'].split('/'))
        if not 0<current<full:
            return None
    left=pic[round(140*h/1080):round(212*h/1080),round(1206*w/1920):round(1458*w/1920)]
    b,g,r=left.mean(axis=(0,1))
    return 'normal' if b>146 and b-r>68 and b-g>26 else None


def dismiss(page,pic):
    """Recognize the white X on an empty list only, distinct from either repair control."""
    if panel(page,pic)!='empty':
        return None
    w,h=page['width'],page['height']
    y,x=np.mgrid[-21:22,-21:22]
    cross=(np.abs(np.abs(y)-np.abs(x))<=2)&(np.maximum(np.abs(y),np.abs(x))<15)
    aside=np.abs(np.abs(y)-np.abs(x))>9
    best=None
    for cx in range(1829,1842,2):
        for cy in range(90,103,2):
            patch=pic[np.rint((y+cy)*h/1080).astype(int),np.rint((x+cx)*w/1920).astype(int)].astype(float)
            white=patch[cross].min(axis=1).mean()
            blue=patch[aside].mean(axis=0)
            if white<168 or blue[0]-blue[2]<68:
                continue
            score=white-blue.mean()-.03*math.hypot(cx-1835,cy-96)
            if best is None or score>best[0]:
                best=(score,cx,cy)
    return best[1:] if best and best[0]>60 else None


def new_places(previous,page):
    w,h=page['width'],page['height']
    older=[]
    for old in previous:
        for r in old['lines']:
            if scrub.TIMER.search(r['text']):
                x,y,a,_=r['box']
                older.append((x+a-83*w/1920,y+169*h/1080))
    return [p for p in scrub.targets(page) if not any(math.dist(p,q)<.042*w for q in older)]


def lineup(p):
    try:
        rows=inspection._rows(p)
    except ValueError:
        return False
    want=(('编队',296),('补给',548),('装备',792),('修理舰船',1706))
    return all(sum(t==key and abs(x-px)<72 and y<80 and r['score']>.84 for t,x,y,r in rows)==1
               for key,px in want) and not any(t in ('出征准备','快速编队','全部入浴') for t,_,_,_ in rows)


def bath(p):
    return bool(scrub._rows(p)) and not any(re.search('搓背|放弃|放棄|箭头|选择受损',r['text']) for r in p['lines'])

def _stock(page):
    header=[r for r in page['lines'] if r['text'] in {key for key,_,_ in ANCHORS}]
    numbers=sorted(((x,r) for t,x,y,r in _panel_rows(page) if 116<x<692 and
                   130<y<189 and re.fullmatch('[0-9]{1,7}',t)),key=lambda pair:pair[0])
    if (len(header)!=4 or len(numbers)!=3 or
            any(abs(x-expected)>48 or r['score']<.84 for (x,r),expected in zip(numbers,(161,369,539)))):
        raise inspection.TourPaused('没能核对快修数量，已停止检查')
    return dict(width=page['width'],height=page['height'],lines=header+[r for x,r in numbers])


def inspect_stock(read,send,pages,report,pause=time.sleep):
    """Read-only route. Only a verified empty list allows further navigation."""
    if not isinstance(pages,list):
        raise ValueError('缺少库存记录')
    try:
        _visit(read,send,report,pause,pages)
    except ValueError as exc:
        raise inspection.TourPaused(str(exc)) from exc


def run(read,send,report,pause=time.sleep):
    return _visit(read,send,report,pause,None)


def _visit(read,send,report,pause,pages):
    page,pic=read()
    w,h=page['width'],page['height']
    def fresh():
        p,b=read()
        if p['width']!=w or p['height']!=h or b.shape!=(h,w,3):
            raise ValueError('画面尺寸已改变，暂停入浴')
        return p,b

    def tap(x,y,check):
        nonlocal page,pic
        if not check(page,pic):
            raise ValueError('没有确认浴场或船坞，已暂停')
        again,img=fresh()
        if not check(again,img):
            raise ValueError('入浴前画面已变化，已停止')
        send('tap',round(x*w/1920),round(y*h/1080))
        pause(1.66)
        page,pic=fresh()
        return again

    def close_empty():
        target=dismiss(page,pic)
        if not target:
            raise ValueError('未发现空名单的关闭标记，已停止')
        tap(*target,lambda p,b:dismiss(p,b)==target)

    report('核对快修库存' if pages is not None else '检查自然修理')
    tap(1574,1012,lambda p,b:inspection.action('quests',p) is not None)
    tap(1760,43,lambda p,b:lineup(p))
    previous=[page]
    previous.append(tap(1769,77,lambda p,b:bath(p)))
    state=panel(page,pic)
    if pages is not None:
        if state not in ('normal','empty'):
            raise inspection.TourPaused('未确认快修库存页，请核对游戏画面')
        first=_stock(page)
        page,pic=fresh()
        if panel(page,pic)!=state:
            raise inspection.TourPaused('受损名单已变化，已停止检查')
        again=_stock(page)
        if [r['text'] for r in first['lines'][-3:]]!=[r['text'] for r in again['lines'][-3:]]:
            raise inspection.TourPaused('库存前后不一致，请重新识别')
        pages.append(again)
        if state!='empty':
            raise inspection.TourPaused('已读到库存和受损舰船，停在名单页，没有提交修理')
    if state=='empty':
        report('当前没有可入浴的舰船')
        close_empty()
    elif state=='normal':
        report('快修已关，安排自然入浴')
        confirmed=tap(1340,182,lambda p,b:panel(p,b)=='normal')
        expected=min(sum('耗时' in t and y>805 for t,_,y,_ in _panel_rows(confirmed)),
                     4-max(len(scrub.targets(p)) for p in previous))
        if panel(page,pic)=='empty':
            close_empty()
    else:
        raise ValueError('无法核实快修开关或受损名单，未提交修理')
    count=0
    if state=='normal':
        # Characters need time to enter the pool. Never choose an existing occupant.
        for i in range(21):
            if not bath(page):
                raise ValueError('请核对入浴结果，已停止操作')
            if len(new_places(previous,page))>=expected:
                break
            pause(1.35)
            page,pic=fresh()
        if new_places(previous,page):
            count=scrub.play(fresh,send,report,pause=pause,allowed=new_places(previous,page))
            page,pic=fresh()
        else:
            report('没有核实新增计时，跳过搓澡')
    tap(91,72,lambda p,b:bath(p))
    if lineup(page):
        tap(65,60,lambda p,b:lineup(p))
    if not inspection.action('quests',page):
        raise ValueError('已结束浴场检查，请核对是否回到母港')
    report('库存核对完毕，已回到母港' if pages is not None else '已回到母港，免费减时成功 '+str(count)+' 次')
    return count
