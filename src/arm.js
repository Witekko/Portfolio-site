/*
 * The robot arm: a 6-axis industrial arm with a two-claw gripper.
 *
 * The body is "Mechanical Robotic Arm" by zaina (sketchfab.com/zainaumer.ar), CC BY 4.0. The original is
 * one solid mesh; assets/models/robot-arm.glb is that mesh cut along its joints into rigid links, with the
 * beams lengthened to this stage's reach and the textures recoloured to the site's palette. Link lengths,
 * joint offsets and cable ends come from the file itself (scene extras), so the cut and the maths agree.
 *
 * The wrist is a spherical one, like on the real thing: axes 4 (forearm roll), 5 (wrist bend) and 6 (tool
 * roll) meet in one point, so the first three axes only have to bring that point into place.
 *
 * If the file cannot be loaded, the same joints carry a few plain shapes instead.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// The geometry of the cut model, in stage units (kept in sync by the GLB's extras when it loads).
const GEO = {
  L1: 1.75, L2: 1.65,                 // shoulder → elbow, elbow → wrist
  ROD: 0.6041,                        // grip point → wrist
  shoulder: [0, 0.9, 0.355],          // from the turret's axis, at floor level
  roll: [0, 0.3375, -0.0963],         // where the forearm's rolling tube starts, from the elbow
  claws: { clawF: { y: 0.1148, z: 0.0448, len: 0.1943 }, clawR: { y: 0.1288, z: -0.0658, len: 0.1901 } },
  cables: [],
};

const UP = new THREE.Vector3(0, 1, 0);
const LINKS = ['base', 'turret', 'upper', 'fore1', 'fore2', 'knuckle', 'head', 'clawF', 'clawR'];
// How bright each link is against the texture: the long beams carry the colour, the joints sit back.
const TINT = { base: 0.8, turret: 0.95, upper: 1.35, fore1: 0.95, fore2: 1.3, knuckle: 1.05, head: 1.25, clawF: 1.7, clawR: 1.7 };

// Fetched as soon as this module loads, next to the portrait, so the arm is ready when the stage is.
const model = new GLTFLoader().loadAsync('assets/models/robot-arm.glb');
model.catch(() => {});   // handled in createArm

const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), bm = new THREE.Matrix4();
/** Turns a link so its local Y runs along y and its local X as close to x as that allows. */
function orient(obj, x, y) {
  by.copy(y).normalize();
  bx.copy(x).addScaledVector(by, -x.dot(by)).normalize();
  bz.crossVectors(bx, by);
  obj.quaternion.setFromRotationMatrix(bm.makeBasis(bx, by, bz));
}

/** A cable that hangs between two links and bends as they move. Ends: { link, p, d } in the links' own space. */
function createCable(a, b, radius, ribs, material) {
  const N = ribs ? 56 : 22, M = 8;
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array((N + 1) * (M + 1) * 3), 3), nor = pos.clone(), idx = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const k = i * (M + 1) + j;
    idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
  }
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', nor);
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
  const c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3(), o = new THREE.Vector3();
  const end = (e, p, h, reach) => {
    p.copy(e.p).applyQuaternion(e.link.quaternion).add(e.link.position);
    return () => h.copy(e.d).applyQuaternion(e.link.quaternion).multiplyScalar(reach()).add(p);
  };
  return {
    mesh,
    update() {
      const reach = () => curve.v0.distanceTo(curve.v3) * 0.55 + 0.04;
      const ha = end(a, curve.v0, curve.v1, reach), hb = end(b, curve.v3, curve.v2, reach);
      ha(); hb();
      n.set(1, 0, 0).applyQuaternion(a.link.quaternion);
      for (let i = 0; i <= N; i++) {
        curve.getPoint(i / N, c);
        curve.getTangent(i / N, t);
        n.addScaledVector(t, -n.dot(t)).normalize();   // carried along the curve, so the tube does not twist
        s.crossVectors(t, n);
        const r = radius * (ribs ? 1 + 0.14 * Math.cos(i * Math.PI) : 1);
        for (let j = 0; j <= M; j++) {
          const f = (j / M) * Math.PI * 2, k = i * (M + 1) + j;
          o.copy(n).multiplyScalar(Math.cos(f)).addScaledVector(s, Math.sin(f));
          nor.setXYZ(k, o.x, o.y, o.z);
          pos.setXYZ(k, c.x + o.x * r, c.y + o.y * r, c.z + o.z * r);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
  };
}

/** Plain shapes on the same joints: only seen when the model cannot be loaded. */
function plainLinks(links, mat) {
  const add = (k, geo, material, x = 0, y = 0, z = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, material);
    o.position.set(x, y, z);
    o.rotation.z = rz;
    links[k].add(o);
  };
  const { L1, L2, shoulder: [, sy, sz], roll: [, ry, rz], claws } = GEO;
  const pin = (k, r, len, y = 0, z = 0) => {
    add(k, new THREE.CylinderGeometry(r, r, len, 32), mat.dark, 0, y, z, Math.PI / 2);
    add(k, new THREE.CylinderGeometry(r * 0.5, r * 0.5, len + 0.03, 24), mat.hot, 0, y, z, Math.PI / 2);
  };
  add('base', new THREE.CylinderGeometry(0.42, 0.48, 0.36, 48), mat.dark, 0, 0.18);
  add('turret', new THREE.CylinderGeometry(0.4, 0.4, 0.1, 48), mat.arm, 0, 0.42);
  add('turret', new THREE.BoxGeometry(0.4, sy - 0.4, 0.4), mat.arm, 0, (sy + 0.4) / 2, sz / 2);
  pin('turret', 0.22, 0.54, sy, sz);
  add('upper', new THREE.BoxGeometry(0.24, L1, 0.28), mat.arm, 0, L1 / 2);
  pin('fore1', 0.19, 0.5);
  const tube = Math.hypot(L2 - ry, rz);
  add('fore2', new THREE.CylinderGeometry(0.09, 0.11, tube, 32), mat.arm, 0, tube / 2);
  pin('fore2', 0.1, 0.3, tube);
  add('knuckle', new THREE.CylinderGeometry(0.09, 0.07, 0.34, 32), mat.dark, 0, -0.17);
  add('head', new THREE.BoxGeometry(0.16, 0.14, 0.13), mat.dark, 0, 0.19);
  for (const k of ['clawF', 'clawR']) add(k, new THREE.BoxGeometry(0.07, claws[k].len, 0.03), mat.steel, 0, -claws[k].len / 2);
}

/**
 * base: the turret's axis at floor level (stage space). mat: the stage's materials.
 * → { pose(attach, q, open, half), wrist, turret, ready }
 */
export function createArm(stage, base, mat) {
  const L = Object.fromEntries(LINKS.map((k) => { const g = new THREE.Group(); g.name = k; return [k, g]; }));
  for (const k of LINKS) (k.startsWith('claw') ? L.head : stage).add(L[k]);
  L.base.position.copy(base);
  L.turret.position.copy(base);
  const placeClaws = () => { for (const k of ['clawF', 'clawR']) L[k].position.set(0, GEO.claws[k].y, GEO.claws[k].z); };
  placeClaws();
  let cables = [];

  const ready = model.then((gltf) => {
    Object.assign(GEO, gltf.scene.userData);
    placeClaws();
    const found = LINKS.map((k) => gltf.scene.getObjectByName(k));
    if (found.some((o) => !o)) throw new Error('robot-arm.glb: a link is missing');
    found.forEach((o) => {
      const k = o.name;
      o.material = o.material.clone();   // shares the textures, has its own tint
      o.material.color.setScalar(TINT[k]);
      o.material.emissiveIntensity = 1.6;
      if (o.material.map) o.material.map.anisotropy = 8;
      o.position.set(0, 0, 0);
      L[k].add(o);
    });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0c152e, metalness: 0.1, roughness: 0.6 });
    const end = ([link, p, d]) => ({ link: L[link], p: new THREE.Vector3(...p), d: new THREE.Vector3(...d).normalize() });
    cables = GEO.cables.map((c, i) => createCable(end(c.a), end(c.b), i ? 0.034 : 0.02, i > 0, rubber));
    cables.forEach((c) => stage.add(c.mesh));
  }).catch((err) => {
    console.error('robot arm model unavailable, plain shapes instead', err);
    plainLinks(L, mat);
  });

  const wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), shoulder = new THREE.Vector3(), start = new THREE.Vector3();
  const dir = new THREE.Vector3(), axis = new THREE.Vector3(), up = new THREE.Vector3(), down = new THREE.Vector3();
  const along = new THREE.Vector3(), tube = new THREE.Vector3(), hinge = new THREE.Vector3(), v = new THREE.Vector3();

  /** attach, q: the grip point and the tool's turn. half: how far each claw stays from the middle. */
  function pose(attach, q, half) {
    const { L1, L2, shoulder: [, sy, sz], roll: [, ry, rz] } = GEO;
    up.copy(UP).applyQuaternion(q);
    down.copy(up).negate();
    wrist.copy(attach).addScaledVector(up, GEO.ROD);

    // Axis 1: the turret faces the wrist; the shoulder sits a little ahead of its axis.
    const dx = wrist.x - base.x, dz = wrist.z - base.z, yaw = Math.atan2(dx, dz);
    dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    axis.set(Math.cos(yaw), 0, -Math.sin(yaw));
    shoulder.copy(base).addScaledVector(dir, sz).addScaledVector(UP, sy);

    // Axes 2 and 3: two links in the arm's vertical plane, elbow up.
    const r = Math.hypot(dx, dz) - sz, h = wrist.y - shoulder.y;
    const D = THREE.MathUtils.clamp(Math.hypot(r, h), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
    const th = Math.atan2(h, r) + Math.acos(THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    v.copy(dir).multiplyScalar(Math.cos(th)).addScaledVector(UP, Math.sin(th));
    elbow.copy(shoulder).addScaledVector(v, L1);
    L.turret.rotation.y = yaw;
    L.upper.position.copy(shoulder);
    orient(L.upper, axis, v);
    along.subVectors(wrist, elbow).normalize();
    L.fore1.position.copy(elbow);
    orient(L.fore1, axis, along);

    // Axis 4: the tube rolls until the wrist's hinge is square to both the forearm and the tool.
    start.set(0, ry, rz).applyQuaternion(L.fore1.quaternion).add(elbow);
    tube.subVectors(wrist, start).normalize();
    hinge.crossVectors(tube, down).addScaledVector(axis, 0.06).normalize();   // the nudge settles it when the two line up
    L.fore2.position.copy(start);
    orient(L.fore2, hinge, tube);
    // Axis 5: the knuckle. Axis 6: the gripper.
    L.knuckle.position.copy(wrist);
    orient(L.knuckle, hinge, up);
    L.head.position.copy(attach);
    L.head.quaternion.copy(q);
    for (const [k, side] of [['clawF', 1], ['clawR', -1]]) {
      const c = GEO.claws[k];
      L[k].rotation.x = Math.asin(THREE.MathUtils.clamp((c.z - side * half) / c.len, -1, 1));
    }
    cables.forEach((c) => c.update());
  }

  return { pose, wrist, turret: L.turret, tool: L.head, ready };
}
