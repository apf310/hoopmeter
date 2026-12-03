"""Tarea 8.10 — Historial de TODOS los jugadores de la NBA para el reto 3×3 (franquicias × logros).

El 3×3 tiene que aceptar cualquier respuesta correcta, también la de un suplente de 1987: con los ~640
jugadores de `players` rechazaría muchas. Este script baja de stats.nba.com, para los ~5.200 jugadores
de la historia, en qué franquicias jugaron, sus premios, su mejor temporada y sus totales, y lo guarda
resumido en `cuadricula_players` (`backend-data/cuadricula.sql`). No toca `players`: los retirados no
aparecen en el comparador, el explorador ni el sitemap.

- Franquicia = su id de la NBA, que se conserva al mudarse (Seattle SuperSonics cuenta como Thunder).
- Mejor temporada: promedios de temporada regular solo si jugó el 70 % de los partidos (como la NBA).
- La NBA no registró robos y tapones hasta 1973-74 ni triples hasta 1979-80.
- Solo hay estadísticas de la NBA: los años en la ABA no cuentan.

stats.nba.com bloquea la nube: solo funciona desde un PC. Cada jugador cuesta 2 llamadas (~3 h en total),
así que todo se guarda en `backend-data/.cache/cuadricula/` y se puede cortar y seguir con --resume.

Uso (desde backend-data/):
    python -m extractors.fetch_cuadricula --resume        # descarga lo que falte y sube la tabla
    python -m extractors.fetch_cuadricula --active --resume  # solo los activos (cada pocos meses: premios y traspasos)
    python -m extractors.fetch_cuadricula --build-only    # rehace la tabla con lo ya descargado
    python -m extractors.fetch_cuadricula --limit 20 --dry-run
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

from nba_api.stats.endpoints import playerawards, playercareerstats, playerindex
from nba_api.stats.static import teams as static_teams
from requests.exceptions import RequestException

from config import API_SLEEP_SECONDS, SUPABASE_SERVICE_KEY, SUPABASE_URL
from extractors.fetch_career_awards import MAX_CONSECUTIVE_FAILS, nba_call
from extractors.fetch_teams_players import clean, to_int, upsert

CACHE = Path(__file__).resolve().parent.parent / ".cache" / "cuadricula"
INDEX_FILE = CACHE / "index.json"
INDEX_SEASON = "2026-27"

# Premios de la NBA (playerawards.DESCRIPTION) que usa el 3×3, con su código corto
AWARD_CODES = {
    "NBA Most Valuable Player": "mvp",
    "NBA Champion": "champ",
    "NBA All-Star": "as",
    "NBA Rookie of the Year": "roy",
    "NBA Defensive Player of the Year": "dpoy",
    "NBA Sixth Man of the Year": "smoy",
    "NBA Most Improved Player": "mip",
    "NBA Finals Most Valuable Player": "fmvp",
    "All-NBA": "allnba",
    "All-Defensive Team": "alldef",
    "All-Rookie Team": "allrookie",
    "Hall of Fame Inductee": "hof",
    "Olympic Gold Medal": "gold",
}

# Partidos por equipo de cada temporada regular (el resto, 82). Antes de 1967 variaban de un año a otro.
SEASON_GAMES = {
    1946: 60, 1947: 48, 1948: 60, 1949: 68, 1950: 68, 1951: 66, 1952: 70, 1953: 72, 1954: 72, 1955: 72,
    1956: 72, 1957: 72, 1958: 72, 1959: 75, 1960: 79, 1961: 80, 1962: 80, 1963: 80, 1964: 80, 1965: 80,
    1966: 81, 1998: 50, 2011: 66, 2019: 70, 2020: 72,
}
QUALIFY_SHARE = 0.7


def season_games(season_id: str) -> int:
    """'1998-99' -> 50."""
    return SEASON_GAMES.get(int(season_id[:4]), 82)


def qualifies(season_id: str, gp: int) -> bool:
    return gp >= math.ceil(QUALIFY_SHARE * season_games(season_id))


# ---------- Descarga (con caché por jugador) ----------

def fetch_index() -> list[dict]:
    if INDEX_FILE.exists():
        return json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    df = nba_call(playerindex.PlayerIndex, historical_nullable=1, season=INDEX_SEASON)["PlayerIndex"]
    rows = []
    for r in df.to_dict("records"):
        rows.append({
            "id": int(r["PERSON_ID"]),
            "name": f"{clean(r['PLAYER_FIRST_NAME']) or ''} {clean(r['PLAYER_LAST_NAME']) or ''}".strip(),
            "position": clean(r["POSITION"]),
            "country": clean(r["COUNTRY"]),
            "college": clean(r["COLLEGE"]),
            "draft": [to_int(r["DRAFT_YEAR"]), to_int(r["DRAFT_ROUND"]), to_int(r["DRAFT_NUMBER"])],
            "from": to_int(r["FROM_YEAR"]),
            "to": to_int(r["TO_YEAR"]),
            "active": clean(r["ROSTER_STATUS"]) is not None,
        })
    CACHE.mkdir(parents=True, exist_ok=True)
    INDEX_FILE.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return rows


def number(value):
    value = clean(value)
    return None if value is None else int(value)


def fetch_player(player_id: int) -> dict:
    """Temporadas (regular), franquicias de playoffs y premios, en crudo y compacto."""
    data = nba_call(playercareerstats.PlayerCareerStats, player_id=player_id, per_mode36="Totals")
    time.sleep(API_SLEEP_SECONDS)
    seasons = []
    df = data.get("SeasonTotalsRegularSeason")
    if df is not None and not df.empty:
        for r in df.to_dict("records"):
            seasons.append([clean(r["SEASON_ID"]), int(r["TEAM_ID"] or 0), number(r["GP"]), number(r["PTS"]),
                            number(r["REB"]), number(r["AST"]), number(r["STL"]), number(r["BLK"]), number(r["FG3M"])])
    playoffs = []
    df = data.get("SeasonTotalsPostSeason")
    if df is not None and not df.empty:
        playoffs = sorted({int(r["TEAM_ID"]) for r in df.to_dict("records") if r["TEAM_ID"] and number(r["GP"])})
    awards = []
    df = nba_call(playerawards.PlayerAwards, player_id=player_id).get("PlayerAwards")
    time.sleep(API_SLEEP_SECONDS)
    if df is not None and not df.empty:
        awards = sorted({(clean(r["DESCRIPTION"]), clean(r["SEASON"])) for r in df.to_dict("records")
                         if clean(r["DESCRIPTION"]) in AWARD_CODES})
    return {"rs": seasons, "po": playoffs, "aw": [list(a) for a in awards]}


def cache_file(player_id: int) -> Path:
    return CACHE / f"{player_id}.json"


def download(players: list[dict], resume: bool) -> tuple[int, list[int], bool]:
    """Descarga lo que falte. Devuelve (descargados, fallidos, bloqueado)."""
    todo = [p for p in players if not (resume and cache_file(p["id"]).exists())]
    print(f"Descargando {len(todo)} jugadores ({len(players) - len(todo)} ya en caché)...")
    done, failed, consecutive = 0, [], 0
    for i, p in enumerate(todo, 1):
        try:
            raw = fetch_player(p["id"])
            cache_file(p["id"]).write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            done += 1
            consecutive = 0
        except Exception as exc:  # un jugador fallido no aborta el resto
            failed.append(p["id"])
            print(f"  ! {p['name']} ({p['id']}): {exc!r}")
            consecutive = consecutive + 1 if isinstance(exc, RequestException) else 0
            if consecutive >= MAX_CONSECUTIVE_FAILS:
                return done, failed, True
        if i % 50 == 0:
            print(f"  {i}/{len(todo)}", flush=True)
    return done, failed, False


# ---------- Resumen por jugador (lo que lee la web) ----------

def per_game(total, gp):
    return None if total is None or not gp else round(total / gp, 1)


def build_facts(info: dict, raw: dict, franchise_ids: set[int]) -> dict | None:
    """Hechos del jugador para `cuadricula_players.facts`; None si nunca jugó en la NBA."""
    rows = [r for r in raw["rs"] if r[2]]
    if not rows and not raw["po"]:
        return None
    franchises = {r[1] for r in rows} | set(raw["po"])
    # Temporada con traspaso: la fila TOT (equipo 0) junta todas; si no, la única del año
    by_season: dict[str, list] = {}
    for r in rows:
        if r[1] == 0 or r[0] not in by_season:
            by_season[r[0]] = r
    best = {}
    for key, col in (("pts", 3), ("reb", 4), ("ast", 5), ("stl", 6), ("blk", 7)):
        values = [per_game(r[col], r[2]) for r in by_season.values() if qualifies(r[0], r[2]) and r[col] is not None]
        if values:
            best[key] = max(values)
    totals = {"gp": 0, "pts": 0, "reb": 0, "ast": 0, "fg3m": 0}
    for r in by_season.values():
        for key, col in (("gp", 2), ("pts", 3), ("reb", 4), ("ast", 5), ("fg3m", 8)):
            totals[key] += r[col] or 0
    totals["seasons"] = len(by_season)
    awards: dict[str, int] = {}
    for description, _season in raw["aw"]:
        code = AWARD_CODES[description]
        awards[code] = awards.get(code, 0) + 1
    year, round_, pick = info["draft"]
    return {
        "f": sorted(franchises & franchise_ids),
        "a": awards,
        "b": best,
        "t": totals,
        "d": [year, round_, pick] if year and round_ and pick else None,
        "c": info["country"],
        "u": info["college"],
        "p": info["position"],
    }


def build_rows(players: list[dict]) -> list[dict]:
    franchise_ids = {t["id"] for t in static_teams.get_teams()}
    rows = []
    for p in players:
        path = cache_file(p["id"])
        if not path.exists():
            continue
        raw = json.loads(path.read_text(encoding="utf-8"))
        facts = build_facts(p, raw, franchise_ids)
        if facts is None:
            continue
        seasons = sorted({r[0] for r in raw["rs"]})
        first = int(seasons[0][:4]) if seasons else p["from"]
        last = int(seasons[-1][:4]) + 1 if seasons else p["to"]
        rows.append({"id": p["id"], "name": p["name"], "from_year": first, "to_year": last, "facts": facts})
    return rows


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--resume", action="store_true", help="no vuelve a descargar lo que ya está en la caché")
    parser.add_argument("--active", action="store_true", help="solo los jugadores en activo")
    parser.add_argument("--refresh-index", action="store_true", help="vuelve a pedir la lista de jugadores")
    parser.add_argument("--build-only", action="store_true", help="no descarga: rehace la tabla con la caché")
    parser.add_argument("--player-id", type=int, action="append", help="solo este jugador (repetible)")
    parser.add_argument("--limit", type=int, help="como mucho N jugadores")
    parser.add_argument("--dry-run", action="store_true", help="no escribe en Supabase")
    args = parser.parse_args()

    CACHE.mkdir(parents=True, exist_ok=True)
    if args.refresh_index and INDEX_FILE.exists():
        INDEX_FILE.unlink()
    index = fetch_index()
    players = index
    if args.player_id:
        players = [p for p in players if p["id"] in set(args.player_id)]
    elif args.active:
        players = [p for p in players if p["active"]]
    if args.limit:
        players = players[:args.limit]

    blocked = False
    if not args.build_only:
        try:
            done, failed, blocked = download(players, resume=args.resume and not args.active)
        except KeyboardInterrupt:
            print("\nInterrumpido: lo descargado está en la caché.")
            sys.exit(1)
        print(f"Descargados: {done} · fallidos: {len(failed)}")
        if blocked:
            print("stats.nba.com está bloqueando: espera 15-30 min y sigue con --resume.")
        elif failed:
            print("Reintentar con: " + " ".join(f"--player-id {pid}" for pid in failed))

    # La tabla se rehace siempre con TODOS los de la caché (no solo los descargados ahora)
    rows = build_rows(index)
    print(f"Jugadores con historial: {len(rows)} de {len(index)}")
    # Para probar la web en local antes de crear la tabla (CUADRICULA_LOCAL_ROWS en web-app/.env.local)
    (CACHE / "rows.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    if args.dry_run:
        for row in rows[:3]:
            print(json.dumps(row, ensure_ascii=False))
        return
    if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
        sys.exit("Faltan SUPABASE_URL y/o SUPABASE_KEY en backend-data/.env")
    from supabase import create_client

    upsert(create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY), "cuadricula_players", rows)
    print(f"Subidos {len(rows)} jugadores a cuadricula_players.")
    if blocked:
        sys.exit(1)


if __name__ == "__main__":
    main()
