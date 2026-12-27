"""Read the token icons beside the trophy balance and fully visible prices."""
import re
import time
import numpy as np

BLOCK=re.compile('购买|确认|支付|是否|取消|确定|不足|充值|立即兑换|兑换数量|钻石|重置|使用道具|刷新|已选择')


def _chip(image, x, y, price):
    h,w=image.shape[:2]
    dy,dx=(45,57) if price else (47,54)
    pixels=image[(np.arange(y,y+dy)*h//1080)[:,None],np.arange(x,x+dx)*w//1920]
    b,g,r=pixels[:,:,:3].astype(np.int16).transpose(2,0,1)
    red=np.count_nonzero((r>g+22)&(r>b+10))
    dark=np.count_nonzero((r<25)&(b<53)&(g<30))
    blue=np.count_nonzero((b>160)&(g>91)&(r<102))
    gold=np.count_nonzero((r>165)&(g>130)&(b<100))
    if not (940<=blue<=1999 if price else blue<220):
        return None
    if 8<=red<=125 and 210<=dark<=760 and gold<45:
        return 'trophy'
    if 100<=red<=295 and dark<90 and 14<=gold<=115:
        return 'medal'
    return None


def read(image,lines):
    h,w=image.shape[:2]
    if h<640 or abs(w/h-16/9)>.018 or image.ndim!=3 or image.shape[2]<3:
        return None
    seen=set()
    prices=[]
    for line in lines:
        label=line['text']
        if BLOCK.search(label):
            return None
        x,y,dx,dy=line['box']
        if not (0<=x<x+dx<=w and 0<=y<y+dy<=h):
            continue
        left=x*1920/w
        cy=(y+dy/2)*1080/h
        if line['score']>=.83:
            for i,key in enumerate(('全部','装备','换装','舰船','其他')):
                if label==key and abs(left-300-i*248)<62 and cy<99:
                    seen.add(label)
            if label=='类型' and abs(left-790)<65 and abs(cy-154)<32:
                seen.add(label)
        if (1610<left<1764 and 310<=cy<=1004 and
                re.fullmatch('[1-9][0-9]{0,4}',label)):
            prices.append((int(cy),y+dy//2))
    if len(seen)!=6 or len(prices)>5:
        return None
    marks=[(y,_chip(image,1542,cy-22,True)) for cy,y in prices]
    loot=dict(balance=_chip(image,1610,129,False)=='trophy',
              prices=[y for y,kind in marks if kind=='trophy'])
    medals=dict(balance=_chip(image,1406,129,False)=='medal',
                prices=[y for y,kind in marks if kind=='medal'])
    if medals['balance'] or medals['prices']:
        loot['medals']=medals
    return loot


def _station(frame,image):
    """Require both wallet icons, a selected equipment tab and a visible thumb."""
    mark=frame.get('loot') or {}
    medals=mark.get('medals') or {}
    if not (mark.get('balance') and medals.get('balance') and
            2<=len(mark['prices'])+len(medals['prices'])<=5):
        return None
    h,w=image.shape[:2]
    if (w,h)!=(frame['width'],frame['height']) or h<640 or abs(w/h-16/9)>.018:
        return None
    blue=image[27*h//1080:71*h//1080,506*w//1920:695*w//1920,0]
    other=image[19*h//1080:80*h//1080,245*w//1920:435*w//1920,0]
    if blue.mean()<=150 or other.mean()>=155:
        return None
    rail=image[np.arange(188,1051)*h//1080,1834*w//1920,:3]
    indices=np.flatnonzero(rail.min(axis=1)>213)
    if not 55<=len(indices)<=86 or indices[-1]-indices[0]>90:
        return None
    lines=[];key=[];wallet=[];other_wallet=[];limits=0
    for r in frame['lines']:
        t=r['text']
        if BLOCK.search(t):
            return None
        x,y,_,dy=r['box']
        left=x*1920/w
        cy=(y+dy/2)*1080/h
        if 1588<left<1710 and abs(cy-154)<32 and r['score']>=.84 and re.fullmatch('0|[1-9][0-9]{0,5}',t):
            wallet.append(t)
        if 1388<left<1510 and abs(cy-154)<32 and re.fullmatch('[0-9]{1,6}',t):
            other_wallet.append(int(t))
        if 645<left<766 and 220<cy<1010 and re.fullmatch('剩[余餘][0-9]{1,3}次[兑兌][换換]',t):
            limits+=1
        if ((cy<99 and t in ('全部','装备','换装','舰船','其他')) or
                (120<cy<193 and (t=='类型' or left>1380 and t.isdigit())) or
                (210<cy<1018 and (642<left<1458 or 1610<left<1764 and t.isdigit()))):
            lines.append(r)
            key.append((t,x,y))
    if len(wallet)!=1 or len(other_wallet)!=1 or limits<2 or len(lines)>38:
        return None
    page=dict(width=w,height=h,lines=lines,loot=mark,shelf=True)
    return (w,h,wallet[0],other_wallet[0]),int(indices[0])+188,sorted(key),page


def inspect(capture,send,pages,report,pause=time.sleep):
    """One fixed gesture in the description area. Never select a product."""
    previous=None
    while len(pages)<280:
        a=_station(*capture())
        if not a:
            return '请打开战利品装备页，保持全屏并关闭遮挡'
        if previous:
            if a[0]!=previous[0] or not 0<=a[1]-previous[1]<=5:
                return '余额、尺寸或滚动位置异常，已停止核价'
        b=_station(*capture())
        if not b or a[:3]!=b[:3] or a[3]['loot']!=b[3]['loot']:
            return '画面未稳定，已停止核价'
        if previous and a[1]==previous[1] and a[2]==previous[2]:
            return '列表不再移动，请核对最后一页'
        pages.append(b[3])
        report('核价第'+str(len(pages))+'页')
        if len(pages)>=280:
            break
        w,h=a[0][:2]
        x=1230*w//1920
        send('swipe',x,876*h//1080,x,602*h//1080,1180)
        previous=b
        pause(1.96)
    return '达到 280 页上限，请核对最后一页'
