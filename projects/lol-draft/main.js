// Page behaviour: the hook, the unrolling cover, the story that drives the stage, small reveals.
import { mountStage } from './stage.js';

document.documentElement.classList.add('js');
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const reduceMotion = () => mq.matches;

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
document.querySelectorAll('.reveal, .cover').forEach((n) => revealObs.observe(n));

// ---------- reviewer notes: typed like a terminal, once ----------
document.querySelectorAll('.rv').forEach((rv) => {
  if (reduceMotion()) return;
  const parts = [...rv.querySelectorAll('.type')];
  const texts = parts.map((p) => p.textContent);
  rv.setAttribute('aria-label', texts.join(' '));
  parts.forEach((p) => { p.textContent = ''; });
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

// ---------- the story drives the stage ----------
const stageRoot = document.querySelector('.stage');
const stage = mountStage(stageRoot, reduceMotion);
const steps = [...document.querySelectorAll('.step')];
const tocItems = [...document.querySelectorAll('.toc li:not(.end)')];
let current = null;
function activate(step) {
  if (step === current) return;
  current = step;
  steps.forEach((s) => s.classList.toggle('active', s === step));
  const idx = steps.indexOf(step);
  tocItems.forEach((li, i) => {
    li.classList.toggle('done', i < idx);
    li.classList.toggle('current', i === idx);
    const a = li.querySelector('a');
    if (i === idx) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
  });
  const d = step.dataset;
  stage.setState({
    layers: (d.layers || '').split(',').filter(Boolean),
    mode: d.mode || 'fight',
    lit: !!d.lit,
    play: !!d.play,
  });
}
const stepObs = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) activate(e.target); });
}, { rootMargin: '-45% 0px -45% 0px' });
steps.forEach((s) => stepObs.observe(s));
