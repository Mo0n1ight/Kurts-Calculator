// Walks every game's Nuzlocke page (dev server on :5199, starters from /tmp/starters.json) and flags bosses and
// battles-only / later-visit rows whose level is far from the bosses around them. Usage: node scripts/audit-nuzlocke-order.cjs rb gs ...
const {chromium} = require('playwright');
let starters = {}; try { starters = require('/tmp/starters.json'); } catch { /* no starter picked */ }
const games = process.argv.slice(2);
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
(async () => {
  const b = await chromium.launch();
  for (const game of games) {
    const p = await b.newPage({viewport: {width: 1920, height: 1030}});
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:5199/');
    await p.evaluate(([g, st]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('kurt-game', g); if (st) localStorage.setItem('kurt-nuz-' + g, JSON.stringify({enc: {'a:starter': {species: st, nick: '', status: 'caught'}}})); }, [game, starters[game]]);
    await p.reload(); await p.waitForTimeout(2200);
    await p.getByText('Nuzlocke').first().click(); await p.waitForTimeout(2800);
    const items = await p.$$eval('.nuzpage .eboss[data-ace], .nuzpage .erow', els => els.map(e => e.classList.contains('eboss')
      ? {t: 'B', name: e.querySelector('.ebname')?.textContent.trim(), ace: +e.dataset.ace}
      : {t: e.dataset.visit ? 'V' : 'A', kind: e.dataset.visit, name: e.querySelector('.ename')?.childNodes[0]?.textContent.trim(), ace: e.dataset.ace ? +e.dataset.ace : null}));
    const bi = items.map((x, i) => [x, i]).filter(([x]) => x.t === 'B');
    const flags = [];
    const ctx = (i) => { const prev = items.slice(0, i).reverse().find(x => x.t !== 'B'); return prev ? '@' + prev.name : ''; };
    bi.forEach(([x, i], k) => {
      const around = [...bi.slice(Math.max(0, k - 3), k), ...bi.slice(k + 1, k + 4)].map(([y]) => y.ace);
      const m = med(around), tol = Math.max(12, m * 0.35);
      if (x.ace > m + tol) flags.push(`  strong  ${x.name} Lv${x.ace} ${ctx(i)} (nearby ~${m})`);
      else if (x.ace < m - tol) flags.push(`  weak    ${x.name} Lv${x.ace} ${ctx(i)} (nearby ~${m})`);
    });
    // A boss well above the next few bosses (HeartGold's Champion Lance right after Clair).
    bi.forEach(([x, i], k) => {
      const next = bi.slice(k + 1, k + 4).map(([y]) => y.ace); if (next.length < 3) return;
      if (Math.max(...next) < x.ace - Math.max(6, x.ace * 0.15)) flags.push(`  ahead   ${x.name} Lv${x.ace} ${ctx(i)} (next bosses ${next.join(', ')})`);
    });
    const vis = items.map((x, i) => [x, i]).filter(([x]) => x.t === 'V' && x.ace != null);
    for (const [x, i] of vis) {
      const before = bi.filter(([, j]) => j < i).slice(-3).map(([y]) => y.ace), after = bi.filter(([, j]) => j > i).slice(0, 3).map(([y]) => y.ace);
      const m = med([...before, ...after]), tol = Math.max(12, m * 0.35);
      if (isFinite(m) && Math.abs(x.ace - m) > tol) flags.push(`  ${x.kind.padEnd(8)}${x.name} Lv${x.ace} ${ctx(i)} (nearby bosses ~${m})`);
    }
    console.log(`${game} [${starters[game] || 'no starter'}] bosses ${bi.length}, battles-only/later rows ${vis.length}, flagged ${flags.length}${errs.length ? ' ERR ' + errs[0] : ''}`);
    if (flags.length) console.log(flags.join('\n'));
    await p.close();
  }
  await b.close();
})();
