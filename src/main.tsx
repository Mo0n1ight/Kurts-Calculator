import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
// The layout is one fixed 1920x1030 canvas, zoomed to fit the window.
const W = 1920, H = 1030;
function fit() { (document.documentElement.style as any).zoom = String(Math.min(innerWidth / W, innerHeight / H)); }
addEventListener('resize', fit); fit();
createRoot(document.getElementById('root')!).render(<App />);
