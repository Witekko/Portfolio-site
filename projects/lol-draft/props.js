// Blueprint props that make each stick figure read as its champion.
// Each function gets the posed skeleton (local units, negative y is up) and the facing
// direction d (+1 faces right, −1 faces left), and returns one SVG path.
// Simple line drawings of a recognisable item or silhouette, not copies of official art.

const P = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const circle = (x, y, r) => `M${P(x - r, y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const diamond = (x, y, r) => `M${P(x, y - r)}L${P(x + r, y)}L${P(x, y + r)}L${P(x - r, y)}Z`;
const card = (cx, cy, w, h, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [-w / 2, -h]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  return 'M' + pts.map((p) => P(p[0], p[1])).join('L') + 'Z';
};
// bow held at the grip: the arc's middle sits on the hand, the string runs behind it
const bow = ([x, y], d, h) => `M${P(x - 5 * d, y - h)}q${10 * d} ${h} 0 ${2 * h}l0 ${-2 * h}`;

export const PROPS = {
  // two tall shields
  "K'Sante": ({ fH: [x, y], bH: [bx, by] }, d) =>
    `M${P(x + 1 * d, y - 17)}l${6 * d} -2l0 34l${-6 * d} -2z` +
    `M${P(bx - 1 * d, by - 17)}l${-6 * d} -2l0 34l${6 * d} -2z`,

  // lamb mask with long ears, and a bow
  Kindred: ({ head: [hx, hy], fH }, d) =>
    `M${P(hx - 4 * d, hy - 8)}q${-8 * d} -6 ${-17 * d} 5` +
    `M${P(hx + 1 * d, hy - 10)}q${-7 * d} -10 ${-16 * d} -3` +
    bow(fH, d, 19),

  // trailing scarf and floating stones
  Taliyah: ({ sh: [sx, sy], fH: [x, y] }, d) =>
    `M${P(sx, sy - 7)}q${-12 * d} 0 ${-25 * d} -9` +
    `M${P(sx, sy - 5)}q${-10 * d} 5 ${-21 * d} 3` +
    [0, 1, 2].map((i) => diamond(x + (9 + i * 9) * d, y - 5 - i * 6, 3.6)).join(''),

  // long gown, hair bun, a glowing orb
  Mel: ({ head: [hx, hy], hip: [px, py], fH: [x, y] }, d) =>
    `M${P(px - 4 * d, py - 8)}L${P(px - 17 * d, -5)}L${P(px + 13 * d, -5)}L${P(px + 4 * d, py - 8)}` +
    circle(hx - 4 * d, hy - 12, 4) +
    circle(x + 8 * d, y - 6, 4.5) + `M${P(x + 8 * d, y - 15)}l0 -4M${P(x + 15 * d, y - 12)}l${3 * d} -3`,

  // scorpion tail arching over the head, crystals along the back
  Skarner: ({ head: [hx, hy], hip: [px, py], sh: [sx, sy] }, d) =>
    `M${P(px - 2 * d, py)}C${P(px - 36 * d, py - 8)} ${P(px - 30 * d, hy - 36)} ${P(hx - 1 * d, hy - 27)}` +
    `l${8 * d} 3l${-7 * d} 5` +
    [0.3, 0.55, 0.8].map((t) => {
      const x = px + (sx - px) * t - 5 * d, y = py + (sy - py) * t;
      return `M${P(x, y)}l${-7 * d} -4l${3 * d} 8z`;
    }).join(''),

  // long coat, a raven on the shoulder, a cane
  Swain: ({ sh: [sx, sy], hip: [px, py], bH: [bx, by] }, d) =>
    `M${P(sx, sy + 2)}L${P(px - 13 * d, py + 16)}M${P(sx + 1 * d, sy + 2)}L${P(px + 10 * d, py + 16)}` +
    circle(sx - 4 * d, sy - 13, 3) + `M${P(sx - 1 * d, sy - 13)}l${4 * d} 1.5` +
    `M${P(sx - 5 * d, sy - 10)}q${-4 * d} 6 ${-13 * d} 7M${P(sx - 6 * d, sy - 9)}l${-7 * d} -6l${-2 * d} 7` +
    `M${P(bx, by)}L${P(bx - 3 * d, 0)}`,

  // big club and tusks
  Trundle: ({ head: [hx, hy], fH: [x, y] }, d) =>
    `M${P(x - 1 * d, y + 5)}L${P(x + 8 * d, y - 26)}` +
    `M${P(x + 6 * d, y - 22)}l${9 * d} -5l${-1 * d} -13l${-10 * d} -3l${-6 * d} 9z` +
    `M${P(hx + 5 * d, hy + 5)}l${4 * d} -6M${P(hx + 1 * d, hy + 7)}l${3 * d} -6`,

  // wide-brim hat and a fan of cards
  'Twisted Fate': ({ head: [hx, hy], fH: [x, y] }, d) =>
    `M${P(hx - 18, hy - 7)}l36 0M${P(hx - 8, hy - 7)}l1 -12l14 0l1 12` +
    [-0.5, 0, 0.5].map((a) => card(x + 4 * d, y - 1, 7, 11, a * d)).join(''),

  // hood, short cape, a big bow with an arrow
  Ashe: ({ head: [hx, hy], sh: [sx, sy], fH }, d) =>
    `M${P(hx - 11 * d, hy + 5)}Q${P(hx - 15 * d, hy - 17)} ${P(hx + 4 * d, hy - 13)}` +
    `M${P(sx - 2 * d, sy - 3)}L${P(sx - 19 * d, sy + 38)}` +
    bow(fH, d, 25) + `M${P(fH[0] - 5 * d, fH[1])}l${-20 * d} 0`,

  // twin tails and a music note
  Seraphine: ({ head: [hx, hy], fH: [x, y] }, d) =>
    `M${P(hx - 7 * d, hy - 6)}q${-15 * d} 2 ${-13 * d} 25` +
    `M${P(hx - 2 * d, hy - 10)}q${-21 * d} -2 ${-21 * d} 27` +
    `M${P(x + 9 * d, y - 8)}l0 -15l${7 * d} 3` + circle(x + 6.4 * d, y - 8, 2.6),
};
