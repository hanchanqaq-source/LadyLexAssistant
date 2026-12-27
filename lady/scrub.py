"""Free bath mini-game. No quick-repair taps, payment flows or external input scripts."""
from functools import lru_cache
import math
import re
import time

import numpy as np

BLOCK=re.compile('快速修|立即|确认|确定|是否|加速|取消|购买|充值|使用|消耗|支付|付费|钻石|验证码|登录|隐私|聊天|邮件|重连|公告|网络异常')
TIMER=re.compile(r'(?<![0-9])([0-9]{1,2})[:.：]([0-9]{2})[:.：]([0-9]{2})[.。]?$')
VECTORS={'R':(1,0),'D':(0,1),'L':(-1,0),'U':(0,-1)}


def _rows(page):
    w,h=page['width'],page['height']
    if h<640 or abs(w/h-16/9)>.018 or len(page['lines'])>80:
        return []
    rows=[]
    for r in page['lines']:
        text=r['text']
        if BLOCK.search(text):
            return []
        # The shadowed corner label corroborates the board. It is never a tap target.
        threshold=.64 if text in ('放弃','放棄') else .82
        if not threshold<=r['score']<=1:
            continue
        x,y,a,b=r['box']
        if min(x,y)<0 or min(a,b)<=0 or x+a>w or y+b>h:
            return []
        rows.append((text,(x+a)*1920/w,y*1080/h))
    if not (any(t=='选择舰船' and x>1680 and y<125 for t,x,y in rows) and
            any(t=='更换装饰' and x>1710 and 201<y<343 for t,x,y in rows) and
            len({t for t,x,y in rows if t.endswith('号浴场') and x<315 and 153<y<528})>=2):
        return []
    return rows


def idle(page):
    return bool(_rows(page)) and not any(re.search('搓背|放弃|放棄|成功|失败|箭头|选择受损',r['text']) for r in page['lines'])


def targets(page):
    if not idle(page):
        return []
    rows=_rows(page)
    found=[]
    w,h=page['width'],page['height']
    for text,x,y in rows:
        m=TIMER.search(text)
        if not m or not 238<x<1170 or not 564<y<756:
            continue
        hour,minute,sec=map(int,m.groups())
        if max(minute,sec)>59 or hour*3600+minute*60+sec<20:
            continue
        # OCR sometimes merges the clock with steam on its left. Anchor on its
        # right edge. Hit the water below it, never the tool bubble above/right.
        point=(round((x-83)*w/1920),round((y+169)*h/1080))
        if any(math.dist(p,point)<.055*w for p in found):
            return []
        found.append(point)
    return sorted(found,key=lambda p:(-p[1],-p[0])) if len(found)<=4 else []


@lru_cache(maxsize=1)
def _masks():
    y,x=np.mgrid[-62:63,-62:63]
    def segment(a,b,c,d):
        u=np.clip(((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2),0,1)
        return np.hypot(x-a-(c-a)*u,y-b-(d-b)*u)
    dist=np.minimum.reduce([segment(-44,0,44,0),segment(3,-42,44,0),segment(3,42,44,0)])
    masks=[]
    for i in range(4):
        d=np.rot90(dist,-i)
        masks.append((np.where(d<6),np.where((d>10)&(d<15))))
    return masks


def directions(image,page):
    """Require a full arrow board, a live colored countdown and clear score margins."""
    w,h=page['width'],page['height']
    if image.shape!=(h,w,3):
        return None
    rows=_rows(page)
    if not (any(t in ('放弃','放棄') and x>1660 and y>916 for t,x,y in rows) and
            any('箭头' in t and '滑屏' in t and '搓背' in t and 930<y<1064 for t,x,y in rows)):
        return None
    stripe=image[round(h*796/1080):round(h*823/1080),round(w*314/1920):round(w*1604/1920)]
    valid=(stripe[:,:,0]<110)&(stripe[:,:,2]>168)&(stripe[:,:,1]>45)
    if valid.sum(axis=1).max()<w*.345:
        return None
    ys=np.minimum(h-1,np.round(np.arange(595,737)*h/1080).astype(int))
    xs=np.minimum(w-1,np.round(np.arange(1920)*w/1920).astype(int))
    region=image[ys[:,None],xs[None,:]].mean(axis=2)
    order=''
    for col in range(6):
        cx=round(1920*(2+col)/9)
        scores=[]
        for key,(inside,outline) in zip(VECTORS,_masks()):
            best=-float('inf')
            for x in range(cx-4,cx+6,2):
                for y in range(66,75,2):
                    patch=region[y-62:y+63,x-62:x+63]
                    best=max(best,patch[inside].mean()-patch[outline].mean())
            scores.append((best,key))
        scores.sort(reverse=True)
        if scores[0][0]<16 or scores[0][0]-scores[1][0]<6:
            return None
        order+=scores[0][1]
    return order


def result(page):
    rows=_rows(page)
    success=any('搓背成功' in t and 555<y<706 for t,x,y in rows)
    miss=any('搓背失败' in t and 555<y<706 for t,x,y in rows)
    credit=any('修理时间减少10%' in t.replace('％','%') and 683<y<792 for t,x,y in rows)
    if success and credit and not miss:
        return 'ok'
    if miss and not success and not credit:
        return 'miss'
    return None


def play(read,send,report,pause=time.sleep,clock=time.monotonic,allowed=None):
    """Visit each initially visible timer once. Leave unrecognized dialogs untouched."""
    page,_=read()
    w,h=page['width'],page['height']
    def fresh():
        current,pic=read()
        if (current['width'],current['height'])!=(w,h):
            raise ValueError('屏幕大小发生变化，请检查浴场')
        return current,pic

    done=0
    # Only the previously verified new positions may survive a missing OCR frame.
    # Retry reads, never replay a tap or recover through a dialog.
    planned=targets(page) if allowed is None else allowed
    for x,y in planned:
        close=lambda r:math.dist((x,y),r)<w*.021
        if sum(map(close,planned))!=1:
            continue
        streak=0
        attempts=5 if allowed is not None else 2
        for attempt in range(attempts):
            if attempt:
                if not streak:pause(.28)
                page,_=fresh()
            if not idle(page):
                return done
            matches=[p for p in targets(page) if close(p)]
            streak=streak+1 if len(matches)==1 else 0
            if streak==2:
                x,y=matches[0]
                break
        else:
            report('未连续读到新增计时，跳过该舰搓背')
            continue
        report('核对搓背箭头')
        start=clock()
        send('tap',x,y)
        pause(.88)
        task,pic=fresh()
        if targets(task):
            page=task
            continue
        order=directions(pic,task)
        if not order:
            raise ValueError('搓背提示不完整，已停止，不会确认道具')
        for direction in order:
            if clock()-start>7.85:
                raise ValueError('搓背时间不足，请检查剩余时间')
            dx,dy=VECTORS[direction]
            send('swipe',round((960-160*dx)*w/1920),round((527-160*dy)*h/1080),
                 round((960+160*dx)*w/1920),round((527+160*dy)*h/1080),94)
        pause(1.25)
        end,_=fresh()
        outcome=result(end)
        if not outcome or result(fresh()[0])!=outcome:
            raise ValueError('未核实搓背结果，保留游戏页面供检查')
        if outcome=='ok':
            done+=1
            report('搓背成功，修理时间减少 10%')
        else:
            report('搓背未成功，保留自然修理')
        send('tap',round(w*0.5),round(h*634/1080))
        pause(1.35)
        page,_=fresh()
    return done
