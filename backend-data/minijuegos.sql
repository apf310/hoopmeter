-- =============================================================
-- Tarea 8B.2: récords y top de cada minijuego del portal (`/minijuegos`, modo libre).
-- Ejecutar en Supabase > SQL Editor DESPUÉS de gm.sql, juegos.sql, cuentas.sql y premios.sql (usa
-- `private.gm_check_secret`, `game_runs`, `accounts` y `prizes`). Volver a ejecutarlo no rompe nada.
--
-- `minigame_records`: el mejor resultado de cada cuenta en cada juego (y modo), en el histórico ('all') y en cada semana
-- (su lunes, 'YYYY-MM-DD'; la semana del portal cambia el lunes a las 7:00 de España). Lo apunta la web al acabar una
-- partida, y aquí se comprueba que esa partida existe, es de esa cuenta (empezada con la sesión abierta), ha acabado y
-- tiene esa puntuación: el resultado nunca lo dice el cliente. Cada cuenta tiene una fila por juego y periodo: solo
-- cambia si la supera (más puntos o, a igualdad, menos desempate; igualarla no la cambia: va delante quien llegó antes).
-- Las semanas se borran a las 8.
--
-- El top (`minigame_top`) y el perfil (`minigame_profile`) solo dan alias, imagen (`accounts.avatar`), número de
-- Fundador y puntuación: nunca el id, el email ni nada de Google, ni `detail` (lo que se acertó). Todo es PRIVADO (RLS
-- sin policy) y las funciones piden la clave del servidor (GM_DB_SECRET en Vercel). Los juegos no dependen de partidos:
-- igual en los tres niveles de spoilers.
-- =============================================================

create table if not exists public.minigame_records (
    user_id     uuid not null references auth.users (id) on delete cascade,
    game        text not null,                       -- id del juego en el portal (`MINIGAMES` de lib/minijuegos.ts)
    mode        text not null default '',            -- modo del juego ('' si no tiene; el 82-0: actual o leyendas)
    period      text not null,                       -- 'all' (histórico) o el lunes de la semana, 'YYYY-MM-DD'
    score       integer not null,                    -- lo que cuenta (racha, aciertos, casillas…)
    tie         real,                                -- desempate: menos es mejor (rareza media del 3×3); null si no hay
    detail      jsonb,                               -- lo de esa partida (jugadores, quinteto…): nunca sale en el top
    run_id      uuid not null,                       -- la partida (`game_runs`) con la que se consiguió
    achieved_at timestamptz not null default now(),  -- cuándo: a igualdad, va delante quien llegó antes
    primary key (user_id, game, mode, period),
    constraint minigame_records_game check (game in ('mas-o-menos', 'tiro-ciego', 'radar', 'carrera-oculta', '3x3',
                                                     '82-0', 'retrato-robot', 'triples', 'ultima-posesion', '2x2')),
    constraint minigame_records_mode check (mode ~ '^[a-z0-9-]{0,16}$'),
    constraint minigame_records_period check (period = 'all' or period ~ '^\d{4}-\d{2}-\d{2}$'),
    constraint minigame_records_score check (score between 0 and 100000)
);

create index if not exists minigame_records_board on public.minigame_records (game, mode, period, score desc, tie asc nulls last, achieved_at);

alter table public.minigame_records enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- ---------------------------------------------------------------------------------------------------------
-- Apuntar un resultado al acabar una partida

-- {status: 'ok', best, week_best} ('invalid' si la partida no es de esa cuenta, no ha acabado o no tiene esa puntuación;
-- 'no-account' si la cuenta aún no tiene alias)
create or replace function public.minigame_record_save(
    p_secret text, p_user uuid, p_run uuid, p_game text, p_mode text, p_score integer, p_tie real, p_detail jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_day date;
    v_week text;
    v_best boolean;
    v_week_best boolean;
begin
    perform private.gm_check_secret(p_secret);
    if p_user is null or p_run is null or p_game is null or p_score is null or p_mode is null
       or (p_detail is not null and length(p_detail::text) > 4000) then
        raise exception 'Récord no válido';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    select r.day into v_day
      from public.game_runs r
     where r.id = p_run and r.user_id = p_user and r.game = 'libre:' || p_game and r.finished_at is not null and r.score = p_score;
    if v_day is null then
        return jsonb_build_object('status', 'invalid');
    end if;
    v_week := to_char(date_trunc('week', v_day::timestamp), 'YYYY-MM-DD');

    insert into public.minigame_records as m (user_id, game, mode, period, score, tie, detail, run_id)
        values (p_user, p_game, p_mode, 'all', p_score, p_tie, p_detail, p_run)
        on conflict (user_id, game, mode, period) do update
           set score = excluded.score, tie = excluded.tie, detail = excluded.detail, run_id = excluded.run_id, achieved_at = now()
         where excluded.run_id <> m.run_id
           and (excluded.score > m.score or (excluded.score = m.score and excluded.tie is not null and (m.tie is null or excluded.tie < m.tie)));
    v_best := found;

    insert into public.minigame_records as m (user_id, game, mode, period, score, tie, detail, run_id)
        values (p_user, p_game, p_mode, v_week, p_score, p_tie, p_detail, p_run)
        on conflict (user_id, game, mode, period) do update
           set score = excluded.score, tie = excluded.tie, detail = excluded.detail, run_id = excluded.run_id, achieved_at = now()
         where excluded.run_id <> m.run_id
           and (excluded.score > m.score or (excluded.score = m.score and excluded.tie is not null and (m.tie is null or excluded.tie < m.tie)));
    v_week_best := found;

    delete from public.minigame_records
     where period <> 'all' and period < to_char(date_trunc('week', v_day::timestamp) - interval '8 weeks', 'YYYY-MM-DD');
    return jsonb_build_object('status', 'ok', 'best', v_best, 'week_best', v_week_best, 'week', v_week);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- El top de un juego: los `p_top` primeros y, con `p_user`, los `p_around` de alrededor de su fila

create or replace function public.minigame_top(
    p_secret text, p_game text, p_mode text, p_period text, p_user uuid, p_top integer, p_around integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_result jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_game is null or p_mode is null or p_period is null or (p_period <> 'all' and p_period !~ '^\d{4}-\d{2}-\d{2}$') then
        raise exception 'Top no válido';
    end if;
    p_top := least(greatest(coalesce(p_top, 20), 1), 50);
    p_around := least(greatest(coalesce(p_around, 2), 0), 5);

    with ranked as materialized (
        select m.user_id, m.score, m.tie, a.alias, a.avatar,
               row_number() over (order by m.score desc, m.tie asc nulls last, m.achieved_at asc, m.user_id) as pos
          from public.minigame_records m
          join public.accounts a on a.user_id = m.user_id
         where m.game = p_game and m.mode = p_mode and m.period = p_period
    ), mine as (
        select r.pos from ranked r where r.user_id = p_user
    ), picked as (
        select r.* from ranked r
         where r.pos <= p_top or r.pos between (select m.pos from mine m) - p_around and (select m.pos from mine m) + p_around
    ), shown as (
        select p.*, (select f.place from public.prizes f where f.user_id = p.user_id and f.piece = 'fundador' limit 1) as founder
          from picked p
    )
    select jsonb_build_object(
               'total', (select count(*) from ranked),
               'rows', coalesce((select jsonb_agg(jsonb_build_object(
                           'pos', s.pos, 'alias', s.alias, 'avatar', s.avatar, 'founder', s.founder,
                           'score', s.score, 'tie', s.tie, 'me', s.user_id is not distinct from p_user
                       ) order by s.pos) from shown s), '[]'::jsonb),
               'me', (select jsonb_build_object(
                           'pos', s.pos, 'alias', s.alias, 'avatar', s.avatar, 'founder', s.founder,
                           'score', s.score, 'tie', s.tie, 'me', true
                       ) from shown s where s.user_id = p_user)
           ) into v_result;
    return v_result;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- El perfil público de un alias: alias, imagen, Fundador, desde cuándo y su récord histórico en cada juego

create or replace function public.minigame_profile(p_secret text, p_alias_key text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid;
    v_result jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select a.user_id into v_user from public.accounts a where a.alias_key = p_alias_key;
    if v_user is null then
        return null;
    end if;
    select jsonb_build_object(
               'alias', a.alias,
               'avatar', a.avatar,
               'created_at', a.created_at,
               'founder', (select f.place from public.prizes f where f.user_id = a.user_id and f.piece = 'fundador' limit 1),
               'records', coalesce((select jsonb_agg(jsonb_build_object('game', m.game, 'mode', m.mode, 'score', m.score, 'tie', m.tie)
                                                     order by m.game, m.mode)
                                      from public.minigame_records m where m.user_id = a.user_id and m.period = 'all'), '[]'::jsonb)
           ) into v_result
      from public.accounts a
     where a.user_id = v_user;
    return v_result;
end;
$$;

revoke all on function public.minigame_record_save(text, uuid, uuid, text, text, integer, real, jsonb) from public;
revoke all on function public.minigame_top(text, text, text, text, uuid, integer, integer) from public;
revoke all on function public.minigame_profile(text, text) from public;
grant execute on function public.minigame_record_save(text, uuid, uuid, text, text, integer, real, jsonb) to anon, authenticated;
grant execute on function public.minigame_top(text, text, text, text, uuid, integer, integer) to anon, authenticated;
grant execute on function public.minigame_profile(text, text) to anon, authenticated;

-- El top histórico de un juego:
--   select a.alias, m.score, m.tie, m.achieved_at from public.minigame_records m join public.accounts a using (user_id)
--    where m.game = 'radar' and m.period = 'all' order by m.score desc, m.tie asc nulls last, m.achieved_at limit 20;
