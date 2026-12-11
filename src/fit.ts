// No cut-off names: text boxes and labels on the cards shrink their font to fit when a name is too long for them
// (down to 8px). The nature box is left alone: its "+Atk-SpA" may be cut.
const SEL = ['.card input.species', '.card input.move', '.card .arow input', '.card .arow select:not(.nature)', 
  '.grid .who', '.grid .mvn', '.trainer input', '.top select'].join(',');
const cv = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;

function fitOne(el: HTMLElement) {
  if (!cv || !el.offsetParent) return;
  el.style.fontSize = '';
  const cs = getComputedStyle(el);
  const text = el instanceof HTMLSelectElement ? el.selectedOptions[0]?.text || '' : el instanceof HTMLInputElement ? el.value || el.placeholder : el.textContent || '';
  if (!text) return;
  const base = parseFloat(cs.fontSize);
  cv.font = `${cs.fontStyle} ${cs.fontWeight} ${base}px ${cs.fontFamily}`;
  const need = cv.measureText(text).width + (parseFloat(cs.letterSpacing) || 0) * text.length;
  const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (el instanceof HTMLSelectElement ? 18 : 0) - 2;
  if (avail > 0 && need > avail) el.style.fontSize = Math.max(el.closest('.trainer') ? 7 : 8, Math.floor(base * avail / need * 4) / 4) + 'px';
}

let queued = false;
export function fitAll() {
  if (queued) return; queued = true;
  const run = () => document.querySelectorAll<HTMLElement>(SEL).forEach(fitOne);
  // Again a moment later: some boxes take their new text in a second render, which changes no attribute.
  requestAnimationFrame(() => { queued = false; run(); setTimeout(run, 80); });
}
export function startAutoFit(root: HTMLElement) {
  new MutationObserver(fitAll).observe(root, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'value']});
  for (const ev of ['input', 'change', 'focusout']) root.addEventListener(ev, fitAll, true);
  addEventListener('resize', fitAll);
  fitAll();
}
