"""A single, bounded inspection of daily tasks. Navigation has no user-supplied actions."""
import json
from pathlib import Path
import re
import time

RULE=json.loads((Path(__file__).resolve().parents[1]/'web/inspection.json').read_text('utf8'))
STOP=re.compile(RULE['stop'])
STOCK=re.compile(RULE['stock'])
RATIO=re.compile(RULE['ratio'])
RIGHT=re.compile(RULE['right'])
FOOTER=re.compile(RULE['battleFooter'])
YARDS={'shipStock':'建造','gearStock':'开发'}


class TourPaused(ValueError):
    pass


def _row_index(y,first):
    return next((i for i in range(4) if abs(y-first-211*i)<42),None)


def _slot(t,x,y):
    if not (1185<x<1820 and 99<y<186 and re.fullmatch('[0-9]{1,6}',t)):
        return None
    return next((i for i in range(3) if abs(x-1319-210*i)<60),-1)


def _rows(frame,kind=''):
    w,h=frame['width'],frame['height']
    if h<640 or h>4320 or abs(w/h-16/9)>.018 or not 3<=len(frame['lines'])<=180:
        raise TourPaused('请以 16:9 横屏打开母港，关闭遮挡后重试')
    out=[]
    for r in frame['lines']:
        t=r['text']
        x,y,a,b=r['box']
        if (len(t)>86 or not 0<=r['score']<=1 or
                min(x,y)<0 or min(a,b)<=0 or x+a>w or y+b>h):
            raise TourPaused('画面变化或出现弹窗，已停止检查')
        if kind in YARDS and r['score']>=.92 and y*1080/h<=36:
            tab={'建造完成':300,'开发完成':796}.get(t)
            if tab and abs(x*1920/w-tab)<=36:
                t=t[:2]
                r=dict(r,text=t)
        if STOP.search(t):
            if (kind=='battle' and 15<x*1920/w<105 and 956<y*1080/h<1032
                    and r['score']>=.86 and FOOTER.fullmatch(t)):
                continue
            # Station headings only. The route touches tabs and the back arrow only.
            if (kind in YARDS and t=='点击开始'+YARDS[kind] and r['score']>=.86
                    and 1380<x*1920/w<1550 and _row_index(y*1080/h,232) is not None):
                continue
            raise TourPaused('画面变化或出现弹窗，已停止检查')
        out.append((t,x*1920/w,y*1080/h,r))
    return out


def _match(rows,kind):
    def group(key):
        for name,px,py in RULE['groups'][key]:
            matches=[r for t,x,y,r in rows if abs(x-px)<73 and abs(y-py)<47 and
                     (STOCK.fullmatch(t) if name=='#' else t==name)]
            if len(matches)!=1 or matches[0]['score']<.86:
                return False
        return True

    if kind in ('menu','submenu','openSidebar'):
        if not all(group(k) for k in ('home','top','menu')):
            return False
        if any(t in ('资源产量','任务目标','开始建造','开始开发') for t,_,_,_ in rows):
            return False
        extra=any(t=='特别船坞' or (t=='建造' and x>475) for t,x,_,_ in rows)
        return kind in (('submenu','openSidebar') if extra else ('menu','openSidebar')) and (not extra or group('submenu'))
    if kind in YARDS:
        if not group('yard'):
            return False
        counts=set()
        buttons=set()
        for t,x,y,r in rows:
            slot=_slot(t,x,y)
            if slot is not None:
                if slot<0 or slot in counts or r['score']<.86:
                    return False
                counts.add(slot)
            if t.startswith(('开始建造','开始开发')):
                index=_row_index(y,318)
                if (t!='开始'+YARDS[kind] or not 1422<x<1608 or r['score']<.86
                        or index is None or index in buttons):
                    return False
                buttons.add(index)
        return len(counts)==3 and bool(buttons)
    if kind in ('home','stock'):
        if not group('home') or not group('top'):
            return False
        title=any(t=='资源产量' and 845<x<1065 and 65<y<136 and r['score']>=.84 for t,x,y,r in rows)
        nums=sum(1130<x<1430 and 62<y<339 and bool(RATIO.fullmatch(t)) for t,x,y,_ in rows)
        if kind=='stock':
            return title and nums==4
        return not nums and not any('资源产量' in t or t in ('商城','图鉴','改造','任务目标','好友') for t,_,_,_ in rows)
    if kind in ('tasks','cards'):
        if not group('tasks'):
            return False
        goals=[y for t,x,y,r in rows if t.startswith('任务目标') and 420<x<645 and 109<y<929 and r['score']>=.73]
        marks=[y for t,x,y,r in rows if (t.startswith('任务完成度') or t=='领取奖励') and 1390<x<1750 and 96<y<924 and r['score']>=.7]
        if kind=='cards':
            if len(goals)!=3 or len(marks)!=3:
                return False
            goals.sort()
            if all(abs(y-230-i*270)<62 for i,y in enumerate(goals)):
                return True
            if not 132<=goals[0]<=168 or any('领取' in t for t,_,_,_ in rows):
                return False
            return all(abs(z-goals[0]-270*i)<=14 and
                       any(t.startswith('任务完成度') and 1420<x<1590 and abs(y-z-203)<17 and r['score']>=.84
                           for t,x,y,r in rows) and
                       any(t=='前往' and 1570<x<1710 and abs(y-z-73)<17 and r['score']>=.84
                           for t,x,y,r in rows)
                       for i,z in enumerate(goals))
        return bool(goals and marks) or any(t in ('暂无任务','暂无此类任务','没有任务','没有可接任务') for t,_,_,_ in rows)
    if kind in ('sea','battle'):
        if not group('sea'):
            return False
        cores=sum(t.endswith('改造核心') and x<1810 and 728<y<887 for t,x,y,_ in rows)
        reset=any(t=='重置' and x>1600 and y<215 for t,x,y,_ in rows)
        if kind=='sea':
            return not cores and not reset
        return cores>=4 and reset and sum(bool(re.fullmatch('[0-8]/8',t)) and y>840 for t,_,y,_ in rows)>=4
    return False


def action(name,frame):
    if name not in RULE['steps']:
        return None
    kind,*pts=RULE['steps'][name]
    try:
        if not _match(_rows(frame,kind),kind):
            return None
    except TourPaused:
        return None
    w,h=frame['width'],frame['height']
    if len(pts)==2:
        return ('tap',round(pts[0]*w/1920),round(pts[1]*h/1080))
    x,y,a,b,d=pts
    return ('swipe',round(x*w/1920),round(y*h/1080),round(a*w/1920),round(b*h/1080),d)


def cleaned(kind,frame):
    rows=_rows(frame,kind)
    if not _match(rows,{'quests':'tasks'}.get(kind,kind)):
        raise TourPaused('未确认当前页面，已停止检查')
    lines=[]
    for t,x,y,r in rows:
        if kind=='stock':
            keep=t=='资源产量' or (1130<x<1430 and 62<y<339 and RATIO.fullmatch(t))
        elif kind in YARDS:
            keep=((y<70 and t in ('建造','解装','开发','废弃')) or _slot(t,x,y) is not None
                  or t=='开始'+YARDS[kind])
        elif kind=='quests':
            keep=(96<y<934 and ((420<x<645 and not t.isdigit() and t!='奖励') or
                  (735<x<840 and t=='一次胜利') or
                  (1390<x<1822 and (RIGHT.fullmatch(t) or t=='领取奖励')) or
                  (120<x<295 and t=='奖励') or (303<x<1325 and re.search('[0-9]',t))))
        elif kind=='battle':
            keep=(y<210 and (t in ('出征','演习','远征','战役','决战','重置') or
                  '难度' in t or (y>88 and t.isdigit()))) or ('改造核心' in t or re.fullmatch('[0-8]/8',t))
        else:
            keep=False
        if keep:
            lines.append(r)
    return dict(width=frame['width'],height=frame['height'],lines=lines)


def blueprints(read,send,pause=time.sleep):
    """Read ship plans twice at the yard and leave by the back arrow."""
    pages=[]
    inspect(read,send,pages,lambda _:None,pause,build_only=True)
    return next(int(t) for t,x,y,_ in _rows(pages[0],'shipStock') if _slot(t,x,y)==0)


def inspect(read,send,pages,report,pause=time.sleep,*,supplies=False,build_only=False):
    """Recheck the surface immediately before every move. Keep only validated review data."""
    page=read()
    size=(page['width'],page['height'])

    def fresh():
        p=read()
        if size!=(p['width'],p['height']):
            raise TourPaused('屏幕大小改变，已停止检查')
        return p

    def move(name,record=None):
        nonlocal page
        a=action(name,page)
        if not a or a!=action(name,again:=fresh()):
            raise TourPaused('未连续确认同一页面，已暂停，请核对游戏画面')
        if record:
            def quantities(p):
                return sorted((_slot(t,x,y),t) for t,x,y,_ in _rows(p,record) if _slot(t,x,y) is not None)
            if quantities(page)!=quantities(again):
                raise TourPaused('图纸或快建库存前后不同，请重新检查')
            pages.append(cleaned(record,again))
        send(*a)
        pause(2.1 if name=='sail' else 1.55 if name in ('quests','scroll','backFromQuest','backFromBattle',
                                                       'enterYard','backFromYard','closeMenu') else 1.12)
        page=fresh()

    def yard():
        move('openMenu')
        move('yardPanel')
        move('enterYard')
        if build_only:
            move('backFromYard','shipStock')
        else:
            move('develop','shipStock')
            move('buildTab','gearStock')
            move('backFromYard')
        if action('closeMenu',page):
            move('closeMenu')
        if not action('resources',page):
            raise TourPaused('已读图纸，请确认是否回到母港')

    if build_only:
        yard()
        return
    report('检查母港资源')
    move('resources')
    pages.append(cleaned('stock',page))
    move('closeResources')
    move('quests')
    for tab,label in [('day','日常'),('week','周常'),('events','限时')]:
        report('检查'+label+'任务')
        move(tab)
        seen=set()
        for i in range(RULE['cardsMax']):
            result=cleaned('quests',page)
            key=tuple(sorted(r['text'] for r in result['lines'] if r['text'].startswith('任务目标')))
            if not key or key in seen:
                break
            pages.append(result)
            seen.add(key)
            if i+1==RULE['cardsMax'] or not action('scroll',page):
                break
            move('scroll')
    move('backFromQuest')
    report('检查战役次数和核心')
    move('sail')
    move('battle')
    pages.append(cleaned('battle',page))
    move('backFromBattle')
    if not action('resources',page):
        raise TourPaused('已读完，请核对是否回到母港')
    if supplies:
        report('核对建造图纸、开发图纸和快建库存')
        yard()
    else:
        report('已回到母港，等待你核对读数')
