-- =============================================================
-- Tarea 8.9: El Quinteto de 160 M$. Cinco jugadores que juegan esa noche (2 exteriores, 2 aleros y 1 pívot) con sus
-- salarios reales sin pasar de 160 M$, y un sexto hombre de hasta 15 M$ que entra si uno de los cinco no juega.
-- Ejecutar en Supabase > SQL Editor DESPUÉS de porra.sql (usa `private.porra_jornada`) y ANTES de ranking.sql y
-- premios.sql (el ranking suma sus puntos con `private.quinteto_days`). Volver a ejecutarlo no rompe nada.
--
-- Reglas (las mismas que `lib/quinteto.ts`):
--   - Se juega con cuenta. El quinteto entero se puede cambiar hasta el primer salto inicial de la jornada (fecha de Nueva
--     York), con la hora de la base de datos: el reloj del dispositivo no cuenta. Si algún partido de la jornada ya no está
--     "Scheduled", también está cerrado.
--   - Solo jugadores en activo de un equipo que juega esa jornada y con contrato con cifra (`salary_current`): los
--     `pending` no se pueden fichar. Posición de la NBA: G = exterior, F = alero, C = pívot; G-F o F-C valen para las dos.
--     Se guarda el salario, el equipo y el partido de cuando se fichó.
--   - Puntos: la valoración de los cinco (PTS + REB + AST + ROB + TAP − tiros de campo y libres fallados − pérdidas, de
--     `player_game_stats`) y, en el ranking, 1 punto por cada 5 (división entera, nunca negativa). Si uno de los cinco no
--     juega (su partido ya tiene el boxscore guardado y él no sale, o se aplazó a otra noche), el sexto suma su valoración.
--     Cuentan para el día del reto que coincide con la jornada, como la Porra.
--   - Cómo les fue a los elegidos solo sale con `p_outcomes` (la web lo pide en Nivel 3 o para jornadas anteriores a la
--     última empezada: "antes de la jornada", Tarea 6.6). Los puntos del ranking, igual (`p_porra_before` en ranking.sql
--     vale para la Porra y para el Quinteto).
--
-- PRIVADA (RLS sin policy) y con la clave del servidor (GM_DB_SECRET en Vercel): la web comprueba antes el token de la
-- sesión y pasa el id del usuario. Lo que sale de aquí: tu quinteto y cuántos quintetos hay; nunca los de nadie.
-- Se guardan un año (la temporada del ranking los necesita) y se borran con la cuenta.
-- =============================================================

create table if not exists public.quinteto_picks (
    user_id    uuid not null references auth.users (id) on delete cascade,
    day        date not null,                        -- la jornada (fecha de Nueva York)
    slot       smallint not null check (slot between 0 and 5),   -- 0-1 exteriores, 2-3 aleros, 4 pívot, 5 sexto hombre
    player_id  integer not null,
    team_id    integer not null,                     -- su equipo al ficharlo
    game_id    text not null references public.games (id) on delete cascade,
    salary     bigint not null check (salary > 0),   -- su salario al ficharlo
    updated_at timestamptz not null default now(),
    primary key (user_id, day, slot),
    unique (user_id, day, player_id)
);

create index if not exists quinteto_picks_day on public.quinteto_picks (day, user_id);
create index if not exists quinteto_picks_game on public.quinteto_picks (game_id);

alter table public.quinteto_picks enable row level security;   -- sin policy: nadie la lee ni escribe directamente

-- ---------------------------------------------------------------------------------------------------------
-- Ayudas

-- Para qué huecos vale una posición de la NBA ("G", "F-C", "Guard-Forward"…): {ext, ale, piv}
create or replace function private.quinteto_roles(p_position text) returns text[]
language sql
immutable
set search_path = ''
as $$
    select coalesce(array_agg(distinct r.role order by r.role), '{}')
      from unnest(string_to_array(upper(coalesce(p_position, '')), '-')) as x(part)
      cross join lateral (select case trim(x.part)
                                     when 'G' then 'ext' when 'GUARD' then 'ext'
                                     when 'F' then 'ale' when 'FORWARD' then 'ale'
                                     when 'C' then 'piv' when 'CENTER' then 'piv'
                                 end as role) r
     where r.role is not null;
$$;
revoke all on function private.quinteto_roles(text) from public, anon, authenticated;

-- El rol de cada hueco (el sexto, cualquiera: null)
create or replace function private.quinteto_slot_role(p_slot integer) returns text
language sql
immutable
set search_path = ''
as $$
    select case when p_slot in (0, 1) then 'ext' when p_slot in (2, 3) then 'ale' when p_slot = 4 then 'piv' end;
$$;
revoke all on function private.quinteto_slot_role(integer) from public, anon, authenticated;

-- Cierre de una jornada: el primer salto inicial (null sin partidos) y si ya está cerrada
create or replace function private.quinteto_lock(p_day date, out lock_at timestamptz, out closed boolean)
language sql
stable
security definer
set search_path = ''
as $$
    select min(g.game_datetime_utc),
           coalesce(now() >= min(g.game_datetime_utc) or bool_or(g.status <> 'Scheduled'), true)
      from public.games g
     where g.game_datetime_utc >= (p_day::timestamp at time zone 'America/New_York') - interval '2 hours'
       and g.game_datetime_utc < (p_day::timestamp at time zone 'America/New_York') + interval '26 hours'
       and private.porra_jornada(g.game_datetime_utc) = p_day;
$$;
revoke all on function private.quinteto_lock(date) from public, anon, authenticated;

-- Cómo le fue a cada elegido entre dos fechas: 'played' (con su valoración y su línea), 'dnp' (su partido tiene el
-- boxscore guardado y él no sale, o se aplazó a otra jornada) o 'pending'. `p_before` = solo las jornadas anteriores a
-- esa (Niveles 1 y 2: "antes de la jornada"); null = todas.
create or replace function private.quinteto_lines(p_from date, p_to date, p_before date)
returns table (user_id uuid, day date, slot smallint, player_id integer, status text, val integer, line jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select p.user_id, p.day, p.slot, p.player_id,
           case
               when s.id is not null then 'played'
               when private.porra_jornada(g.game_datetime_utc) <> p.day then 'dnp'           -- aplazado a otra noche
               when exists (select 1 from public.player_game_stats b where b.game_id = g.id) then 'dnp'   -- boxscore sin él
               else 'pending'
           end,
           case when s.id is not null
                then s.pts + s.reb + s.ast + s.stl + s.blk - (s.fga - s.fgm) - (s.fta - s.ftm) - s.tov end,
           case when s.id is not null
                then jsonb_build_object('pts', s.pts, 'reb', s.reb, 'ast', s.ast, 'stl', s.stl, 'blk', s.blk, 'tov', s.tov,
                                        'fgm', s.fgm, 'fga', s.fga, 'ftm', s.ftm, 'fta', s.fta, 'sec', round(s.seconds)) end,
           p.updated_at
      from public.quinteto_picks p
      join public.games g on g.id = p.game_id
      left join public.player_game_stats s on s.game_id = p.game_id and s.player_id = p.player_id and s.seconds > 0
     where p.day between p_from and p_to
       and (p_before is null or p.day < p_before);
$$;
revoke all on function private.quinteto_lines(date, date, date) from public, anon, authenticated;

-- Puntos de cada cuenta y jornada entre dos fechas: la valoración de los cinco que jugaron más la del sexto si alguno de
-- los cinco no jugó, entre 5 (los mismos que `nightScore` en lib/quinteto.ts). Solo las cuentas con algo ya jugado.
create or replace function private.quinteto_days(p_from date, p_to date, p_before date)
returns table (user_id uuid, day date, points integer, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
    select l.user_id, l.day,
           (greatest(
                coalesce(sum(l.val) filter (where l.slot < 5 and l.status = 'played'), 0)
              + case when bool_or(l.slot < 5 and l.status = 'dnp')
                     then coalesce(max(l.val) filter (where l.slot = 5 and l.status = 'played'), 0) else 0 end,
                0) / 5)::integer,
           max(l.updated_at)
      from private.quinteto_lines(p_from, p_to, p_before) l
     group by l.user_id, l.day
    having bool_or(l.status = 'played');
$$;
revoke all on function private.quinteto_days(date, date, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Lo que llama la web

-- El quinteto de una jornada: {now, lock_at, closed, players, picks: [{slot, id, name, team, position, salary}], lines}
--   `players` = cuántos quintetos hay esa jornada
--   `lines`   = {id: {status, pts, reb…, sec}} de tus elegidos, solo con `p_outcomes` (si no, null)
create or replace function public.quinteto_day(p_secret text, p_user uuid, p_day date, p_outcomes boolean) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_lock record;
begin
    perform private.gm_check_secret(p_secret);
    if p_day is null then
        raise exception 'Jornada no válida';
    end if;
    select * into v_lock from private.quinteto_lock(p_day);
    return jsonb_build_object(
        'now', now(),
        'lock_at', v_lock.lock_at,
        'closed', v_lock.closed,
        'players', (select count(distinct q.user_id) from public.quinteto_picks q where q.day = p_day),
        'picks', coalesce((
            select jsonb_agg(jsonb_build_object('slot', q.slot, 'id', q.player_id, 'name', pl.full_name, 'team', q.team_id,
                                                'position', pl.position, 'salary', q.salary) order by q.slot)
              from public.quinteto_picks q
              left join public.players pl on pl.id = q.player_id
             where q.user_id = p_user and q.day = p_day
        ), '[]'::jsonb),
        'lines', case when p_outcomes and p_user is not null then coalesce((
            select jsonb_object_agg(l.player_id::text, coalesce(l.line, '{}'::jsonb) || jsonb_build_object('status', l.status))
              from private.quinteto_lines(p_day, p_day, null) l
             where l.user_id = p_user
        ), '{}'::jsonb) end
    );
end;
$$;

-- Guarda el quinteto entero (seis huecos con el id o null; todo null lo borra). Lo valida aquí: cierre, jugadores de esa
-- noche con contrato con cifra, posiciones, sin repetir, 160 M$ los cinco y 15 M$ el sexto.
-- {status: 'ok', picks} | {status: 'closed'|'no-account'|'invalid', reason}
create or replace function public.quinteto_save(p_secret text, p_user uuid, p_day date, p_players integer[]) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_lock record;
    v_rows jsonb;
    v_count integer;
    v_total bigint;
begin
    perform private.gm_check_secret(p_secret);
    if p_user is null or p_day is null or p_players is null or coalesce(array_length(p_players, 1), 0) <> 6 then
        raise exception 'Quinteto no válido';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return jsonb_build_object('status', 'no-account');
    end if;
    -- Un guardado a la vez por cuenta (dos pestañas a la vez no se mezclan)
    perform pg_advisory_xact_lock(hashtext('quinteto:' || p_user::text));

    -- El cierre, con la hora del servidor
    select * into v_lock from private.quinteto_lock(p_day);
    if v_lock.lock_at is null or v_lock.closed then
        return jsonb_build_object('status', 'closed');
    end if;

    -- Cada elegido con su partido de esa jornada, su salario y si vale para el hueco
    with wanted as (
        select (w.ord - 1)::smallint as slot, w.id
          from unnest(p_players) with ordinality as w(id, ord)
         where w.id is not null
    ), resolved as (
        select w.slot, w.id, pl.team_id, c.salary_current as salary,
               (select g.id from public.games g
                 where (g.home_team_id = pl.team_id or g.away_team_id = pl.team_id)
                   and g.game_datetime_utc >= v_lock.lock_at and g.game_datetime_utc < v_lock.lock_at + interval '26 hours'
                   and private.porra_jornada(g.game_datetime_utc) = p_day
                 order by g.game_datetime_utc limit 1) as game_id,
               w.slot = 5 or private.quinteto_slot_role(w.slot) = any (private.quinteto_roles(pl.position)) as fits
          from wanted w
          left join public.players pl on pl.id = w.id and pl.is_active and pl.team_id is not null
          left join public.player_contracts c on c.player_id = w.id and c.status <> 'pending' and c.salary_current > 0
    )
    select jsonb_agg(to_jsonb(r) order by r.slot), count(*),
           coalesce(sum(r.salary) filter (where r.slot < 5), 0)
      into v_rows, v_count, v_total
      from resolved r;

    if v_count > 0 then
        if exists (select 1 from jsonb_to_recordset(v_rows) as r(id integer, team_id integer, salary bigint, game_id text)
                    where r.team_id is null or r.salary is null or r.game_id is null) then
            return jsonb_build_object('status', 'invalid', 'reason', 'unknown');
        end if;
        if exists (select 1 from jsonb_to_recordset(v_rows) as r(fits boolean) where not r.fits) then
            return jsonb_build_object('status', 'invalid', 'reason', 'position');
        end if;
        if (select count(distinct r.id) from jsonb_to_recordset(v_rows) as r(id integer)) <> v_count then
            return jsonb_build_object('status', 'invalid', 'reason', 'repeated');
        end if;
        if exists (select 1 from jsonb_to_recordset(v_rows) as r(slot smallint, salary bigint) where r.slot = 5 and r.salary > 15000000) then
            return jsonb_build_object('status', 'invalid', 'reason', 'sixth-cap');
        end if;
        if v_total > 160000000 then
            return jsonb_build_object('status', 'invalid', 'reason', 'cap');
        end if;
    end if;

    delete from public.quinteto_picks q where q.user_id = p_user and q.day = p_day;
    if v_count > 0 then
        insert into public.quinteto_picks (user_id, day, slot, player_id, team_id, game_id, salary)
        select p_user, p_day, r.slot, r.id, r.team_id, r.game_id, r.salary
          from jsonb_to_recordset(v_rows) as r(slot smallint, id integer, team_id integer, game_id text, salary bigint);
    end if;

    -- Los de hace más de un año ya no cuentan en ninguna temporada
    delete from public.quinteto_picks q where q.day < (now() at time zone 'America/New_York')::date - 400;

    return jsonb_build_object('status', 'ok', 'picks', coalesce((
        select jsonb_agg(jsonb_build_object('slot', q.slot, 'id', q.player_id, 'name', pl.full_name, 'team', q.team_id,
                                            'position', pl.position, 'salary', q.salary) order by q.slot)
          from public.quinteto_picks q
          left join public.players pl on pl.id = q.player_id
         where q.user_id = p_user and q.day = p_day
    ), '[]'::jsonb));
end;
$$;

revoke all on function public.quinteto_day(text, uuid, date, boolean) from public;
revoke all on function public.quinteto_save(text, uuid, date, integer[]) from public;
grant execute on function public.quinteto_day(text, uuid, date, boolean) to anon, authenticated;
grant execute on function public.quinteto_save(text, uuid, date, integer[]) to anon, authenticated;

-- Los quintetos de anoche, a mano (cuántos hay y los más fichados):
--   select q.player_id, p.full_name, count(*) from public.quinteto_picks q join public.players p on p.id = q.player_id
--    where q.day = (now() at time zone 'America/New_York')::date - 1 and q.slot < 5 group by 1, 2 order by 3 desc limit 10;
