import React, {useEffect, useState} from 'react';

/** "0.2.0" -> "0.02", "1.3.0" -> "1.03": the version as it's shown and tagged (v0.02). */
export const displayVersion = (semver: string) => { const [maj, min] = semver.split('.').map(Number); return `${maj}.${String(min || 0).padStart(2, '0')}`; };
export const VERSION = displayVersion(typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0');

/** Header button that appears when GitHub has a newer version, and installs it on click. */
export function UpdateButton() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [state, setState] = useState<'idle' | 'confirm' | 'working' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [step, setStep] = useState('');
  useEffect(() => { window.kurtUpdate?.onProgress?.(setStep); }, []);
  useEffect(() => {
    if (!window.kurtUpdate) return;
    let live = true;
    const run = () => window.kurtUpdate!.check().then(i => live && setInfo(i)).catch(() => { /* offline */ });
    run();
    const t = setInterval(run, 6 * 3600 * 1000);
    return () => { live = false; clearInterval(t); };
  }, []);
  if (!info?.available || !info.url) return null;
  const latest = displayVersion((info.latest || '').replace(/^v/, '').replace(/^(\d+)\.0*(\d+)$/, '$1.$2.0'));
  return <div className="update">
    <button className="upbtn" onClick={() => setState(s => (s === 'idle' ? 'confirm' : s))} title={`Update to v${latest} (you have v${VERSION})`}>⬆ v{latest}</button>
    {state !== 'idle' && <div className="uppop">
      <b>Kurt's Calculator v{latest}</b> <span className="muted">(you have v{VERSION})</span>
      <pre>{(info.notes || '').slice(0, 3000)}</pre>
      {state === 'error' && <div className="bwarn">{err}</div>}
      <div className="upbtns">
        {info.manual ? <a className="upbtn primary" href={info.url} target="_blank" rel="noreferrer">Download v{latest} for Mac</a> :
        <button className="primary" disabled={state === 'working' || !info.packaged} onClick={async () => {
          setState('working');
          try { await window.kurtUpdate!.install(info.url!); } catch (e: any) { setErr(String(e?.message || e)); setState('error'); }
        }}>{state === 'working' ? step || 'Downloading…' : 'Update and restart'}</button>}
        <button onClick={() => setState('idle')}>Later</button>
      </div>
      {info.manual && <div className="muted small">Unzip it and drag Kurt's Calculator into Applications, replacing the old copy.</div>}
      {!info.packaged && !info.manual && <div className="muted small">Updates install only in the packaged app.</div>}
      {info.page && !info.manual && <div className="muted small">If the app doesn't reopen within a minute, start it again, or download v{latest} from <a href={info.page} target="_blank" rel="noreferrer">its GitHub release</a>.</div>}
    </div>}
  </div>;
}
