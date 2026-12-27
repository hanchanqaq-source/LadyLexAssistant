"""Read only the seven-column ship list. Keep three text lines apart and inspect the lock itself."""
import re
import numpy as np

BLOCK=re.compile('是否|确定|确认|取消|立即|购买|钻石|加速|重置|强化素材|解除|快速修理|消费|支付|重连|公告|更换中')
HEADERS=('选择舰船','船坞容量','排列顺序','快速编队','显示切换','全部舰船')
ACTIVITIES=('远征中','修理中','入浴中','出征中')


def _activity(lines,w,h,left,end):
    # The banner is centered 202 px above the name strip's lower edge at 1080p.
    found=[]
    for r in lines:
        if r['text'] not in ACTIVITIES or not .88<=r['score']<=1:
            continue
        x,y,dx,dy=r['box']
        if not (0<=x<x+dx<=w and 0<=y<y+dy<=h):
            continue
        cx,cy=(x+dx/2)*1920/w,(y+dy/2)*1080/h
        if (left<=x*1920/w and (x+dx)*1920/w<=left+190 and
                abs(cx-left-95)<=28 and abs(cy-end+202)<=23 and
                44<=dx*1920/w<=168 and 12<=dy*1080/h<=65):
            found.append(r['text'])
    return found[0] if len(found)==1 else None


def _lock(area):
    b,g,r=np.moveaxis(area.astype(np.int16),-1,0)
    if (r+g+b<282).sum()<498:
        return 'unknown'
    gold=(r>190)&(g>125)&(b<104)
    gray=(area.min(axis=2)>110)&(np.ptp(area,axis=2)<35)

    def valid(mask):
        # Require the upper shackle, middle and bottom edges on a dark background.
        return (mask[3:12,7:24].sum()>=13 and mask[11:17,6:25].sum()>=27 and
                mask[18:25,6:25].sum()>=18 and mask[:3].sum()<12 and
                mask[:,0:5].sum()+mask[:,26:].sum()<14)

    if 107<=gold.sum()<=225 and gray.sum()<12 and valid(gold):
        return 'main'
    if 72<=gray.sum()<=204 and gold.sum()<6 and valid(gray):
        return 'copy'
    return 'unknown'


def _ends(image):
    a=image[:,80:1550:3].astype(np.int16)
    blue=(a[:,:,0]>149)&(a[:,:,1]>80)&(a[:,:,0]-a[:,:,2]>100)&(a[:,:,1]-a[:,:,2]>45)
    ids=np.flatnonzero(blue.mean(axis=1)>.52)
    ends=[int(part[-1])+1 for part in np.split(ids,np.flatnonzero(np.diff(ids)>1)+1)
          if 39<=len(part)<=52 and 250<=part[-1]<1034]
    if len(ends)>2 or (len(ends)==2 and not 425<=ends[1]-ends[0]<=438):
        return []
    return ends


def read(image,lines,ocr):
    h,w=image.shape[:2]
    if h<640 or h>4320 or abs(w/h-16/9)>.018:
        return None
    labels={r['text'] for r in lines if r['score']>=.8}
    if any(s.startswith('选择舰船点击右侧星标') for s in labels):
        labels.add('选择舰船')
    if not all(label in labels for label in HEADERS) or any(BLOCK.search(r['text']) for r in lines):
        return None
    if (w,h)!=(1920,1080):
        image=image[(np.arange(1080)*h//1080)[:,None],np.arange(1920)*w//1920]
    ends=_ends(image)
    if not ends:
        return None
    sheet=np.zeros((len(ends)*146,1554,3),np.uint8)
    cards=[]
    for i,y in enumerate(ends):
        for j in range(7):
            x=86+round(j*211.9)
            card=image[y-118:y,x:x+190]
            cards.append({'lock':_lock(card[4:31,156:190])})
            activity=_activity(lines,w,h,x,y)
            if activity:
                cards[-1]['activity']=activity
            left=j*222+15
            for row,start,end,width in ((5,1,34,190),(50,36,63,82),(90,74,118,190)):
                y0=i*146+row
                sheet[y0:y0+end-start,left:left+width]=card[start:end,:width]
    observed=set()
    for r in ocr(sheet):
        x,y,width,height=r['box']
        if min(x,y)<0 or min(width,height)<=0 or x+width>1554 or y+height>len(sheet) or r['score']<.6:
            continue
        row=(2*y+height)//292
        col=(2*x+width)//444
        band=y+height/2-row*146
        if row>=len(ends) or col>6 or x<col*222 or x+width>(col+1)*222:
            continue
        field='type' if 2<=band<42 else 'level' if 47<=band<81 else 'name' if 86<=band<=138 else ''
        if not field:
            continue
        slot=row*7+col
        if (slot,field) in observed:
            cards[slot].pop(field,None)
        else:
            cards[slot][field]={'text':r['text'],'score':float(r['score'])}
        observed.add((slot,field))
    return cards
