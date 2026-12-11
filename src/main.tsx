import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import {startAutoFit} from './fit';
// The layout is one fixed canvas (1920x1030, or 2112x1133 with Exact sets on), zoomed to fit the window.
function fit() {
  const app = document.querySelector('.app') as HTMLElement | null;
  const W = app?.offsetWidth || 1920, H = app?.offsetHeight || 1030;
  (document.documentElement.style as any).zoom = String(Math.min(innerWidth / W, innerHeight / H));
}
addEventListener('resize', fit); fit();
createRoot(document.getElementById('root')!).render(<App />);
startAutoFit(document.getElementById('root')!);
// Refit when the canvas changes size (switching Exact sets on or off).
new MutationObserver(fit).observe(document.getElementById('root')!, {subtree: true, attributes: true, attributeFilter: ['class'], childList: true});
