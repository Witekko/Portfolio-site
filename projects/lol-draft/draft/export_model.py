"""Packs the LoL Draft Predictor into one JSON file, so the draft room runs in the browser.

    <lol-draft>/.venv/Scripts/python export_model.py <path to the lol-draft repo>

Reads only what the project already saved (app/data, data/processed, the Data Dragon champion list):
run `python -m src.predict` there first after new data. Nothing is fitted here.
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

ROLES = ["top", "jng", "mid", "bot", "sup"]
EXAMPLE = "LOLTMNT02_488489"     # Worlds 2026 final, game 4

repo, here = Path(sys.argv[1]), Path(__file__).resolve().parent
data = repo / "app" / "data"
meta = json.loads((data / "model.json").read_text(encoding="utf-8"))
teams, champions, counters, games = (pd.read_parquet(data / f"{n}.parquet")
                                     for n in ("teams", "champions", "counters", "games"))
ddragon = json.loads((repo / "data" / "raw" / "ddragon" / f"champion_{meta['ddragon_version']}.json")
                     .read_text(encoding="utf-8"))["data"]
sprites = {c["name"]: c["image"] for c in ddragon.values()}

# Where each champion is played (all games since 2024): only for the filters, the model ignores roles.
raw = pd.concat([pd.read_parquet(p, columns=["position", "champion"])
                 for p in sorted((repo / "data" / "processed").glob("matches_*.parquet"))])
share = pd.crosstab(raw["champion"], raw["position"], normalize="index").reindex(columns=ROLES, fill_value=0)


def roles(name):
    s = share.loc[name].sort_values(ascending=False)
    return [ROLES.index(r) for r, v in s.items() if v >= 0.08] or [ROLES.index(s.index[0])]


champions = champions.sort_values("champion").reset_index(drop=True)
names = champions["champion"].tolist()
assert names == sorted(names)     # pairs are stored from the alphabetically first champion's side
index = {c: i for i, c in enumerate(names)}
champ_rows = []
for c in champions.itertuples():
    im = sprites[c.champion]
    champ_rows.append([c.champion, c.ddragon_id, round(c.score * 1e6), roles(c.champion),
                       int(re.search(r"\d+", im["sprite"])[0]), im["x"] // 48, im["y"] // 48])

# Upper triangle, row by row: the score of champion a against champion b, and how many games it comes from.
n = len(names)
score, played = [0] * (n * (n - 1) // 2), [0] * (n * (n - 1) // 2)
for r in counters.itertuples():
    a, b = index[r.a], index[r.b]
    if a != b:
        k = a * (2 * n - a - 1) // 2 + (b - a - 1)
        score[k], played[k] = round(r.score * 1e5), int(r.games)


def slugs(t):
    plain = t["team"].str.normalize("NFKD").str.encode("ascii", "ignore").str.decode("ascii").str.lower()
    base = plain.str.replace(r"[^a-z0-9]+", "-", regex=True).str.strip("-")
    base = base.where(~base.duplicated(keep=False), (base + "-" + t["league"].str.lower()).str.strip("-"))
    again = base.groupby(base).cumcount()          # two such names in one league: the higher rated keeps it
    return base.where(again == 0, base + "-" + (again + 1).astype(str))


teams = teams.sort_values("rating", ascending=False).reset_index(drop=True)
teams["slug"] = slugs(teams)
assert teams["slug"].is_unique and (teams["slug"] != "").all()
team_rows = [[t.slug, t.team, t.league, int(t.ranking == "main leagues"), round(t.rating, 2), round(t.experience, 4),
              [getattr(t, f"{r}_name") for r in ROLES]] for t in teams.itertuples()]

g = games.set_index("game_id").loc[EXAMPLE]
slug_of = dict(zip(teams["team"], teams["slug"]))
example = {"blue": slug_of[g["blue_team"]], "red": slug_of[g["red_team"]], "blueWon": bool(g["blue_win"]),
           "picks": [[index[g[f"{s}_{r}"]] for r in ROLES] for s in ("blue", "red")]}

draft = meta["models"]["draft"]
out = {"asOf": meta["data_until"], "games": meta["games"], "ddragon": meta["ddragon_version"],
       "sidePoints": meta["side_points"], "intercept": draft["intercept"], "weights": draft["weights"],
       "champions": champ_rows, "pairs": score, "pairGames": played, "teams": team_rows, "example": example}
path = here / "model.json"
path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(f"{path.name}: {path.stat().st_size / 1024:.0f} KB, {n} champions, {sum(p > 0 for p in played)} pairs, {len(team_rows)} teams")
