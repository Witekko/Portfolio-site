// The stage: one match (MSI 2026 final, game 4) that stays on screen while the story scrolls.
// Each model layer arrives as a sheet of tracing paper laid over the map; then the front line
// moves and the ten player tokens follow it along their lanes.
// The map is the official minimap and the tokens are the official champion icons, both from
// Riot Data Dragon; the map is only recoloured with a filter to fit the page.
// Honest encoding: the blue area of the map is exactly the model's chance for the blue team.
import { MATCHES } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000, H = 510;
const DD = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/';
const ORDER = ['side', 'teams', 'champions', 'counters'];
const EQ_NAME = { side: 'blue side', teams: 'teams', champions: 'champions', counters: 'counters' };
const LAND = 170, MOVE = 950, STAGGER = 45; // ms: the front starts moving as the sheet touches the map
const GOLD = 26000;   // during the replay the front follows the gold lead: 0.5 + lead / GOLD

const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const fmt = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(1);

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}

// ---- geometry ----
// Worked out on a diamond (blue base left, red base right) and drawn rotated by -45°, which turns it
// into the usual square map: blue base bottom-left, red base top-right, mid lane on that diagonal.
const C = [500, 262], RAD = 330;
const DL = [C[0] - RAD, C[1]], DT = [C[0], C[1] - RAD], DR = [C[0] + RAD, C[1]], DB = [C[0], C[1] + RAD];
const P = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const ins = (p, k) => [C[0] + (p[0] - C[0]) * k, C[1] + (p[1] - C[1]) * k];
const rot = ([x, y]) => { const dx = x - C[0], dy = y - C[1], k = Math.SQRT1_2; return [C[0] + k * (dx + dy), C[1] + k * (dy - dx)]; };
const L2 = ins(DL, .83), T2 = ins(DT, .83), R2 = ins(DR, .83), B2 = ins(DB, .83); // outer lanes: 8.6% in from the edge
const LANES = {
  top: [P(L2, T2, .2), T2, P(T2, R2, .8)],
  mid: [[DL[0] + 104, C[1]], [DR[0] - 104, C[1]]],
  bot: [P(L2, B2, .2), B2, P(B2, R2, .8)],
  jungle: [[DL[0] + 120, C[1] - 40], [C[0] - 130, C[1] - 120], [C[0], C[1] - 150], [C[0] + 130, C[1] - 120], [DR[0] - 120, C[1] - 40]],
};
Object.values(LANES).forEach((pts) => {
  pts.len = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
});
function along(pts, t) {
  let d = Math.max(0, Math.min(1, t)) * pts.len;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= seg) return P(pts[i - 1], pts[i], d / seg);
    d -= seg;
  }
  return pts[pts.length - 1];
}
function tAtX(pts, x) { // every lane runs from the blue base to the red base, so x only grows along it
  let lo = 0, hi = 1;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (along(pts, m)[0] < x) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const frontX = (f) => DL[0] + (DR[0] - DL[0]) * f;
// the front position f (0 = blue base, 1 = red base) at which the blue area equals p percent
const fOf = (p) => { const q = p / 100; return q >= .5 ? 1 - Math.sqrt((1 - q) / 2) : Math.sqrt(q / 2); };
const SQ = { x: rot(DT)[0], y: rot(DT)[1], s: rot(DR)[0] - rot(DT)[0] }; // the square on screen
const LANE_OF = { top: 'top', jungle: 'jungle', mid: 'mid', bot: 'bot', support: 'bot' };

// the draft room (draft/map.js) draws the same map
export { el, lerp, easeInOut, fmt, C, DL, DT, DR, DB, P, rot, LANES, LANE_OF, along, tAtX, frontX, fOf, SQ };

export function mountStage(root, reduceMotion) {
  const m = MATCHES[root.dataset.match];
  let layers = new Set(), mode = 'map', played = false, timers = [], tweens = [];
  let shownP = 50, front = 0.5;
  const blueP = () => 50 + ORDER.reduce((s, k) => s + (layers.has(k) ? m.layers[k] : 0), 0);
  const D = (ms) => (reduceMotion() ? 0 : ms);
  // method sheets (S-curve, calibration, the grid of close games); they lie beside the board, not on it:
  // when the story needs one, the whole board is pushed away and the sheet takes its place
  const extra = [...root.querySelectorAll('[data-sheet]')];
  extra.forEach((n) => n.remove());
  const later = (fn, ms) => { if (D(ms) <= 0) fn(); else timers.push(setTimeout(fn, D(ms))); };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; tweens = []; };

  root.innerHTML = `
    <div class="st-top">
    <div class="st-head">
      <span class="mono">${m.title}</span>
      <span class="mono">chance that ${m.blue.short} wins</span>
    </div>
    <div class="st-score"><span class="blue st-b"></span><span class="orange st-r"></span></div>
    <div class="bar st-bar"><i></i></div>
    <div class="st-eq" aria-hidden="true">
      <span class="eq-base"><b>50</b><i>start</i></span>
      ${ORDER.map((k) => `<span class="eq-t" data-k="${k}"><b>${fmt(m.layers[k])}</b><i>${EQ_NAME[k]}</i><u class="eq-n mono">${ORDER.indexOf(k) + 1}</u></span>`).join('')}
      <span class="eq-sum"><b class="eq-v">50.0%</b><i>${m.blue.short}</i></span>
    </div>
    </div>
    <div class="st-view">
      <div class="st-main">
        <div class="st-sheets" aria-hidden="true"></div>
      </div>
    </div>
    <p class="st-legend mono"></p>
    <div class="st-foot" hidden>
      <p class="st-verdict" aria-live="polite"></p>
      <button type="button" class="st-play">Play the game</button>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const view = $('.st-view'), mainEl = $('.st-main'), sheetsEl = $('.st-sheets');
  const desk = document.createElement('div');
  desk.className = 'st-desk';
  root.replaceWith(desk);
  desk.append(root);
  const gridSheet = document.createElement('div');
  gridSheet.dataset.sheet = 'grid';
  gridSheet.innerHTML = '<div class="st-grid" aria-hidden="true"></div><p class="mono st-aside-cap"></p>';
  const asides = Object.fromEntries([gridSheet, ...extra].map((n) => [n.dataset.sheet, n]));
  Object.values(asides).forEach((n) => { n.classList.add('st-aside'); desk.append(n); });
  const gridEl = gridSheet.querySelector('.st-grid'), gridCap = gridSheet.querySelector('.st-aside-cap');
  const bScore = $('.st-b'), rScore = $('.st-r'), fill = $('.st-bar i'), eqV = $('.eq-v');
  const foot = $('.st-foot'), verdict = $('.st-verdict'), playBtn = $('.st-play'), legend = $('.st-legend');
  const LEGEND = `blue area = ${m.blue.short}’s chance · hatched strip = what each sheet moves · faded token = weak pick`;
  legend.textContent = LEGEND;
  const eqCells = Object.fromEntries(ORDER.map((k) => [k, root.querySelector(`.eq-t[data-k="${k}"]`)]));

  // tracing-paper sheets, one per layer. Each carries its own change: a hatched strip from where the
  // front stood before the sheet to where it stands after, so the strip's area is the sheet's points.
  // When the sheet lands, the front moves over its strip.
  const sheets = {};
  const SPAD = 8;   // the sheets cover the map square plus this margin (see placeSheets)
  let pBefore = 50;
  ORDER.forEach((k, i) => {
    const v = m.layers[k], p0 = pBefore, p1 = pBefore + v; pBefore = p1;
    const s = document.createElement('div');
    s.className = 'kalka'; s.style.setProperty('--i', i);
    const good = v >= 0, col = good ? 'blue' : 'orange';
    // the tab says what the sheet carries: its number and its points
    s.innerHTML = `<span class="kn mono" title="sheet ${i + 1}: ${EQ_NAME[k]} ${fmt(v)}">${i + 1} <b class="${col}">${fmt(v)}</b></span>`;
    const sv = el('svg', { class: 'kalka-svg', viewBox: `${SQ.x - SPAD} ${SQ.y - SPAD} ${SQ.s + 2 * SPAD} ${SQ.s + 2 * SPAD}`, 'aria-hidden': 'true' }, s);
    const pat = el('pattern', { id: `hatch-${k}`, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('defs', {}, sv));
    el('line', { x1: 0, y1: 0, x2: 0, y2: 7, class: `hatch ${col}` }, pat);
    const g = el('g', { transform: `rotate(-45 ${C[0]} ${C[1]})` }, sv);
    const x0 = frontX(fOf(p0)), x1 = frontX(fOf(p1));
    el('rect', { x: Math.min(x0, x1), y: DT[1], width: Math.max(1.5, Math.abs(x1 - x0)), height: DB[1] - DT[1], fill: `url(#hatch-${k})`, class: `strip ${col}`, 'clip-path': 'url(#map-clip)' }, g);
    el('line', { x1, x2: x1, y1: DT[1], y2: DB[1], class: `strip-edge ${col}`, 'clip-path': 'url(#map-clip)' }, g);
    sheetsEl.appendChild(s); sheets[k] = s;
  });

  // ---- the map ----
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'st-svg', role: 'img' });
  mainEl.prepend(svg);
  const narrow = window.matchMedia('(max-width: 899px)');
  const fitView = () => svg.setAttribute('viewBox', narrow.matches ? `${SQ.x - 14} ${SQ.y - 14} ${SQ.s + 28} ${SQ.s + 28}` : `0 0 ${W} ${H}`);
  // the tracing paper covers the map square only, so it never hides the rosters or the labels
  const placeSheets = () => {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    const [vx, vy, vw, vh] = svg.getAttribute('viewBox').split(' ').map(Number);
    const s = Math.min(w / vw, h / vh), pad = 8;
    const ox = (mainEl.clientWidth - w) / 2 + (w - vw * s) / 2, oy = (h - vh * s) / 2;
    Object.assign(sheetsEl.style, {
      left: `${ox + (SQ.x - pad - vx) * s}px`, top: `${oy + (SQ.y - pad - vy) * s}px`,
      width: `${(SQ.s + 2 * pad) * s}px`, height: `${(SQ.s + 2 * pad) * s}px`,
    });
  };
  fitView(); narrow.addEventListener('change', () => { fitView(); placeSheets(); });
  new ResizeObserver(placeSheets).observe(svg);
  const defs = el('defs', {}, svg);
  el('circle', { cx: .5, cy: .5, r: .5 }, el('clipPath', { id: 'tok-clip', clipPathUnits: 'objectBoundingBox' }, defs));
  el('polygon', { points: [DL, DT, DR, DB].map((p) => p.join(',')).join(' ') }, el('clipPath', { id: 'map-clip' }, defs));
  // recolour: every pixel becomes the page's cream ink, its brightness becomes opacity
  const ink = el('filter', { id: 'map-ink', 'color-interpolation-filters': 'sRGB' }, defs);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 .949  0 0 0 0 .925  0 0 0 0 .882  .2126 .7152 .0722 0 0' }, ink);
  el('feFuncA', { type: 'linear', slope: 1.25, intercept: -0.1 }, el('feComponentTransfer', {}, ink));
  el('image', { href: DD + 'map/map11.png', x: SQ.x, y: SQ.y, width: SQ.s, height: SQ.s, filter: 'url(#map-ink)', class: 'map-img', preserveAspectRatio: 'none' }, svg);

  const plan = el('g', { transform: `rotate(-45 ${C[0]} ${C[1]})` }, svg);
  // drawing frame with ruler ticks
  el('polygon', { points: [ins(DL, 1.05), ins(DT, 1.05), ins(DR, 1.05), ins(DB, 1.05)].map((p) => p.join(',')).join(' '), class: 'map-frame' }, plan);
  [[DL, DT], [DT, DR], [DR, DB], [DB, DL]].forEach(([a, b]) => {
    const mid = P(a, b, .5), nx = mid[0] - C[0], ny = mid[1] - C[1], nl = Math.hypot(nx, ny);
    for (let k = 1; k < 20; k++) {
      const q = P(a, b, k / 20), len = k % 5 ? 5 : 11;
      el('line', { x1: q[0], y1: q[1], x2: q[0] + (nx / nl) * len, y2: q[1] + (ny / nl) * len, class: 'map-tick' }, plan);
    }
  });
  el('polygon', { points: [DL, DT, DR, DB].map((p) => p.join(',')).join(' '), class: 'terr-red' }, plan);
  const terr = el('rect', { x: DL[0], y: DT[1], width: 0, height: DB[1] - DT[1], class: 'terr-blue', 'clip-path': 'url(#map-clip)' }, plan);
  el('polygon', { points: [DL, DT, DR, DB].map((p) => p.join(',')).join(' '), class: 'map-edge' }, plan);
  // turrets: three per lane per side
  const turrets = [];
  ['top', 'mid', 'bot'].forEach((k) => [0.1, 0.22, 0.36].forEach((t) => {
    [['blue', t], ['red', 1 - t]].forEach(([side, tt]) => {
      const [x, y] = along(LANES[k], tt);
      turrets.push({ side, x, n: el('rect', { x: x - 5, y: y - 5, width: 10, height: 10, class: 'turret' }, plan) });
    });
  }));
  const frontLine = el('line', { y1: DT[1], y2: DB[1], class: 'front', 'clip-path': 'url(#map-clip)' }, plan);
  const chevG = el('g', { class: 'chevs', opacity: 0 }, plan);
  const chevs = ['top', 'mid', 'bot'].map(() => el('path', {}, chevG));

  // labels stay upright, outside the rotated plan
  const S = { bl: [SQ.x, SQ.y + SQ.s], tl: [SQ.x, SQ.y], tr: [SQ.x + SQ.s, SQ.y] };
  const txt = (x, y, s, a = {}) => { const n = el('text', { x, y, class: 'map-lbl', ...a }, svg); n.textContent = s; return n; };
  txt(S.bl[0] - 22, S.bl[1] - 4, `${m.blue.short} base ↘`, { 'text-anchor': 'end' });
  txt(S.tr[0] + 22, S.tr[1] + 10, `↖ ${m.red.short} base`);
  const midY = (S.tl[1] + S.bl[1]) / 2;
  txt(S.tl[0] - 22, midY, 'top lane', { 'text-anchor': 'middle', transform: `rotate(-90 ${S.tl[0] - 22} ${midY})` });
  txt(S.tr[0] + 22, midY, 'bot lane', { 'text-anchor': 'middle', transform: `rotate(90 ${S.tr[0] + 22} ${midY})` });
  txt(S.bl[0] - 22, S.bl[1] - 22, `blue side ${fmt(m.layers.side)}`, { 'text-anchor': 'end', class: 'map-lbl side-tag' });
  const ctrTag = txt(W - 18, S.bl[1] - 4, '', { 'text-anchor': 'end', class: 'map-lbl ctr-tag' }); // under the red roster, in the arrows' colour
  // the cross that marks the losing base at the end
  const nexus = { blue: [SQ.x + .12 * SQ.s, SQ.y + .88 * SQ.s], red: [SQ.x + .88 * SQ.s, SQ.y + .12 * SQ.s] };
  const cross = el('path', { class: 'base-x' }, svg);

  // rosters beside the map: who is who, and the champion score once that sheet is on
  const roster = {};
  [['blue', 18, 'start'], ['red', W - 18, 'end']].forEach(([side, x, anchor]) => {
    const team = m[side], g = el('g', { class: 'roster ' + side }, svg), s = anchor === 'start' ? 1 : -1;
    el('text', { x, y: 40, class: 'map-lbl team-lbl', 'text-anchor': anchor }, g).textContent = `${team.short} · ${side} side`;
    roster[side] = team.players.map((p, i) => {
      const y = 62 + i * 78, row = el('g', { class: 'row' }, g), ix = s > 0 ? x : x - 46;
      const img = el('image', { x: ix, y, width: 46, height: 46, preserveAspectRatio: 'xMidYMid slice' }, row);
      img.setAttribute('href', DD + 'champion/' + p.champ.replace(/[^A-Za-z]/g, '') + '.png');
      el('rect', { x: ix, y, width: 46, height: 46, class: 'row-ring' }, row);
      el('text', { x: x + s * 56, y: y + 20, class: 'row-name', 'text-anchor': anchor }, row).textContent = p.champ;
      el('text', { x: x + s * 56, y: y + 38, class: 'map-lbl', 'text-anchor': anchor }, row).textContent = p.role;
      const sc = el('text', { x: x + s * 208, y: y + 30, class: 'row-sc', 'text-anchor': s > 0 ? 'end' : 'start' }, row);
      return { row, sc, value: side === 'blue' ? p.pp : -p.pp }; // how much the pick helps its own team
    });
  });

  // tokens on the map
  const toks = [];
  ['blue', 'red'].forEach((side) => m[side].players.forEach((p, i) => {
    const g = el('g', { class: 'tok ' + side }, svg);
    el('circle', { r: 22, class: 'tok-bg' }, g);
    const img = el('image', { x: -19, y: -19, width: 38, height: 38, 'clip-path': 'url(#tok-clip)' }, g);
    img.setAttribute('href', DD + 'champion/' + p.champ.replace(/[^A-Za-z]/g, '') + '.png');
    el('circle', { r: 20, class: 'tok-ring' }, g);
    el('title', {}, g).textContent = `${m[side].short} ${p.role}: ${p.champ}`;
    toks.push({ g, side, value: side === 'blue' ? p.pp : -p.pp, lane: LANES[LANE_OF[p.role]], gap: p.role === 'support' ? 72 : 30, f: 0.5, alpha: 1, order: side === 'blue' ? i : i + 0.5 });
  }));

  // 100 close games
  const cells = Array.from({ length: 100 }, (_, i) => {
    const c = document.createElement('i');
    if (i === 0) c.className = 'this';
    return gridEl.appendChild(c);
  });

  // ---- drawing ----
  function draw() {
    const fx = frontX(front);
    terr.setAttribute('width', Math.max(0, fx - DL[0]).toFixed(1));
    frontLine.setAttribute('x1', fx.toFixed(1)); frontLine.setAttribute('x2', fx.toFixed(1));
    const toRed = m.layers.counters < 0; // chevrons point at the team that loses the counters
    ['top', 'mid', 'bot'].forEach((k, i) => {
      const [x, y] = along(LANES[k], tAtX(LANES[k], fx)), d = toRed ? -1 : 1;
      chevs[i].setAttribute('d', `M${x - d * 4} ${y - 9} L${x + d * 5} ${y} L${x - d * 4} ${y + 9} M${x - d * 13} ${y - 9} L${x - d * 4} ${y} L${x - d * 13} ${y + 9}`);
    });
    toks.forEach((k) => {
      const t0 = tAtX(k.lane, frontX(k.f)), back = k.gap / k.lane.len;
      const [x, y] = rot(along(k.lane, k.side === 'blue' ? t0 - back : t0 + back));
      k.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      k.g.setAttribute('opacity', k.alpha.toFixed(2));
    });
    turrets.forEach((tu) => tu.n.classList.toggle('down', tu.side === 'blue' ? tu.x > fx + 20 : tu.x < fx - 20));
  }

  // one animation loop for small tweens
  let raf = 0;
  const loop = (now) => {
    tweens = tweens.filter((tw) => {
      const t = Math.min(1, Math.max(0, (now - tw.start) / tw.dur));
      if (now >= tw.start) tw.fn(t);
      return t < 1;
    });
    draw();
    raf = tweens.length ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const tween = (dur, delay, fn) => {
    if (D(dur) <= 0) { fn(1); draw(); return; }
    tweens.push({ start: performance.now() + D(delay), dur, fn }); kick();
  };

  function showP(p) {
    shownP = p;
    bScore.textContent = `${m.blue.short} ${p.toFixed(1)}%`;
    rScore.textContent = `${m.red.short} ${(100 - p).toFixed(1)}%`;
    fill.style.width = p + '%';
    eqV.textContent = p.toFixed(1) + '%';
  }
  function setScores() {
    const champs = layers.has('champions');
    ['blue', 'red'].forEach((side) => roster[side].forEach((r) => {
      r.sc.textContent = champs ? fmt(r.value) : '';
      r.sc.setAttribute('class', 'row-sc' + (champs && r.value > 0.3 ? ' good' : ''));
      r.row.classList.toggle('weak', champs && r.value < -0.3);
    }));
    toks.forEach((k) => k.g.classList.toggle('weak', champs && k.value < -0.3));
  }
  // move the front (and, a little later each, the tokens) to f
  function moveFront(f, dur, delay, onTok) {
    const f0 = front;
    tween(dur, delay, (t) => { front = lerp(f0, f, easeInOut(t)); });
    toks.forEach((k) => {
      const a = k.f;
      tween(dur, delay + k.order * STAGGER, (t) => { k.f = lerp(a, f, easeInOut(t)); if (onTok) onTok(k, t); });
    });
  }

  // lay out the map for the current layers; `added` is a layer that just arrived
  function layout(added) {
    const p = blueP(), anim = added && !reduceMotion();
    const start = anim ? LAND : 0;
    const top = [...ORDER].reverse().find((k) => layers.has(k));
    ORDER.forEach((k) => {
      sheets[k].classList.toggle('on', layers.has(k));
      sheets[k].classList.toggle('top', k === top);
      if (!layers.has(k)) eqCells[k].classList.remove('on');
      else if (k === added) later(() => eqCells[k].classList.add('on'), anim ? LAND + MOVE * 0.7 : 0);
      else eqCells[k].classList.add('on');
    });
    later(setScores, start);
    ctrTag.textContent = `‹‹ counters ${fmt(Math.abs(m.layers.counters))} for ${m.layers.counters < 0 ? m.red.short : m.blue.short}`;
    toks.forEach((k) => { k.alpha = 1; });
    cross.classList.remove('on');
    root.classList.remove('is-playing'); legend.textContent = LEGEND; legend.hidden = false;
    bScore.classList.remove('won'); rScore.classList.remove('won');
    const from = shownP;
    tween(anim ? MOVE : 450, start, (t) => showP(lerp(from, p, easeInOut(t))));
    moveFront(fOf(p), anim ? MOVE : 450, start);
    svg.setAttribute('aria-label', `Map of ${m.blue.name} against ${m.red.name}. With ${layers.size} of 4 layers the model gives ${m.blue.short} ${p.toFixed(1)}%, so blue holds that share of the map.`);
  }

  // replay the real game: the clock runs, the front follows the gold lead, then the nexus falls
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const leadTxt = (gold) => `${gold < 0 ? m.red.short : m.blue.short} +${(Math.abs(gold) / 1000).toFixed(1)}k gold`;
  const pair = ([b, r]) => `${b}–${r}`;
  function play() {
    played = true; clearTimers();
    const g = m.game, p = blueP(), winner = m.blueWon ? 'blue' : 'red', loser = m.blueWon ? 'red' : 'blue';
    const STEP = 1500, LAST = 1500;
    const tick = (s, html) => { verdict.innerHTML = `<span class="mono st-clock">${clock(s)}</span> ${html}`; };
    playBtn.hidden = true;
    root.classList.add('is-playing');
    legend.textContent = `during the game: front = gold lead · bar = the model’s call`;
    const before = 50 + m.layers.side + m.layers.teams;   // side and teams only: the call before the draft
    const fav = (q) => (q >= 50 ? `${m.blue.short} ${q.toFixed(1)}%` : `${m.red.short} ${(100 - q).toFixed(1)}%`);
    tick(0, `The model’s call: <strong>${fav(p)}</strong>. Before the draft it was ${fav(before)}.`);
    const gf = (gold) => Math.min(0.94, Math.max(0.06, 0.5 + gold / GOLD));
    g.snaps.forEach((sn, i) => later(() => {
      moveFront(gf(sn.gold), STEP * 0.85, 0);
      tick(sn.t, `${leadTxt(sn.gold)} · kills ${pair(sn.kills)}`);
    }, STEP * (i + 1)));
    const at = STEP * (g.snaps.length + 1), e = g.end;
    later(() => {
      moveFront(m.blueWon ? 0.94 : 0.06, LAST, 0, (k, t) => { if (k.side === loser) k.alpha = 1 - 0.75 * Math.max(0, (t - 0.55) / 0.45); });
      tick(g.length, `${m[winner].short} take the nexus · ${leadTxt(e.gold)} · kills ${pair(e.kills)}`);
    }, at);
    const [nx, ny] = nexus[loser];
    cross.setAttribute('d', `M${nx - 16} ${ny - 16} L${nx + 16} ${ny + 16} M${nx + 16} ${ny - 16} L${nx - 16} ${ny + 16}`);
    later(() => cross.classList.add('on'), at + LAST + 200);
    later(() => {
      const cls = (q) => (q >= 50 ? 'blue' : 'orange');
      const draftRight = (p >= 50) === m.blueWon, teamsRight = (before >= 50) === m.blueWon;
      verdict.innerHTML = `<span class="st-tally">`
        + `<span><i class="mono">before the draft</i><b class="${cls(before)}">${fav(before)}</b><em class="mono">${teamsRight ? 'right' : 'wrong'}</em></span>`
        + `<span><i class="mono">with the draft</i><b class="${cls(p)}">${fav(p)}</b><em class="mono">${draftRight ? 'right, by a hair' : 'wrong'}</em></span>`
        + `<span><i class="mono">result · ${clock(g.length)}</i><b class="${winner === 'blue' ? 'blue' : 'orange'}">${m[winner].short} won</b><em class="mono">series 3–2</em></span>`
        + `</span><span class="st-recap">The draft swung ${Math.abs(m.layers.champions + m.layers.counters).toFixed(1)} points and flipped the call; the team weaker on paper won. `
        + `<span class="mono">kills ${pair(e.kills)} · towers ${pair(e.towers)} · dragons ${pair(e.dragons)} · barons ${pair(e.barons)}</span></span>`;
      (m.blueWon ? bScore : rScore).classList.add('won');
      legend.hidden = true;   // the tally explains the end; keeps the stage within a laptop screen
      playBtn.textContent = 'Replay'; playBtn.hidden = false;
    }, at + LAST + 500);
  }
  playBtn.addEventListener('click', () => {
    if (played) { played = false; verdict.textContent = ''; clearTimers(); layout(null); later(play, 600); } else play();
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
    // push the whole board aside and lay the method sheet down, or the other way round
    Object.entries(asides).forEach(([k, n]) => n.classList.toggle('on', k === sheet));
    desk.classList.toggle('is-aside', !!sheet);
    if (sheet) {
      mode = sheet;
      setGrid(sheet === 'grid' && !!state.lit);
      gridCap.textContent = state.lit ? '56 of 100 close games won by the draft’s side' : 'game 4 is one of thousands';
      foot.hidden = true;
      if (sheet === 'chance') { layers = new Set(state.layers); layout(null); }
      return;
    }
    const fromAside = mode !== 'map';
    mode = 'map';
    if (fromAside) setGrid(false);
    const next = new Set(state.layers);
    const added = [...next].filter((k) => !layers.has(k));
    const removed = [...layers].filter((k) => !next.has(k));
    layers = next;
    played = false; verdict.textContent = '';
    layout(!fromAside && added.length === 1 && removed.length === 0 ? added[0] : null);
    playBtn.textContent = 'Play the game';
    foot.hidden = !state.play;
    playBtn.hidden = false;
  }

  showP(50);
  draw();
  return { setState };
}
