/*
 * The business card: the last thing on the page, held up by the robot.
 *
 *  - A real card: rounded corners, a body with an orange painted edge, a stand with a groove.
 *  - The portrait is the head from the first screen, printed as a halftone. It lies a little
 *    deeper than the text, so it shifts when the card turns.
 *  - Everything orange is foil: a streak of light runs over it when the card moves.
 *  - The route at the bottom of the text is the robot's line: robotics, data, machine learning.
 *
 * The card's origin is the middle of its top edge, where the gripper holds it.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The links on the card (the same as the buttons in Contact).
const LINKS = [
  { label: 'LinkedIn', url: 'https://www.linkedin.com/in/witold-korzeniewski-64a56b27b/', primary: true },
  { label: 'GitHub', url: 'https://github.com/Witekko/' },
];
const ROUTE = [[76, 'Robotics'], [258, 'Data'], [396, 'Machine learning']];   // x on the print, label

const HOT = '#ff8a3d', PAPER = '#0c1636', INK = '#eef3ff', SOFT = '#c3d0e8';
const CORNER = 0.05, THICK = 0.022, PAD = 0.012;   // PAD: room around the print for a smooth edge
const PW = 1024;   // the print is laid out on a 1024-wide sheet, whatever the texture size

const VERT = /* glsl */`
  varying vec2 vUv;
  varying vec2 vLean;   // how far the card is turned away from the viewer
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec3 v = normalize(cameraPosition - wp.xyz);
    vLean = vec2(dot(v, normalize(modelMatrix[0].xyz)), dot(v, normalize(modelMatrix[1].xyz)));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const FRAG = /* glsl */`
  uniform sampler2D uPrint, uDots;
  uniform vec2 uSize;
  uniform float uCorner, uHasDots;
  varying vec2 vUv;
  varying vec2 vLean;
  float streak(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }
  void main() {
    // The outline is computed, not drawn, so it is smooth at every size.
    vec2 q = abs((vUv - 0.5) * uSize) - uSize * 0.5 + uCorner;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCorner;
    float aa = max(fwidth(d), 1e-5);
    float alpha = 1.0 - smoothstep(-aa, 0.0, d);
    if (alpha < 0.004) discard;

    vec3 col = texture2D(uPrint, vUv).rgb;
    float foil = clamp((col.r - col.b) * 2.2, 0.0, 1.0);
    col += texture2D(uDots, vUv + vLean * vec2(-0.05, 0.05)).rgb * uHasDots * (1.0 - foil);

    // Light: two streaks whose place depends on how the card is turned.
    float x = vUv.x * 0.8 - vUv.y * 0.35 + (vLean.x + vLean.y * 0.6) * 4.5;
    float light = streak(fract(x * 0.5 + 0.1), 0.5, 0.07) + 0.45 * streak(fract(x * 0.5 + 0.1), 0.68, 0.025);
    col = mix(col, col * 0.86 + vec3(1.0, 0.72, 0.42) * light * 0.75, foil);
    col += vec3(0.35, 0.5, 1.0) * light * 0.035 * (1.0 - foil);

    // A hairline along the edge catches the light.
    float rim = smoothstep(-0.011 - aa, -0.011, d);
    col = mix(col, vec3(0.16, 0.27, 0.62) + light * vec3(0.3, 0.4, 0.6), rim * 0.85);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

/** A sheet to print on: PW wide in layout units, drawn at `px` pixels. */
function sheet(px, W, H) {
  const cv = document.createElement('canvas');
  const k = px / PW;
  cv.width = px; cv.height = Math.round(px * H / W);
  const c = cv.getContext('2d');
  c.setTransform(k, 0, 0, k, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { c, tex };
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
    .lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
    .lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
    .lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/**
 * stage: the robot cell; mat: its materials; size: { w, h } of the card;
 * at: where its top edge waits; lean, yaw: how it stands there; floor: the floor's height;
 * restScale: its scale while it waits.
 */
export function createBusinessCard(stage, mat, { w: W, h: H, at, lean, yaw, floor, restScale }) {
  const PH = PW * H / W;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const fonts = () => {
    const css = getComputedStyle(document.documentElement);
    return {
      sans: css.getPropertyValue('--sans').trim() || 'system-ui, sans-serif',
      mono: css.getPropertyValue('--mono').trim() || 'monospace',
    };
  };

  /* ---- the front: text, route, links ---- */
  const front = sheet(small ? 1024 : 1536, W, H);
  let hover = -1;
  const rects = [];   // where each link is drawn, in layout units
  const paper = (c) => {
    const g = c.createLinearGradient(0, 0, PW, PH);
    g.addColorStop(0, '#101c44'); g.addColorStop(0.55, PAPER); g.addColorStop(1, '#091028');
    c.fillStyle = g; c.fillRect(0, 0, PW, PH);
  };
  function draw() {
    const { c, tex } = front, { sans, mono } = fonts();
    paper(c);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = HOT; c.font = `600 36px ${mono}`; c.fillText('wk_', 62, 88);
    c.fillStyle = INK; c.font = `600 82px ${sans}`;
    c.letterSpacing = '-2px';
    c.fillText('Witold', 58, 190); c.fillText('Korzeniewski', 58, 270);
    c.letterSpacing = '0px';
    c.fillStyle = SOFT; c.font = `400 36px ${sans}`; c.fillText('Industrial data engineer, Wrocław', 62, 330);

    // The route: the line comes in from the edge of the card; the last stop is still open.
    const y = 386, last = ROUTE[ROUTE.length - 1][0];
    c.strokeStyle = c.fillStyle = HOT; c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, y); c.lineTo(last - 12, y); c.stroke();
    ROUTE.forEach(([x], i) => {
      c.beginPath();
      if (i < ROUTE.length - 1) { c.arc(x, y, 11, 0, 7); c.fill(); } else { c.arc(x, y, 12, 0, 7); c.stroke(); }
    });
    c.fillStyle = SOFT; c.font = `500 28px ${mono}`;
    ROUTE.forEach(([x, label]) => c.fillText(label, x - 14, y + 46));

    // The links: pill buttons, so they read as something to click.
    c.font = `600 34px ${sans}`;
    let x = 62;
    LINKS.forEach((l, i) => {
      const label = `${l.label} ↗`, bw = c.measureText(label).width + 56, bh = 68, by = PH - 58 - bh, on = hover === i;
      c.beginPath(); c.roundRect(x, by, bw, bh, bh / 2);
      c.fillStyle = l.primary ? (on ? '#ffa264' : HOT) : on ? '#22315f' : '#101b40'; c.fill();
      if (!l.primary) { c.lineWidth = 3; c.strokeStyle = on ? 'rgba(200,220,255,0.8)' : 'rgba(140,175,235,0.5)'; c.stroke(); }
      c.fillStyle = l.primary ? '#1a0a00' : INK;
      c.fillText(label, x + 28, by + 46);
      rects[i] = { x, y: by, w: bw, h: bh, url: l.url };
      x += bw + 18;
    });
    tex.needsUpdate = true;
  }

  /* ---- the portrait: one dot per sample, bigger where the photo is brighter ---- */
  const dots = sheet(small ? 1024 : 1536, W, H);
  dots.c.fillStyle = '#000'; dots.c.fillRect(0, 0, PW, PH);
  const photo = new Image();
  photo.onload = () => {
    const cols = 88, rows = Math.round(cols * photo.naturalHeight / photo.naturalWidth), cell = 7;
    const s = document.createElement('canvas');
    s.width = cols; s.height = rows;
    const sc = s.getContext('2d', { willReadFrequently: true });
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(photo, 0, 0, cols, rows);
    const px = sc.getImageData(0, 0, cols, rows).data, { c, tex } = dots;
    const x0 = PW - cols * cell + 92, y0 = -6;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
        // Fades out toward the text, so nothing sits behind the words.
        const t = (px[(j * cols + i) * 4] / 255) ** 1.35 * THREE.MathUtils.smoothstep(x, 600, 730);
        const r = Math.sqrt(t) * cell * 0.56;
        if (r < 0.8) continue;
        c.fillStyle = `rgb(${Math.round(50 + 195 * t)}, ${Math.round(105 + 142 * t)}, ${Math.round(215 + 40 * t)})`;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
    }
    tex.needsUpdate = true;
  };
  photo.src = './assets/card-portrait.webp';

  /* ---- the back: just the mark on a fading dot grid. The name is for the end. ---- */
  const rear = sheet(1024, W, H);
  function drawBack() {
    const { c, tex } = rear;
    paper(c);
    for (let y = 16; y < PH; y += 22) {
      for (let x = 16; x < PW; x += 22) {
        const a = 0.34 * Math.min(1, Math.hypot((x - PW / 2) / (PW / 2), (y - PH / 2) / (PH / 2)) ** 1.6);
        c.fillStyle = `rgba(120, 165, 255, ${a.toFixed(3)})`;
        c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
      }
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = HOT; c.font = `600 170px ${fonts().mono}`; c.fillText('wk_', PW / 2, PH / 2);
    tex.needsUpdate = true;
  }

  /* ---- the card itself ---- */
  const side = (print, portrait) => {
    const geo = new THREE.PlaneGeometry(W + 2 * PAD, H + 2 * PAD);
    const uv = geo.attributes.uv;   // 0..1 is the card; the padding lies outside
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) * (W + 2 * PAD) - PAD) / W, (uv.getY(i) * (H + 2 * PAD) - PAD) / H);
    }
    return new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, toneMapped: false,
      uniforms: {
        uPrint: { value: print }, uDots: { value: portrait ?? print }, uHasDots: { value: portrait ? 1 : 0 },
        uSize: { value: new THREE.Vector2(W, H) }, uCorner: { value: CORNER },
      },
    }));
  };
  const card = new THREE.Group();
  const edge = new THREE.MeshStandardMaterial({ color: 0xff8a3d, emissive: 0xff5a10, emissiveIntensity: 0.3, roughness: 0.55 });
  // A touch smaller than the print: the painted edge shows only once the card is turned, never as a broken line.
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRect(W - 0.014, H - 0.014, CORNER - 0.007), { depth: THICK, bevelEnabled: false, curveSegments: 6 }),
    [mat.cardBack, edge]);
  body.position.set(0, -H / 2, -THICK / 2);
  const face = side(front.tex, dots.tex);
  face.position.set(0, -H / 2, THICK / 2 + 0.002);
  const back = side(rear.tex, null);
  back.position.set(0, -H / 2, -THICK / 2 - 0.002);
  back.rotation.y = Math.PI;
  card.add(body, face, back);
  stage.add(card);

  /* ---- the stand: a heavy foot with a groove the card leans in ---- */
  const stand = new THREE.Group();
  const foot = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.05, 0.26, 3, 0.018), mat.dark);
  foot.position.y = 0.025;
  stand.add(foot);
  const drop = H * restScale;   // from the top edge down to the groove
  const zc = Math.sin(lean) * drop;
  [-1, 1].forEach((s) => {
    const jaw = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.075, 0.03, 2, 0.01), mat.arm);
    jaw.position.set(0, 0.08, s * 0.03);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.008, 0.004), mat.hot);
    inlay.position.set(0, 0.085, s * 0.046);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 6), mat.steel);
    bolt.position.set(s * 0.275, 0.056, 0);
    stand.add(jaw, inlay, bolt);
  });
  stand.position.set(at.x + Math.sin(yaw) * zc, floor, at.z + Math.cos(yaw) * zc);
  stand.rotation.y = yaw;
  stage.add(stand);

  const redraw = () => { draw(); drawBack(); };
  redraw();
  document.fonts?.ready.then(redraw);   // the web fonts may arrive after the first draw

  return {
    card, face,
    /** The link at a point of the face (uv, 0..1 from the bottom left), or null. */
    linkAt(uv) {
      const x = uv.x * PW, y = (1 - uv.y) * PH;
      return rects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) ?? null;
    },
    setHover(i) { if (i !== hover) { hover = i; draw(); } },
    index: (r) => rects.indexOf(r),
  };
}
