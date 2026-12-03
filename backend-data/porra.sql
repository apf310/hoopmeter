-- =============================================================
-- Tarea 8.8: La Porra. Antes del salto inicial de cada partido de la jornada, ganador y franja de nota (8+, 5-7,9, <5).
-- Ejecutar en Supabase > SQL Editor DESPUÉS de juegos.sql y cuentas.sql y ANTES de ranking.sql y premios.sql (el ranking
-- suma sus puntos con `private.porra_days`). Volver a ejecutarlo no rompe nada.
--
-- Reglas (las mismas que `lib/porra.ts`):
--   - Se juega con cuenta. Cada partido se elige (y se cambia) hasta su hora de inicio, con la hora de la base de datos:
--     el reloj del dispositivo no cuenta. Un partido que ya no está "Scheduled" también está cerrado.
--   - Puntos: 2 por acertar el ganador y 1 por la franja de la nota, sin tope (los mismos que `pickPoints`). Cuentan para el
--     día del reto que coincide con la jornada (fecha de Nueva York): la noche del lunes suma en el lunes.
--   - Un partido aplazado a otra jornada no cuenta (la elección era para esa noche).
--   - Los porcentajes de la comunidad solo salen de aquí; la web los enseña al elegir (o al cerrarse el partido).
--   - Ganador y nota de cada partido solo salen con `p_outcomes` (la web lo pide en Nivel 3 o para jornadas anteriores a
--     la última empezada: la regla "antes de la jornada" de la Tarea 6.6). Los puntos del ranking, igual
--     (`p_porra_before` en ranking.sql).
--
-- PRIVADA (RLS sin policy) y con la clave del servidor (GM_DB_SECRET en Vercel): la web comprueba antes el token de la
-- sesión y pasa el id del usuario. Lo que sale de aquí: tus elecciones y los totales de cada partido; nunca las de nadie.
-- Las elecciones se guardan un año (la temporada del ranking las necesita) y se borran con la cuenta.
-- =============================================================

create table if not exists public.porra_picks (
    user_id    uuid not null references auth.users (id) on delete cascade,
    game_id    text not null references public.games (id) on delete cascade,
    day        date not null,                        -- la jornada (fecha de Nueva York) al elegir
    winner     integer,                              -- el equipo (id) o null si solo eligió la franja
    band       text check (band in ('alta', 'media', 'baja')),   -- 8+, 5-7,9, <5 (o null)
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id),
    constraint porra_picks_something check (winner is not null or band is not null)
);

create index if not exists porra_picks_game on public.porra_picks (game_id);
create index if not exists porra_picks_day on public.porra_picks (day, user_id);

alter table public.porra_picks enable row level security;     -- sin policy: nadie la lee ni escribe directamente

-- ---------------------------------------------------------------------------------------------------------
-- Ayudas

-- La jornada de un partido: su fecha en Nueva York (como `gameDayOf` en lib/game-day.ts)
create or replace function private.porra_jornada(p_at timestamptz) returns date
language sql
immutable
set search_path = ''
as $$
    select (p_at at time zone 'America/New_York')::date;
$$;
revoke all on function private.porra_jornada(timestamptz) from public, anon, authenticated;

-- La franja de una nota (los cortes de `getExcitementTone`: 8 y 5); null sin nota
create or replace function private.porra_band(p_score double precision) returns text
language sql
immutable
set search_path = ''
as $$
    select case when p_score is null then null when p_score >= 8 then 'alta' when p_score >= 5 then 'media' else 'baja' end;
$$;
revoke all on function private.porra_band(double precision) from public, anon, authenticated;

-- El ganador de un partido acabado (null si no lo está o si faltan los puntos)
create or replace function private.porra_winner(p_game public.games) returns integer
language sql
immutable
set search_path = ''
as $$
    select case
        when p_game.status <> 'Final' or p_game.home_score is null or p_game.away_score is null then null
        when p_game.home_score > p_game.away_score then p_game.home_team_id
        when p_game.away_score > p_game.home_score then p_game.away_team_id
    end;
$$;
revoke all on function private.porra_winner(public.games) from public, anon, authenticated;

-- Puntos de cada cuenta y jornada entre dos fechas, de los partidos ya acabados: 2 por el ganador y 1 por la franja.
-- `p_before` = solo las jornadas anteriores a esa (Niveles 1 y 2: "antes de la jornada"); null = todas.
create or replace function private.porra_days(p_from date, p_to date, p_before date)
returns table (user_id uuid, day date, points integer, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select p.user_id, p.day,
           sum(case when p.winner = private.porra_winner(g) then 2 else 0 end
             + case when p.band = private.porra_band(g.excitement_score) then 1 else 0 end)::integer,
           max(p.updated_at)
      from public.porra_picks p
      join public.games g on g.id = p.game_id
     where p.day between p_from and p_to
       and (p_before is null or p.day < p_before)
       and g.status = 'Final' and g.home_score is not null and g.away_score is not null
       and private.porra_jornada(g.game_datetime_utc) = p.day       -- aplazado a otra noche: no cuenta
     group by p.user_id, p.day;
$$;
revoke all on function private.porra_days(date, date, date) from public, anon, authenticated;

-- Lo que eligió la comunidad en un partido: {n, home, away, alta, media, baja}
create or replace function private.porra_counts(p_game text, p_day date) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'n', count(*),
        'home', count(*) filter (where p.winner = g.home_team_id),
        'away', count(*) filter (where p.winner = g.away_team_id),
        'alta', count(*) filter (where p.band = 'alta'),
        'media', count(*) filter (where p.band = 'media'),
        'baja', count(*) filter (where p.band = 'baja')
    )
      from public.porra_picks p
      join public.games g on g.id = p.game_id
     where p.game_id = p_game and p.day = p_day;
$$;
revoke all on function private.porra_counts(text, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Lo que llama la web

-- La porra de una jornada: {now, players, games: [{id, utc, home, away, closed, mine, counts, outcome}]}
--   `mine`    = {winner, band} de `p_user` (o null)
--   `counts`  = lo de la comunidad, solo si ya elegiste en ese partido o está cerrado (si no, null)
--   `outcome` = {winner, band} solo con `p_outcomes` y el partido acabado (lo pide la web en Nivel 3 o si la jornada ya
--               no destripa nada); `players` = cuántas cuentas han jugado esa jornada
create or replace function public.porra_day(p_secret text, p_user uuid, p_day date, p_outcomes boolean) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_from timestamptz;
begin
    perform private.gm_check_secret(p_secret);
    if p_day is null then
        raise exception 'Jornada no válida';
    end if;
    -- De 00:00 a 24:00 de Nueva York (con margen: la jornada exacta la dice `porra_jornada`)
    v_from := p_day::timestamp at time zone 'America/New_York';
    return jsonb_build_object(
        'now', now(),
        'players', (select count(distinct p.user_id) from public.porra_picks p where p.day = p_day),
        'games', coalesce((
            select jsonb_agg(jsonb_build_object(
                       'id', g.id,
                       'utc', g.game_datetime_utc,
                       'home', g.home_team_id,
                       'away', g.away_team_id,
                       'closed', x.closed,
                       'mine', case when m.user_id is null then null else jsonb_build_object('winner', m.winner, 'band', m.band) end,
                       'counts', case when x.closed or m.user_id is not null then private.porra_counts(g.id, p_day) end,
                       'outcome', case when p_outcomes and private.porra_winner(g) is not null
                                       then jsonb_build_object('winner', private.porra_winner(g), 'band', private.porra_band(g.excitement_score)) end
                   ) order by g.game_datetime_utc, g.id)
              from public.games g
              cross join lateral (select now() >= g.game_datetime_utc or g.status <> 'Scheduled' as closed) x
              left join public.porra_picks m on m.game_id = g.id and m.user_id = p_user and m.day = p_day
             where g.game_datetime_utc >= v_from - interval '2 hours' and g.game_datetime_utc < v_from + interval '26 hours'
               and private.porra_jornada(g.game_datetime_utc) = p_day
        ), '[]'::jsonb)
    );
end;
$$;

-- Elige (o cambia) un partido. Sin ganador ni franja, borra la elección.
-- {status: 'ok', mine, counts} | {status: 'closed'|'not-found'|'no-account'}
create or replace function public.porra_pick(p_secret text, p_user uuid, p_game text, p_winner integer, p_band text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_game public.games;
    v_day date;
begin
    perform private.gm_check_secret(p_secret);
    if p_user is null or p_game is null or (p_band is not null and p_band not in ('alta', 'media', 'baja')) then
        raise exception 'Elección no válida';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    -- Bloqueado mientras se guarda: si el partido cambia de hora a la vez, manda la hora nueva
    select * into v_game from public.games g where g.id = p_game for share;
    if not found then
        return jsonb_build_object('status', 'not-found');
    end if;
    -- El cierre, con la hora del servidor
    if now() >= v_game.game_datetime_utc or v_game.status <> 'Scheduled' then
        return jsonb_build_object('status', 'closed');
    end if;
    if p_winner is not null and p_winner not in (v_game.home_team_id, v_game.away_team_id) then
        raise exception 'Equipo no válido';
    end if;
    v_day := private.porra_jornada(v_game.game_datetime_utc);

    if p_winner is null and p_band is null then
        delete from public.porra_picks p where p.user_id = p_user and p.game_id = p_game;
    else
        insert into public.porra_picks (user_id, game_id, day, winner, band)
            values (p_user, p_game, v_day, p_winner, p_band)
            on conflict (user_id, game_id) do update
               set day = excluded.day, winner = excluded.winner, band = excluded.band, updated_at = now();
    end if;

    -- Las de hace más de un año ya no cuentan en ninguna temporada
    delete from public.porra_picks p where p.day < (now() at time zone 'America/New_York')::date - 400;

    return jsonb_build_object(
        'status', 'ok',
        'mine', case when p_winner is null and p_band is null then null else jsonb_build_object('winner', p_winner, 'band', p_band) end,
        'counts', private.porra_counts(p_game, v_day)
    );
end;
$$;

revoke all on function public.porra_day(text, uuid, date, boolean) from public;
revoke all on function public.porra_pick(text, uuid, text, integer, text) from public;
grant execute on function public.porra_day(text, uuid, date, boolean) to anon, authenticated;
grant execute on function public.porra_pick(text, uuid, text, integer, text) to anon, authenticated;

-- La porra de anoche, a mano (cuántos jugaron y cómo eligió la comunidad cada partido):
--   select g.id, count(*), count(*) filter (where p.winner = g.home_team_id) as local, count(*) filter (where p.band = 'alta') as ocho
--     from public.porra_picks p join public.games g on g.id = p.game_id
--    where p.day = (now() at time zone 'America/New_York')::date - 1 group by g.id;
