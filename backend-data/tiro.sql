-- =============================================================
-- Tarea 8.11: Tiro Ciego (adivinar al jugador del día por su mapa de tiro).
-- Ejecutar en Supabase > SQL Editor DESPUÉS de gm.sql (usa `private.gm_check_secret`) y de juegos.sql y cuentas.sql
-- (que aceptan 'tiro'). Volver a ejecutarlo no rompe nada.
--
-- `player_game_shots`: los tiros de campo de cada jugador en cada partido de temporada regular, con sus coordenadas
-- (las de la jugada a jugada de la CDN de la NBA). La llena `python -m extractors.fetch_shots` (job diario; la
-- temporada cerrada anterior, una vez, con `--season 2025-26`). PRIVADA: un tiro de anoche diría cómo fue el partido,
-- así que la web solo la lee con la clave del servidor y siempre hasta antes de la última jornada empezada.
-- =============================================================

create table if not exists public.player_game_shots (
    id         text primary key,                     -- "{game_id}_{player_id}"
    game_id    text not null,
    player_id  integer not null,
    season_id  text not null,                        -- "2026-27"
    game_date  date not null,                        -- jornada (Nueva York), como player_game_stats
    shots      jsonb not null,                       -- [[x, y, anotado 0/1, triple 0/1], …] (décimas de pie, aro en 0,0)
    fetched_at timestamptz not null default now()
);

create index if not exists player_game_shots_season_player on public.player_game_shots (season_id, player_id, game_date);

alter table public.player_game_shots enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- Tiros de cada jugador en una temporada, sin los de `p_before` en adelante: {"203999": 412, …}
create or replace function public.tiro_counts(p_secret text, p_season text, p_before date) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_counts jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select coalesce(jsonb_object_agg(c.player_id::text, c.n), '{}'::jsonb) into v_counts
      from (select s.player_id, sum(jsonb_array_length(s.shots)) as n
              from public.player_game_shots s
             where s.season_id = p_season and (p_before is null or s.game_date < p_before)
             group by s.player_id) c;
    return v_counts;
end;
$$;

-- Los tiros de un jugador en una temporada (sin los de `p_before` en adelante), con cuántos partidos y el último día
create or replace function public.tiro_shots(p_secret text, p_player integer, p_season text, p_before date) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_result jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select jsonb_build_object(
               'shots', coalesce((select jsonb_agg(t.shot)
                                    from public.player_game_shots s
                                    cross join lateral jsonb_array_elements(s.shots) as t(shot)
                                   where s.player_id = p_player and s.season_id = p_season
                                     and (p_before is null or s.game_date < p_before)), '[]'::jsonb),
               'games', count(*),
               'through', max(s.game_date))
      into v_result
      from public.player_game_shots s
     where s.player_id = p_player and s.season_id = p_season and (p_before is null or s.game_date < p_before);
    return v_result;
end;
$$;

revoke all on function public.tiro_counts(text, text, date) from public;
revoke all on function public.tiro_shots(text, integer, text, date) from public;
grant execute on function public.tiro_counts(text, text, date) to anon, authenticated;
grant execute on function public.tiro_shots(text, integer, text, date) to anon, authenticated;

-- Jugadores del día de los últimos días:
--   select d.day, p.full_name, d.state -> 'map' ->> 'season' from public.game_days d join public.players p on p.id = d.target
--    where d.game = 'tiro' order by d.day desc;
-- Partidos con tiros guardados por temporada:
--   select season_id, count(distinct game_id) from public.player_game_shots group by season_id;
