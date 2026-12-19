// The result: the map from the thesis with the ten picks on their lanes.
// Same encoding as there: the blue area of the map is exactly the blue team's chance.
import { el, lerp, easeInOut, C, DL, DT, DR, DB, P, rot, LANES, LANE_OF, along, tAtX, frontX, fOf, SQ } from '../stage.js';

const corners = [DL, DT, DR, DB].map((p) => p.join(',')).join(' ');

export function createMap(root, { base, reduceMotion }) {
  const svg = el('svg', { viewBox: `${SQ.x - 16} ${SQ.y - 16} ${SQ.s + 32} ${SQ.s + 32}`, class: 'st-svg', role: 'img' }, root);
  const defs = el('defs', {}, svg);
  el('circle', { cx: .5, cy: .5, r: .5 }, el('clipPath', { id: 'tok-clip', clipPathUnits: 'objectBoundingBox' }, defs));
  el('polygon', { points: corners }, el('clipPath', { id: 'map-clip' }, defs));
  const ink = el('filter', { id: 'map-ink', 'color-interpolation-filters': 'sRGB' }, defs);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 .949  0 0 0 0 .925  0 0 0 0 .882  .2126 .7152 .0722 0 0' }, ink);
  el('feFuncA', { type: 'linear', slope: 1.25, intercept: -0.1 }, el('feComponentTransfer', {}, ink));
  el('image', { href: base + 'map/map11.png', x: SQ.x, y: SQ.y, width: SQ.s, height: SQ.s, filter: 'url(#map-ink)', class: 'map-img', preserveAspectRatio: 'none' }, svg);

  const plan = el('g', { transform: `rotate(-45 ${C[0]} ${C[1]})` }, svg);
  [[DL, DT], [DT, DR], [DR, DB], [DB, DL]].forEach(([a, b]) => {
    const mid = P(a, b, .5), nx = mid[0] - C[0], ny = mid[1] - C[1], nl = Math.hypot(nx, ny);
    for (let k = 1; k < 20; k++) {
      const q = P(a, b, k / 20), len = k % 5 ? 5 : 11;
      el('line', { x1: q[0], y1: q[1], x2: q[0] + (nx / nl) * len, y2: q[1] + (ny / nl) * len, class: 'map-tick' }, plan);
    }
  });
  el('polygon', { points: corners, class: 'terr-red' }, plan);
  const terr = el('rect', { x: DL[0], y: DT[1], width: 0, height: DB[1] - DT[1], class: 'terr-blue', 'clip-path': 'url(#map-clip)' }, plan);
  el('polygon', { points: corners, class: 'map-edge' }, plan);
  const line = el('line', { y1: DT[1], y2: DB[1], class: 'front', 'clip-path': 'url(#map-clip)' }, plan);

  const toks = [];
  ['blue', 'red'].forEach((side) => Object.keys(LANE_OF).forEach((role, i) => {
    const g = el('g', { class: 'tok ' + side }, svg);
    el('circle', { r: 24, class: 'tok-bg' }, g);
    const img = el('image', { x: -21, y: -21, width: 42, height: 42, 'clip-path': 'url(#tok-clip)' }, g);
    el('circle', { r: 22, class: 'tok-ring' }, g);
    toks.push({ g, img, title: el('title', {}, g), side, i, lane: LANES[LANE_OF[role]], gap: role === 'support' ? 78 : 32, f: .5, order: i * 2 + (side === 'red' ? 1 : 0) });
  }));

  let front = .5, raf = 0;
  function draw() {
    const x = frontX(front).toFixed(1);
    terr.setAttribute('width', Math.max(0, x - DL[0])); line.setAttribute('x1', x); line.setAttribute('x2', x);
    toks.forEach((k) => {
      const t0 = tAtX(k.lane, frontX(k.f)), back = k.gap / k.lane.len;
      const [tx, ty] = rot(along(k.lane, k.side === 'blue' ? t0 - back : t0 + back));
      k.g.setAttribute('transform', `translate(${tx.toFixed(1)} ${ty.toFixed(1)})`);
    });
  }

  /** picks: { blue: [champion × 5], red: […] }, worth: the same shape in points, p: blue's chance, fresh: the map has just been laid down. */
  return function show({ picks, worth, p, label, fresh }) {
    toks.forEach((k) => {
      const c = picks[k.side][k.i];
      k.img.setAttribute('href', `${base}champion/${c.id}.png`);
      k.title.textContent = c.name;
      k.g.classList.toggle('weak', worth[k.side][k.i] < -0.3);
    });
    svg.setAttribute('aria-label', label);
    cancelAnimationFrame(raf);
    const to = fOf(p);
    if (reduceMotion()) { front = to; toks.forEach((k) => { k.f = to; }); draw(); return; }
    if (fresh) { front = .5; toks.forEach((k) => { k.f = .5; }); }
    const f0 = front, k0 = toks.map((k) => k.f), t0 = performance.now() + (fresh ? 260 : 0), T = 900;
    draw();
    const step = (now) => {
      const at = (d) => easeInOut(Math.min(1, Math.max(0, (now - t0 - d) / T)));
      front = lerp(f0, to, at(0));
      toks.forEach((k, i) => { k.f = lerp(k0[i], to, at(k.order * 35)); });
      draw();
      if (now - t0 < T + 400) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
}
