-- =============================================================
-- Tarea 8.7: premios de los Juegos. Piezas 3D propias e irrepetibles (`components/prizes/`), con el alias y la fecha
-- grabados y el dibujo sacado de los resultados de quien la gana. Rehecho en la Tarea 8.15 (fuera el Pulso y el Prisma;
-- el Parqué y la Espiral con los puntos de las ligas y del Reto; entra la cancha). Ejecutar en Supabase > SQL Editor
-- DESPUÉS de juegos.sql, cuentas.sql, porra.sql, quinteto.sql, ranking.sql y ligas.sql (usa sus tablas y
-- `private.league_points`). Volver a ejecutarlo no rompe nada.
--
--   Parqué     semana     el campeón de la semana de cada liga privada de 5 o más (también las abiertas)
--   Espiral    temporada  el podio del ranking general (puntos del Reto; la de oro, una sola en todo Hoopmeter) y el
--                         campeón de la temporada de cada liga con amigos de 5 o más
--
-- Tarea 8.18: fuera de la app las ligas privadas y abiertas: **el Parqué y la Espiral de liga ya no se reparten** (los ya
-- ganados se quedan). La Espiral del general, la cancha, Fundador y Constancia, igual. El podio, como el ranking: a
-- igualdad de puntos, quien llegó antes a ellos (`reto_seasons.updated_at`).
--   Cancha     liga       el diorama de una liga del Reto, la primera vez que llegas a ella en cada temporada (la da la
--                         web al apuntar el resultado: `keepLigaPrizes`)
--   Fundador   lanzamiento las 500 primeras cuentas, numeradas por orden de alta
--   Constancia racha      30 y 100 días seguidos, una vez por temporada cada una (la da la web: `keepStreakPrizes`)
--
-- Tarea 8B.1 (17-dic-2026): Juegos sale de la app y pasa al portal de Minijuegos, en modo libre y sin el Reto diario:
-- **la Espiral, la cancha y la Constancia ya no se reparten** (la web ya no llama a `prize_grant_cancha`,
-- `reto_seasons_save` ni `prize_grant_streak`, que se quedan por si vuelven). Solo sigue Fundador (va con las cuentas).
-- Lo ganado se queda y se sigue viendo en la cuenta. No se borra ninguna tabla.
--
-- Reglas (las mismas que `lib/prizes.ts`):
--   - Las ligas puntúan como su tabla (`private.league_points`, Tarea 8.14: los 2 retos de cada día, de 0 a 10) y con
--     sus mismos empates; el general, con los puntos del Reto de cada temporada (`reto_seasons`, los guarda la web con
--     `puntosOf`, igual que `accounts.elo`, pero sin el reinicio de octubre: el podio se reparte ya en la siguiente).
--   - Pueden ganar el Parqué y la Espiral las cuentas con una semana o más al cierre del periodo: si el primero no la
--     tiene, el premio pasa al siguiente que sí (la tabla no cambia). Sin nadie que cumpla, el periodo queda desierto.
--     Hace falta haber puntuado.
--   - Un periodo se reparte 48 h después de cerrar (decidido el 30-nov con la Porra, Tarea 8.8): el día del reto cierra a
--     las 7:00 del siguiente y los resultados aún llegan durante una hora (`RANKING_GRACE_MS`), así que el día D se
--     reparte a partir de las 8:00 del D+3. Así un campeón nunca destripa la Porra ni el Quinteto de una noche: para
--     entonces ya ha empezado la jornada siguiente y los Niveles 1 y 2 también la ven (regla "antes de la jornada").
--   - El alias que va grabado es el que tenía al ganarla, como en un trofeo de verdad.
--   - Los primeros premios: semanas desde el 30-nov-2026 (cuando abrió el ranking) y temporadas desde la 2026-27.
--
-- Lo reparte Supabase cada hora (`pg_cron`, abajo): no depende de GitHub ni de que alguien abra la web.
-- Todo es PRIVADO (RLS sin policy); la web lee con la clave del servidor (GM_DB_SECRET). Lo que sale de aquí: alias,
-- puntos y el dibujo de cada pieza (el nombre de la liga va grabado en su Parqué o su Espiral). Nunca ids ni nada de Google.
-- =============================================================

create extension if not exists pg_cron;

create table if not exists public.prizes (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users (id) on delete cascade,
    piece       text not null,                       -- `prizes_piece` (abajo)
    -- Semana = su lunes "2026-11-30", temporada "2026" (la 2026-27), "fundador", en Constancia "2026:30" (temporada y
    -- días) y en la cancha "2026:mvp" (temporada y liga)
    period      text not null,
    scope       text not null default '',            -- '' (general), el id de la liga o, en Constancia y la cancha, el usuario
    place       smallint not null default 1,         -- puesto (1-3); en Fundador, su número (1-500); en la cancha, la liga (1-7)
    alias       text not null,                       -- grabado: el alias al ganarla
    league_name text,                                -- grabado: el nombre de la liga
    points      integer,                             -- los puntos con que se ganó
    data        jsonb not null default '{}'::jsonb,  -- con lo que se dibuja (`lib/prizes.ts`); nunca nada de nadie más
    awarded_at  timestamptz not null default now(),
    seen_at     timestamptz,                         -- cuándo la vio (la entrega con foco sale una vez)
    constraint prizes_place check (place between 1 and 500),
    unique (piece, period, scope, place)
);

create index if not exists prizes_user on public.prizes (user_id);
-- Un solo número de Fundador por cuenta
create unique index if not exists prizes_one_founder on public.prizes (user_id) where piece = 'fundador';

-- Periodos ya repartidos (con o sin ganador): no se vuelven a mirar
create table if not exists public.prize_rounds (
    piece      text not null,
    period     text not null,
    winners    smallint not null,
    settled_at timestamptz not null default now(),
    primary key (piece, period)
);

-- Los puntos del Reto con que acabó cada cuenta cada temporada (Tarea 8.15): los guarda la web con `puntosOf` al apuntar
-- un Reto, igual que `accounts.elo`, pero sin el reinicio de octubre (la Espiral se reparte ya empezada la siguiente)
create table if not exists public.reto_seasons (
    user_id    uuid not null references auth.users (id) on delete cascade,
    season     integer not null,                    -- 2026 = la 2026-27
    points     integer not null,
    updated_at timestamptz not null default now(),
    primary key (user_id, season),
    constraint reto_seasons_points check (points between 0 and 1000000)
);

-- Tarea 8.15: fuera el Pulso (día), el Prisma (mes) y el Parqué general (las de prueba se borran: aún no se había
-- publicado) y entra la cancha
delete from public.prizes where piece in ('pulso', 'prisma') or (piece = 'parque' and scope = '');
delete from public.prize_rounds where piece in ('pulso', 'prisma');
alter table public.prizes drop constraint if exists prizes_piece_check;
alter table public.prizes drop constraint if exists prizes_piece;
alter table public.prizes add constraint prizes_piece check (piece in ('parque', 'espiral', 'cancha', 'fundador', 'constancia'));

alter table public.prizes enable row level security;         -- sin policy: nadie las lee ni escribe directamente
alter table public.prize_rounds enable row level security;
alter table public.reto_seasons enable row level security;

-- ---------------------------------------------------------------------------------------------------------
-- Ayudas

-- Las 7:00 de España de un día (cuando empiezan sus retos)
create or replace function private.challenge_start(p_day date) returns timestamptz
language sql
immutable
set search_path = ''
as $$
    select (p_day::timestamp + interval '7 hours') at time zone 'Europe/Madrid';
$$;
revoke all on function private.challenge_start(date) from public, anon, authenticated;

-- Orden de las piezas (el mismo que `pieceRank` en lib/prizes.ts): el sello del ranking y la vitrina por defecto.
-- En la cancha, `p_place` es la liga (1 = Amateur … 7 = GOAT); en Constancia, los días.
create or replace function private.prize_rank(p_piece text, p_scope text, p_place integer) returns integer
language sql
immutable
set search_path = ''
as $$
    select case
        when p_piece = 'espiral' and p_scope = '' then p_place
        when p_piece = 'cancha' and p_place >= 5 then 12 - p_place
        when p_piece = 'espiral' then 10
        when p_piece = 'parque' then 20
        when p_piece = 'cancha' then 29 - p_place
        when p_piece = 'constancia' and p_place >= 100 then 50
        when p_piece = 'fundador' then 60
        else 70
    end;
$$;
revoke all on function private.prize_rank(text, text, integer) from public, anon, authenticated;

-- El sello de la cuenta en el ranking: su mejor pieza
create or replace function private.prize_seal_refresh(p_user uuid) returns void
language sql
security definer
set search_path = ''
as $$
    update public.accounts a
       set seal = (select p.piece from public.prizes p where p.user_id = p_user
                    order by private.prize_rank(p.piece, p.scope, case when p.piece = 'constancia' then (p.data ->> 'target')::integer else p.place end), p.awarded_at
                    limit 1)
     where a.user_id = p_user;
$$;
revoke all on function private.prize_seal_refresh(uuid) from public, anon, authenticated;

-- Con lo que se dibuja una pieza del general: los puntos del Reto de cada día entre dos fechas (0 los días sin acertar
-- o sin jugar): [15, 0, 20, ...]
create or replace function private.prize_days(p_user uuid, p_from date, p_to date) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(coalesce(r.points, 0) order by s.day), '[]'::jsonb)
      from generate_series(p_from, p_to, interval '1 day') as s(day)
      left join public.account_results r
        on r.user_id = p_user and r.game = 'reto' and r.ranked and r.day = s.day::date;
$$;
revoke all on function private.prize_days(uuid, date, date) from public, anon, authenticated;

-- Con lo que se dibuja una pieza de una liga: sus puntos en la liga cada día (los 2 retos, de 0 a 20)
create or replace function private.league_days(p_league uuid, p_code text, p_user uuid, p_from date, p_to date) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(coalesce(
               (select p.points from private.league_points(p_league, p_code, s.day::date, s.day::date, s.day::date + 1, null, null) p
                 where p.user_id = p_user), 0) order by s.day), '[]'::jsonb)
      from generate_series(p_from, p_to, interval '1 day') as s(day);
$$;
revoke all on function private.league_days(uuid, text, uuid, date, date) from public, anon, authenticated;

drop function if exists private.prize_data(text, uuid, date, date);
drop function if exists private.prize_award_period(text, text, date, date, boolean, integer);

-- Reparte un periodo: el podio del general (`p_places` primeros por puntos del Reto de la temporada `p_season`; 0 =
-- ninguno) y el campeón de cada liga de 5 o más de las clases `p_kinds`. Devuelve cuántas piezas ha dado; nada si ya
-- estaba repartido.
create or replace function private.prize_award_period(
    p_piece text, p_period text, p_from date, p_to date, p_places integer, p_season integer, p_kinds text[]
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_eligible timestamptz := private.challenge_start(p_to + 1) - interval '7 days';
    v_winner record;
    v_league record;
    v_count integer := 0;
begin
    if exists (select 1 from public.prize_rounds r where r.piece = p_piece and r.period = p_period) then
        return 0;
    end if;

    -- El general: como `ranking_puntos` (puntos y, a igualdad, quien llegó antes a ellos: Tarea 8.18)
    for v_winner in
        select s.user_id, s.points, a.alias, row_number() over (order by s.points desc, s.updated_at asc, a.alias_key asc) as place
          from public.reto_seasons s
          join public.accounts a on a.user_id = s.user_id
         where s.season = p_season and s.points > 0 and a.created_at <= v_eligible
         order by s.points desc, s.updated_at asc, a.alias_key asc
         limit greatest(p_places, 0)
    loop
        insert into public.prizes (user_id, piece, period, place, alias, points, data)
            values (v_winner.user_id, p_piece, p_period, v_winner.place, v_winner.alias, v_winner.points,
                    jsonb_build_object('days', private.prize_days(v_winner.user_id, p_from, p_to)))
            on conflict do nothing;
        perform private.prize_seal_refresh(v_winner.user_id);
        v_count := v_count + 1;
    end loop;

    -- El campeón de cada liga de 5 o más: como su tabla (`league_board`: puntos, quien llegó antes y el alias)
    for v_league in
        select l.id, l.code, l.name from public.leagues l
         where l.kind = any (p_kinds)
           and (select count(*) from public.league_members m where m.league_id = l.id) >= 5
    loop
        select p.user_id, p.points, a.alias into v_winner
          from private.league_points(v_league.id, v_league.code, p_from, p_to, p_to + 1, null, null) p
          join public.accounts a on a.user_id = p.user_id
         where p.points > 0 and a.created_at <= v_eligible
         order by p.points desc, p.last_at asc nulls last, a.alias_key asc
         limit 1;
        if found then
            insert into public.prizes (user_id, piece, period, scope, place, alias, league_name, points, data)
                values (v_winner.user_id, p_piece, p_period, v_league.id::text, 1, v_winner.alias, v_league.name, v_winner.points,
                        jsonb_build_object('days', private.league_days(v_league.id, v_league.code, v_winner.user_id, p_from, p_to)))
                on conflict do nothing;
            perform private.prize_seal_refresh(v_winner.user_id);
            v_count := v_count + 1;
        end if;
    end loop;

    insert into public.prize_rounds (piece, period, winners) values (p_piece, p_period, v_count) on conflict do nothing;
    return v_count;
end;
$$;
revoke all on function private.prize_award_period(text, text, date, date, integer, integer, text[]) from public, anon, authenticated;

-- Fundador: las 500 primeras cuentas, por orden de alta, en cuanto cumplen una semana
create or replace function private.prize_award_founders(p_now timestamptz) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_next integer;
    v_account record;
    v_count integer := 0;
begin
    select coalesce(max(p.place), 0) + 1 into v_next from public.prizes p where p.piece = 'fundador';
    for v_account in
        select a.user_id, a.alias from public.accounts a
         where a.created_at <= p_now - interval '7 days'
           and not exists (select 1 from public.prizes p where p.piece = 'fundador' and p.user_id = a.user_id)
         order by a.created_at, a.user_id
    loop
        exit when v_next > 500;
        insert into public.prizes (user_id, piece, period, place, alias, data)
            values (v_account.user_id, 'fundador', 'fundador', v_next, v_account.alias, jsonb_build_object('number', v_next));
        perform private.prize_seal_refresh(v_account.user_id);
        v_next := v_next + 1;
        v_count := v_count + 1;
    end loop;
    return v_count;
end;
$$;
revoke all on function private.prize_award_founders(timestamptz) from public, anon, authenticated;

-- Reparte todo lo que ya ha cerrado (lo llama pg_cron cada hora; `p_now` solo para probar). Mira las 4 últimas semanas
-- y la última temporada: si el reparto se para unos días, lo recupera. Cada periodo, 48 h después de cerrar (Tarea 8.8):
-- el día D, a las 8:00 del D+3.
create or replace function private.prizes_award(p_now timestamptz default now()) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    c_start constant date := date '2026-11-30';             -- abrió el ranking (lunes)
    v_closed date := ((p_now at time zone 'Europe/Madrid') - interval '56 hours')::date - 1;  -- último día cerrado hace 48 h
    v_week date;
    v_season integer;
    v_given jsonb := '{}'::jsonb;
    v_n integer;
begin
    -- Dos pasadas a la vez nunca reparten dos veces
    if not pg_try_advisory_xact_lock(hashtext('hoopmeter-prizes')) then
        return jsonb_build_object('status', 'busy');
    end if;

    -- Tarea 8.18: el Parqué (el campeón de la semana de cada liga) ya no se reparte: fuera de la app las ligas. Para volver
    -- a darlo, este bucle con `c_start` = el lunes en que vuelvan:
    --   for v_week in select w::date from generate_series(date_trunc('week', (v_closed - 27)::timestamp),
    --                                                     date_trunc('week', v_closed::timestamp), interval '7 days') w loop
    --       continue when v_week < c_start or v_week + 6 > v_closed;
    --       v_n := private.prize_award_period('parque', v_week::text, v_week, v_week + 6, 0, null, array['amigos', 'abierta']);
    --       if v_n > 0 then v_given := v_given || jsonb_build_object('parque ' || v_week, v_n); end if;
    --   end loop;

    -- Tarea 8B.1: la Espiral (el podio de la temporada del Reto) ya no se reparte: el Reto salió de la app. Para volver a
    -- darla (la temporada va del 1 de octubre al 30 de septiembre; el podio del general, sin las ligas con amigos):
    --   v_season := extract(year from v_closed + 1)::integer - case when extract(month from v_closed + 1) >= 10 then 1 else 2 end;
    --   if v_season >= 2026 and make_date(v_season + 1, 9, 30) <= v_closed then
    --       v_n := private.prize_award_period('espiral', v_season::text, make_date(v_season, 10, 1), make_date(v_season + 1, 9, 30), 3, v_season, array[]::text[]);
    --       if v_n > 0 then v_given := v_given || jsonb_build_object('espiral ' || v_season, v_n); end if;
    --   end if;

    v_n := private.prize_award_founders(p_now);
    if v_n > 0 then v_given := v_given || jsonb_build_object('fundador', v_n); end if;

    return jsonb_build_object('status', 'ok', 'closed', v_closed, 'given', v_given);
end;
$$;
revoke all on function private.prizes_award(timestamptz) from public, anon, authenticated;

-- Cada hora, a los 5 minutos (también cubre el cambio de hora: el cierre lo calcula la función con la de España)
select cron.schedule('hoopmeter-premios', '5 * * * *', $$select private.prizes_award()$$);

-- ---------------------------------------------------------------------------------------------------------
-- Lo que lee la web

-- Una pieza como la ve la web (sin el usuario ni la liga: solo lo grabado y su dibujo)
create or replace function private.prize_json(p public.prizes) returns jsonb
language sql
stable
set search_path = ''
as $$
    select jsonb_build_object(
        'id', p.id, 'piece', p.piece, 'period', p.period, 'place', p.place, 'alias', p.alias,
        'league', p.league_name, 'points', p.points, 'data', p.data, 'awarded_at', p.awarded_at
    );
$$;
revoke all on function private.prize_json(public.prizes) from public, anon, authenticated;

-- Tus piezas (todas, de la más reciente a la más antigua) y las que elegiste para tu vitrina:
-- {prizes: [{..., seen}], showcase: [id, ...]}
create or replace function public.prize_mine(p_secret text, p_user uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    return jsonb_build_object(
        'prizes', coalesce((select jsonb_agg(private.prize_json(p) || jsonb_build_object('seen', p.seen_at is not null) order by p.awarded_at desc, p.piece)
                              from public.prizes p where p.user_id = p_user), '[]'::jsonb),
        'showcase', coalesce((select to_jsonb(a.showcase) from public.accounts a where a.user_id = p_user), '[]'::jsonb)
    );
end;
$$;

-- Ya ha visto estas piezas (la entrega con foco no vuelve a salir)
create or replace function public.prize_seen(p_secret text, p_user uuid, p_ids uuid[]) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_ids is null or cardinality(p_ids) > 100 then
        raise exception 'Premios no válidos';
    end if;
    update public.prizes set seen_at = now() where user_id = p_user and id = any (p_ids) and seen_at is null;
end;
$$;

-- Las tres piezas de tu perfil público (vacío = las tres mejores). Solo valen las tuyas. {status: 'ok'|'not-yours'}
create or replace function public.prize_showcase_set(p_secret text, p_user uuid, p_ids uuid[]) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_ids is null or cardinality(p_ids) > 3 or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
        raise exception 'Vitrina no válida';
    end if;
    if (select count(*) from public.prizes p where p.user_id = p_user and p.id = any (p_ids)) <> cardinality(p_ids) then
        return jsonb_build_object('status', 'not-yours');
    end if;
    update public.accounts set showcase = case when cardinality(p_ids) = 0 then null else p_ids end where user_id = p_user;
    return jsonb_build_object('status', 'ok');
end;
$$;

-- La vitrina de un alias (su perfil público): las tres que eligió o, si no eligió, sus tres mejores; y cuántas tiene.
-- {prizes: [...], total} o null si el alias no existe
create or replace function public.prize_showcase(p_secret text, p_alias_key text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account public.accounts;
begin
    perform private.gm_check_secret(p_secret);
    select * into v_account from public.accounts a where a.alias_key = p_alias_key;
    if not found then
        return null;
    end if;
    return jsonb_build_object(
        'total', (select count(*) from public.prizes p where p.user_id = v_account.user_id),
        'prizes', coalesce((
            with chosen as (
                select p.id,
                       row_number() over (order by
                           case when v_account.showcase is not null then array_position(v_account.showcase, p.id) end,
                           private.prize_rank(p.piece, p.scope, case when p.piece = 'constancia' then (p.data ->> 'target')::integer else p.place end),
                           p.awarded_at desc) as n
                  from public.prizes p
                 where p.user_id = v_account.user_id
                   and (v_account.showcase is null or p.id = any (v_account.showcase))
            )
            select jsonb_agg(private.prize_json(p) order by c.n)
              from chosen c
              join public.prizes p on p.id = c.id
             where c.n <= 3
        ), '[]'::jsonb)
    );
end;
$$;

-- Tarea 8.15: fuera "Campeón de ayer" (era el Pulso)
drop function if exists public.prize_champion(text, date);

-- La cancha: la da la web al apuntar un Reto (`canchaPrizes` con `puntosOf`, los mismos puntos que ve el usuario), la
-- primera vez que llega a una liga (`p_tier`: 1 = Amateur … 7 = GOAT) en cada temporada. Sin la semana de antigüedad:
-- es de cada uno y sus puntos ya los ha comprobado el servidor. {status: 'ok'|'exists'|'no-account'}
create or replace function public.prize_grant_cancha(p_secret text, p_user uuid, p_season integer, p_tier integer, p_day date, p_points integer) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    c_ligas constant text[] := array['barrio', 'amateur', 'universidad', 'profesional', 'allstar', 'mvp', 'leyenda', 'goat'];
    v_account public.accounts;
begin
    perform private.gm_check_secret(p_secret);
    if p_season is null or p_season < 2026 or p_season > 3000 or p_tier is null or p_tier not between 1 and 7
       or p_day is null or p_points is null or p_points not between 0 and 1000000 then
        raise exception 'Cancha no válida';
    end if;
    select * into v_account from public.accounts a where a.user_id = p_user;
    if not found then
        return jsonb_build_object('status', 'no-account');
    end if;
    insert into public.prizes (user_id, piece, period, scope, place, alias, points, data)
        values (p_user, 'cancha', p_season || ':' || c_ligas[p_tier + 1], p_user::text, p_tier, v_account.alias, p_points,
                jsonb_build_object('liga', c_ligas[p_tier + 1], 'day', p_day))
        on conflict do nothing;
    if not found then
        return jsonb_build_object('status', 'exists');
    end if;
    perform private.prize_seal_refresh(p_user);
    return jsonb_build_object('status', 'ok');
end;
$$;

-- Los puntos del Reto con que acaba (o va) cada temporada de la cuenta: [{season, points}] (la web, con `puntosOf`)
create or replace function public.reto_seasons_save(p_secret text, p_user uuid, p_seasons jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if jsonb_typeof(p_seasons) is distinct from 'array' or jsonb_array_length(p_seasons) > 50 then
        raise exception 'Temporadas no válidas';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        return;
    end if;
    insert into public.reto_seasons (user_id, season, points)
        select p_user, (x ->> 'season')::integer, (x ->> 'points')::integer
          from jsonb_array_elements(p_seasons) as e(x)
         where (x ->> 'season')::integer between 2026 and 3000 and (x ->> 'points')::integer between 0 and 1000000
        on conflict (user_id, season) do update
            set points = excluded.points, updated_at = now()
            where public.reto_seasons.points is distinct from excluded.points;
end;
$$;

-- Constancia: la da la web al ver la racha de la cuenta (`streakOf`, la misma que ve el usuario) en 30 o 100 días.
-- Una por temporada de cada. {status: 'ok'|'exists'|'too-new'|'no-account'}
create or replace function public.prize_grant_streak(p_secret text, p_user uuid, p_target integer, p_season integer, p_data jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account public.accounts;
begin
    perform private.gm_check_secret(p_secret);
    if p_target not in (30, 100) or p_season is null or p_season < 2026 or p_season > 3000
       or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text) > 4000 then
        raise exception 'Constancia no válida';
    end if;
    select * into v_account from public.accounts a where a.user_id = p_user;
    if not found then
        return jsonb_build_object('status', 'no-account');
    end if;
    if v_account.created_at > now() - interval '7 days' then
        return jsonb_build_object('status', 'too-new');
    end if;
    insert into public.prizes (user_id, piece, period, scope, place, alias, data)
        values (p_user, 'constancia', p_season || ':' || p_target, p_user::text, 1, v_account.alias, p_data || jsonb_build_object('target', p_target))
        on conflict do nothing;
    if not found then
        return jsonb_build_object('status', 'exists');
    end if;
    perform private.prize_seal_refresh(p_user);
    return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function public.prize_mine(text, uuid) from public;
revoke all on function public.prize_seen(text, uuid, uuid[]) from public;
revoke all on function public.prize_showcase_set(text, uuid, uuid[]) from public;
revoke all on function public.prize_showcase(text, text) from public;
revoke all on function public.prize_grant_cancha(text, uuid, integer, integer, date, integer) from public;
revoke all on function public.reto_seasons_save(text, uuid, jsonb) from public;
revoke all on function public.prize_grant_streak(text, uuid, integer, integer, jsonb) from public;
grant execute on function public.prize_mine(text, uuid) to anon, authenticated;
grant execute on function public.prize_seen(text, uuid, uuid[]) to anon, authenticated;
grant execute on function public.prize_showcase_set(text, uuid, uuid[]) to anon, authenticated;
grant execute on function public.prize_showcase(text, text) to anon, authenticated;
grant execute on function public.prize_grant_cancha(text, uuid, integer, integer, date, integer) to anon, authenticated;
grant execute on function public.reto_seasons_save(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.prize_grant_streak(text, uuid, integer, integer, jsonb) to anon, authenticated;

-- Tarea 8.15: el sello de cada cuenta con las piezas de ahora (el Pulso y el Prisma ya no están)
select private.prize_seal_refresh(a.user_id) from public.accounts a where a.seal is not null;

-- Repartir ya (sin esperar a la hora): select private.prizes_award();
-- Lo repartido:
--   select p.piece, p.period, p.place, p.alias, p.league_name, p.points, p.awarded_at from public.prizes p order by p.awarded_at desc limit 30;
--   select * from public.prize_rounds order by settled_at desc limit 20;
-- Comprobar el reparto automático:
--   select jobname, schedule, active from cron.job where jobname = 'hoopmeter-premios';
--   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
