"""Extract whitelisted equipment, refit and recycling facts. Never execute source Lua."""
import argparse
import json
from pathlib import Path
import re
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.cache/wiki'
SOURCES = {k: 'https://www.zjsnrwiki.com/wiki/' + quote('模块:数据库/' + k)
           for k in ('舰娘', '装备')}
COUNTRIES = dict(E='英国', J='日本', G='德国', S='苏联', C='中国', I='意大利', U='美国',
                 F='法国', N='荷兰', R='瑞典', Ar='奥匈帝国')


def fetch():
    CACHE.mkdir(parents=True, exist_ok=True)
    for key, url in SOURCES.items():
        req = Request(url + '?action=raw', headers={'User-Agent': 'LadyLexAssistant/1.2 (offline reference)'})
        with urlopen(req, timeout=35) as f:
            data = f.read(5_000_000).decode('utf8')
        if not data.lstrip().startswith('local ') or '<html' in data[:300]:
            raise ValueError('Unexpected source for ' + key)
        (CACHE / (key + '.txt')).write_text(data, 'utf8')


def num(body, key):
    return int(re.search(r'\b' + key + r'=(-?\d+)\b', body)[1])


def string(body, key):
    return re.search(r'\b' + key + r"='([^'\n]+)'", body)[1]


def costs(body, prefix):
    return [num(body, prefix + k) for k in ('Fuel', 'Ammo', 'Steel', 'Baux')]


def read_gear(names):
    gear = {}
    aliases = {}
    src = (CACHE/'装备.txt').read_text('utf8')
    parts = re.split(r"(?m)^equipts\['([^'\n]+)'\] = \{", src)
    for raw, body in zip(parts[1::2], parts[2::2]):
        idx = num(body, 'index')
        if not idx or raw in ('损害管制小组', '精英损害管制小组'):
            continue
        name = raw if raw in names else re.sub(r'(Ar|[EJGSICUFNR])国', lambda m: COUNTRIES[m[1]], raw)
        if name not in names or name in gear:
            raise ValueError('Cross-check equipment: ' + raw)
        aliases[raw] = name
        gear[name] = dict(id=idx, stars=num(body, 'rarity'), breakdown=costs(body, 'd'))
    if len(gear) != len(names):
        raise ValueError('Check missing gear in wiki modules')
    return gear, aliases


def build():
    js = (ROOT/'web/catalog.js').read_text('utf8')
    catalog = json.loads(js.split('window.CATALOG=', 1)[1].rstrip(';\r\n'))
    gear, aliases = read_gear(catalog['gear'])
    src = (CACHE/'舰娘.txt').read_text('utf8')
    entries = re.findall(r"(?m)^ships\['([^'\n]+)'\] = \{\s*index=(\d+),([^{}]{0,2500})\s*\}", src)
    ships = {int(idx): (name, body) for name, idx, body in entries}

    def outfitting(body):
        slots = [string(body, 'eq' + str(i)) for i in range(1, 5)]
        return dict(stars=num(body, 'rarity'), slots=sum(n != '不可装备' for n in slots),
                    gear=[aliases[n] for n in slots if n not in ('无', '不可装备')],
                    feed=[num(body, k) for k in ('sAtk', 'sTpd', 'sDef', 'sAa')],
                    breakdown=costs(body, 'd'))

    def speed(body):
        value = float(re.search(r'\bspeed=(\d+(?:\.\d+)?),', body)[1])
        if not 0 < value < 60:
            raise ValueError('Check reference speed')
        return int(value) if value.is_integer() else value

    hulls = {}
    speeds = {}
    for idx, (name, body) in ships.items():
        if idx >= 1000:
            continue
        if name not in catalog['shipNames']:
            raise ValueError('Cross-check hull: ' + name)
        row = dict(id=idx, **outfitting(body))
        speeds[name] = [speed(body)]
        if 'modLv=' in body:
            after, changed = ships[idx + 1000]
            speeds[name].append(speed(changed))
            row['retro'] = dict(name=after.removesuffix('·改'), level=num(body, 'modLv'),
                                core=string(body, 'coreType'), cores=num(body, 'coreNum'),
                                cost=costs(body, 'm'), **outfitting(changed))
        hulls[name] = row
    if len(hulls) < 650 or sum('retro' in row for row in hulls.values()) < 240:
        raise ValueError('Incomplete ship data')
    data = dict(hulls=hulls, gear=gear, aliases={k: v for k, v in aliases.items() if k != v},
                sources=SOURCES, credit=catalog['credit'], license=catalog['license'])
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    knots = json.dumps(speeds, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    (ROOT/'web/arsenal.js').write_text(
        '// 舰R百科贡献者 · CC BY-NC-SA 4.0 · 见 docs/SOURCES.md\nwindow.ARSENAL=' + js + ';\n' +
        'window.ARSENAL.speeds=' + knots + ';\n', 'utf8')
    print(len(gear), 'gear;', len(hulls), 'hulls;', sum('retro' in x for x in hulls.values()), 'refits')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--download', action='store_true')
    if parser.parse_args().download:
        fetch()
    build()
