// The draft room: two teams, ten picks, and the model's answer after each of them.
// The whole state lives in the address (#blue=…&red=…&picks=…), so a draft can be shared as a link.
import { createModel, ROLES } from './model.js';
import { createMap } from './map.js';
import { fmt, lerp, easeInOut } from '../stage.js';

const $ = (s) => document.querySelector(s);
const mq = matchMedia('(prefers-reduced-motion: reduce)');
const reduceMotion = () => mq.matches;
// the order of picks in pro games: blue 1, red 2, blue 2, red 1 — bans — red 1, blue 2, red 1
const ORDER = ['blue', 'red', 'red', 'blue', 'blue', 'red', 'red', 'blue', 'blue', 'red'];
const LAYERS = { side: 'blue side', teams: 'teams', champions: 'champions', counters: 'counters' };
const other = (side) => (side === 'blue' ? 'red' : 'blue');
const ink = (side) => (side === 'blue' ? 'blue' : 'orange');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let data;
try { data = await (await fetch('./model.json')).json(); } catch {
  $('#turn').textContent = 'The model could not be loaded. Reload the page to try again.';
  throw new Error('model.json did not load');
}
const M = createModel(data);
const DD = `https://ddragon.leagueoflegends.com/cdn/${M.ddragon}/img/`;
const bySlug = new Map(M.teams.map((t) => [t.slug, t])), byId = new Map(M.champions.map((c) => [c.id, c]));
const empty = () => ({ blue: [null, null, null, null, null], red: [null, null, null, null, null] });

const S = { blue: M.teams[0], red: M.teams[1], picks: empty() };
let slot = null;        // { side, role }: a slot chosen by hand; otherwise the pro order decides
let role = null;        // the role filter over the champions
let wasDone = false, example = false;

const filled = () => [...S.picks.blue, ...S.picks.red].filter((c) => c !== null);
const isDone = () => filled().length === 10;

/** Whose pick it is. Slots filled out of order are skipped over, so the order always ends with ten picks. */
function turn() {
  if (slot) return slot.side;
  const left = { blue: S.picks.blue.filter((c) => c !== null).length, red: S.picks.red.filter((c) => c !== null).length };
  for (const side of ORDER) { if (left[side] > 0) left[side]--; else return side; }
  return 'blue';
}
/** Where a champion lands: the chosen slot, the filtered role, or the free role it is played in most. */
function landing(side, c) {
  if (slot) return slot.role;
  const free = (r) => S.picks[side][r] === null;
  if (role !== null && free(role)) return role;
  return c.roles.find(free) ?? [0, 1, 2, 3, 4].find(free);
}

// ---------- the address ----------
function write() {
  const line = (side) => S.picks[side].map((c) => (c === null ? '_' : M.champions[c].id)).join('.');
  history.replaceState(null, '', `#blue=${S.blue.slug}&red=${S.red.slug}&picks=${line('blue')}-${line('red')}`);
}
function read() {
  const q = new URLSearchParams(location.hash.slice(1));
  const b = bySlug.get(q.get('blue')), r = bySlug.get(q.get('red'));
  if (!b || !r || b === r) return;
  S.blue = b; S.red = r; S.picks = empty();
  const seen = new Set();
  (q.get('picks') || '').split('-').slice(0, 2).forEach((part, s) => part.split('.').slice(0, 5).forEach((id, i) => {
    const c = byId.get(id);
    if (c && !seen.has(c.i)) { seen.add(c.i); S.picks[s ? 'red' : 'blue'][i] = c.i; }
  }));
}

// ---------- fixed parts of the page ----------
const sprite = (c) => `background-image:url(${DD}sprite/champion${c.sheet}.png);background-position:${-c.sx * 48}px ${-c.sy * 48}px`;
$('#eq').innerHTML = `<span class="eq-base"><b>50</b><i>start</i></span>${
  Object.entries(LAYERS).map(([k, name], i) => `<span class="eq-t on" data-k="${k}"><b>±0.0</b><i>${name}</i><u class="eq-n mono">${i + 1}</u></span>`).join('')
}<span class="eq-sum"><b id="eq-v"></b><i>blue</i></span>`;
const eq = Object.fromEntries(Object.keys(LAYERS).map((k) => [k, $(`#eq [data-k="${k}"] b`)]));

const slotEls = {};
['blue', 'red'].forEach((side) => {
  slotEls[side] = ROLES.map((r, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" class="slot"><span class="sl-pic"><img alt="" width="56" height="56" hidden></span><span class="sl-t"><span class="mono sl-r"></span><span class="sl-c"></span></span><span class="mono sl-v"></span></button><button type="button" class="sl-x" aria-label="" hidden>×</button>`;
    $(`#slots-${side}`).appendChild(li);
    const q = (s) => li.querySelector(s);
    const o = { li, btn: q('.slot'), img: q('img'), who: q('.sl-r'), name: q('.sl-c'), val: q('.sl-v'), x: q('.sl-x') };
    o.btn.addEventListener('click', () => {
      const same = slot && slot.side === side && slot.role === i;
      slot = same ? null : { side, role: i };
      role = same ? null : i;
      $('#find').value = '';
      render();
      if (!same) $('#tiles').scrollTop = 0;
    });
    o.x.addEventListener('click', () => { S.picks[side][i] = null; slot = null; example = false; render(); o.btn.focus(); });
    return o;
  });
});

const roleBtns = [null, 0, 1, 2, 3, 4].map((r) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = r === null ? 'all' : ROLES[r];
  b.addEventListener('click', () => { role = r; renderPool(); });
  $('#roles').appendChild(b);
  return { b, r };
});

const tiles = M.champions.map((c) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'tile';
  b.innerHTML = `<span class="spr" style="${sprite(c)}"></span><span class="tl-n">${esc(c.name)}</span>`;
  b.addEventListener('click', () => pick(c));
  const on = () => preview(c), off = () => preview(null);
  b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
  b.addEventListener('focus', on); b.addEventListener('blur', off);
  $('#tiles').appendChild(b);
  return b;
});
const none = document.createElement('p');
none.className = 'mono none'; none.hidden = true; none.textContent = 'No champion by that name.';
$('#tiles').appendChild(none);

const showMap = createMap($('#map'), { base: DD, reduceMotion });

// ---------- picking ----------
let gain = [];   // points every champion would add now, for the side on turn
function pick(c) {
  if (filled().includes(c.i)) return;
  const side = turn(), r = landing(side, c);
  S.picks[side][r] = c.i;
  slot = null; role = null; example = false;
  $('#find').value = '';
  render();
  const o = slotEls[side][r];
  o.li.classList.remove('in'); void o.li.offsetWidth; o.li.classList.add('in');
}

/** Pointing at a champion shows where it would land and what it would do. Nothing is picked yet. */
let ghostAt = null;
function clearGhost() {
  if (ghostAt) { ghostAt = null; renderSlots(); }
  $('#ch-ghost').hidden = true;
}
/** value: points for the champion's own side; p: blue's chance if it happened */
function ghostIn(side, r, c, value, p) {
  const o = slotEls[side][r], bar = $('#ch-ghost');
  ghostAt = o;
  o.li.classList.add('ghost');
  o.img.hidden = false; o.img.src = `${DD}champion/${c.id}.png`;
  o.name.textContent = c.name; o.val.textContent = fmt(value);
  bar.hidden = false;
  bar.style.left = `${Math.min(p, now.p)}%`; bar.style.width = `${Math.abs(p - now.p)}%`;
}
function preview(c) {
  if (drag) return;
  clearGhost();
  if (!c || filled().includes(c.i) || (isDone() && !slot)) return;
  const side = turn();
  ghostIn(side, landing(side, c), c, gain[c.i], now.p + (side === 'blue' ? gain[c.i] : -gain[c.i]));
}

// ---------- dragging (mouse and pen; on touch a drag scrolls, so there it stays a tap) ----------
// From the champions onto any slot, from one slot to another (two filled slots trade), or from a slot back to the champions.
let drag = null;   // { c, from: { side, role } | null, el, x, y, over, box }
/** The picks after dropping on side/role; with no target, after putting the champion back. */
function dropped({ c, from }, to) {
  const picks = { blue: [...S.picks.blue], red: [...S.picks.red] };
  if (from) picks[from.side][from.role] = to ? picks[to.side][to.role] : null;
  if (to) picks[to.side][to.role] = c.i;
  return picks;
}
function slotAt(x, y) {
  const li = document.elementFromPoint(x, y)?.closest('.slots li');
  if (!li) return null;
  for (const side of ['blue', 'red']) { const role = slotEls[side].findIndex((o) => o.li === li); if (role >= 0) return { side, role }; }
  return null;
}
function liftOff(e) {
  const b = document.createElement('div');
  b.className = 'carry'; b.innerHTML = `<img alt="" width="56" height="56" src="${DD}champion/${drag.c.id}.png">`;
  document.body.appendChild(b);
  drag.box = b;
  clearGhost();
  drag.el.setPointerCapture(e.pointerId);
  document.body.classList.add('is-dragging');
}
function endDrag(commit) {
  const d = drag;
  drag = null;
  removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel); removeEventListener('keydown', onEsc, true);
  if (!d.box) return;   // never moved: an ordinary click
  // the click that follows a drag must not pick the champion again
  const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
  addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', eat, true), 0);
  document.body.classList.remove('is-dragging');
  if (commit) {
    d.box.remove();
    S.picks = commit.picks;
    slot = null; role = null; example = false;
    $('#find').value = '';
    render();
    if (commit.to) { const li = slotEls[commit.to.side][commit.to.role].li; li.classList.remove('in'); void li.offsetWidth; li.classList.add('in'); }
    return;
  }
  clearGhost();
  if (reduceMotion()) { d.box.remove(); return; }
  d.box.classList.add('back');   // a miss: it goes back where it came from
  d.box.style.transform = `translate(${d.x - 28}px, ${d.y - 28}px) scale(.8)`;
  setTimeout(() => d.box.remove(), 220);
}
function onMove(e) {
  if (!drag.box) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; liftOff(e); }
  drag.box.style.transform = `translate(${e.clientX - 28}px, ${e.clientY - 28}px)`;
  let to = slotAt(e.clientX, e.clientY);
  if (to && drag.from && to.side === drag.from.side && to.role === drag.from.role) to = null;
  const key = to ? `${to.side}${to.role}` : '';
  if (key === drag.over) return;
  drag.over = key;
  drag.box.classList.toggle('in-slot', !!to);   // the slot shows it now, with its points
  clearGhost();
  if (!to) return;
  const next = { ...S, picks: dropped(drag, to) };
  ghostIn(to.side, to.role, drag.c, M.worth(next, to.side, to.role), M.evaluate(next).p);
}
function onUp(e) {
  if (!drag.box) { endDrag(); return; }
  const to = slotAt(e.clientX, e.clientY), same = to && drag.from && to.side === drag.from.side && to.role === drag.from.role;
  const back = !to && drag.from && document.elementFromPoint(e.clientX, e.clientY)?.closest('#pool');
  endDrag((to && !same) || back ? { picks: dropped(drag, to), to } : null);
}
const onCancel = () => endDrag();
function onEsc(e) { if (e.key === 'Escape') { e.stopPropagation(); endDrag(); } }
addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.pointerType === 'touch' || drag) return;
  const el = e.target.closest?.('.tile, #best button, .slot');
  if (!el) return;
  let c, from = null;
  if (el.classList.contains('slot')) {
    for (const side of ['blue', 'red']) { const r = slotEls[side].findIndex((o) => o.btn === el); if (r >= 0) from = { side, role: r }; }
    const i = S.picks[from.side][from.role];
    if (i === null) return;
    c = M.champions[i];
  } else {
    c = M.champions[el.dataset.c ?? tiles.indexOf(el)];
    if (filled().includes(c.i)) return;
  }
  drag = { c, from, el, x: e.clientX, y: e.clientY, over: '', box: null };
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onCancel); addEventListener('keydown', onEsc, true);
});
document.addEventListener('dragstart', (e) => { if (e.target.closest?.('.board')) e.preventDefault(); });   // not the browser's own image drag

// ---------- drawing ----------
let now = M.evaluate(S), shown = now.p, raf = 0;
function showP(p) {
  shown = p;
  $('#p-blue').textContent = `${p.toFixed(1)}%`; $('#p-red').textContent = `${(100 - p).toFixed(1)}%`;
  $('#ch-fill').style.width = `${p}%`;
  $('#eq-v').textContent = `${p.toFixed(1)}%`;
}
function moveTo(p) {
  cancelAnimationFrame(raf);
  if (reduceMotion()) { showP(p); return; }
  const from = shown, t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 450);
    showP(lerp(from, p, 1 - (1 - k) ** 3));
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

function renderTeams() {
  ['blue', 'red'].forEach((side) => {
    const b = $(`[data-team="${side}"]`), t = S[side];
    b.innerHTML = `<span class="tm-n">${esc(t.name)}</span><span class="mono">${esc(t.league)} · ${side} side<i> · </i><u>change</u></span>`;
    b.setAttribute('aria-label', `${side} side: ${t.name}, ${t.league}. Change the team`);
  });
}

function renderSlots() {
  const onTurn = turn(), done = isDone();
  ['blue', 'red'].forEach((side) => ROLES.forEach((r, i) => {
    const o = slotEls[side][i], c = S.picks[side][i], player = S[side].players[i];
    const active = slot ? slot.side === side && slot.role === i : false;
    const v = c === null ? 0 : M.worth(S, side, i);
    o.li.className = [c === null ? 'empty' : 'full', active && 'active', !slot && !done && onTurn === side && c === null && 'next', c !== null && v < -0.3 && 'weak'].filter(Boolean).join(' ');
    o.img.hidden = c === null;
    if (c !== null) o.img.src = `${DD}champion/${M.champions[c].id}.png`;
    o.who.textContent = `${r} · ${player}`;
    o.name.textContent = c === null ? (active ? 'pick a champion' : '') : M.champions[c].name;
    o.val.textContent = c === null ? '' : fmt(v);
    o.btn.setAttribute('aria-label', `${side} ${r}, ${player}: ${c === null ? 'empty' : `${M.champions[c].name}, ${fmt(v)} points`}. ${c === null ? 'Pick for this slot' : 'Change'}`);
    o.x.hidden = c === null; o.x.setAttribute('aria-label', c === null ? '' : `Remove ${M.champions[c].name}`);
  }));
}

function renderPool() {
  const side = turn(), used = new Set(filled()), q = $('#find').value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const n = used.size, t = S[side];
  const freeRole = (c) => (slot ? c.roles.includes(slot.role) : role !== null ? c.roles.includes(role) : c.roles.some((r) => S.picks[side][r] === null));
  const c0 = slot && S.picks[side][slot.role];
  // when a pick is being replaced, every champion is compared with the slot left empty
  const base = slot && c0 !== null ? { ...S, picks: { ...S.picks, [side]: S.picks[side].map((c, i) => (i === slot.role ? null : c)) } } : S;
  gain = M.gains(base, side);
  if (base !== S) { const back = gain[c0]; gain = gain.map((g) => g - back); }

  $('#turn').innerHTML = slot
    ? `<b class="${ink(side)}">${esc(t.name)}</b>: ${c0 === null ? 'pick' : 'change'} ${ROLES[slot.role]}${c0 === null ? '' : `, now ${esc(M.champions[c0].name)}`}${isDone() ? ' <button type="button" class="lnk" id="keep">keep it</button>' : ''}`
    : `Pick ${n + 1} of 10: <b class="${ink(side)}">${esc(t.name)}</b>`;
  $('#keep')?.addEventListener('click', () => { slot = null; role = null; render(); });

  const top = M.champions.filter((c) => !used.has(c.i) && freeRole(c)).sort((a, b) => gain[b.i] - gain[a.i]).slice(0, 4);
  $('#best').innerHTML = `<span class="mono">the model would take</span>${top.map((c) => `<button type="button" data-c="${c.i}"><span class="spr s" style="${sprite(c)}"></span>${esc(c.name)} <b class="mono">${fmt(gain[c.i])}</b></button>`).join('')}`;
  $('#best').querySelectorAll('button').forEach((b) => {
    const c = M.champions[+b.dataset.c];
    b.addEventListener('click', () => pick(c));
    b.addEventListener('pointerenter', () => preview(c)); b.addEventListener('pointerleave', () => preview(null));
  });

  roleBtns.forEach(({ b, r }) => b.setAttribute('aria-pressed', String(r === role)));
  let seen = 0;
  M.champions.forEach((c) => {
    const ok = q ? c.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(q) : role === null || c.roles.includes(role);
    tiles[c.i].hidden = !ok; seen += ok;
    const off = used.has(c.i);
    tiles[c.i].setAttribute('aria-disabled', String(off));
    tiles[c.i].setAttribute('aria-label', off ? `${c.name}, already picked` : `${c.name}, ${fmt(gain[c.i])} points for ${t.name}`);
  });
  none.hidden = seen > 0;
}

function verdict() {
  const fav = now.p >= 50 ? 'blue' : 'red', was = now.base >= 50 ? 'blue' : 'red';
  const pFav = Math.max(now.p, 100 - now.p), T = (s) => `<b class="${ink(s)}">${esc(S[s].name)}</b>`;
  const toward = now.shift >= 0 ? 'blue' : 'red', size = Math.abs(now.shift);
  const out = [`<p class="vd-h">${pFav < 52 ? `A coin flip, a hair toward ${T(fav)}` : `${T(fav)} are favourites`}: ${pFav.toFixed(1)}%</p>`];
  out.push(`<p>Of 100 games like this one, ${esc(S[other(fav)].name)} would still win about ${Math.round(100 - pFav)}.</p>`);
  const base = (s) => (s === 'blue' ? now.base : 100 - now.base).toFixed(1);
  out.push(fav !== was
    ? `<p>The champions turned it around. On team strength alone ${T(was)} were ahead with ${base(was)}%; the draft moved ${size.toFixed(1)} points to ${T(fav)}.</p>`
    : `<p>On team strength alone it was ${base(fav)}%. ${size < 0.05 ? 'The champions changed nothing' : `The champions ${toward === fav ? `added ${size.toFixed(1)} points` : `took ${size.toFixed(1)} points off that`}`}.</p>`);
  // Shares of pro games since April 2026 (7,502 games); the 56% holds for league games with a favourite of at most 55%.
  if (fav !== was && S.blue.league === S.red.league && Math.max(now.base, 100 - now.base) <= 55) out.push('<p>In close league games, when the draft flips the favourite like this, the new favourite wins about 56% of the time.</p>');
  else out.push(`<p>${size >= 8 ? 'A draft this one-sided is rare: about 1 pro game in 10.' : size >= 5 ? 'That is a big shift. It happens in about 1 pro game in 4.' : 'That is an ordinary draft. In 3 pro games out of 4 it moves the chance by less than 5 points.'}</p>`);
  const top = M.matchups(S).slice(0, 3).filter((m) => m.pp >= 0.1);
  if (top.length) out.push(`<div class="vd-c"><span class="mono">matchups that mattered most</span><ul>${top.map((m) =>
    `<li><span><b>${esc(M.champions[m.champion].name)}</b> into ${esc(M.champions[m.against].name)}</span><span class="mono ${ink(m.side)}">+${m.pp.toFixed(1)} <i>${m.games} games</i></span></li>`).join('')}</ul></div>`);
  if (example) out.push(`<p class="mono vd-n">Really played: ${esc(S[M.example.blueWon ? 'blue' : 'red'].name)} won the title with it. The model has seen this game, so it is a demo, not a prediction.</p>`);
  $('#verdict').innerHTML = out.join('');
}

function render() {
  ghostAt = null; $('#ch-ghost').hidden = true;
  now = M.evaluate(S);
  Object.keys(LAYERS).forEach((k) => {
    const v = Math.abs(now.layers[k]) < 0.05 ? 0 : now.layers[k];
    eq[k].textContent = v ? fmt(v) : '0.0';
    eq[k].className = v > 0 ? 'blue' : v < 0 ? 'orange' : '';
  });
  const n = filled().length, s = now.shift;
  $('#ch-note').textContent = n === 0 ? 'before the draft' : Math.abs(s) < 0.05 ? 'the draft is even' : `draft: ${Math.abs(s).toFixed(1)} points to ${s > 0 ? 'blue' : 'red'}`;
  moveTo(now.p);
  renderTeams(); renderSlots(); renderPool();

  const done = isDone() && !slot, fresh = done && !wasDone;
  $('#pool').hidden = done; $('#result').hidden = !done;
  document.body.classList.toggle('is-done', done);
  if (done) {
    verdict();
    const each = (fn) => ({ blue: S.picks.blue.map((c, i) => fn('blue', c, i)), red: S.picks.red.map((c, i) => fn('red', c, i)) });
    showMap({
      picks: each((side, c) => M.champions[c]), worth: each((side, c, i) => M.worth(S, side, i)), p: now.p, fresh,
      label: `Map of the draft. ${S.blue.name} hold ${now.p.toFixed(1)}% of it, the same as their chance.`,
    });
  }
  wasDone = done;
  write();
}

// ---------- actions ----------
$('#a-swap').addEventListener('click', () => {
  [S.blue, S.red] = [S.red, S.blue];
  S.picks = { blue: S.picks.red, red: S.picks.blue };
  slot = null; role = null; example = false; render();
});
$('#a-clear').addEventListener('click', () => { S.picks = empty(); slot = null; role = null; example = false; render(); });
$('#a-final').addEventListener('click', () => {
  const e = M.example;
  S.blue = bySlug.get(e.blue); S.red = bySlug.get(e.red); S.picks = { blue: [...e.picks[0]], red: [...e.picks[1]] };
  slot = null; role = null; example = true; wasDone = false; render();
  if (innerWidth < 900) $('.board').scrollIntoView({ block: 'start' });
});
$('#a-link').addEventListener('click', async (e) => {
  const b = e.currentTarget, text = b.textContent;
  try { await navigator.clipboard.writeText(location.href); b.textContent = 'link copied'; } catch { b.textContent = 'copy it from the address bar'; }
  setTimeout(() => { b.textContent = text; }, 1800);
});

$('#find').addEventListener('input', renderPool);
$('#find').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const i = tiles.findIndex((t) => !t.hidden && t.getAttribute('aria-disabled') !== 'true'); if (i >= 0 && e.target.value.trim()) pick(M.champions[i]); }
  if (e.key === 'Escape' && e.target.value) { e.target.value = ''; renderPool(); e.preventDefault(); }
});
// start typing anywhere and the search takes it
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('#teams').open || $('#pool').hidden || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if (e.key === 'Escape' && slot) { slot = null; role = null; render(); } else if (/^[a-z]$/i.test(e.key)) $('#find').focus({ preventScroll: true });
});

// ---------- choosing a team ----------
const dlg = $('#teams'), list = $('#tm-list');
let choosing = 'blue';
list.innerHTML = [['main leagues', true], ['other leagues', false]].map(([name, main]) =>
  `<section><h3 class="mono">${name}</h3>${M.teams.filter((t) => t.main === main).map((t) =>
    `<button type="button" data-s="${t.slug}"><span>${esc(t.name)}</span><span class="mono">${esc(t.league)}</span><span class="mono td-r">${Math.round(t.rating)}</span></button>`).join('')}</section>`).join('');
const rows = [...list.querySelectorAll('button')].map((b) => {
  const t = bySlug.get(b.dataset.s);
  b.addEventListener('click', () => choose(t));
  return { b, t, text: `${t.name} ${t.league} ${t.players.join(' ')}`.toLowerCase() };
});
function choose(t) {
  if (S[other(choosing)] === t) S[other(choosing)] = S[choosing];   // the team already on the other side: they trade places
  S[choosing] = t;
  example = false;
  dlg.close(); render();
}
function filterTeams() {
  const q = $('#tm-find').value.trim().toLowerCase();
  rows.forEach(({ b, text }) => { b.hidden = !text.includes(q); });
  list.querySelectorAll('section').forEach((s) => { s.hidden = !s.querySelector('button:not([hidden])'); });
}
document.querySelectorAll('[data-team]').forEach((b) => b.addEventListener('click', () => {
  choosing = b.dataset.team;
  $('#tm-h').textContent = `Who plays on the ${choosing} side?`;
  $('#tm-find').value = ''; filterTeams();
  rows.forEach(({ b: r, t }) => r.setAttribute('aria-current', String(t === S[choosing])));
  dlg.showModal(); list.scrollTop = 0; $('#tm-find').focus();
}));
$('#tm-find').addEventListener('input', filterTeams);
$('#tm-find').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const r = rows.find((x) => !x.b.hidden); if (r) choose(r.t); } });
dlg.querySelector('.td-x').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

addEventListener('hashchange', () => { read(); slot = null; role = null; example = false; render(); });
read();
now = M.evaluate(S); showP(now.p);
render();
