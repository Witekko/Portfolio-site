// Page behaviour: the build schema, reveals, reviewer notes, the hook, 100 close games, test runs.
import { mountFight } from './fight.js';

document.documentElement.classList.add('js');
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const reduceMotion = () => mq.matches;

// ---------- schema: which sheet are we on ----------
const items = [...document.querySelectorAll('.schema li')];
const sheets = [...document.querySelectorAll('[data-sheet]')];
function setSheet(n) {
  items.forEach((li) => {
    const s = Number(li.dataset.step);
    li.classList.toggle('done', s < n);
    li.classList.toggle('current', s === n);
    const a = li.querySelector('a');
    if (s === n) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
  });
}
const sheetObs = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) setSheet(Number(e.target.dataset.sheet)); });
}, { rootMargin: '-45% 0px -50% 0px' });
sheets.forEach((s) => sheetObs.observe(s));

// ---------- reveal once ----------
const onReveal = new Map();
const revealObs = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    revealObs.unobserve(e.target);
    const fn = onReveal.get(e.target);
    if (fn) fn();
  });
}, { threshold: 0.35 });
document.querySelectorAll('.reveal').forEach((n) => revealObs.observe(n));

// ---------- reviewer notes: typed like a terminal, once ----------
document.querySelectorAll('.rv').forEach((rv) => {
  const parts = [...rv.querySelectorAll('.type')];
  const texts = parts.map((p) => p.textContent);
  if (reduceMotion()) return;
  parts.forEach((p) => { p.textContent = ''; });
  rv.setAttribute('aria-label', texts.join(' '));
  onReveal.set(rv, async () => {
    for (let i = 0; i < parts.length; i++) {
      const speed = Math.max(8, 700 / texts[i].length);
      for (let c = 1; c <= texts[i].length; c++) {
        parts[i].textContent = texts[i].slice(0, c);
        await new Promise((r) => setTimeout(r, speed));
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  });
});

// ---------- the hook ----------
const fill = document.getElementById('hook-fill');
const hb = document.getElementById('hook-b'), hr = document.getElementById('hook-r'), hl = document.getElementById('hook-lbl');
const reveal = document.getElementById('hook-reveal'), verdict = document.getElementById('hook-verdict');
document.querySelectorAll('.pick').forEach((btn) => {
  btn.addEventListener('click', () => {
    const pick = btn.dataset.pick;
    document.querySelectorAll('.team').forEach((t) => t.classList.toggle('chosen', t.dataset.side === pick));
    fill.style.width = '49.9%';
    hb.textContent = 'BLG 49.9%'; hr.textContent = 'HLE 50.1%'; hl.textContent = 'with the draft';
    verdict.textContent = pick === 'red'
      ? 'You read it like the model. HLE won the game, and the series 3–2.'
      : 'Team strength agrees with you. The draft did not: HLE won the game, and the series 3–2.';
    reveal.hidden = false;
  });
});

// ---------- 100 close games ----------
const g = document.getElementById('g100');
if (g) {
  const cells = Array.from({ length: 100 }, () => g.appendChild(document.createElement('i')));
  const light = () => cells.forEach((c, i) => {
    if (i >= 56) return;
    if (reduceMotion()) c.classList.add('on');
    else setTimeout(() => c.classList.add('on'), i * 28);
  });
  onReveal.set(g.closest('.reveal'), light);
}

// ---------- test runs ----------
document.querySelectorAll('.fight[data-match]').forEach((root) => mountFight(root, reduceMotion));
