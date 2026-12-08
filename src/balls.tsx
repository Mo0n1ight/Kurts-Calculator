import React from 'react';

// Kurt's seven custom Apricorn balls, drawn as small SVG icons.
const BALLS: Record<string, [string, string]> = {
  level: ['#c8402e', '<rect x="4" y="14" width="32" height="5" fill="#2e2a2b"/><rect x="11" y="15" width="18" height="3" fill="#e9b21c"/>'],
  lure: ['#3f7bc4', '<path d="M5 12 H35 M8 7 H32" stroke="#e9b21c" stroke-width="2.5"/><path d="M4 16 H36" stroke="#c8402e" stroke-width="2.5"/>'],
  moon: ['#2c3766', '<path d="M14 5 A8 8 0 1 0 22 15 A6 6 0 1 1 14 5Z" fill="#e9c94a"/>'],
  friend: ['#4e9a46', '<path d="M8 10 C12 4 18 4 20 9 M20 9 C22 4 28 4 32 10" stroke="#c8402e" stroke-width="2.5" fill="none"/>'],
  love: ['#e27aa0', '<path d="M20 15 C12 9 14 3 20 7 C26 3 28 9 20 15Z" fill="#fff"/>'],
  heavy: ['#8e8eab', '<rect x="6" y="6" width="28" height="5" fill="#2e2a2b"/><rect x="13" y="12" width="14" height="3" fill="#e9b21c"/>'],
  fast: ['#e9b21c', '<path d="M10 4 L18 12 L10 18 M18 4 L26 12 L18 18" stroke="#c8402e" stroke-width="2.6" fill="none"/>'],
};
const NAMES: Record<string, string> = {level: 'Level Ball', lure: 'Lure Ball', moon: 'Moon Ball', friend: 'Friend Ball', love: 'Love Ball', heavy: 'Heavy Ball', fast: 'Fast Ball'};

function Ball({k, size = 22}: {k: string; size?: number}) {
  const [c, mark] = BALLS[k];
  const id = `ballclip-${k}`;
  return <svg viewBox="0 0 40 40" width={size} height={size} aria-label={NAMES[k]}><title>{NAMES[k]}</title>
    <defs><clipPath id={id}><path d="M2 20 A18 18 0 0 1 38 20 Z" /></clipPath></defs>
    <g stroke="#2e2a2b" strokeWidth={1.8}>
      <circle cx={20} cy={20} r={18} fill="#fbf8f2" />
      <path d="M2 20 A18 18 0 0 1 38 20 Z" fill={c} />
      <g clipPath={`url(#${id})`} stroke="none" dangerouslySetInnerHTML={{__html: mark}} />
      <path d="M2 20 H38" strokeWidth={2.6} />
      <circle cx={20} cy={20} r={5.5} fill="#fbf8f2" strokeWidth={2.2} />
    </g></svg>;
}

export function BallStrip() {
  return <div className="ballstrip">{Object.keys(BALLS).map(k => <Ball key={k} k={k} />)}</div>;
}
