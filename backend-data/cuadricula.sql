-- =============================================================
-- Tarea 8.10: el 3×3 (cuadrícula diaria de franquicias y logros).
-- Ejecutar en Supabase > SQL Editor DESPUÉS de juegos.sql (usa `private.gm_check_secret` de gm.sql). Volver a
-- ejecutarlo no rompe nada.
--
-- `cuadricula_players`: los ~5.200 jugadores de la historia de la NBA con sus franquicias, premios, mejor temporada y
-- totales (`facts`, ver `lib/cuadricula.ts`). La llena `python -m extractors.fetch_cuadricula` desde un PC
-- (stats.nba.com bloquea la nube). Es historia pública de la NBA, sin nada de nadie: lectura pública.
--
-- `cuadricula_counts`: cuántas veces se ha puesto a cada jugador en cada casilla de cada día, para la rareza. Solo
-- totales (nada de quién): privada, con la clave del servidor. Se borran a la semana. Sin uso desde la Tarea 8B.2.
--
-- `cuadricula_pair_counts` (Tarea 8B.2, modo libre con un tablero al azar en cada partida): lo mismo, por pareja de
-- criterios ("l:mvp|t:1610612747", `pairKey` en lib/cuadricula.ts): Lakers y Celtics es la misma pregunta en cualquier
-- tablero. Solo totales, privada y sin caducidad.
-- =============================================================

create table if not exists public.cuadricula_players (
    id         integer primary key,                  -- id de la NBA
    name       text not null,
    from_year  smallint not null,                    -- primera temporada (año en que empezó)
    to_year    smallint not null,                    -- año en que acabó la última
    facts      jsonb not null,                       -- franquicias, premios, mejor temporada, totales, draft, país…
    updated_at timestamptz not null default now()
);

alter table public.cuadricula_players enable row level security;
drop policy if exists "cuadricula_players lectura" on public.cuadricula_players;
create policy "cuadricula_players lectura" on public.cuadricula_players for select to anon, authenticated using (true);

create table if not exists public.cuadricula_counts (
    day       date not null,                         -- día del reto (España, cambia a las 7:00)
    cell      smallint not null check (cell between 0 and 8),
    player_id integer not null,
    n         integer not null default 0,
    primary key (day, cell, player_id)
);

alter table public.cuadricula_counts enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- Un acierto más de ese jugador en esa casilla (lo llama la web una vez por partida y casilla)
create or replace function public.cuadricula_count(p_secret text, p_day date, p_cell smallint, p_player integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_day is null or p_cell is null or p_cell < 0 or p_cell > 8 or p_player is null then
        raise exception 'Casilla no válida';
    end if;
    insert into public.cuadricula_counts (day, cell, player_id, n) values (p_day, p_cell, p_player, 1)
        on conflict (day, cell, player_id) do update set n = public.cuadricula_counts.n + 1;
    delete from public.cuadricula_counts where day < p_day - 7;
end;
$$;

-- Lo puesto en cada casilla de un día: {"0": {"2544": 31, …}, …}
create or replace function public.cuadricula_counts_get(p_secret text, p_day date) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_counts jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select coalesce(jsonb_object_agg(c.cell::text, c.players), '{}'::jsonb) into v_counts
      from (select x.cell, jsonb_object_agg(x.player_id::text, x.n) as players
              from public.cuadricula_counts x where x.day = p_day group by x.cell) c;
    return v_counts;
end;
$$;

revoke all on function public.cuadricula_count(text, date, smallint, integer) from public;
revoke all on function public.cuadricula_counts_get(text, date) from public;
grant execute on function public.cuadricula_count(text, date, smallint, integer) to anon, authenticated;
grant execute on function public.cuadricula_counts_get(text, date) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Tarea 8B.2: rareza por pareja de criterios

create table if not exists public.cuadricula_pair_counts (
    pair      text not null,                         -- "l:mvp|t:1610612747": las dos cabeceras, ordenadas
    player_id integer not null,
    n         integer not null default 0,
    primary key (pair, player_id),
    constraint cuadricula_pair_format check (pair ~ '^[tl]:[a-z0-9]+\|[tl]:[a-z0-9]+$')
);

alter table public.cuadricula_pair_counts enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- Suma un acierto a lo puesto para esa pareja
create or replace function public.cuadricula_pair_count(p_secret text, p_pair text, p_player integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_pair is null or p_pair !~ '^[tl]:[a-z0-9]+\|[tl]:[a-z0-9]+$' or p_player is null then
        raise exception 'Casilla no válida';
    end if;
    insert into public.cuadricula_pair_counts (pair, player_id, n) values (p_pair, p_player, 1)
        on conflict (pair, player_id) do update set n = public.cuadricula_pair_counts.n + 1;
end;
$$;

-- Lo puesto para cada pareja de un tablero: {"l:mvp|t:1610612747": {"2544": 31, …}, …}
create or replace function public.cuadricula_pair_counts_get(p_secret text, p_pairs text[]) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_counts jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_pairs is null or coalesce(array_length(p_pairs, 1), 0) > 9 then
        raise exception 'Tablero no válido';
    end if;
    select coalesce(jsonb_object_agg(c.pair, c.players), '{}'::jsonb) into v_counts
      from (select x.pair, jsonb_object_agg(x.player_id::text, x.n) as players
              from public.cuadricula_pair_counts x where x.pair = any (p_pairs) group by x.pair) c;
    return v_counts;
end;
$$;

revoke all on function public.cuadricula_pair_count(text, text, integer) from public;
revoke all on function public.cuadricula_pair_counts_get(text, text[]) from public;
grant execute on function public.cuadricula_pair_count(text, text, integer) to anon, authenticated;
grant execute on function public.cuadricula_pair_counts_get(text, text[]) to anon, authenticated;

-- Tableros de los últimos días:
--   select day, state -> 'rows', state -> 'cols' from public.game_days where game = '3x3' order by day desc;
-- Lo más puesto hoy en cada casilla:
--   select c.cell, p.name, c.n from public.cuadricula_counts c join public.cuadricula_players p on p.id = c.player_id
--    where c.day = current_date order by c.cell, c.n desc;
