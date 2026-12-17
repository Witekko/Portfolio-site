// The five-on-five test run. One component, fed by one match from data.js.
// Each figure is one player, drawn like a blueprint mannequin: lines and joint circles.
// Position of the clash line = the model's chance. One layer is added per step.
import { MATCHES } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000, GROUND = 270, H = 340, BASE = 1.45; // BASE: figure size on the stage
const COLORS = { blue: '#4d94ff', red: '#f07028' };
const LAYER_LABEL = { side: 'blue side', teams: 'team strength', champions: 'champions', counters: 'counters', draft: 'draft' };

// Poses: angles in degrees from straight down, positive = towards the enemy.
const POSES = {
  idle:   { lean: 3,   fT: 14, fS: 4,   bT: -12, bS: -4,  fU: 40,  fF: 110, bU: -15,  bF: 30 },
  step:   { lean: 9,   fT: 30, fS: 10,  bT: -22, bS: -8,  fU: 50,  fF: 115, bU: -28,  bF: 18 },
  strike: { lean: 16,  fT: 32, fS: 12,  bT: -26, bS: -10, fU: 88,  fF: 92,  bU: -35,  bF: -5 },
  hit:    { lean: -16, fT: 6,  fS: 0,   bT: -20, bS: -8,  fU: 15,  fF: 55,  bU: -45,  bF: -25 },
  kneel:  { lean: -4,  fT: 84, fS: 0,   bT: 10,  bS: -96, fU: 8,   fF: 18,  bU: -6,   bF: 8 },
  win:    { lean: 0,   fT: 10, fS: 0,   bT: -10, bS: 0,   fU: 160, fF: 172, bU: -160, bF: -172 },
};
const L = { thigh: 22, shin: 22, torso: 30, neck: 13, upper: 17, fore: 17, head: 10 };
const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const fmt = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1);

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

// Forward kinematics: hip height comes from the longer leg, so a foot always touches the ground.
function skeleton(p, dir) {
  const down = (o, a, len) => [o[0] + len * Math.sin(rad(a)) * dir, o[1] + len * Math.cos(rad(a))];
  const reach = (t, s) => L.thigh * Math.cos(rad(t)) + L.shin * Math.cos(rad(s));
  const hipY = -Math.max(reach(p.fT, p.fS), reach(p.bT, p.bS));
  const hip = [0, hipY];
  const fK = down(hip, p.fT, L.thigh), fFt = down(fK, p.fS, L.shin);
  const bK = down(hip, p.bT, L.thigh), bFt = down(bK, p.bS, L.shin);
  const sh = [hip[0] + L.torso * Math.sin(rad(p.lean)) * dir, hip[1] - L.torso * Math.cos(rad(p.lean))];
  const head = [sh[0] + L.neck * Math.sin(rad(p.lean)) * dir, sh[1] - L.neck * Math.cos(rad(p.lean))];
  const fE = down(sh, p.fU, L.upper), fH = down(fE, p.fF, L.fore);
  const bE = down(sh, p.bU, L.upper), bH = down(bE, p.bF, L.fore);
  const P = (a) => a[0].toFixed(1) + ' ' + a[1].toFixed(1);
  return {
    d: `M${P(fFt)}L${P(fK)}L${P(hip)}L${P(bK)}L${P(bFt)}M${P(hip)}L${P(sh)}M${P(fH)}L${P(fE)}L${P(sh)}L${P(bE)}L${P(bH)}`,
    joints: [hip, fK, bK, sh, fE, bE],
    head,
  };
}

const mixPose = (a, b, t) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], t); return o; };

class Figure {
  constructor(svg, side, player, idx) {
    this.side = side; this.dir = side === 'blue' ? 1 : -1; this.idx = idx; this.player = player;
    this.value = side === 'blue' ? player.pp : -player.pp; // how much this champion helps its own team
    this.g = el('g', { class: 'fig' }, svg);
    this.body = el('g', {}, this.g);
    this.path = el('path', { class: 'limbs', stroke: COLORS[side] }, this.body);
    this.headEl = el('circle', { class: 'head', r: L.head, stroke: COLORS[side] }, this.body);
    this.jointEls = Array.from({ length: 6 }, () => el('circle', { class: 'joint', r: 2.6, stroke: COLORS[side] }, this.body));
    this.score = el('text', { class: 'score', 'text-anchor': 'middle' }, this.g);
    this.name = el('text', { class: 'name', 'text-anchor': 'middle', y: idx % 2 ? 50 : 26 }, this.g);
    this.name.textContent = player.champ;
    this.s = { x: W / 2, y: 0, scale: 1, op: 1, pose: { ...POSES.idle } };
    this.anim = null;
  }
  to(target, dur, delay = 0) {
    const from = { ...this.s, pose: { ...this.s.pose } };
    const goal = { ...from, ...target, pose: target.pose ? { ...target.pose } : from.pose };
    if (dur <= 0) { this.s = goal; this.anim = null; this.render(); return; }
    this.anim = { from, goal, start: performance.now() + delay, dur };
  }
  tick(now) {
    if (!this.anim) return false;
    const { from, goal, start, dur } = this.anim;
    const t = Math.min(1, Math.max(0, (now - start) / dur));
    const e = easeOut(t);
    this.s = { x: lerp(from.x, goal.x, e), y: lerp(from.y, goal.y, e), scale: lerp(from.scale, goal.scale, e), op: lerp(from.op, goal.op, e), pose: mixPose(from.pose, goal.pose, e) };
    this.render();
    if (t >= 1) this.anim = null;
    return true;
  }
  render() {
    const { x, y, scale, op, pose } = this.s;
    this.g.setAttribute('transform', `translate(${x.toFixed(1)} ${(GROUND + y).toFixed(1)})`);
    this.body.setAttribute('transform', `scale(${(scale * BASE).toFixed(3)})`);
    this.body.setAttribute('opacity', op.toFixed(2));
    const sk = skeleton(pose, this.dir);
    this.path.setAttribute('d', sk.d);
    this.headEl.setAttribute('cx', sk.head[0].toFixed(1)); this.headEl.setAttribute('cy', sk.head[1].toFixed(1));
    sk.joints.forEach((j, i) => { this.jointEls[i].setAttribute('cx', j[0].toFixed(1)); this.jointEls[i].setAttribute('cy', j[1].toFixed(1)); });
    this.score.setAttribute('y', (-(L.torso + L.neck + L.head + L.thigh + L.shin + 10) * scale * BASE).toFixed(1));
  }
}

export function mountFight(root, reduceMotion) {
  const m = MATCHES[root.dataset.match];
  if (!m) return;
  const preset = (root.dataset.preset || '').split(',').filter(Boolean);
  const steps = (root.dataset.steps || '').split(',').filter(Boolean);
  const on = new Set(preset);
  const val = (k) => (k === 'draft' ? m.layers.champions + m.layers.counters : m.layers[k]);
  const has = (k) => on.has(k) || (on.has('draft') && (k === 'champions' || k === 'counters'));
  const blueP = () => 50 + ['side', 'teams', 'champions', 'counters'].reduce((s, k) => s + (has(k) ? m.layers[k] : 0), 0);
  let played = false;

  root.innerHTML = '';
  const head = document.createElement('div'); head.className = 'f-head';
  head.innerHTML = `<span class="mono">${m.title}</span>`;
  const score = document.createElement('div'); score.className = 'f-score';
  const bScore = document.createElement('span'); bScore.className = 'blue';
  const mid = document.createElement('span'); mid.className = 'mono'; mid.textContent = 'model';
  const rScore = document.createElement('span'); rScore.className = 'orange';
  score.append(bScore, mid, rScore);
  const bar = document.createElement('div'); bar.className = 'bar f-bar';
  const fill = document.createElement('i'); bar.appendChild(fill);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'f-stage', role: 'img' });
  el('line', { x1: 20, y1: GROUND + 1, x2: W - 20, y2: GROUND + 1, class: 'ground' }, svg);
  for (let x = 20; x <= W - 20; x += 40) el('line', { x1: x, y1: GROUND + 1, x2: x - 10, y2: GROUND + 11, class: 'hatch' }, svg);
  const frontLine = el('line', { y1: 30, y2: GROUND, class: 'front' }, svg);
  const frontTxt = el('text', { y: 22, class: 'front-t', 'text-anchor': 'middle' }, svg);
  const arrow = el('g', { class: 'counter-arrow', opacity: 0 }, svg);
  const arrowPath = el('path', {}, arrow);
  const arrowTxt = el('text', { 'text-anchor': 'middle' }, arrow);
  const dust = el('g', { class: 'dust', opacity: 0 }, svg);
  for (let i = 0; i < 7; i++) {
    const a = rad(-90 + (i - 3) * 24);
    el('line', { x1: 14 * Math.cos(a), y1: 14 * Math.sin(a) - 30, x2: 30 * Math.cos(a), y2: 30 * Math.sin(a) - 30 }, dust);
  }

  const figs = [
    ...m.blue.players.map((p, i) => new Figure(svg, 'blue', p, i)),
    ...m.red.players.map((p, i) => new Figure(svg, 'red', p, i)),
  ];

  const controls = document.createElement('div'); controls.className = 'f-controls';
  const stepBtns = steps.map((k) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'f-step';
    b.innerHTML = `<span class="box" aria-hidden="true"></span>${LAYER_LABEL[k]} <span class="mono">${fmt(val(k))}</span>`;
    b.addEventListener('click', () => { if (on.has(k)) on.delete(k); else on.add(k); played = false; layout(); });
    controls.appendChild(b);
    return [k, b];
  });
  const playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'f-play';
  playBtn.addEventListener('click', () => (played ? reset() : play()));
  controls.appendChild(playBtn);
  const already = document.createElement('div'); already.className = 'f-already mono';
  if (preset.length) already.textContent = 'already in: ' + preset.map((k) => `${LAYER_LABEL[k]} ${fmt(val(k))}`).join(' · ');
  const verdict = document.createElement('p'); verdict.className = 'f-verdict'; verdict.setAttribute('aria-live', 'polite');

  root.append(head, score, bar, svg, already, controls, verdict);

  // -------- animation loop --------
  let raf = 0;
  const loop = (now) => {
    let busy = false;
    figs.forEach((f) => { if (f.tick(now)) busy = true; });
    raf = busy ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const D = (ms) => (reduceMotion() ? 0 : ms);

  function positions(p) {
    const front = 200 + 6 * p;
    const sb = Math.min(64, (front - 50 - 30) / 4), sr = Math.min(64, (W - 30 - front - 50) / 4);
    return { front, x: (f) => (f.side === 'blue' ? front - 50 - (4 - f.idx) * sb : front + 50 + (4 - f.idx) * sr) };
  }

  function layout(instant = false) {
    const p = blueP();
    const { front, x } = positions(p);
    const champs = has('champions');
    const teamScale = has('teams') ? Math.max(-0.2, Math.min(0.2, m.layers.teams / 160)) : 0;
    figs.forEach((f, i) => {
      const scale = 1 + (f.side === 'blue' ? teamScale : -teamScale);
      const dim = champs && f.value < -0.3 ? 0.45 : 1;
      f.score.textContent = champs ? fmt(f.value) : '';
      f.score.setAttribute('class', 'score' + (champs && f.value > 0.3 ? ' good ' + f.side : champs && f.value < -0.3 ? ' bad' : ''));
      f.to({ x: x(f), y: 0, scale, op: dim, pose: POSES.idle }, instant ? 0 : D(700), champs && !instant ? D(i * 60) : 0);
    });
    frontLine.setAttribute('x1', front); frontLine.setAttribute('x2', front);
    frontTxt.setAttribute('x', front); frontTxt.textContent = p.toFixed(1) + '%';
    const c = m.layers.counters;
    if (has('counters') && Math.abs(c) >= 0.5) {
      const fromBlue = c > 0, y = 58;
      const x1 = fromBlue ? front - 170 : front + 170, x2 = fromBlue ? front + 120 : front - 120;
      arrowPath.setAttribute('d', `M${x1} ${y} Q${front} ${y - 26} ${x2} ${y} m${fromBlue ? -12 : 12} -7 l${fromBlue ? 12 : -12} 7 l${fromBlue ? -12 : 12} 6`);
      arrowTxt.setAttribute('x', front); arrowTxt.setAttribute('y', y + 24);
      arrowTxt.textContent = `counters ${fmt(Math.abs(c))} for ${fromBlue ? m.blue.short : m.red.short}`;
      arrow.setAttribute('opacity', 1);
    } else arrow.setAttribute('opacity', 0);
    dust.setAttribute('opacity', 0);
    bScore.textContent = `${m.blue.short} ${p.toFixed(1)}%`;
    rScore.textContent = `${m.red.short} ${(100 - p).toFixed(1)}%`;
    fill.style.width = p + '%';
    svg.setAttribute('aria-label', `${m.blue.name} against ${m.red.name}. The model gives ${m.blue.short} ${p.toFixed(1)}%.`);
    stepBtns.forEach(([k, b]) => { b.setAttribute('aria-pressed', String(on.has(k))); });
    playBtn.textContent = 'Play the game';
    verdict.textContent = played ? verdict.textContent : 'Each figure is one player. Bigger = stronger team. Numbers over heads: how much each champion helps its team.';
    kick();
  }

  function play() {
    played = true;
    const p = blueP();
    const { front } = positions(p);
    const winner = m.blueWon ? 'blue' : 'red';
    const W_ = figs.filter((f) => f.side === winner), Lz = figs.filter((f) => f.side !== winner);
    const toward = (f, dx) => f.s.x + f.dir * dx;
    if (reduceMotion()) {
      W_.forEach((f) => f.to({ pose: POSES.win }, 0));
      Lz.forEach((f) => f.to({ pose: POSES.kneel, op: 0.55 }, 0));
    } else {
      const t0 = 0;
      figs.forEach((f) => f.to({ x: toward(f, 14), pose: POSES.step }, 300, t0));
      const ex = [[W_, Lz], [Lz, W_], [W_, Lz]];
      ex.forEach(([a, b], k) => {
        const t = 320 + k * 420;
        setTimeout(() => {
          a.forEach((f) => f.to({ x: toward(f, 8), pose: POSES.strike }, 180));
          b.forEach((f) => f.to({ x: toward(f, -10), pose: POSES.hit }, 200));
          dust.setAttribute('transform', `translate(${front} ${GROUND})`); dust.setAttribute('opacity', 1);
          setTimeout(() => dust.setAttribute('opacity', 0), 220);
          kick();
          setTimeout(() => { figs.forEach((f) => f.to({ pose: POSES.step }, 180)); kick(); }, 220);
        }, t);
      });
      setTimeout(() => {
        Lz.forEach((f, i) => f.to({ x: toward(f, -16), pose: POSES.kneel, op: 0.55 }, 500, i * 50));
        W_.forEach((f, i) => f.to({ pose: POSES.win }, 450, i * 50));
        kick();
      }, 320 + 3 * 420);
    }
    const fav = p >= 50 ? m.blue : m.red, favP = p >= 50 ? p : 100 - p;
    const win = m.blueWon ? m.blue : m.red;
    const right = fav === win;
    setTimeout(() => {
      verdict.innerHTML = `Model: <strong>${fav.short} ${favP.toFixed(1)}%</strong> · Reality: <strong>${win.short} won</strong>. ${right ? 'The model called it.' : 'The model was wrong here.'}`;
      playBtn.textContent = 'Replay';
    }, D(320 + 3 * 420 + 300));
    kick();
  }

  function reset() { played = false; layout(); }

  layout(true);
}
