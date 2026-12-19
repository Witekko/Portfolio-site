// The LoL Draft Predictor, in the browser. Same sum as src/models.py in the project:
//   logit(blue wins) = side + teams + champions + counters
// where the numbers come from model.json (written by export_model.py). No page code here,
// so it can be checked against Python on its own.

export const ROLES = ['top', 'jungle', 'mid', 'bot', 'support'];
const SIDES = ['blue', 'red'];
const POINTS_TO_LOGIT = Math.log(10) / 400;   // 400 rating points = 10:1 odds
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

export function createModel(d) {
  const n = d.champions.length, w = d.weights;
  const champions = d.champions.map(([name, id, score, roles, sheet, sx, sy], i) =>
    ({ i, name, id, score: score / 1e6, roles, sheet, sx, sy }));
  const teams = d.teams.map(([slug, name, league, main, rating, experience, players]) =>
    ({ slug, name, league, main: !!main, rating, experience, players }));

  const at = (a, b) => (a * (2 * n - a - 1)) / 2 + (b - a - 1);
  /** How much better champion x does against champion y than their teams' strength explains, from x's side. */
  const pair = (x, y) => (x === y ? 0 : x < y ? d.pairs[at(x, y)] / 1e5 : -d.pairs[at(y, x)] / 1e5);
  const pairGames = (x, y) => (x === y ? 0 : d.pairGames[x < y ? at(x, y) : at(y, x)]);

  const taken = (picks, side) => picks[side].filter((c) => c !== null);

  /** The four parts of the sum, for blue. An empty slot adds nothing: it counts as an average champion. */
  function parts({ blue, red, picks }) {
    const b = taken(picks, 'blue'), r = taken(picks, 'red');
    let strength = 0, counters = 0;
    b.forEach((c) => { strength += champions[c].score; });
    r.forEach((c) => { strength -= champions[c].score; });
    b.forEach((x) => r.forEach((y) => { counters += pair(x, y); }));
    return {
      side: d.intercept + w.rating * POINTS_TO_LOGIT * d.sidePoints,
      teams: w.rating * POINTS_TO_LOGIT * (blue.rating - red.rating) + w.experience * (blue.experience - red.experience),
      champions: w.champions * strength,
      counters: w.counters * counters,
    };
  }
  const logit = (s) => { const p = parts(s); return p.side + p.teams + p.champions + p.counters; };

  /** Blue's chance in %, built up from 50 one part at a time (points of each part), and the chance before the draft. */
  function evaluate(state) {
    const p = parts(state), layers = {};
    let sum = 0, before = 50;
    for (const k of ['side', 'teams', 'champions', 'counters']) {
      sum += p[k];
      const now = 100 * sigmoid(sum);
      layers[k] = now - before;
      before = now;
    }
    const base = 50 + layers.side + layers.teams;
    return { p: before, base, shift: before - base, layers };
  }

  /** Points every champion would add now to the chance of the team that picks it. */
  function gains(state, side) {
    const sign = side === 'blue' ? 1 : -1, enemies = taken(state.picks, side === 'blue' ? 'red' : 'blue');
    const L = sign * logit(state), now = sigmoid(L);
    return champions.map((c) => {
      let k = 0;
      enemies.forEach((y) => { k += pair(c.i, y); });
      return 100 * (sigmoid(L + w.champions * c.score + w.counters * k) - now);
    });
  }

  /** The same for a pick already made: the team's chance with it, minus the chance with that slot empty. */
  function worth(state, side, slot) {
    const c = state.picks[side][slot];
    if (c === null) return 0;
    const without = { ...state, picks: { ...state.picks, [side]: state.picks[side].map((x, i) => (i === slot ? null : x)) } };
    return gains(without, side)[c];
  }

  /** Every matchup in the draft, the one that moves the chance most first. `pp`: points for the side it helps. */
  function matchups(state) {
    const L = logit(state), out = [];
    taken(state.picks, 'blue').forEach((x) => taken(state.picks, 'red').forEach((y) => {
      const v = pair(x, y), pp = 100 * (sigmoid(L) - sigmoid(L - w.counters * v));
      out.push(pp >= 0 ? { side: 'blue', champion: x, against: y, pp, games: pairGames(x, y) }
        : { side: 'red', champion: y, against: x, pp: -pp, games: pairGames(x, y) });
    }));
    return out.sort((a, b) => b.pp - a.pp);
  }

  return { champions, teams, evaluate, gains, worth, matchups, pair, asOf: d.asOf, games: d.games, ddragon: d.ddragon, example: d.example, SIDES };
}
