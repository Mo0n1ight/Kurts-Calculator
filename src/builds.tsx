// The Builds popup: pick one of a Pokémon's Pikalytics builds (item, ability, moves), a nature and a stat point spread,
// and fill the card with them. Loaded when opened, and kept until the app closes.
import React, {useEffect, useState} from 'react';
import {MonSet, STATS, STAT_LABEL, SP, emptySP, natureLabel} from './engine';
import {fetchBuilds, MetaBuilds, metaSpecies, pikaName, META_FORMAT, META_FORMAT_LABEL} from './meta';

const spText = (sp: Partial<SP>) => STATS.filter(k => sp[k]).map(k => `${sp[k]} ${STAT_LABEL[k]}`).join(' / ') || 'No stat points';
const pctText = (p: number) => (p ? `${p.toFixed(1)}%` : '');

export function BuildsModal({set, onChange, onClose}: {set: MonSet; onChange: (s: MonSet) => void; onClose: () => void}) {
  const name = pikaName(set.species);
  const [data, setData] = useState<MetaBuilds | null | 'loading'>('loading');
  const [b, setB] = useState(0), [n, setN] = useState(0), [s, setSp] = useState(0);
  useEffect(() => {
    let live = true; setData('loading');
    fetchBuilds(set.species).then(r => { if (live) { setData(r); setB(0); setN(0); setSp(0); } });
    return () => { live = false; };
  }, [set.species]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const desktop = !!window.kurtMeta?.fetch;
  const fill = () => {
    if (!data || data === 'loading') return;
    const bd = data.builds[b], nat = data.natures[n], spr = data.spreads[s];
    const next: MonSet = {...set};
    if (bd) {
      Object.assign(next, {item: bd.item, ability: bd.ability || set.ability, moves: [...bd.moves, '', '', '', ''].slice(0, 4)});
      next.species = metaSpecies({name, item: bd.item} as any);
    }
    if (nat) next.nature = nat.name;
    if (spr) next.sp = {...emptySP(), ...spr.sp};
    onChange(next); onClose();
  };
  const link = `https://www.pikalytics.com/pokedex/${META_FORMAT}/${encodeURIComponent(name)}`;
  return <div className="tmodal" onClick={onClose}>
    <div className="sdbox buildsbox" onClick={e => e.stopPropagation()}>
      <h2>{name} builds <span className="muted small">Pikalytics · {META_FORMAT_LABEL}</span></h2>
      {data === 'loading' ? <p className="muted">{desktop ? 'Loading from Pikalytics…' : 'Builds load from Pikalytics in the desktop app.'}</p>
      : !data ? <p className="muted">{desktop ? `Pikalytics has no builds for ${name} in this format, or it couldn't be reached.` : 'Builds load from Pikalytics in the desktop app.'}</p>
      : <>
        <div className="bcols">
          <div className="bcol wide"><h3>Build <span className="muted small">item, ability, moves</span></h3>
            {data.builds.length ? data.builds.map((x, i) => <button key={i} className={'brow' + (b === i ? ' on' : '')} onClick={() => setB(i)}>
              <div className="btop"><b>{x.item || 'No item'}</b><span>{x.ability}</span>
                <span className="bstat" title={x.teams ? `On ${x.teams}` : ''}>{pctText(x.usage)}</span>
                {x.win != null && <span className="bstat win" title={x.record ? `Tournament record ${x.record}` : 'Tournament win rate'}>{x.win.toFixed(1)}% win</span>}</div>
              <div className="bmoves">{x.moves.join(' · ')}</div>
            </button>) : <p className="muted small">No tournament builds listed. The card keeps its item, ability and moves.</p>}
          </div>
          <div className="bcol"><h3>Nature</h3>
            {data.natures.slice(0, 8).map((x, i) => <button key={x.name} className={'brow line' + (n === i ? ' on' : '')} onClick={() => setN(i)}>
              <span>{natureLabel(x.name)}</span><span className="bstat">{pctText(x.pct)}</span></button>)}
          </div>
          <div className="bcol"><h3>Stat points</h3>
            {data.spreads.slice(0, 10).map((x, i) => <button key={i} className={'brow line' + (s === i ? ' on' : '')} onClick={() => setSp(i)}>
              <span>{spText(x.sp)}</span><span className="bstat">{pctText(x.pct)}</span></button>)}
          </div>
        </div>
        <p className="muted small">Builds and win rates are from tournament teams. Natures and stat points are from ranked battles, so pick them separately.</p>
      </>}
      <div className="tbtns">
        <a className="muted small" href={link} target="_blank" rel="noreferrer">Open on Pikalytics</a>
        <span className="spacer" />
        <button onClick={onClose}>Cancel</button>
        <button className="primary" disabled={!data || data === 'loading'} onClick={fill}>Fill card</button>
      </div>
    </div>
  </div>;
}
