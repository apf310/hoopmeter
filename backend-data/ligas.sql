-- =============================================================
-- Tarea 8.14: los retos de las ligas privadas, su clasificación y la liga abierta.
-- Ejecutar en Supabase > SQL Editor DESPUÉS de juegos.sql, cuentas.sql, porra.sql, quinteto.sql y ranking.sql (usa sus
-- tablas y `private.porra_days`, `private.quinteto_days` y `private.porra_jornada`). Volver a ejecutarlo no rompe nada.
--
-- Cada liga tiene 2 retos al día (las mismas reglas que `lib/liga-retos.ts`; los tests de `liga-retos.test.ts` fijan los
-- casos, y si cambia algo allí, aquí también):
--   - Rápido: ¿Más o menos?, 3×3 o Carrera oculta, rotando por días; cada liga empieza en un sitio de la rotación que sale
--     de su código (`private.league_rot`). Sus puntos son los de `account_results` (ya de 0 a 10).
--   - De noche: la Porra o el Quinteto, un día cada uno y el mismo en todas las ligas, pasados a 0-10 (la Porra: lo
--     acertado de 3 por partido acabado; el Quinteto: la valoración ÷ 12). Sin NBA esa noche, otro rápido.
-- Cuenta lo jugado desde el día en que entras en la liga ("si entras tarde, empiezas desde cero"), solo las partidas
-- empezadas con la sesión abierta (`ranked`). Mientras no hayas jugado el rápido de hoy, lo de hoy de los demás no suma
-- en lo que ves (solo se ve quién lo ha jugado): lo que sacaron diría lo difícil que es.
-- Spoilers: la Porra y el Quinteto, solo de las jornadas anteriores a `p_porra_before` (Niveles 1 y 2); null = al día.
--
-- Liga abierta: 20 de la misma liga del Reto (`tier`, 0 = Barrio … 7 = GOAT) en un mes ('YYYY-MM'); si no hay sitio en
-- una de tu liga, en una de la de al lado; si no, se abre otra. Al entrar en la de un mes nuevo, sales de la del mes
-- anterior. Solo alias, puntos y liga de cada uno: nunca ids. Todo PRIVADO (RLS sin policy) y con la clave del servidor.
-- =============================================================

-- Sitio de una liga en la rotación de los rápidos (0, 1 o 2): sale de su código, así que nunca cambia
create or replace function private.league_rot(p_code text) returns integer
language sql
immutable
set search_path = ''
as $$
    select get_byte(decode(md5(p_code), 'hex'), 0) % 3;
$$;
revoke all on function private.league_rot(text) from public, anon, authenticated;

-- Los 2 retos de una liga cada día entre dos fechas
create or replace function private.league_slots(p_code text, p_from date, p_to date)
returns table (day date, rapido text, noche text)
language sql
stable
security definer
set search_path = ''
as $$
    with days as (
        select d::date as day, (d::date - date '2026-01-05') as i
          from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    ), nba as (
        select distinct private.porra_jornada(g.game_datetime_utc) as day
          from public.games g
         where g.game_datetime_utc >= (p_from::timestamp at time zone 'America/New_York') - interval '1 day'
           and g.game_datetime_utc < ((p_to + 1)::timestamp at time zone 'America/New_York') + interval '1 day'
    )
    select d.day,
           (array['mas-o-menos', '3x3', 'carrera'])[(((d.i + private.league_rot(p_code)) % 3) + 3) % 3 + 1],
           case when n.day is not null then (array['porra', 'quinteto'])[(((d.i % 2) + 2) % 2) + 1]
                else (array['mas-o-menos', '3x3', 'carrera'])[(((d.i + private.league_rot(p_code) + 1) % 3) + 3) % 3 + 1] end
      from days d
      left join nba n on n.day = d.day;
$$;
revoke all on function private.league_slots(text, date, date) from public, anon, authenticated;

-- Puntos de cada miembro de una liga entre dos fechas (los 2 retos de cada día, de 0 a 10 cada uno). `p_viewer` = quien
-- mira: si aún no ha jugado el rápido de `p_today`, lo de hoy de los rápidos no suma (para nadie).
create or replace function private.league_points(
    p_league uuid, p_code text, p_from date, p_to date, p_today date, p_viewer uuid, p_porra_before date
) returns table (user_id uuid, points integer, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    with slots as materialized (
        select * from private.league_slots(p_code, p_from, p_to)
    ), members as materialized (
        -- El día del reto en que entró (cambian a las 7:00 de España)
        select m.user_id, ((m.joined_at at time zone 'Europe/Madrid') - interval '7 hours')::date as since
          from public.league_members m
         where m.league_id = p_league
    ), res as materialized (
        select r.user_id, r.day, r.game, r.points, r.claimed_at
          from public.account_results r
          join members m on m.user_id = r.user_id and r.day >= m.since
         where r.ranked and r.day between p_from and p_to
    ), viewer as (
        select exists (select 1 from res r join slots s on s.day = r.day and r.game = s.rapido where r.user_id = p_viewer and r.day = p_today) as rapido,
               exists (select 1 from res r join slots s on s.day = r.day and r.game = s.noche where r.user_id = p_viewer and r.day = p_today) as noche
    ), porra_games as (
        select private.porra_jornada(g.game_datetime_utc) as day, count(*)::integer as n
          from public.games g
         where g.status = 'Final' and g.home_score is not null and g.away_score is not null
           and g.game_datetime_utc >= (p_from::timestamp at time zone 'America/New_York') - interval '1 day'
           and g.game_datetime_utc < ((p_to + 1)::timestamp at time zone 'America/New_York') + interval '1 day'
         group by 1
    ), pts as (
        select r.user_id, least(10, r.points)::integer as points, r.claimed_at as at
          from res r join slots s on s.day = r.day and r.game = s.rapido
         where r.day <> p_today or (select v.rapido from viewer v)
        union all
        select r.user_id, least(10, r.points)::integer, r.claimed_at
          from res r join slots s on s.day = r.day and r.game = s.noche
         where r.day <> p_today or (select v.noche from viewer v)
        union all
        select q.user_id, least(10, round(10.0 * q.points / (3 * pg.n)))::integer, q.last_at
          from private.porra_days(p_from, p_to, p_porra_before) q
          join members m on m.user_id = q.user_id and q.day >= m.since
          join slots s on s.day = q.day and s.noche = 'porra'
          join porra_games pg on pg.day = q.day and pg.n > 0
        union all
        select q.user_id, least(10, round(q.points * 5 / 12.0))::integer, q.last_at
          from private.quinteto_days(p_from, p_to, p_porra_before) q
          join members m on m.user_id = q.user_id and q.day >= m.since
          join slots s on s.day = q.day and s.noche = 'quinteto'
    )
    select m.user_id, coalesce(sum(p.points), 0)::integer, max(p.at)
      from members m
      left join pts p on p.user_id = m.user_id
     group by m.user_id;
$$;
revoke all on function private.league_points(uuid, text, date, date, date, uuid, date) from public, anon, authenticated;

-- Quién ha hecho hoy cada reto (sin puntos): para las marcas de la tabla y lo tuyo de hoy
create or replace function private.league_today(p_league uuid, p_code text, p_today date)
returns table (user_id uuid, rapido boolean, noche boolean, rapido_points integer, noche_points integer)
language sql
stable
security definer
set search_path = ''
as $$
    with s as (select * from private.league_slots(p_code, p_today, p_today))
    select m.user_id,
           r1.points is not null,
           case (select s.noche from s)
               when 'porra' then exists (select 1 from public.porra_picks p where p.user_id = m.user_id and p.day = p_today)
               when 'quinteto' then exists (select 1 from public.quinteto_picks q where q.user_id = m.user_id and q.day = p_today)
               else r2.points is not null
           end,
           r1.points::integer,
           r2.points::integer
      from public.league_members m
      left join public.account_results r1 on r1.user_id = m.user_id and r1.day = p_today and r1.game = (select s.rapido from s) and r1.ranked
      left join public.account_results r2 on r2.user_id = m.user_id and r2.day = p_today and r2.game = (select s.noche from s) and r2.ranked
     where m.league_id = p_league;
$$;
revoke all on function private.league_today(uuid, text, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Lo que llama la web

-- La tabla de una liga en un periodo (hace falta ser miembro):
-- {status: 'ok', league: {code, name, members, kind, month}, slots: {rapido, noche}, mine: {rapido, noche, rapido_points, noche_points},
--  hidden, total, rows: [{pos, alias, points, elo, elo_season, seal, me, today}]}  (`today` = retos de hoy hechos, 0-2)
-- {status: 'not-found'|'not-member'}
create or replace function public.league_board(
    p_secret text, p_code text, p_user uuid, p_from date, p_to date, p_today date, p_porra_before date default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league public.leagues;
    v_result jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_from is null or p_to is null or p_today is null or p_to < p_from or p_to - p_from > 400 then
        raise exception 'Periodo no válido';
    end if;
    select * into v_league from public.leagues l where l.code = p_code;
    if not found then
        return jsonb_build_object('status', 'not-found');
    end if;
    if p_user is null or not exists (select 1 from public.league_members m where m.league_id = v_league.id and m.user_id = p_user) then
        return jsonb_build_object('status', 'not-member');
    end if;

    with pts as materialized (
        select * from private.league_points(v_league.id, v_league.code, p_from, p_to, p_today, p_user, p_porra_before)
    ), today as materialized (
        select * from private.league_today(v_league.id, v_league.code, p_today)
    ), ranked as (
        select p.user_id, p.points, a.alias, a.elo, a.elo_season, a.seal,
               row_number() over (order by p.points desc, p.last_at asc nulls last, a.alias_key asc) as pos
          from pts p
          join public.accounts a on a.user_id = p.user_id
    ), s as (
        select * from private.league_slots(v_league.code, p_today, p_today)
    )
    select jsonb_build_object(
               'status', 'ok',
               'league', jsonb_build_object('code', v_league.code, 'name', v_league.name, 'kind', v_league.kind, 'month', v_league.month,
                                            'members', (select count(*) from ranked)),
               'slots', (select jsonb_build_object('rapido', s.rapido, 'noche', s.noche) from s),
               'mine', (select jsonb_build_object('rapido', t.rapido, 'noche', t.noche, 'rapido_points', t.rapido_points, 'noche_points', t.noche_points)
                          from today t where t.user_id = p_user),
               'hidden', not coalesce((select t.rapido from today t where t.user_id = p_user), false),
               'total', (select count(*) from ranked),
               'rows', coalesce((select jsonb_agg(jsonb_build_object(
                           'pos', r.pos, 'alias', r.alias, 'points', r.points, 'elo', r.elo, 'elo_season', r.elo_season, 'seal', r.seal,
                           'me', r.user_id = p_user,
                           'today', (select (case when t.rapido then 1 else 0 end) + (case when t.noche then 1 else 0 end) from today t where t.user_id = r.user_id)
                       ) order by r.pos) from ranked r), '[]'::jsonb)
           ) into v_result;
    return v_result;
end;
$$;

-- Tus ligas (las abiertas, solo la de este mes), cada una con tu puesto y el líder en su periodo principal (la temporada
-- desde `p_season_from`; las abiertas, el mes desde `p_month_from`) y sus 2 retos de hoy con lo que ya has hecho:
-- [{code, name, kind, month, members, pos, points, leader, leader_points, slots: {rapido, noche}, mine: {rapido, noche}, joined_at}]
create or replace function public.league_list(
    p_secret text, p_user uuid, p_season_from date, p_month_from date, p_today date, p_porra_before date default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league record;
    v_out jsonb := '[]'::jsonb;
    v_row jsonb;
    v_from date;
begin
    perform private.gm_check_secret(p_secret);
    if p_season_from is null or p_month_from is null or p_today is null or p_today < p_season_from or p_today - p_season_from > 400 then
        raise exception 'Periodo no válido';
    end if;
    for v_league in
        select l.id, l.code, l.name, l.kind, l.month, m.joined_at
          from public.league_members m
          join public.leagues l on l.id = m.league_id
         where m.user_id = p_user
           and (l.kind = 'amigos' or l.month = to_char(p_today, 'YYYY-MM'))
         order by (l.kind = 'abierta') desc, m.joined_at desc
    loop
        v_from := case when v_league.kind = 'abierta' then p_month_from else p_season_from end;
        with pts as materialized (
            select * from private.league_points(v_league.id, v_league.code, v_from, p_today, p_today, p_user, p_porra_before)
        ), ranked as (
            select p.user_id, p.points, a.alias,
                   row_number() over (order by p.points desc, p.last_at asc nulls last, a.alias_key asc) as pos
              from pts p
              join public.accounts a on a.user_id = p.user_id
        ), s as (
            select * from private.league_slots(v_league.code, p_today, p_today)
        ), t as (
            select * from private.league_today(v_league.id, v_league.code, p_today) x where x.user_id = p_user
        )
        select jsonb_build_object(
                   'code', v_league.code, 'name', v_league.name, 'kind', v_league.kind, 'month', v_league.month, 'joined_at', v_league.joined_at,
                   'members', (select count(*) from ranked),
                   'pos', (select r.pos from ranked r where r.user_id = p_user),
                   'points', coalesce((select r.points from ranked r where r.user_id = p_user), 0),
                   'leader', (select r.alias from ranked r where r.pos = 1),
                   'leader_points', (select r.points from ranked r where r.pos = 1),
                   'slots', (select jsonb_build_object('rapido', s.rapido, 'noche', s.noche) from s),
                   'mine', (select jsonb_build_object('rapido', t.rapido, 'noche', t.noche) from t)
               ) into v_row;
        v_out := v_out || jsonb_build_array(v_row);
    end loop;
    return v_out;
end;
$$;

-- Entra en una liga abierta de este mes (`p_month`) de tu liga del Reto (`p_tier`); si no hay sitio, en una de la de al
-- lado; si tampoco, abre una nueva con `p_code` y `p_name` (los pone la web). Sales de las abiertas de otros meses.
-- {status: 'ok'|'already'|'limit'|'no-account'|'code-taken', code, name}
create or replace function public.league_open_join(p_secret text, p_user uuid, p_month text, p_tier integer, p_code text, p_name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_league public.leagues;
    v_id uuid;
begin
    perform private.gm_check_secret(p_secret);
    if p_month is null or p_month !~ '^\d{4}-\d{2}$' or p_tier is null or p_tier not between 0 and 7
       or p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{12}$' or p_name is null or char_length(p_name) not between 3 and 24 then
        raise exception 'Liga abierta no válida';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    -- Ya estás en una de este mes
    select l.* into v_league
      from public.league_members m join public.leagues l on l.id = m.league_id
     where m.user_id = p_user and l.kind = 'abierta' and l.month = p_month
     limit 1;
    if found then
        return jsonb_build_object('status', 'already', 'code', v_league.code, 'name', v_league.name);
    end if;
    -- Las de meses anteriores ya acabaron
    delete from public.league_members m
     using public.leagues l
     where l.id = m.league_id and m.user_id = p_user and l.kind = 'abierta' and l.month <> p_month;
    delete from public.leagues l
     where l.kind = 'abierta' and l.month <> p_month
       and not exists (select 1 from public.league_members m where m.league_id = l.id);

    perform pg_advisory_xact_lock(hashtext('league-limit:' || p_user::text));
    if (select count(*) from public.league_members m where m.user_id = p_user) >= 10 then
        return jsonb_build_object('status', 'limit');
    end if;
    -- Una de tu liga con sitio; si no, de la de al lado (la más llena primero, para que no queden ligas de uno)
    perform pg_advisory_xact_lock(hashtext('league-open:' || p_month));
    select l.* into v_league
      from public.leagues l
     where l.kind = 'abierta' and l.month = p_month and l.tier between p_tier - 1 and p_tier + 1
       and (select count(*) from public.league_members m where m.league_id = l.id) < 20
     order by (l.tier = p_tier) desc, (select count(*) from public.league_members m where m.league_id = l.id) desc, l.created_at
     limit 1;
    if not found then
        insert into public.leagues (code, name, created_by, kind, month, tier) values (p_code, p_name, p_user, 'abierta', p_month, p_tier)
            on conflict (code) do nothing
            returning * into v_league;
        if v_league.id is null then
            return jsonb_build_object('status', 'code-taken');
        end if;
    end if;
    insert into public.league_members (league_id, user_id) values (v_league.id, p_user) on conflict do nothing;
    return jsonb_build_object('status', 'ok', 'code', v_league.code, 'name', v_league.name);
end;
$$;

revoke all on function public.league_board(text, text, uuid, date, date, date, date) from public;
revoke all on function public.league_list(text, uuid, date, date, date, date) from public;
revoke all on function public.league_open_join(text, uuid, text, integer, text, text) from public;
grant execute on function public.league_board(text, text, uuid, date, date, date, date) to anon, authenticated;
grant execute on function public.league_list(text, uuid, date, date, date, date) to anon, authenticated;
grant execute on function public.league_open_join(text, uuid, text, integer, text, text) to anon, authenticated;

-- Las abiertas de este mes y cuántos hay en cada una:
--   select l.name, l.tier, count(m.*) from public.leagues l left join public.league_members m on m.league_id = l.id
--    where l.kind = 'abierta' and l.month = to_char(now(), 'YYYY-MM') group by l.id order by l.tier;
