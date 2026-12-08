// Nuzlocke run tracker: boss order with level caps, an encounter log by area, and a graveyard.
// One run per calc game, kept in localStorage. Marks follow each Pokémon by its personality value (DVs before Gen 3),
// so loading a newer save keeps them.
import React, {useEffect, useMemo, useState} from 'react';
import {MonSet, SPECIES_NAMES, MOVE_NAMES, PACK, MODE, gen} from './engine';
import {VERSION_GROUP} from './packgen';
import {R, familyOf, isBoss, variantOf, tKey, aceLevel, trainerLabel} from './nuzdata';
import {BoxSprite, saveMonToSet} from './boxpage';
import type {SaveFile, SaveMon} from './saves';


export type Status = '' | 'caught' | 'dead' | 'failed' | 'skipped';
export interface Enc { species: string; nick: string; status: Status; pid?: number; level?: number }
export interface Grave { key: string; area: string; species: string; nick: string; level: number; killer: string; move: string; epitaph: string; date: string; respects: number }
export interface Run {
  name: string; vg: string; dupes: boolean;
  beaten: string[]; hidden: string[]; order: string[]; variant: string; showAll: boolean;
  extra: {key: string; name: string}[]; enc: Record<string, Enc>; graves: Grave[];
}

// ---------- Games and storage ----------
const VG_LABEL: Record<string, string> = {
  'red-blue': 'Red / Blue', yellow: 'Yellow', 'gold-silver': 'Gold / Silver', crystal: 'Crystal', 'ruby-sapphire': 'Ruby / Sapphire', emerald: 'Emerald',
  'firered-leafgreen': 'FireRed / LeafGreen', 'diamond-pearl': 'Diamond / Pearl', platinum: 'Platinum', 'heartgold-soulsilver': 'HeartGold / SoulSilver',
  'black-white': 'Black / White', 'black-2-white-2': 'Black 2 / White 2', 'x-y': 'X / Y', 'omega-ruby-alpha-sapphire': 'Omega Ruby / Alpha Sapphire',
  'sun-moon': 'Sun / Moon', 'ultra-sun-ultra-moon': 'Ultra Sun / Ultra Moon', 'lets-go-pikachu-lets-go-eevee': "Let's Go Pikachu / Eevee",
  'sword-shield': 'Sword / Shield', 'the-isle-of-armor': 'Isle of Armor', 'the-crown-tundra': 'Crown Tundra',
};
const GEN_VG: Record<number, string> = {1: 'red-blue', 2: 'crystal', 3: 'emerald', 4: 'platinum', 5: 'black-white', 6: 'x-y', 7: 'sun-moon', 8: 'sword-shield'};
const defaultVg = () => (PACK ? VERSION_GROUP[PACK.id] : MODE === 'classic' ? GEN_VG[gen.num] : '') || '';
const runKey = (game: string) => `kurt-nuz-${game}`;
const newRun = (): Run => ({name: '', vg: defaultVg(), dupes: true, beaten: [], hidden: [], order: [], variant: '', showAll: false, extra: [], enc: {}, graves: []});
export const loadRun = (game: string): Run => {
  try { const r = JSON.parse(localStorage.getItem(runKey(game)) || ''); if (r?.enc) return {...newRun(), ...r}; } catch { /* new run */ }
  return newRun();
};
/** Personality values of the Pokémon that died in this game's run (the Box page marks them). */
export const deadPids = (game: string) => new Set(Object.values(loadRun(game).enc).filter(e => e.status === 'dead' && e.pid != null).map(e => e.pid!));
const loadSave = (): SaveFile | null => { try { return JSON.parse(localStorage.getItem('kurt-save-v1') || 'null'); } catch { return null; } };

// ---------- Names and the dupes clause ----------
const tid = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
let nameMap: Map<string, string> | null = null;
const calcName = (ident: string) => {
  if (!nameMap || nameMap.size !== SPECIES_NAMES.length) nameMap = new Map(SPECIES_NAMES.map(n => [tid(n), n]));
  return nameMap.get(tid(ident)) || ident.split('-').map(w => w[0]?.toUpperCase() + w.slice(1)).join('-');
};
// ---------- Tombstones ----------
const EPITAPHS = [
  'Crit happens.', 'It was only a 6.25% chance.', 'The calc said it would live.', 'Should have used Protect.', 'Outsped and outplayed.',
  'Died as it lived: underleveled.', 'Never trust a 90% move.', 'Gone, but still in the PC in spirit.', 'It tried its best.',
  'Hit by the high roll.', 'Fainted doing what it loved: tanking.', 'Forgot the AI had coverage.', 'Should have stayed in the box.',
  'Rest easy. You carried us.', 'Sturdy in our hearts.', 'Switched in. Never switched out.',
];

function Tombstone({g, big}: {g: Grave; big?: boolean}) {
  return <div className={'tomb' + (big ? ' big' : '')}>
    <div className="stone">
      <div className="rip">R.I.P.</div>
      <span className="ghost"><BoxSprite species={g.species} /></span>
      <div className="tname">{g.nick || g.species}</div>
      {g.nick && g.nick !== g.species && <div className="tsp">{g.species}</div>}
      <div className="tlv">Lv {g.level || '?'}{g.area ? ` · ${g.area}` : ''}</div>
      {(g.killer || g.move) && <div className="tkill">Fell to {g.killer || 'a wild Pokémon'}{g.move ? `'s ${g.move}` : ''}</div>}
      {g.epitaph && <div className="tep">“{g.epitaph}”</div>}
      {big && <div className="tdate">{g.date}</div>}
    </div>
    <div className="grass" />
  </div>;
}

function TombModal({g, trainers, onSave, onClose}: {g: Grave; trainers: string[]; onSave: (g: Grave) => void; onClose: () => void}) {
  const [d, setD] = useState(g);
  const u = (p: Partial<Grave>) => setD(x => ({...x, ...p}));
  return <div className="tmodal" onClick={onClose}>
    <div className="tbox" onClick={e => e.stopPropagation()}>
      <Tombstone g={d} big />
      <div className="tform">
        <h2>Here lies {d.nick || d.species}</h2>
        <label>Fell to<input list="dl-nuz-trainers" value={d.killer} placeholder="Trainer or wild Pokémon" onChange={e => u({killer: e.target.value})} /></label>
        <label>Move<input list="dl-nuz-moves" value={d.move} placeholder="The move that did it" onChange={e => u({move: e.target.value})} /></label>
        <label>Level<input type="number" value={d.level || ''} onChange={e => u({level: +e.target.value})} /></label>
        <label className="ep">Epitaph<textarea value={d.epitaph} maxLength={90} rows={3} placeholder="Scribe a few last words" onChange={e => u({epitaph: e.target.value})} /></label>
        <div className="tbtns">
          <button onClick={() => u({epitaph: EPITAPHS[Math.floor(Math.random() * EPITAPHS.length)]})}>🎲 Suggest one</button>
          <button onClick={() => u({respects: (d.respects || 0) + 1})} title="Press F">F to pay respects{d.respects ? ` (${d.respects})` : ''}</button>
          <span className="spacer" />
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={() => onSave(d)}>Lay to rest</button>
        </div>
      </div>
      <datalist id="dl-nuz-trainers">{trainers.map(t => <option key={t} value={t} />)}</datalist>
      <datalist id="dl-nuz-moves">{MOVE_NAMES.map(m => <option key={m} value={m} />)}</datalist>
    </div>
  </div>;
}

// ---------- The page ----------
export function NuzlockePage({game, onLoadTrainer, current}: {game: string; onLoadTrainer: (i: number) => void; current?: number}) {
  const [run, setRunState] = useState<Run>(() => loadRun(game));
  const setRun = (f: (r: Run) => Run) => setRunState(r => { const n = f(r); try { localStorage.setItem(runKey(game), JSON.stringify(n)); } catch { /* full */ } return n; });
  const [tomb, setTomb] = useState<Grave | null>(null);
  const [note, setNote] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const save = useMemo(loadSave, []);
  useEffect(() => { if (!confirmReset) return; const t = setTimeout(() => setConfirmReset(false), 4000); return () => clearTimeout(t); }, [confirmReset]);

  // Bosses, in the run's order (by default, by their strongest Pokémon's level).
  const trainers = PACK?.trainers || [];
  const all = useMemo(() => trainers.map((t, i) => ({t, i, key: tKey(t), ace: aceLevel(t), variant: variantOf(t.name), boss: isBoss(t)})), [trainers]);
  const variants = useMemo(() => [...new Set(all.filter(b => b.boss && b.variant).map(b => b.variant))].sort(), [all]);
  const bosses = useMemo(() => {
    const pos = new Map(run.order.map((k, i) => [k, i]));
    return all.filter(b => (run.showAll || b.boss) && !run.hidden.includes(b.key) && (!run.variant || !b.variant || b.variant === run.variant))
      .sort((a, b) => (pos.get(a.key) ?? 1e9) - (pos.get(b.key) ?? 1e9) || a.ace - b.ace || a.i - b.i);
  }, [all, run.order, run.hidden, run.variant, run.showAll]);
  const next = bosses.find(b => !run.beaten.includes(b.key));
  const cap = next?.ace || 0;
  const move = (k: number, by: number) => setRun(r => {
    const keys = bosses.map(b => b.key); const j = k + by;
    if (j < 0 || j >= keys.length) return r;
    [keys[k], keys[j]] = [keys[j], keys[k]];
    return {...r, order: keys};
  });
  const toggle = (list: 'beaten' | 'hidden', key: string) => setRun(r => ({...r, [list]: r[list].includes(key) ? r[list].filter(k => k !== key) : [...r[list], key]}));

  // Areas: the game's list, then any added by hand or by a save.
  const areas = useMemo(() => [{key: 'starter', name: 'Starter', lv: 0, mons: [] as string[]},
    ...(R.games[run.vg] || []).map(([id, name, lv, mons]) => ({key: `loc:${id}`, name, lv, mons: mons.map(calcName)})),
    ...run.extra.map(x => ({...x, lv: 0, mons: [] as string[]}))], [run.vg, run.extra]);
  const [newArea, setNewArea] = useState('');
  // Bosses sit in the area list after the areas whose wild Pokémon are weaker than their ace (when levels say anything).
  type Row = (typeof areas)[number] | {boss: (typeof bosses)[number]};
  const rows = useMemo(() => {
    const inline = bosses.filter(b => b.boss);
    if (!run.vg || new Set(inline.map(b => b.ace)).size < 2) return areas as Row[];
    const out: Row[] = []; let k = 0;
    for (const a of areas) {
      while (k < inline.length && a.lv && a.lv > inline[k].ace) out.push({boss: inline[k++]});
      out.push(a);
    }
    while (k < inline.length) out.push({boss: inline[k++]});
    return out;
  }, [areas, bosses, run.vg]);
  const setEnc = (key: string, p: Partial<Enc>) => setRun(r => ({...r, enc: {...r.enc, [key]: {...{species: '', nick: '', status: '' as Status}, ...r.enc[key], ...p}}}));

  // The save's Pokémon, by personality value: current level and whether they're in the party.
  const live = useMemo(() => {
    const m = new Map<number, {mon: SaveMon; party: boolean}>();
    if (save) { save.party.forEach(x => m.set(x.pid, {mon: x, party: true})); save.boxes.forEach(b => b.mons.forEach(x => x && !m.has(x.pid) && m.set(x.pid, {mon: x, party: false}))); }
    return m;
  }, [save]);
  const levelOf = (e: Enc) => (e.pid != null && live.get(e.pid)?.mon.level) || e.level || 0;

  // Dupes clause: families already caught (or lost) in another area.
  const famArea = useMemo(() => {
    const m = new Map<string, string>();
    for (const [k, e] of Object.entries(run.enc)) if (e.species && (e.status === 'caught' || e.status === 'dead')) m.set(familyOf(e.species), k);
    return m;
  }, [run.enc]);
  const isDupe = (key: string, species: string) => { const a = species && famArea.get(familyOf(species)); return !!a && a !== key; };

  const fillFromSave = () => {
    if (!save) { setNote('Load a save on the Pokémon Box page first.'); return; }
    const met = R.met[String(save.gen)];
    const mons = [...save.party, ...save.boxes.flatMap(b => b.mons.filter((x): x is SaveMon => !!x))];
    const withMet = mons.filter(m => m.met);
    if (!met || !withMet.length) { setNote(`${save.game} saves don't record where Pokémon were caught, so fill the log in by hand.`); return; }
    let added = 0, updated = 0;
    setRun(r => {
      const enc = {...r.enc}, extra = [...r.extra];
      const known = new Set([...areas.map(a => a.key), ...extra.map(x => x.key)]);
      const byPid = new Map(Object.entries(enc).filter(([, e]) => e.pid != null).map(([k, e]) => [e.pid!, k]));
      for (const m of withMet) {
        const set: MonSet = saveMonToSet(m);
        const species = set.species || calcName(m.species);
        const had = byPid.get(m.pid);
        if (had) { enc[had] = {...enc[had], species, level: m.level}; updated++; continue; }
        if (!m.metLevel) continue; // hatched from an egg: not an area's encounter
        const loc = met[String(m.met)];
        const key = loc ? `loc:${loc[0]}` : `met:${m.met}`;
        if (!known.has(key)) { extra.push({key, name: loc ? loc[1] : `Location #${m.met}`}); known.add(key); }
        if (enc[key]?.species) continue; // first encounter there is already logged
        enc[key] = {species, nick: m.nickname && tid(m.nickname) !== tid(species) ? m.nickname : '', status: 'caught', pid: m.pid, level: m.level};
        byPid.set(m.pid, key); added++;
      }
      return {...r, enc, extra};
    });
    setTimeout(() => setNote(`Filled ${added} new encounter${added === 1 ? '' : 's'} and updated ${updated} from ${save.game}.`));
  };

  const killed = (key: string, e: Enc, areaName: string) => {
    const g: Grave = {key, area: areaName, species: e.species, nick: e.nick, level: levelOf(e), killer: next ? trainerLabel(next.t) : '', move: '', epitaph: '',
      date: new Date().toLocaleDateString(), respects: 0};
    setEnc(key, {status: 'dead'});
    setTomb(run.graves.find(x => x.key === key) || g);
  };
  const setStatus = (key: string, e: Enc, s: Status, areaName: string) => {
    if (s === 'dead') return killed(key, e, areaName);
    setRun(r => ({...r, enc: {...r.enc, [key]: {...e, status: s}}, graves: r.graves.filter(g => g.key !== key)}));
  };
  const lay = (g: Grave) => { setRun(r => ({...r, graves: [...r.graves.filter(x => x.key !== g.key), g]})); setTomb(null); };

  const encs = Object.values(run.enc);
  const alive = encs.filter(e => e.status === 'caught').length, dead = encs.filter(e => e.status === 'dead').length;
  const done = areas.filter(a => run.enc[a.key]?.status).length;
  const trainerNames = useMemo(() => [...new Set(trainers.map(trainerLabel))], [trainers]);

  return <div className="nuzpage">
    <section className="panel nbar">
      <h2>Nuzlocke run</h2>
      <input className="nname" value={run.name} placeholder="Name this run" onChange={e => setRun(r => ({...r, name: e.target.value}))} />
      <label className="small">Areas from<select value={run.vg} onChange={e => setRun(r => ({...r, vg: e.target.value}))}>
        <option value="">None (add areas by hand)</option>
        {Object.keys(VG_LABEL).filter(v => R.games[v]).map(v => <option key={v} value={v}>{VG_LABEL[v]}</option>)}</select></label>
      <label className="small nchk"><input type="checkbox" checked={run.dupes} onChange={e => setRun(r => ({...r, dupes: e.target.checked}))} />Dupes clause</label>
      <div className="nstats">
        <span className="alive">{alive} alive</span><span className="dead">{dead} dead</span><span>{done}/{areas.length} areas</span>
        {next ? <span className="cap" title={`Next: ${trainerLabel(next.t)}`}>Level cap {cap} · {trainerLabel(next.t)}</span> : trainers.length ? <span className="cap">All bosses beaten</span> : null}
      </div>
      <span className="spacer" />
      {note && <span className="small nnote">{note}</span>}
      <button onClick={fillFromSave} title={save ? `Use ${save.game} (${save.trainer}) from the Pokémon Box page` : 'Load a save on the Pokémon Box page first'}>Fill from save</button>
      <button className={confirmReset ? 'primary' : ''} onClick={() => { if (!confirmReset) { setConfirmReset(true); return; } setConfirmReset(false); setRunState(newRun()); localStorage.removeItem(runKey(game)); setNote('Started a new run.'); }}>
        {confirmReset ? 'Click again to wipe this run' : 'New run'}</button>
    </section>

    <section className="panel nboss">
      <h2>Boss order <span className="muted small">{bosses.length}</span>
        {variants.length > 0 && <select value={run.variant} onChange={e => setRun(r => ({...r, variant: e.target.value}))} title="Rival and boss teams that depend on a starter">
          <option value="">All variants</option>{variants.map(v => <option key={v} value={v}>{v}</option>)}</select>}
        {trainers.length > 0 && <label className="small nchk"><input type="checkbox" checked={run.showAll} onChange={e => setRun(r => ({...r, showAll: e.target.checked}))} />All trainers</label>}
      </h2>
      {!trainers.length && <div className="bempty">This game has no trainer data. Pick a ROM hack or remake with trainers (Renegade Platinum, Storm Silver, Emerald, Black 2 and more) to get its boss order and level caps.</div>}
      <div className="blist">{bosses.map((b, k) => {
        const beaten = run.beaten.includes(b.key);
        return <div key={b.key} className={'brow' + (beaten ? ' beaten' : '') + (b === next ? ' next' : '') + (current === b.i ? ' loaded' : '')}>
          <input type="checkbox" checked={beaten} title="Beaten" onChange={() => toggle('beaten', b.key)} />
          <span className="bcap" title="Their strongest Pokémon's level">{b.ace}</span>
          <span className="btn-name" title={b.t.name}>{trainerLabel(b.t)}{b.t.battle === 'Doubles' ? <span className="muted"> · Doubles</span> : null}</span>
          <span className="bmons">{b.t.mons.slice(0, 6).map((m, j) => <BoxSprite key={j} species={m.s} />)}</span>
          <span className="barrows"><button onClick={() => move(k, -1)} title="Move up">▲</button><button onClick={() => move(k, 1)} title="Move down">▼</button></span>
          <button className="bload" onClick={() => onLoadTrainer(b.i)} title="Load as Team B">Fight</button>
          <button className="bhide" onClick={() => toggle('hidden', b.key)} title="Hide from this run">✕</button>
        </div>;
      })}</div>
      {run.hidden.length > 0 && <button className="small nunhide" onClick={() => setRun(r => ({...r, hidden: []}))}>Show {run.hidden.length} hidden</button>}
    </section>

    <section className="panel nenc">
      <h2>Encounters <span className="muted small">First Pokémon in each area. {run.vg ? 'Areas are in rough game order, by their wild Pokémon\'s levels.' : ''}</span>
        <span className="spacer" />
        <input value={newArea} placeholder="Add an area (gift, static, …)" onChange={e => setNewArea(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && newArea.trim()) { const name = newArea.trim(); setRun(r => ({...r, extra: [...r.extra, {key: `x:${name}:${Date.now()}`, name}]})); setNewArea(''); } }} />
      </h2>
      <div className="elist">
        <div className="erow ehead"><span>Area</span><span /><span>Pokémon</span><span>Nickname</span><span>Lv</span><span>Status</span></div>
        {rows.map(row => {
          if ('boss' in row) { const b = row.boss, beaten = run.beaten.includes(b.key);
            return <div key={'b' + b.key} className={'erow eboss' + (beaten ? ' beaten' : '') + (b === next ? ' next' : '')}>
              <span className="ename"><input type="checkbox" checked={beaten} onChange={() => toggle('beaten', b.key)} /> {trainerLabel(b.t)}</span>
              <span className="ebmons">{b.t.mons.slice(0, 6).map((m, j) => <BoxSprite key={j} species={m.s} />)}</span>
              <span className="elv">Cap {b.ace}</span><span><button className="bload" onClick={() => onLoadTrainer(b.i)}>Fight</button></span>
            </div>; }
          const a = row;
          const e = run.enc[a.key] || {species: '', nick: '', status: '' as Status};
          const dupe = run.dupes && isDupe(a.key, e.species) && e.status !== 'skipped';
          const lv = levelOf(e), l = e.pid != null ? live.get(e.pid) : undefined;
          const listId = a.mons.length ? `dl-area-${a.key}` : 'dl-species';
          return <div key={a.key} className={'erow st-' + (e.status || 'none')}>
            <span className="ename" title={a.lv ? `Wild Pokémon from about Lv ${a.lv}` : ''}>{a.name}{a.key.startsWith('x:') && <button className="ex" onClick={() => setRun(r => ({...r, extra: r.extra.filter(x => x.key !== a.key)}))}>✕</button>}</span>
            <span className="esp">{e.species && <BoxSprite species={e.species} />}</span>
            <span><input list={listId} value={e.species} placeholder={a.mons.length ? `${a.mons.length} here` : 'Pokémon'} onChange={ev => setEnc(a.key, {species: ev.target.value})} />
              {a.mons.length > 0 && <datalist id={listId}>{a.mons.map(m => <option key={m} value={m} label={run.dupes && isDupe(a.key, m) ? 'dupe' : ''} />)}</datalist>}
              {dupe && <span className="edupe" title="Same evolution line as an earlier catch">dupe</span>}</span>
            <span><input value={e.nick} placeholder="" onChange={ev => setEnc(a.key, {nick: ev.target.value})} /></span>
            <span className={'elv' + (cap && lv > cap && e.status === 'caught' ? ' over' : '')} title={cap && lv > cap ? `Over the level cap (${cap})` : l?.party ? 'In your party' : ''}>{lv || ''}{l?.party && e.status === 'caught' ? ' ●' : ''}</span>
            <span><select value={e.status} onChange={ev => setStatus(a.key, e, ev.target.value as Status, a.name)}>
              <option value="">-</option><option value="caught">Caught</option><option value="dead">Dead</option>
              <option value="failed">Failed / fled</option><option value="skipped">Skipped (dupe)</option></select>
              {e.status === 'dead' && <button className="etomb" title="Tombstone" onClick={() => setTomb(run.graves.find(g => g.key === a.key) || null)}>🪦</button>}</span>
          </div>;
        })}
      </div>
    </section>

    <section className="panel ngrave">
      <h2>Graveyard <span className="muted small">{run.graves.length ? `${run.graves.length} fallen` : 'empty, for now'}</span></h2>
      <div className="glist">{run.graves.map(g => <button key={g.key} className="gbtn" onClick={() => setTomb(g)}><Tombstone g={g} /></button>)}
        {!run.graves.length && <div className="bempty">Set an encounter to Dead to scribe its tombstone here.</div>}</div>
    </section>

    {tomb && <TombModal g={tomb} trainers={trainerNames} onSave={lay} onClose={() => { if (!run.graves.some(g => g.key === tomb.key)) lay(tomb); else setTomb(null); }} />}
  </div>;
}
