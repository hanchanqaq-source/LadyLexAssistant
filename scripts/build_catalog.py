"""Build offline factual indexes from CC BY-NC-SA 4.0 pages. No wiki graphics are used."""
import argparse
from datetime import date
import json
from pathlib import Path
import re
from time import sleep
from urllib.parse import quote
from urllib.request import Request, urlopen
from lxml import html

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/wiki'
CHAPTERS = '母港周边哨戒 扶桑海域攻略 星洲海峡突破 西行航线开辟 地中海死斗 北海风暴 比斯开湾战役 新大陆海域鏖战 南狭长海域 极地水域'.split()
SUBS = ['U-47','U-505','U-81','U-96','U-2540','U-1206','U-1405','U-459','U-3008']
PAGES = CHAPTERS + ['装备', '战利品与功勋', '远征', '舰队决战——沉默战士','舰娘图鉴','舰船获得方式'] + SUBS
SOURCES = {n: 'https://www.zjsnrwiki.com/wiki/' + quote(n) for n in PAGES}
FIELDS = '火力 装甲 命中 回避 对空 对潜 鱼雷 轰炸 索敌 幸运 射程'.split()
SHIP_TYPES = '装母 轻母 航母 航战 战列 战巡 重巡 轻巡 驱逐 潜艇 潜水 雷巡 补给 导巡 导驱 防驱 导战 防巡 防战 重炮 机场 要塞'.split()


def text(node):
    return ' '.join(node.text_content().split())


def rows(table):
    return [[text(c) for c in r] for r in table.xpath('./tbody/tr|./tr')]


def read(name):
    data = (CACHE / (name + '.html')).read_text('utf-8')
    return html.fromstring(data).xpath('//*[@id="mw-content-text"]')[0]


def fetch_pages():
    CACHE.mkdir(exist_ok=True, parents=True)
    for name, url in SOURCES.items():
        req = Request(url, headers={'User-Agent': 'LadyLexAssistant/1.0 (personal offline guide)'})
        with urlopen(req, timeout=35) as response:
            data = response.read(5_000_000).decode('utf-8')
        if 'mw-content-text' not in data:
            raise ValueError('unexpected wiki response: ' + name)
        (CACHE / (name + '.html')).write_text(data, 'utf-8')
        sleep(1)


def parse_enemies(table):
    # Preserve alternate formations per node. Counts are ranges, never odds.
    variants = {}
    limits = {}
    current = None
    for row in rows(table)[1:]:
        if len(row) < 10:
            continue
        if re.match(r'^[A-Z]\d?\*{0,2}', row[0]):
            current = row.pop(0).replace(' ', '')
        if not current or len(row) < 7:
            continue
        counts = {}
        for s in row[1:7]:
            kind = next((k for k in SHIP_TYPES if s.startswith(k)), None)
            if kind:
                if kind == '潜水':
                    kind = '潜艇'
                counts[kind] = counts.get(kind, 0) + 1
        if counts:
            variants.setdefault(current, []).append(counts)
            cols = [row[i] for i in (7, 9, 10, 11)]
            values = [float(v) if re.fullmatch(r'\d+(?:\.\d+)?', v) else None for v in cols]
            previous = limits.get(current, [None]*4)
            limits[current] = [max((n for n in pair if n is not None), default=None)
                               for pair in zip(previous, values)]
    out = {}
    for node, entries in variants.items():
        types = sorted(set().union(*(entry.keys() for entry in entries)))
        out[node] = {}
        for kind in types:
            nums = [e.get(kind, 0) for e in entries]
            out[node][kind] = [min(nums), max(nums)]
    return out, limits


def parse_maps():
    all_maps = []
    for chapter in CHAPTERS:
        root = read(chapter)
        for head in root.xpath('.//h2'):
            match = re.match(r'^(\d+-\d+)\s+(.+)', text(head))
            if not match:
                continue
            code, name = match.groups()
            fields = {}
            enemies, limits, drops = {}, {}, []
            for elem in head.getparent().itersiblings():
                if elem.xpath('./h2'):
                    break
                if elem.tag == 'ul':
                    for li in elem.xpath('./li'):
                        key, _, val = text(li).partition('：')
                        fields[key] = val
                for tab in elem.xpath('self::table|.//table'):
                    raw = rows(tab)
                    if not raw or not raw[0]:
                        continue
                    if raw[0][0] == '位置' and not enemies:
                        enemies, limits = parse_enemies(tab)
                    if raw[0][0].startswith('普通（'):
                        for i in range(0, len(raw)-1, 2):
                            names = raw[i+1][0].strip()
                            if names and names not in ('无', '无掉落', '暂无'):
                                drops.append([raw[i][0], names])
            experience = fields.get('舰船基础经验值', '')
            if not experience.isdigit():
                raise ValueError(f'{code}: unexpected experience {experience!r}')
            all_maps.append(dict(code=code, name=name, chapter=chapter,
                                 xp=int(experience), suppress=fields.get('压制任务条件', ''),
                                 weight=fields.get('战利品权重', ''), enemies=enemies, limits=limits, drops=drops))
    return all_maps


def gear():
    items = {}
    for tab in read('装备').xpath('.//table[contains(@class,"sortable")]'):
        heading = text(tab.xpath('preceding::*[self::h3 or self::h4][1]')[0])
        data = rows(tab)
        if data[0][2:13] != FIELDS:
            raise ValueError('New gear format at ' + heading)
        for row in data[1:]:
            if len(row) < 13 or not row[1]:
                continue
            stats = {k: int(v) if re.fullmatch(r'[+-]?\d+', v) else v
                     for k, v in zip(FIELDS, row[2:13]) if v and v not in ('0', '-')}
            items[row[1]] = [heading, stats]
    return items


def shop():
    banks = {'战利品兑换物品一览': '战利品', '功勋兑换物品一览': '功勋', '战备券兑换物品': '战备券'}
    records = {}
    for tab in read('战利品与功勋').xpath('.//table[not(ancestor::table)]'):
        h = tab.xpath('preceding::h3[1]')
        if not h or text(h[0]) not in banks:
            continue
        currency = banks[text(h[0])]
        data = rows(tab)
        category = ''
        for index, row in enumerate(data):
            if len(row) == 1 and row[0]:
                category = row[0]
            if not row or row[0] != '名称' or len(data) < index+5:
                continue
            _, prices, limits, notes = data[index+1:index+5]
            if not prices or prices[0] != '售价':
                continue
            for j, item in enumerate(row[1:], 1):
                if not item or j >= len(prices) or not prices[j].isdigit():
                    continue
                note = notes[j] if j < len(notes) else ''
                if '活动期间' in note or '下架' in note:
                    continue
                limit = limits[j] if j < len(limits) else ''
                cap = int(limit) if limit.isdigit() else None
                records[currency, item] = [currency, category or '装备', item, int(prices[j]), cap]
    return list(records.values())


def expeditions():
    table = read('远征').xpath('.//table')[0]
    out = []
    for tr in table.xpath('./tbody/tr')[1:]:
        row = [text(x) for x in tr]
        if len(row) < 12 or not re.fullmatch(r'\d+-\d+', row[0]):
            continue
        result = [row[0], row[1], round(float(row[2]) * 60), row[3], int(row[4])]
        result.extend(int(v or 0) for v in row[7:11])
        out.append(result)
    return out


def expedition_xp():
    data=read('远征').xpath('.//table')[0].xpath('./tbody/tr')
    if text(data[0][6])!='经验':
        raise ValueError('Check expedition XP column')
    result={text(row[0]): int(text(row[6])) for row in data[1:]
            if len(row)>=12 and re.fullmatch(r'\d+-\d+',text(row[0]))}
    if len(result)!=len(expeditions()) or result['1-2']!=45:
        raise ValueError('Missing expedition XP')
    return result


def expedition_items():
    names={'Speed_repair':'快修','Speed_build':'快建','Blueprint-w':'建造图纸','Blueprint-e':'开发图纸'}
    items={}
    for tr in read('远征').xpath('.//table')[0].xpath('./tbody/tr')[1:]:
        if len(tr)<12 or not re.fullmatch(r'\d+-\d+',text(tr[0])):continue
        icon=tr[11].xpath('.//img/@alt')
        if icon:items[text(tr[0])]=[names[icon[0]],int(text(tr[11]))]
    return items


def ship_names(retro=False):
    types=dict(ap='补给',av='装母',bb='战列',bbg='导战',bbv='航战',bc='战巡',bm='重炮',ca='重巡',
               cg='导巡',cl='轻巡',cv='航母',cvl='轻母',dd='驱逐',ddg='导驱',ddgaa='防驱',ss='潜艇',
               sc='炮潜',cav='航巡',cgaa='防巡',clt='雷巡',cbg='大巡',ssg='导潜',bbgaa='防战')
    names={}
    for t in read('舰娘图鉴').xpath('.//table[not(.//table)]'):
        pics=t.xpath('.//img/@src')
        titles=t.xpath('.//a/@title')
        if not pics or not titles or 'No. ' not in text(t):continue
        # Separate ordinary 1xxx conversions from the 8xxx special cards.
        number=int(re.search(r'No\. (\d+)',text(t))[1])
        if retro and not 1000<number<2000:
            continue
        names.setdefault(titles[0],types.get(Path(pics[-1]).stem,'其他'))
    if len(names)<(230 if retro else 600):raise ValueError('Check ship index layout')
    return names


def retrofit_costs():
    out={}
    for name in SUBS:
        base,changed=read(name).xpath('.//table[@class="shipAttrTable"]')[:2]
        fields=re.search(r'Lv\.\s*(\d+)\s*/\s*潜艇核心\*(\d+)油：(\d+) 弹：(\d+) 钢：(\d+) 铝：(\d+)',text(base))
        if not fields or 'G7eT10线导鱼雷' not in text(changed):
            raise ValueError('Recheck retrofit conditions: '+name)
        out[name]=list(map(int,fields.groups()))
    return out


def normal_yard():
    """Index only named, timed, standard construction entries. The in-game preview takes precedence."""
    kinds = ship_names()
    schemes = dict(战列='large',航母='carrier',装母='carrier',航战='carrier',轻母='lightCarrier',
                   轻巡='small',驱逐='small',重巡='medium',战巡='medium',防驱='missile',导驱='missile',
                   重炮='auxiliary',补给='auxiliary',潜艇='low')
    entries = {}
    for table in read('舰船获得方式').xpath('.//table'):
        data = rows(table)
        if not data or data[0][:5] != ['图鉴编号', '', '名称', '舰级', '建造时间']:
            continue
        for row in data[1:]:
            if len(row) < 5 or not re.fullmatch(r'[0-9]{1,2}:[0-5]\d:[0-5]\d', row[4]):
                continue
            number, name = row[0], row[2]
            if not number.isdecimal() or name not in kinds or kinds[name] not in schemes:
                continue
            key = schemes[kinds[name]]
            if name in ('狮(战列舰)', '密苏里'):
                key = 'heavy'
            elif name in ('U-96','U-35','303','伊-400','U-103','S-189'):
                key = 'small'
            if name in entries:
                raise ValueError('Ambiguous normal construction record')
            entries[name] = [int(number), row[4], key]
    if len(entries) < 190 or len(set(v[0] for v in entries.values())) != len(entries):
        raise ValueError('Check the construction tables')
    return entries


def build():
    battle = read('舰队决战——沉默战士')
    chests = next(rows(t)[1:] for t in battle.xpath('.//table') if '随机舰娘箱列表' in text(t)[:23])
    data = dict(updated=date.today().isoformat(), chapters=CHAPTERS, fields=FIELDS,
                maps=parse_maps(), shop=shop(), gear=gear(), expeditions=expeditions(), chests=chests,
                expeditionItems=expedition_items(),expeditionXP=expedition_xp(),shipNames=ship_names(),retros=ship_names(True),refits=retrofit_costs(),buildable=normal_yard(),
                sources=SOURCES, credit='舰R百科贡献者 · 数据摘取及重组 · CC BY-NC-SA 4.0',
                license='https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans')
    if len(data['maps']) < 43 or len(data['gear']) < 600 or len(data['shop']) < 300:
        raise ValueError('Source structure changed. Check with the existing snapshot.')
    path = ROOT / 'web/catalog.js'
    result = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    path.write_text('// 舰R百科贡献者 · CC BY-NC-SA 4.0 · 见 docs/SOURCES.md\nwindow.CATALOG=' + result + ';\n', 'utf-8')
    print({k: len(v) for k, v in data.items() if isinstance(v, (dict, list))})


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--download', action='store_true')
    if parser.parse_args().download:
        fetch_pages()
    build()
