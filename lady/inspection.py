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


class TourPaused(ValueError):
    pass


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
        if STOP.search(t):
            if (kind=='battle' and 15<x*1920/w<105 and 956<y*1080/h<1032
                    and r['score']>=.86 and FOOTER.fullmatch(t)):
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
            return (len(goals)==len(marks)==3 and
                    all(abs(y-230-i*270)<62 for i,y in enumerate(sorted(goals))))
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
        elif kind=='quests':
            keep=(96<y<934 and ((420<x<645 and not t.isdigit() and t!='奖励') or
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


def inspect(read,send,pages,report,pause=time.sleep):
    """Recheck the surface immediately before every move. Keep only validated review data."""
    page=read()
    size=(page['width'],page['height'])

    def fresh():
        p=read()
        if size!=(p['width'],p['height']):
            raise TourPaused('屏幕大小改变，已停止检查')
        return p

    def move(name):
        nonlocal page
        a=action(name,page)
        if not a or a!=action(name,fresh()):
            raise TourPaused('未连续确认同一页面，已暂停，请核对游戏画面')
        send(*a)
        pause(2.1 if name=='sail' else 1.55 if name in ('quests','scroll','backFromQuest','backFromBattle') else 1.12)
        page=fresh()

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
    report('已回到母港，等待你核对读数')
