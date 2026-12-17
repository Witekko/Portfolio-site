// The stage: one match (MSI 2026 final, game 4) that stays on screen while the story scrolls.
// Each model layer arrives as a sheet of tracing paper slid over the fight; then a plotter
// head sweeps across and redraws the scene with the new layer, left to right.
// The fighters are plain, original mannequins in team colours. Which champion each one is
// comes from a fixed row of callout cards with the official icon (Riot Data Dragon).
import { MATCHES } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000, GROUND = 452, H = 480, BASE = 2.0;
const CARD = { y: 6, w: 84, h: 116, icon: 60 }, ICON_URL = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/';
const COLORS = { blue: '#4d94ff', red: '#f07028' };
const ORDER = ['side', 'teams', 'champions', 'counters'];
const EQ_NAME = { side: 'blue side', teams: 'teams', champions: 'champions', counters: 'counters' };
const SLIDE = 480, SWEEP = 850; // ms: sheet slides in, then the plotter sweeps

// Angles in degrees from straight down, positive = towards the enemy.
const POSES = {
  idle:   { lean: 3,   fT: 14, fS: 4,   bT: -12, bS: -4,  fU: 40,  fF: 110, bU: -15,  bF: 30 },
  step:   { lean: 9,   fT: 30, fS: 10,  bT: -22, bS: -8,  fU: 50,  fF: 115, bU: -28,  bF: 18 },
  strike: { lean: 16,  fT: 32, fS: 12,  bT: -26, bS: -10, fU: 88,  fF: 92,  bU: -35,  bF: -5 },
  hit:    { lean: -16, fT: 6,  fS: 0,   bT: -20, bS: -8,  fU: 15,  fF: 55,  bU: -45,  bF: -25 },
  kneel:  { lean: 34,  fT: 12, fS: -96, bT: -8,  bS: -98, fU: 12,  fF: 6,   bU: -4,   bF: 2 },
  win:    { lean: 0,   fT: 10, fS: 0,   bT: -10, bS: 0,   fU: 160, fF: 172, bU: -160, bF: -172 },
};
const L = { thigh: 22, shin: 22, torso: 30, neck: 13, head: 10, upper: 17, fore: 17 };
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

function skeleton(p, dir) {
  const down = (o, a, len) => [o[0] + len * Math.sin(rad(a)) * dir, o[1] + len * Math.cos(rad(a))];
  const reach = (t, s) => L.thigh * Math.cos(rad(t)) + L.shin * Math.cos(rad(s));
  const hip = [0, -Math.max(reach(p.fT, p.fS), reach(p.bT, p.bS))];
  const fK = down(hip, p.fT, L.thigh), fFt = down(fK, p.fS, L.shin);
  const bK = down(hip, p.bT, L.thigh), bFt = down(bK, p.bS, L.shin);
  const up = (o, len) => [o[0] + len * Math.sin(rad(p.lean)) * dir, o[1] - len * Math.cos(rad(p.lean))];
  const sh = up(hip, L.torso), head = up(sh, L.neck);
  const fE = down(sh, p.fU, L.upper), fH = down(fE, p.fF, L.fore);
  const bE = down(sh, p.bU, L.upper), bH = down(bE, p.bF, L.fore);
  const P = (a) => a[0].toFixed(1) + ' ' + a[1].toFixed(1);
  // torso as a tapered shape: wide shoulders, narrower hips
  const tx = sh[0] - hip[0], ty = sh[1] - hip[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
  const off = (o, w) => [o[0] + nx * w, o[1] + ny * w];
  const torso = [off(sh, 9), off(sh, -9), off(hip, -6), off(hip, 6)];
  return {
    back: `M${P(bFt)}L${P(bK)}L${P(hip)}M${P(sh)}L${P(bE)}L${P(bH)}`,
    front: `M${P(fFt)}L${P(fK)}L${P(hip)}`,
    arm: `M${P(sh)}L${P(fE)}L${P(fH)}`,
    torso: 'M' + torso.map(P).join('L') + 'Z',
    head, fH, bH,
  };
}
const mixPose = (a, b, t) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], t); return o; };

class Figure {
  constructor(svg, side, player, idx) {
    this.side = side; this.dir = side === 'blue' ? 1 : -1; this.idx = idx;
    this.value = side === 'blue' ? player.pp : -player.pp; // how much the champion helps its own team
    this.lead = el('line', { class: 'lead' }, svg);
    this.g = el('g', { class: 'fig ' + side }, svg);
    this.body = el('g', {}, this.g);
    this.backEl = el('path', { class: 'limb back' }, this.body);
    this.torsoEl = el('path', { class: 'torso' }, this.body);
    this.frontEl = el('path', { class: 'limb' }, this.body);
    this.headEl = el('circle', { class: 'head', r: L.head }, this.body);
    this.armEl = el('path', { class: 'limb' }, this.body);
    this.handEl = el('circle', { class: 'hand', r: 3.4 }, this.body);
    // the callout card: a fixed slot in the top row, never animated
    const slot = side === 'blue' ? idx : 4 - idx;
    this.cx = (side === 'blue' ? 22 : 538) + slot * 88 + CARD.w / 2;
    this.card = el('g', { class: 'card ' + side, transform: `translate(${this.cx - CARD.w / 2} ${CARD.y})` }, svg);
    el('rect', { class: 'card-box', width: CARD.w, height: CARD.h, rx: 3 }, this.card);
    const img = el('image', { x: (CARD.w - CARD.icon) / 2, y: 8, width: CARD.icon, height: CARD.icon, 'clip-path': 'url(#icon-clip)', preserveAspectRatio: 'xMidYMid slice' }, this.card);
    img.setAttribute('href', ICON_URL + player.champ.replace(/[^A-Za-z]/g, '') + '.png');
    el('rect', { class: 'icon-ring', x: (CARD.w - CARD.icon) / 2, y: 8, width: CARD.icon, height: CARD.icon, rx: 8 }, this.card);
    const name = el('text', { class: 'name', x: CARD.w / 2, y: 86, 'text-anchor': 'middle' }, this.card);
    name.textContent = player.champ.length > 10 ? player.champ.split(' ')[1] || player.champ : player.champ;
    const title = el('title', {}, this.card); title.textContent = player.champ;
    this.score = el('text', { class: 'score', x: CARD.w / 2, y: 107, 'text-anchor': 'middle' }, this.card);
    this.s = { x: W / 2, y: 0, scale: 1, op: 1, pose: { ...POSES.idle } };
    this.anim = null;
  }
  to(target, dur, delay = 0) {
    const from = { ...this.s, pose: { ...this.s.pose } };
    const goal = { ...from, ...target, pose: target.pose ? { ...target.pose } : from.pose };
    if (dur <= 0 && delay <= 0) { this.s = goal; this.anim = null; this.render(); return; }
    this.anim = { from, goal, start: performance.now() + delay, dur: Math.max(1, dur) };
  }
  tick(now) {
    if (!this.anim) return false;
    const { from, goal, start, dur } = this.anim;
    const t = Math.min(1, Math.max(0, (now - start) / dur)), e = easeOut(t);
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
    this.backEl.setAttribute('d', sk.back);
    this.torsoEl.setAttribute('d', sk.torso);
    this.frontEl.setAttribute('d', sk.front);
    this.armEl.setAttribute('d', sk.arm);
    this.headEl.setAttribute('cx', sk.head[0].toFixed(1)); this.headEl.setAttribute('cy', sk.head[1].toFixed(1));
    this.handEl.setAttribute('cx', sk.fH[0].toFixed(1)); this.handEl.setAttribute('cy', sk.fH[1].toFixed(1));
    // leader line from the card to the top of the head
    const k = scale * BASE, hx = x + sk.head[0] * k, hy = GROUND + y + (sk.head[1] - L.head - 4) * k;
    this.lead.setAttribute('x1', this.cx); this.lead.setAttribute('y1', CARD.y + CARD.h);
    this.lead.setAttribute('x2', hx.toFixed(1)); this.lead.setAttribute('y2', hy.toFixed(1));
    this.lead.setAttribute('opacity', op.toFixed(2));
  }
}

export function mountStage(root, reduceMotion) {
  const m = MATCHES[root.dataset.match];
  let layers = new Set(), mode = 'fight', played = false, timers = [], tweens = [];
  let shownP = 50;
  const blueP = () => 50 + ORDER.reduce((s, k) => s + (layers.has(k) ? m.layers[k] : 0), 0);
  const D = (ms) => (reduceMotion() ? 0 : ms);
  // method sheets written in the page (S-curve, calibration); laid over the fight when the story needs them
  const extra = [...root.querySelectorAll('[data-sheet]')];
  extra.forEach((n) => n.remove());
  const later = (fn, ms) => { if (D(ms) <= 0) fn(); else timers.push(setTimeout(fn, D(ms))); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; tweens = []; };

  root.innerHTML = `
    <div class="st-head">
      <span class="mono">${m.title}</span>
      <span class="mono">chance that ${m.blue.short} wins</span>
    </div>
    <div class="st-score"><span class="blue st-b"></span><span class="orange st-r"></span></div>
    <div class="bar st-bar"><i></i></div>
    <div class="st-eq" aria-hidden="true">
      <span class="eq-base"><b>50</b><i>start</i></span>
      ${ORDER.map((k) => `<span class="eq-t" data-k="${k}"><b>${fmt(m.layers[k])}</b><i>${EQ_NAME[k]}</i></span>`).join('')}
      <span class="eq-sum"><b class="eq-v">50.0%</b><i>${m.blue.short}</i></span>
    </div>
    <div class="st-view">
      <div class="st-main">
        <div class="st-sheets" aria-hidden="true"></div>
      </div>
      <div class="st-aside" data-sheet="grid"><div class="st-grid" aria-hidden="true"></div><p class="mono st-aside-cap"></p></div>
    </div>
    <p class="st-legend mono">figure size = team strength · faded card = weak pick · arrow = counters</p>
    <div class="st-foot" hidden>
      <p class="st-verdict" aria-live="polite"></p>
      <button type="button" class="st-play">Play the game</button>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const view = $('.st-view'), mainEl = $('.st-main'), sheetsEl = $('.st-sheets'), gridEl = $('.st-grid');
  const gridCap = $('.st-aside-cap');
  extra.forEach((n) => { n.classList.add('st-aside'); view.appendChild(n); });
  const asides = Object.fromEntries([...view.querySelectorAll('.st-aside')].map((n) => [n.dataset.sheet, n]));
  const bScore = $('.st-b'), rScore = $('.st-r'), fill = $('.st-bar i'), eqV = $('.eq-v');
  const foot = $('.st-foot'), verdict = $('.st-verdict'), playBtn = $('.st-play');
  const eqCells = Object.fromEntries(ORDER.map((k) => [k, root.querySelector(`.eq-t[data-k="${k}"]`)]));

  // tracing-paper sheets, one per layer
  const sheets = {};
  ORDER.forEach((k, i) => {
    const s = document.createElement('div');
    s.className = 'kalka'; s.style.setProperty('--i', i);
    s.innerHTML = `<span class="kn mono">${i + 1}</span>`;
    sheetsEl.appendChild(s); sheets[k] = s;
  });

  // the fight
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'st-svg', role: 'img' });
  mainEl.prepend(svg);
  const clip = el('clipPath', { id: 'icon-clip', clipPathUnits: 'objectBoundingBox' }, el('defs', {}, svg));
  el('rect', { width: 1, height: 1, rx: 0.13 }, clip);
  const narrow = window.matchMedia('(max-width: 899px)');
  const fitView = () => svg.setAttribute('viewBox', `0 0 ${W} ${narrow.matches ? GROUND + 14 : H}`);
  fitView(); narrow.addEventListener('change', fitView);
  el('line', { x1: 20, y1: GROUND + 1, x2: W - 20, y2: GROUND + 1, class: 'ground' }, svg);
  for (let x = 20; x <= W - 20; x += 40) el('line', { x1: x, y1: GROUND + 1, x2: x - 10, y2: GROUND + 11, class: 'hatch' }, svg);
  const frontLine = el('line', { y1: CARD.y + CARD.h + 14, y2: GROUND, class: 'front' }, svg);
  const arrow = el('g', { class: 'counter-arrow', opacity: 0 }, svg);
  const arrowPath = el('path', {}, arrow), arrowTxt = el('text', { 'text-anchor': 'middle' }, arrow);
  const dust = el('g', { class: 'dust', opacity: 0 }, svg);
  for (let i = 0; i < 7; i++) {
    const a = rad(-90 + (i - 3) * 24);
    el('line', { x1: 14 * Math.cos(a), y1: 14 * Math.sin(a) - 90, x2: 34 * Math.cos(a), y2: 34 * Math.sin(a) - 90 }, dust);
  }
  const figs = [...m.blue.players.map((p, i) => new Figure(svg, 'blue', p, i)), ...m.red.players.map((p, i) => new Figure(svg, 'red', p, i))];
  // the plotter head that redraws the scene
  const plotter = el('g', { class: 'plotter', opacity: 0 }, svg);
  el('line', { x1: 0, y1: CARD.y + CARD.h + 10, x2: 0, y2: GROUND + 12 }, plotter);
  el('rect', { x: -9, y: CARD.y + CARD.h + 2, width: 18, height: 10, rx: 2 }, plotter);

  // 100 close games
  const cells = Array.from({ length: 100 }, (_, i) => {
    const c = document.createElement('i');
    if (i === 0) c.className = 'this';
    return gridEl.appendChild(c);
  });

  // one animation loop for figures and small tweens
  let raf = 0;
  const loop = (now) => {
    let busy = false;
    figs.forEach((f) => { if (f.tick(now)) busy = true; });
    tweens = tweens.filter((tw) => {
      const t = Math.min(1, Math.max(0, (now - tw.start) / tw.dur));
      if (now >= tw.start) tw.fn(t);
      return t < 1;
    });
    if (tweens.length) busy = true;
    raf = busy ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const tween = (dur, delay, fn) => {
    if (D(dur) <= 0) { fn(1); return; }
    tweens.push({ start: performance.now() + delay, dur, fn }); kick();
  };

  const frontX = (p) => 200 + 6 * p;
  function targetX(f, p) {
    const front = frontX(p);
    const sb = Math.min(84, (front - 50 - 60) / 4), sr = Math.min(84, (W - 60 - front - 50) / 4);
    return f.side === 'blue' ? front - 50 - (4 - f.idx) * sb : front + 50 + (4 - f.idx) * sr;
  }
  function showP(p) {
    shownP = p;
    bScore.textContent = `${m.blue.short} ${p.toFixed(1)}%`;
    rScore.textContent = `${m.red.short} ${(100 - p).toFixed(1)}%`;
    fill.style.width = p + '%';
    eqV.textContent = p.toFixed(1) + '%';
    const fx = frontX(p);
    frontLine.setAttribute('x1', fx); frontLine.setAttribute('x2', fx);
  }
  function setScore(f) {
    const champs = layers.has('champions');
    f.score.textContent = champs ? fmt(f.value) : '';
    f.score.setAttribute('class', 'score' + (champs && f.value > 0.3 ? ' good ' + f.side : ''));
    f.card.classList.toggle('weak', champs && f.value < -0.3);
  }
  function drawArrow(p) {
    const c = m.layers.counters, front = frontX(p), fromBlue = c > 0, y = 184;
    const x1 = fromBlue ? front - 170 : front + 170, x2 = fromBlue ? front + 120 : front - 120, h = fromBlue ? -12 : 12;
    arrowPath.setAttribute('d', `M${x1} ${y} Q${front} ${y - 26} ${x2} ${y} m${h} -7 l${-h} 7 l${h} 6`);
    arrowTxt.setAttribute('x', front); arrowTxt.setAttribute('y', y + 26);
    arrowTxt.textContent = `counters ${fmt(Math.abs(c))} for ${fromBlue ? m.blue.short : m.red.short}`;
    return x1;
  }

  // lay out the scene for the current layers; `added` is a layer that just arrived
  function layout(added) {
    const p = blueP(), sweep = added && !reduceMotion();
    const at = (x) => (sweep ? SLIDE + (Math.max(0, x) / W) * SWEEP : 0); // when the plotter passes x
    const champs = layers.has('champions');
    const ts = layers.has('teams') ? Math.max(-0.16, Math.min(0.16, m.layers.teams / 60)) : 0;

    ORDER.forEach((k) => {
      sheets[k].classList.toggle('on', layers.has(k));
      if (!layers.has(k)) eqCells[k].classList.remove('on');
      else if (k === added) later(() => eqCells[k].classList.add('on'), sweep ? SLIDE + SWEEP * 0.7 : 0);
      else eqCells[k].classList.add('on');
    });

    figs.forEach((f) => {
      const scale = 1 + (f.side === 'blue' ? ts : -ts);
      const goal = { x: targetX(f, p), y: 0, scale, op: champs && f.value < -0.3 ? 0.45 : 1, pose: POSES.idle };
      const when = at(f.s.x);
      f.to(goal, D(sweep ? 520 : 450), D(when));
      later(() => setScore(f), when);
    });

    const from = shownP;
    if (sweep) {
      plotter.setAttribute('opacity', 1);
      plotter.setAttribute('transform', 'translate(20 0)');
      tween(SWEEP, SLIDE, (t) => {
        plotter.setAttribute('transform', `translate(${(20 + t * (W - 40)).toFixed(1)} 0)`);
        showP(lerp(from, p, easeOut(t)));
        if (t >= 1) plotter.setAttribute('opacity', 0);
      });
    } else {
      plotter.setAttribute('opacity', 0);
      tween(D(450), 0, (t) => showP(lerp(from, p, easeOut(t))));
    }

    if (layers.has('counters')) {
      const x1 = drawArrow(p);
      if (added === 'counters' && sweep) {
        const len = arrowPath.getTotalLength();
        arrowPath.style.strokeDasharray = len; arrowPath.style.strokeDashoffset = len;
        arrowTxt.style.opacity = 0; arrow.setAttribute('opacity', 1);
        tween(500, at(Math.min(x1, frontX(p) - 120)), (t) => {
          arrowPath.style.strokeDashoffset = (len * (1 - easeOut(t))).toFixed(1);
          arrowTxt.style.opacity = t;
        });
      } else {
        arrowPath.style.strokeDasharray = ''; arrowPath.style.strokeDashoffset = ''; arrowTxt.style.opacity = 1;
        arrow.setAttribute('opacity', 1);
      }
    } else arrow.setAttribute('opacity', 0);
    dust.setAttribute('opacity', 0);

    svg.setAttribute('aria-label', `${m.blue.name} against ${m.red.name}. With ${layers.size} of 4 layers the model gives ${m.blue.short} ${p.toFixed(1)}%.`);
    kick();
  }

  function play() {
    played = true; clearTimers();
    const p = blueP(), front = frontX(p);
    const winner = m.blueWon ? 'blue' : 'red';
    const Wn = figs.filter((f) => f.side === winner), Ls = figs.filter((f) => f.side !== winner);
    const toward = (f, dx) => f.s.x + f.dir * dx;
    playBtn.hidden = true;
    if (reduceMotion()) {
      Wn.forEach((f) => f.to({ pose: POSES.win }, 0));
      Ls.forEach((f) => f.to({ pose: POSES.kneel, op: 0.5 }, 0));
    } else {
      figs.forEach((f) => f.to({ x: toward(f, 14), pose: POSES.step }, 300));
      [[Wn, Ls], [Ls, Wn], [Wn, Ls]].forEach(([a, b], k) => {
        later(() => {
          a.forEach((f) => f.to({ x: toward(f, 8), pose: POSES.strike }, 180));
          b.forEach((f) => f.to({ x: toward(f, -10), pose: POSES.hit }, 200));
          dust.setAttribute('transform', `translate(${front} ${GROUND})`); dust.setAttribute('opacity', 1);
          later(() => dust.setAttribute('opacity', 0), 220);
          later(() => { figs.forEach((f) => f.to({ pose: POSES.step }, 180)); kick(); }, 220);
          kick();
        }, 320 + k * 420);
      });
      later(() => {
        Ls.forEach((f, i) => f.to({ x: toward(f, -16), pose: POSES.kneel, op: 0.5 }, 500, i * 50));
        Wn.forEach((f, i) => f.to({ pose: POSES.win }, 450, i * 50));
        kick();
      }, 1580);
    }
    later(() => {
      verdict.innerHTML = `Model: <strong>${m.red.short} ${(100 - p).toFixed(1)}%</strong> · Reality: <strong>${(m.blueWon ? m.blue : m.red).short} won</strong>, and took the series 3–2.`;
      playBtn.textContent = 'Replay'; playBtn.hidden = false;
    }, 1900);
    kick();
  }
  playBtn.addEventListener('click', () => {
    if (played) { played = false; verdict.textContent = ''; layout(null); later(play, 500); } else play();
  });

  function setGrid(lit) {
    cells.forEach((c, i) => {
      if (!(lit && i < 56)) { c.classList.remove('on'); return; }
      later(() => c.classList.add('on'), i * 24);
    });
  }

  // public: called by the story as it scrolls
  function setState(state) {
    clearTimers();
    const sheet = state.mode && state.mode !== 'fight' ? state.mode : null;
    // lay the method sheet on top, the fight drawing is put aside; or the other way round
    Object.entries(asides).forEach(([k, n]) => n.classList.toggle('on', k === sheet));
    root.classList.toggle('is-aside', !!sheet);
    root.classList.toggle('keep-head', sheet === 'chance');
    if (sheet) {
      mode = sheet;
      setGrid(sheet === 'grid' && !!state.lit);
      gridCap.textContent = state.lit ? '56 of 100 close games won by the draft’s side' : 'game 4 is one of thousands';
      foot.hidden = true;
      if (sheet === 'chance') { layers = new Set(state.layers); layout(null); }
      return;
    }
    const fromGrid = mode !== 'fight';
    mode = 'fight';
    if (fromGrid) setGrid(false);
    const next = new Set(state.layers);
    const added = [...next].filter((k) => !layers.has(k));
    const removed = [...layers].filter((k) => !next.has(k));
    layers = next;
    played = false; verdict.textContent = '';
    layout(!fromGrid && added.length === 1 && removed.length === 0 ? added[0] : null);
    playBtn.textContent = 'Play the game';
    foot.hidden = !state.play;
    playBtn.hidden = false;
  }

  figs.forEach((f) => f.to({ x: targetX(f, 50) }, 0));
  showP(50);
  return { setState };
}
