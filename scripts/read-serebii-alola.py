# Trainer places for Sun/Moon and Ultra Sun/Moon from Serebii's Alola location pages (www.serebii.net/pokearth/alola/),
# saved as pg_<page>.shtml in a folder (one request a second). Writes scripts/data/serebii-alola-trainers.json:
#   python3 -I scripts/read-serebii-alola.py <folder> scripts/data/serebii-alola-trainers.json
# Each page's "Sun / Moon" and "USUM" trainer lists (a page without the split is "both").
import re, sys, json, glob, html, os
out = []
for f in sorted(glob.glob(os.path.join(sys.argv[1], 'pg_*.shtml'))):
    h = open(f, encoding='latin-1').read()
    t = re.search(r'<title>(.*?) - Alola', h)
    if not t: continue
    loc = html.unescape(t.group(1)).strip()
    secs = []
    a, b = h.find('name="trainerssm"'), h.find('name="trainersusum"')
    if a >= 0 and b >= 0: secs = [('sm', h[a:b]), ('usum', h[b:])]
    elif a >= 0: secs = [('sm', h[a:])]
    elif b >= 0: secs = [('usum', h[b:])]
    else:
        c = h.find('name="trainers"')
        if c >= 0: secs = [('both', h[c:])]
    for game, s in secs:
        for blk in s.split('<table class="trainer">')[1:]:
            blk = blk.split('</table>\n')[0] if False else blk
            m = re.search(r'<tr>\s*<td\s*>(.*?)</td>(.*?)</tr>', blk, re.S)
            if not m: continue
            name = html.unescape(re.sub(r'<[^>]+>', ' ', m.group(1))).strip()
            species = [html.unescape(x) for x in re.findall(r'<a href="/pokedex-sm/[^"]+">([^<]+)</a>', m.group(2))]
            levels = [int(x) for x in re.findall(r'class="level"[^>]*>Level (\d+)', blk)]
            if not name or not species: continue
            out.append({'loc': loc, 'game': game, 'trainer': re.sub(r'\s+', ' ', name), 'party': list(zip(species, levels))})
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
from collections import Counter
print(len(out), Counter(x['game'] for x in out))
