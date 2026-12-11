-- =============================================================
-- Tarea 8.6: ranking general y ligas privadas de los Juegos, con los mismos puntos (se juega una vez y cuenta en todas
-- partes). Tarea 8.13: el ranking general pasa a ser el de los puntos del Reto de la temporada (`ranking_puntos`, abajo);
-- `ranking_board` y los periodos quedan para las ligas privadas hasta la Tarea 8.14. Ejecutar en Supabase > SQL Editor DESPUÉS de juegos.sql, cuentas.sql, porra.sql (Tarea 8.8) y quinteto.sql
-- (Tarea 8.9), y antes de premios.sql (Tarea 8.7). Volver a ejecutarlo no rompe nada.
-- Tarea 8.18: la app ya solo usa `ranking_puntos` y `ranking_profile` (el ranking general). Las ligas privadas y abiertas,
-- la Porra y el Quinteto salen de la app, pero sus tablas y funciones se quedan aquí (sin borrar nada) para cuando vuelvan.
-- En el general, a igualdad de puntos va delante quien llegó antes a ellos (`accounts.elo_at`, cuentas.sql), no el alias.
-- Tarea 8.22: cada fila del general y el perfil llevan la imagen de la cuenta (`accounts.avatar`: nunca su id).
--
-- Qué puntúa: los resultados de `account_results` con `ranked` (partida empezada con la sesión de esa cuenta y apuntada
-- antes de que cierre su día: lo decide la web con el recibo). Los periodos los calcula la web (`lib/ranking.ts`) y
-- llegan como fechas: Hoy, Semana (de lunes a domingo), Mes y Temporada (desde el 1 de octubre: los 5 mejores días de
-- cada semana). Puntos de un día = los de sus tres retos más los de la Porra (Tarea 8.8, `porra.sql`) y el Quinteto
-- (Tarea 8.9, `quinteto.sql`) de esa noche.
-- Empates: menos tiempo de respuesta (el de ¿Más o menos?), después quien llegó antes y, por último, el alias.
--
-- Ligas privadas: por enlace, con un código secreto de 12 símbolos (60 bits) que genera la web. Ninguna función las lista:
-- solo se ven las tuyas o la del código que tienes. Como mucho 10 ligas por cuenta y 100 personas por liga. La que se queda
-- sin nadie se borra.
--
-- Todo es PRIVADO (RLS sin policy) y las funciones piden la clave del servidor (GM_DB_SECRET en Vercel): la web comprueba
-- antes el token de la sesión y pasa el id del usuario. Lo que sale de aquí es solo el alias, los puntos y el ELO de cada
-- uno: nunca el id, el email ni nada de Google. Spoilers: los retos no dependen de partidos, pero la Porra y el Quinteto
-- sí. Por eso cada tabla lleva `p_porra_before` (vale para los dos): en los Niveles 1 y 2 la web pasa la última jornada
-- empezada y los dos solo suman las anteriores ("antes de la jornada", como la clasificación); en el Nivel 3, null (al día).
-- =============================================================

create table if not exists public.leagues (
    id         uuid primary key default gen_random_uuid(),
    code       text not null unique,                 -- el secreto del enlace (`leagueCodeFrom` en lib/ranking.ts)
    name       text not null,                        -- comprobado por la web (`checkLeagueName`: sin insultos)
    created_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now(),
    constraint leagues_code_format check (code ~ '^[A-HJ-NP-Z2-9]{12}$'),
    constraint leagues_name_length check (char_length(name) between 3 and 24)
);

create table if not exists public.league_members (
    league_id uuid not null references public.leagues (id) on delete cascade,
    user_id   uuid not null references auth.users (id) on delete cascade,
    joined_at timestamptz not null default now(),
    primary key (league_id, user_id)
);

create index if not exists league_members_user on public.league_members (user_id);

-- Tarea 8.14: ligas de amigos o abiertas (estas, de un mes y de una liga del Reto: `ligas.sql`)
alter table public.leagues add column if not exists kind text not null default 'amigos';
alter table public.leagues drop constraint if exists leagues_kind;
alter table public.leagues add constraint leagues_kind check (kind in ('amigos', 'abierta'));
alter table public.leagues add column if not exists month text;      -- 'YYYY-MM' (solo las abiertas)
alter table public.leagues add column if not exists tier smallint;   -- liga del Reto de quien la abrió, 0-7 (solo las abiertas)
create index if not exists leagues_open on public.leagues (month, tier) where kind = 'abierta';

alter table public.leagues enable row level security;          -- sin policy: nadie las lee ni escribe directamente
alter table public.league_members enable row level security;

-- ---------------------------------------------------------------------------------------------------------
-- La tabla de un periodo

-- Tarea 8.8: todas llevan ahora `p_porra_before` (las de antes se quitan para que no haya dos; con null por defecto, la
-- web de antes sigue funcionando hasta que se publique la nueva)
drop function if exists public.ranking_board(text, date, date, boolean, text, uuid, integer, integer, integer);
drop function if exists public.ranking_profile(text, text, date, jsonb);
-- Tarea 8.13: el perfil lleva su puesto en el general por puntos (`p_season`)
drop function if exists public.ranking_profile(text, text, date, jsonb, date);
drop function if exists public.league_mine(text, uuid, date, date, boolean);
drop function if exists private.ranking_positions(date, date, boolean, uuid);
drop function if exists private.ranking_totals(date, date, boolean, uuid);

-- Lo que suma cada uno en un periodo: puntos, tiempo y cuándo llegó su último resultado. En una liga, todos sus
-- miembros (también quien aún no ha jugado, con 0 y `played` false). La Porra y el Quinteto, solo de las jornadas antes
-- de `p_porra_before` (null = todas).
create or replace function private.ranking_totals(p_from date, p_to date, p_best5 boolean, p_league uuid, p_porra_before date default null)
returns table (user_id uuid, points integer, ms bigint, last_at timestamptz, played boolean)
language sql
stable
security definer
set search_path = ''
as $$
    with days as (
        select x.user_id, x.day, sum(x.points)::integer as points, sum(x.ms)::bigint as ms, max(x.last_at) as last_at
          from (
              select r.user_id, r.day, r.points, r.total_ms::bigint as ms, r.claimed_at as last_at
                from public.account_results r
               where r.ranked and r.day between p_from and p_to
              union all
              select q.user_id, q.day, q.points, 0::bigint, q.last_at
                from private.porra_days(p_from, p_to, p_porra_before) q
              union all
              select q.user_id, q.day, q.points, 0::bigint, q.last_at
                from private.quinteto_days(p_from, p_to, p_porra_before) q
          ) x
         where p_league is null or x.user_id in (select m.user_id from public.league_members m where m.league_id = p_league)
         group by x.user_id, x.day
    ), counted as (
        -- En la temporada, los 5 mejores días de cada semana (de lunes a domingo)
        select d.*, row_number() over (partition by d.user_id, date_trunc('week', d.day) order by d.points desc, d.ms asc, d.day asc) as n
          from days d
    ), totals as (
        select c.user_id, sum(c.points)::integer as points, sum(c.ms)::bigint as ms, max(c.last_at) as last_at
          from counted c
         where not p_best5 or c.n <= 5
         group by c.user_id
    )
    select t.user_id, t.points, t.ms, t.last_at, true from totals t
    union all
    select m.user_id, 0, 0::bigint, null::timestamptz, false
      from public.league_members m
     where p_league is not null and m.league_id = p_league and not exists (select 1 from totals t where t.user_id = m.user_id);
$$;
revoke all on function private.ranking_totals(date, date, boolean, uuid, date) from public, anon, authenticated;

-- Cada uno con su puesto (sin empates: el tiempo y la llegada los deshacen)
create or replace function private.ranking_positions(p_from date, p_to date, p_best5 boolean, p_league uuid, p_porra_before date default null)
returns table (user_id uuid, pos bigint, points integer, played boolean)
language sql
stable
security definer
set search_path = ''
as $$
    select t.user_id,
           row_number() over (order by t.points desc, t.played desc, t.ms asc, t.last_at asc nulls last, a.alias_key asc) as pos,
           t.points, t.played
      from private.ranking_totals(p_from, p_to, p_best5, p_league, p_porra_before) t
      join public.accounts a on a.user_id = t.user_id;
$$;
revoke all on function private.ranking_positions(date, date, boolean, uuid, date) from public, anon, authenticated;

-- La tabla de un periodo (del general o de una liga): los `p_top` primeros, tu puesto con los `p_around` de alrededor y
-- tu puesto con lo de hasta ayer (para "has subido"), cuántos hay y, sin sesión, en qué puesto irías con `p_points`.
-- {status: 'ok', total, rows: [{pos, alias, points, elo, elo_season, seal, me}], me: {pos, points, prior}|null, as, league}
-- (`seal` = su mejor pieza, Tarea 8.7: la escribe premios.sql al repartir)
-- En una liga hace falta ser miembro: {status: 'not-member'|'not-found'}.
create or replace function public.ranking_board(
    p_secret text, p_from date, p_to date, p_best5 boolean, p_league text, p_user uuid, p_top integer, p_around integer, p_points integer,
    p_porra_before date default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league public.leagues;
    v_league_id uuid;
    v_members integer;
    v_result jsonb;
    v_prior bigint;
begin
    perform private.gm_check_secret(p_secret);
    if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
        raise exception 'Periodo no válido';
    end if;
    p_top := least(greatest(coalesce(p_top, 10), 1), 50);
    p_around := least(greatest(coalesce(p_around, 2), 0), 5);

    if p_league is not null then
        select * into v_league from public.leagues l where l.code = p_league;
        if not found then
            return jsonb_build_object('status', 'not-found');
        end if;
        if p_user is null or not exists (select 1 from public.league_members m where m.league_id = v_league.id and m.user_id = p_user) then
            return jsonb_build_object('status', 'not-member');
        end if;
        v_league_id := v_league.id;
        select count(*) into v_members from public.league_members m where m.league_id = v_league_id;
    end if;

    with ranked as materialized (
        select * from private.ranking_positions(p_from, p_to, p_best5, v_league_id, p_porra_before)
    ), mine as (
        select r.pos from ranked r where r.user_id = p_user and r.played
    ), picked as (
        select r.*, a.alias, a.elo, a.elo_season, a.seal
          from ranked r
          join public.accounts a on a.user_id = r.user_id
         where r.pos <= p_top or r.pos between (select m.pos from mine m) - p_around and (select m.pos from mine m) + p_around
    )
    select jsonb_build_object(
               'status', 'ok',
               'total', (select count(*) from ranked),
               'rows', coalesce((select jsonb_agg(jsonb_build_object(
                           'pos', p.pos, 'alias', p.alias, 'points', p.points, 'elo', p.elo, 'elo_season', p.elo_season, 'seal', p.seal,
                           'me', p.user_id is not distinct from p_user
                       ) order by p.pos) from picked p), '[]'::jsonb),
               'as', case when p_points is null then null else (select count(*) + 1 from ranked r where r.played and r.points > p_points) end,
               'me', (select jsonb_build_object('pos', r.pos, 'points', r.points) from ranked r where r.user_id = p_user and r.played)
           ) into v_result;

    -- Tu puesto con lo de hasta ayer, para "has subido" (en "Hoy" no hay ayer)
    if jsonb_typeof(v_result -> 'me') = 'object' and p_to > p_from then
        select r.pos into v_prior from private.ranking_positions(p_from, p_to - 1, p_best5, v_league_id, p_porra_before) r where r.user_id = p_user and r.played;
        v_result := jsonb_set(v_result, '{me,prior}', coalesce(to_jsonb(v_prior), 'null'::jsonb));
    end if;

    if v_league_id is not null then
        v_result := v_result || jsonb_build_object('league', jsonb_build_object('code', v_league.code, 'name', v_league.name, 'members', v_members));
    end if;
    return v_result;
end;
$$;

-- El perfil de un alias (al tocarlo en el ranking): {alias, created_at, elo, elo_season, days, places, place} o null.
-- `place` (Tarea 8.13) = su puesto en el general por los puntos del Reto de `p_season` ({pos, total}; null si no ha jugado
-- el Reto esta temporada).
-- `days` = los días que ha jugado algún reto en el último año (para su racha); `places` = su puesto en el general en cada
-- periodo de `p_periods` ([{id, from, to, best5}]): {id: {pos, points, total}} (sin puesto si no puntúa en él).
create or replace function public.ranking_profile(
    p_secret text, p_alias_key text, p_today date, p_periods jsonb, p_porra_before date default null, p_season integer default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account public.accounts;
    v_places jsonb := '{}'::jsonb;
    v_period jsonb;
    v_from date;
    v_to date;
    v_place jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_today is null or jsonb_typeof(p_periods) is distinct from 'array' or jsonb_array_length(p_periods) > 4 then
        raise exception 'Perfil no válido';
    end if;
    select * into v_account from public.accounts a where a.alias_key = p_alias_key;
    if not found then
        return null;
    end if;

    for v_period in select value from jsonb_array_elements(p_periods) loop
        v_from := (v_period ->> 'from')::date;
        v_to := (v_period ->> 'to')::date;
        if v_from is null or v_to is null or v_to < v_from or v_to - v_from > 400 then
            raise exception 'Periodo no válido';
        end if;
        with ranked as materialized (
            select * from private.ranking_positions(v_from, v_to, coalesce((v_period ->> 'best5')::boolean, false), null, p_porra_before)
        )
        select jsonb_build_object(
                   'total', (select count(*) from ranked),
                   'pos', (select r.pos from ranked r where r.user_id = v_account.user_id),
                   'points', coalesce((select r.points from ranked r where r.user_id = v_account.user_id), 0)
               ) into v_place;
        v_places := v_places || jsonb_build_object(v_period ->> 'id', v_place);
    end loop;

    return jsonb_build_object(
        'alias', v_account.alias,
        'avatar', v_account.avatar,
        'created_at', v_account.created_at,
        'elo', v_account.elo,
        'elo_season', v_account.elo_season,
        'days', coalesce((
            select jsonb_agg(d.day order by d.day)
              from (select distinct r.day from public.account_results r
                     where r.user_id = v_account.user_id and r.day > p_today - 400 and r.day <= p_today) d
        ), '[]'::jsonb),
        'places', v_places,
        'place', case when p_season is null or v_account.elo_season is distinct from p_season then null else jsonb_build_object(
            'pos', (select count(*) + 1 from public.accounts a
                     where a.elo_season = p_season
                       and (a.elo > v_account.elo
                            or (a.elo = v_account.elo and (a.elo_at < v_account.elo_at
                                                            or (a.elo_at = v_account.elo_at and a.alias_key < v_account.alias_key))))),
            'total', (select count(*) from public.accounts a where a.elo_season = p_season)
        ) end
    );
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Tarea 8.13: el ranking general, por los puntos del Reto

-- Tarea 8.18: con el desempate (quien llegó antes)
drop index if exists public.accounts_reto_points;
create index if not exists accounts_reto_rank on public.accounts (elo_season, elo desc, elo_at);

-- Los puntos del Reto de la temporada `p_season` de cada cuenta (`accounts.elo`, que guarda la web con `account_set_elo`
-- al apuntar cada resultado; `elo_season` = la temporada de su último Reto). Quien aún no ha jugado el Reto esta temporada
-- no sale. A igualdad de puntos, va delante quien llegó antes a ellos (Tarea 8.18: `elo_at`; el alias, solo si llegaron en
-- el mismo instante). Los `p_top` primeros y tu puesto con los `p_around` de alrededor; sin sesión, en qué puesto irías
-- con `p_points` (detrás de los que ya tienen esos puntos: llegarías ahora).
-- {total, rows: [{pos, alias, points, elo, elo_season, seal, me}], me: {pos, points}|null, as}
create or replace function public.ranking_puntos(p_secret text, p_season integer, p_user uuid, p_top integer, p_around integer, p_points integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_result jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_season is null or p_season < 2000 or p_season > 3000 then
        raise exception 'Temporada no válida';
    end if;
    p_top := least(greatest(coalesce(p_top, 10), 1), 50);
    p_around := least(greatest(coalesce(p_around, 2), 0), 5);

    with ranked as materialized (
        select a.user_id, a.alias, a.elo, a.elo_season, a.seal, a.avatar,
               row_number() over (order by a.elo desc, a.elo_at asc, a.alias_key asc) as pos
          from public.accounts a
         where a.elo_season = p_season
    ), mine as (
        select r.pos from ranked r where r.user_id = p_user
    ), picked as (
        select r.* from ranked r
         where r.pos <= p_top or r.pos between (select m.pos from mine m) - p_around and (select m.pos from mine m) + p_around
    )
    select jsonb_build_object(
               'total', (select count(*) from ranked),
               'rows', coalesce((select jsonb_agg(jsonb_build_object(
                           'pos', p.pos, 'alias', p.alias, 'points', p.elo, 'elo', p.elo, 'elo_season', p.elo_season, 'seal', p.seal,
                           'avatar', p.avatar,
                           'me', p.user_id is not distinct from p_user
                       ) order by p.pos) from picked p), '[]'::jsonb),
               'as', case when p_points is null then null else (select count(*) + 1 from ranked r where r.elo >= p_points) end,
               'me', (select jsonb_build_object('pos', r.pos, 'points', r.elo) from ranked r where r.user_id = p_user)
           ) into v_result;
    return v_result;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Ligas

-- Crea una liga (el creador entra en ella). {status: 'ok'|'limit'|'no-account'|'code-taken'}
create or replace function public.league_create(p_secret text, p_user uuid, p_name text, p_code text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id uuid;
begin
    perform private.gm_check_secret(p_secret);
    if p_name is null or char_length(p_name) not between 3 and 24 or p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{12}$' then
        raise exception 'Liga no válida';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    -- Las que se quedaron sin nadie al borrarse cuentas
    delete from public.leagues l where l.created_at < now() - interval '1 day'
       and not exists (select 1 from public.league_members m where m.league_id = l.id);

    perform pg_advisory_xact_lock(hashtext('league-limit:' || p_user::text));
    if (select count(*) from public.league_members m where m.user_id = p_user) >= 10 then
        return jsonb_build_object('status', 'limit');
    end if;
    insert into public.leagues (code, name, created_by) values (p_code, p_name, p_user)
        on conflict (code) do nothing
        returning id into v_id;
    if v_id is null then
        return jsonb_build_object('status', 'code-taken');
    end if;
    insert into public.league_members (league_id, user_id) values (v_id, p_user);
    return jsonb_build_object('status', 'ok', 'code', p_code, 'name', p_name);
end;
$$;

-- Entra en una liga con su código. {status: 'ok'|'already'|'full'|'limit'|'not-found'|'no-account', name}
create or replace function public.league_join(p_secret text, p_user uuid, p_code text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league public.leagues;
begin
    perform private.gm_check_secret(p_secret);
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    -- Bloqueada mientras entra: dos a la vez no pasan del tope
    select * into v_league from public.leagues l where l.code = p_code for update;
    if not found then
        return jsonb_build_object('status', 'not-found');
    end if;
    if exists (select 1 from public.league_members m where m.league_id = v_league.id and m.user_id = p_user) then
        return jsonb_build_object('status', 'already', 'name', v_league.name);
    end if;
    -- Tarea 8.14: a las abiertas solo se entra con "Entrar en una liga abierta" (`league_open_join`, de tu nivel)
    if v_league.kind = 'abierta' then
        return jsonb_build_object('status', 'not-found');
    end if;
    if (select count(*) from public.league_members m where m.league_id = v_league.id) >= 100 then
        return jsonb_build_object('status', 'full', 'name', v_league.name);
    end if;
    perform pg_advisory_xact_lock(hashtext('league-limit:' || p_user::text));
    if (select count(*) from public.league_members m where m.user_id = p_user) >= 10 then
        return jsonb_build_object('status', 'limit', 'name', v_league.name);
    end if;
    insert into public.league_members (league_id, user_id) values (v_league.id, p_user) on conflict do nothing;
    return jsonb_build_object('status', 'ok', 'name', v_league.name);
end;
$$;

-- Sale de una liga; si se queda sin nadie, se borra. {status: 'ok'|'not-member'}
create or replace function public.league_leave(p_secret text, p_user uuid, p_code text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id uuid;
begin
    perform private.gm_check_secret(p_secret);
    select l.id into v_id from public.leagues l where l.code = p_code for update;
    delete from public.league_members m where m.league_id = v_id and m.user_id = p_user;
    if not found then
        return jsonb_build_object('status', 'not-member');
    end if;
    delete from public.leagues l where l.id = v_id and not exists (select 1 from public.league_members m where m.league_id = v_id);
    return jsonb_build_object('status', 'ok');
end;
$$;

-- Lo que ve quien tiene el enlace antes de entrar: {name, members} o null
create or replace function public.league_info(p_secret text, p_code text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_info jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select jsonb_build_object('name', l.name, 'members', (select count(*) from public.league_members m where m.league_id = l.id)) into v_info
      from public.leagues l
     where l.code = p_code;
    return v_info;
end;
$$;

-- Tus ligas, cada una con tu puesto y el líder en el periodo dado:
-- [{code, name, members, pos, points, leader, leader_points, joined_at}], de la más reciente a la más antigua
create or replace function public.league_mine(p_secret text, p_user uuid, p_from date, p_to date, p_best5 boolean, p_porra_before date default null) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league record;
    v_out jsonb := '[]'::jsonb;
    v_row jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then
        raise exception 'Periodo no válido';
    end if;
    for v_league in
        select l.id, l.code, l.name, m.joined_at
          from public.league_members m
          join public.leagues l on l.id = m.league_id
         where m.user_id = p_user
         order by m.joined_at desc
    loop
        with ranked as materialized (
            select * from private.ranking_positions(p_from, p_to, p_best5, v_league.id, p_porra_before)
        )
        select jsonb_build_object(
                   'code', v_league.code, 'name', v_league.name, 'joined_at', v_league.joined_at,
                   'members', (select count(*) from ranked),
                   'pos', (select r.pos from ranked r where r.user_id = p_user and r.played),
                   'points', coalesce((select r.points from ranked r where r.user_id = p_user), 0),
                   'leader', (select a.alias from ranked r join public.accounts a on a.user_id = r.user_id where r.pos = 1 and r.played),
                   'leader_points', (select r.points from ranked r where r.pos = 1 and r.played)
               ) into v_row;
        v_out := v_out || jsonb_build_array(v_row);
    end loop;
    return v_out;
end;
$$;

revoke all on function public.ranking_board(text, date, date, boolean, text, uuid, integer, integer, integer, date) from public;
revoke all on function public.ranking_profile(text, text, date, jsonb, date, integer) from public;
revoke all on function public.ranking_puntos(text, integer, uuid, integer, integer, integer) from public;
revoke all on function public.league_create(text, uuid, text, text) from public;
revoke all on function public.league_join(text, uuid, text) from public;
revoke all on function public.league_leave(text, uuid, text) from public;
revoke all on function public.league_info(text, text) from public;
revoke all on function public.league_mine(text, uuid, date, date, boolean, date) from public;
grant execute on function public.ranking_board(text, date, date, boolean, text, uuid, integer, integer, integer, date) to anon, authenticated;
grant execute on function public.ranking_profile(text, text, date, jsonb, date, integer) to anon, authenticated;
grant execute on function public.ranking_puntos(text, integer, uuid, integer, integer, integer) to anon, authenticated;
grant execute on function public.league_create(text, uuid, text, text) to anon, authenticated;
grant execute on function public.league_join(text, uuid, text) to anon, authenticated;
grant execute on function public.league_leave(text, uuid, text) to anon, authenticated;
grant execute on function public.league_info(text, text) to anon, authenticated;
grant execute on function public.league_mine(text, uuid, date, date, boolean, date) to anon, authenticated;

-- El ranking del mes, a mano:
--   select a.alias, sum(r.points) as puntos, sum(r.total_ms) / 1000 as segundos
--     from public.account_results r join public.accounts a on a.user_id = r.user_id
--    where r.ranked and r.day >= date_trunc('month', now() at time zone 'Europe/Madrid')::date
--    group by a.alias order by puntos desc, segundos limit 20;
-- Ligas y cuántos son:
--   select l.name, l.created_at, count(m.*) from public.leagues l left join public.league_members m on m.league_id = l.id group by l.id;
