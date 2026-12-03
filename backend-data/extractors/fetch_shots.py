"""Tarea 8.11 — Tiros de campo con sus coordenadas, por jugador y partido -> `player_game_shots` (Tiro Ciego).

La jugada a jugada de la CDN de la NBA trae la posición de cada tiro (`xLegacy`/`yLegacy`, décimas de pie con el aro
en 0,0) y guarda también las temporadas cerradas. Solo temporada regular (prefijo 002). La tabla es privada
(`backend-data/tiro.sql`): la web la lee con la clave del servidor y siempre hasta antes de la última jornada empezada.

  - Job diario: los partidos de la temporada en curso con boxscore guardado (`team_game_stats`) que aún no tengan
    tiros. Va después de los boxscores.
  - Una vez, para el respaldo de octubre (jugadores con pocos tiros aún): la temporada cerrada anterior entera, con
    los ids 002YY00001-01230 (~1.230 descargas, unos 10 minutos).

Uso (desde backend-data/):
    python -m extractors.fetch_shots                     # lo que falte de la temporada en curso
    python -m extractors.fetch_shots --season 2025-26    # una temporada cerrada entera (lo que falte)
    python -m extractors.fetch_shots --game-id 0022600222
    python -m extractors.fetch_shots --dry-run           # descarga y cuenta, sin escribir
    python -m extractors.fetch_shots --local .cache/shots.json   # a un archivo, sin tocar la tabla (pruebas en local:
                                                         # TIRO_LOCAL_SHOTS en web-app/.env.local)

Funciona desde GitHub Actions (es la CDN, no stats.nba.com). Nunca imprime marcadores (el registro es público).
"""
import argparse
import json
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

from db import connect, save_status, select_all, upsert
from extractors import nba_cdn

SYNC_ID = "shots"
WORKERS = 4
REGULAR_SEASON_GAMES = 1230
NBA_TZ = ZoneInfo("America/New_York")


def season_of_code(code: str) -> str:
    """'26' -> '2026-27'."""
    start = 2000 + int(code)
    return f"{start}-{str(start + 1)[2:]}"


def code_of_season(season: str) -> str:
    """'2025-26' -> '25'."""
    return season[2:4]


def shots_by_player(actions: list[dict]) -> dict[int, list[list[int]]]:
    """{jugador: [[x, y, anotado, triple], …]} de los tiros de campo con coordenadas, en el orden del partido."""
    out: dict[int, list[list[int]]] = {}
    for a in actions:
        if a.get("isFieldGoal") != 1 or a.get("xLegacy") is None or a.get("yLegacy") is None or not a.get("personId"):
            continue
        made = 1 if a.get("shotResult") == "Made" else 0
        three = 1 if a.get("actionType") == "3pt" else 0
        out.setdefault(int(a["personId"]), []).append([int(a["xLegacy"]), int(a["yLegacy"]), made, three])
    return out


def game_date_of(actions: list[dict]) -> str | None:
    """Jornada (Nueva York) por la hora real de la primera jugada: para las temporadas sin boxscores guardados."""
    for a in actions:
        stamp = a.get("timeActual")
        if stamp:
            when = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
            return when.astimezone(NBA_TZ).date().isoformat()
    return None


def rows_for(game_id: str, season: str, game_date: str, actions: list[dict]) -> list[dict]:
    return [
        {"id": f"{game_id}_{player}", "game_id": game_id, "player_id": player, "season_id": season,
         "game_date": game_date, "shots": shots}
        for player, shots in shots_by_player(actions).items()
    ]


def current_season(client) -> str | None:
    """La temporada del último partido terminado."""
    last = (client.table("games").select("id").eq("status", "Final")
            .order("game_datetime_utc", desc=True).limit(1).execute().data)
    return season_of_code(last[0]["id"][3:5]) if last else None


def season_games(client, season: str) -> dict[str, str | None]:
    """{partido: jornada} de temporada regular: los de boxscore guardado o, en una cerrada, todos los ids posibles."""
    stored = select_all(client, "team_game_stats", "id, game_id, game_date",
                        lambda q: q.eq("season_id", season).eq("game_type", "002"))
    if stored:
        return {r["game_id"]: r["game_date"] for r in stored}
    code = code_of_season(season)
    return {f"002{code}{n:05d}": None for n in range(1, REGULAR_SEASON_GAMES + 1)}


def stored_games(client, season: str) -> set[str]:
    rows = select_all(client, "player_game_shots", "id, game_id", lambda q: q.eq("season_id", season))
    return {r["game_id"] for r in rows}


def download(game_id: str):
    try:
        return game_id, nba_cdn.playbyplay(game_id)["actions"]
    except Exception as exc:  # se trata fuera: sin empezar (NotAvailable) o red
        return game_id, exc


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--season", help="temporada ('2025-26'); por defecto, la que está en curso")
    parser.add_argument("--game-id", action="append", help="solo este partido (repetible)")
    parser.add_argument("--dry-run", action="store_true", help="descarga y cuenta, sin escribir")
    parser.add_argument("--local", help="guarda las filas en este JSON en vez de en Supabase (pruebas en local)")
    args = parser.parse_args()

    client = connect()
    local_path = Path(args.local) if args.local else None
    local_rows = json.loads(local_path.read_text(encoding="utf-8")) if local_path and local_path.exists() else []
    if args.game_id:
        games = {g: None for g in args.game_id if g.startswith("002")}
        season = args.season or season_of_code(args.game_id[0][3:5])
    else:
        season = args.season or current_season(client)
        if season is None:
            print("Sin partidos terminados: nada que hacer")
            return
        games = season_games(client, season)
        done = {r["game_id"] for r in local_rows if r["season_id"] == season} if local_path else stored_games(client, season)
        games = {g: d for g, d in games.items() if g not in done}
    print(f"Tiros de {season}: {len(games)} partidos por descargar")

    saved, rows_total, missing, failed = 0, 0, [], []
    batch: list[dict] = []
    with ThreadPoolExecutor(WORKERS) as pool:
        for i, (game_id, actions) in enumerate(pool.map(download, sorted(games)), 1):
            if isinstance(actions, nba_cdn.NotAvailable):
                missing.append(game_id)  # no existe (temporada con menos partidos) o aún no ha empezado
            elif isinstance(actions, Exception):
                failed.append(game_id)
                print(f"  ! {game_id}: {actions!r}")
            else:
                game_date = games[game_id] or game_date_of(actions)
                rows = rows_for(game_id, season, game_date, actions) if game_date else []
                if not rows:
                    missing.append(game_id)
                else:
                    batch += rows
                    saved += 1
                    rows_total += len(rows)
            if not args.dry_run and not local_path and len(batch) >= 500:
                upsert(client, "player_game_shots", batch)
                batch = []
            if i % 100 == 0:
                print(f"  {i}/{len(games)}")
    if local_path and not args.dry_run:
        ids = {r["id"] for r in batch}
        local_path.parent.mkdir(parents=True, exist_ok=True)
        local_path.write_text(json.dumps([r for r in local_rows if r["id"] not in ids] + batch), encoding="utf-8")
        batch = []
    if batch and not args.dry_run:
        upsert(client, "player_game_shots", batch)

    print(f"Guardados: {saved} partidos ({rows_total} líneas de jugador) · sin jugada a jugada: {len(missing)} · "
          f"fallidos: {len(failed)}")
    if not args.dry_run and not args.game_id and not local_path:
        error = f"{len(failed)} partidos fallidos: {failed[:10]}" if failed else None
        save_status(client, SYNC_ID, {"season": season, "fetched": saved}, error)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
