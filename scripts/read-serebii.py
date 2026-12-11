# Usage: python3 -I scripts/read-serebii.py <folder of pg_<region>_<page>.shtml> <out.json>; then
#   node scripts/split-serebii.mjs <out.json> writes scripts/data/serebii/<game>.json.
# Pages: www.serebii.net/pokearth/<region>/..., fetched one a second.
# Serebii Pokéarth location pages → trainers: [{page, loc, head, dex, trainer, battle, note, mons:[{s, form, l, moves, item}]}]
import re, sys, json, glob, os, html
def clean(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()
out = []
SKIP = {'Trainers', 'Hold Item', 'Items', 'Attacks', 'Battle Type', 'Trainer', 'Level'}
for f in sorted(glob.glob(os.path.join(sys.argv[1], 'pg_*.shtml'))):
    h = open(f, encoding='latin-1').read()
    t = re.search(r'<title>(.*?) - ([A-Za-z]+) - Serebii', h) or re.search(r'<title>Pok.arth - [A-Za-z]+ - (.*?)</title>', h)
    if not t: continue
    loc = clean(t.group(1))
    heads = [(m.start(), clean(m.group(1))) for m in re.finditer(r'<(?:h3|u)>(.*?)</(?:h3|u)>', h)]
    heads = [x for x in heads if x[1] and x[1] not in SKIP]
    for m in re.finditer(r'<table class="trainer">', h):
        blk = h[m.end():]
        # the block ends where the next trainer table or section starts
        nxt = re.search(r'<table class="trainer">|<a name=|<h3>', blk)
        blk = blk[:nxt.start()] if nxt else blk[:20000]
        r = re.search(r'<tr>\s*<td\s*>(.*?)</td>(.*?)</tr>', blk, re.S)
        if not r: continue
        name = clean(r.group(1))
        sp = re.findall(r'<a href="/pokedex[^"]*">([^<]+)</a>', r.group(2))
        imgs = re.findall(r'<img src="[^"]*/pokemon/(?:small/)?([0-9]+[^".]*)\.png"', blk[:r.start()])
        lv = [int(x) for x in re.findall(r'class="level"[^>]*>\s*(?:Level|Lv\.?)\s*(\d+)', blk)]
        atk = [re.findall(r'<a href="/attackdex[^"]*">([^<]+)</a>', a) for a in re.findall(r'<b>Attacks</b>:(.*?)</td>', blk, re.S)]
        items = [clean(a) for a in re.findall(r'<b>Hold Item</b>:(.*?)</td>', blk, re.S)]
        dex = (re.search(r'href="/(pokedex[^/"]*)/', blk) or [None, ''])[1]
        bt = re.search(r'<b>Battle Type</b><br />\s*([^<]*)', blk)
        note = clean(' '.join(re.findall(r'<i>(.*?)</i>', blk, re.S)))
        head = ''
        for p, x in heads:
            if p < m.start(): head = x
        if not name or not sp: continue
        mons = [{'s': html.unescape(s), 'img': imgs[i] if i < len(imgs) else '', 'l': lv[i] if i < len(lv) else 0,
                 'moves': [html.unescape(a) for a in atk[i]] if i < len(atk) else [], 'item': items[i] if i < len(items) else ''} for i, s in enumerate(sp)]
        out.append({'page': os.path.basename(f)[3:-6], 'loc': loc, 'head': head, 'dex': dex, 'trainer': name,
                    'battle': clean(bt.group(1)) if bt else '', 'note': note, 'mons': mons})
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
from collections import Counter
c = Counter((x['page'].split('_')[0] + ('/' + x['page'].split('_')[1] if x['page'].startswith('kanto') else ''), x['dex'], x['head']) for x in out)
for k, v in sorted(c.items()): print(v, k)
