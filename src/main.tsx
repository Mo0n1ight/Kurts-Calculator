import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import {startAutoFit} from './fit';
// The layout is one canvas, 1920 wide (2112 with Exact sets on), zoomed to fit the window's width. A window
// that's taller than 1920x1030 (a MacBook's 16:10 screen, a portrait monitor) gets a taller canvas, and the extra
// height goes to the damage list; a wider one zooms to its height and centres the canvas.
// Cmd/Ctrl + and - zoom on top of that (scrolling when bigger than the window), Cmd/Ctrl 0 resets.
const ZOOM_KEY = 'kurt-zoom';
let user = Math.min(1.6, Math.max(0.6, +(localStorage.getItem(ZOOM_KEY) || 1) || 1));
function fit() {
  const app = document.querySelector('.app') as HTMLElement | null;
  if (!app) return;
  const exact = app.classList.contains('exact');
  const W = exact ? 2112 : 1920, H = exact ? 1133 : 1030;
  let z = innerWidth / W, h = H;
  if (innerHeight / z >= H) h = Math.floor(innerHeight / z); else z = innerHeight / H;
  const want = h + 'px';
  if (app.style.height !== want) app.style.height = want;
  (document.documentElement.style as any).zoom = String(z * user);
  document.documentElement.classList.toggle('zoomed', user > 1.001);
}
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key;
  if (k === '=' || k === '+') user = Math.min(1.6, +(user + 0.1).toFixed(2));
  else if (k === '-' || k === '_') user = Math.max(0.6, +(user - 0.1).toFixed(2));
  else if (k === '0') user = 1;
  else return;
  e.preventDefault();
  localStorage.setItem(ZOOM_KEY, String(user));
  fit();
});
addEventListener('resize', fit); fit();
createRoot(document.getElementById('root')!).render(<App />);
startAutoFit(document.getElementById('root')!);
// Refit when the canvas changes size (switching Exact sets on or off).
new MutationObserver(fit).observe(document.getElementById('root')!, {subtree: true, attributes: true, attributeFilter: ['class'], childList: true});
