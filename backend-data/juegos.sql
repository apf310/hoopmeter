-- =============================================================
-- Tareas 8.2-8.6, 8.10 y 8.11: partidas de ¿Más o menos?, Adivina el jugador, Carrera oculta, 3×3 y Tiro Ciego comprobadas en el servidor.
-- Tarea 8.13: también el Reto del día ('reto', con las piezas de Adivina y Tiro Ciego; lo que vale va en su foto del día).
-- Tarea 8.17: el Reto guarda dentro la partida de su juego ({v: 2, day, game, run}); antes de este arreglo (10-dic)
-- `game_run_create` lo rechazaba y cada partida se quedaba en la memoria de una instancia (recargar la perdía).
-- Ejecutar una vez en Supabase > SQL Editor, DESPUÉS de gm.sql (usa su clave `gm_secret` y `private.gm_check_secret`).
-- Volver a ejecutarlo no rompe nada.
--
-- Cada partida guarda sus preguntas con la solución, las respuestas y la hora a la que empezó a correr el reloj de la
-- pregunta en curso (en Adivina y Carrera oculta, el jugador del día y los que se han dicho): el cliente solo recibe la
-- solución al responder (en Adivina y Carrera oculta, al acabar). `game_run_advance` solo avanza si la
-- partida sigue en esa pregunta (compare-and-swap): reenviar una respuesta, o mandar dos a la vez desde dos pestañas,
-- nunca cuenta dos veces ni deja cambiarla.
--
-- La tabla es PRIVADA (RLS sin policy) y las funciones piden la clave del servidor (GM_DB_SECRET en Vercel): con la anon
-- key, que es pública, nadie puede crear ni avanzar partidas. Sin sesión no se guarda quién juega (ni IP ni nada
-- parecido): la partida es anónima. Con la sesión abierta (Tarea 8.6) se guarda la cuenta, y cada cuenta tiene una sola
-- partida por reto y día: volver a empezar devuelve la que ya tenía (así nadie se queda con la mejor de varias para el
-- ranking). Todas se borran a los cuatro días (el Pulso de premios.sql las necesita).
-- Sin la variable, o si Supabase falla, la web lleva las partidas en la memoria de cada instancia.
--
-- Tarea 8B.2 (portal de Minijuegos, modo libre): partidas 'libre:mas-o-menos', 'libre:tiro-ciego', 'libre:radar',
-- 'libre:carrera-oculta' y 'libre:3x3', sin límite diario (con sesión, todas las que quieras: el récord de cada cuenta lo
-- apunta `minijuegos.sql` al acabar) y fotos del día 'libre:radar', 'libre:tiro-ciego' y 'libre:carrera-oculta' (a quién
-- se puede decir y quién puede salir). Una partida por cuenta, reto y día sigue valiendo solo para los de antes.
-- =============================================================

create table if not exists public.game_runs (
    id          uuid primary key,
    game        text not null,                       -- 'libre:{juego}' (Tarea 8B.2); antes 'reto', 'mas-o-menos', 'adivina'…
    day         date not null,                       -- día del reto o del portal (España, cambia a las 7:00)
    step        smallint not null default 0,         -- preguntas ya contestadas
    state       jsonb not null,                      -- preguntas con su solución, respuestas y reloj (nunca sale tal cual)
    score       smallint not null default 0,         -- puntos (2 por acierto; en Adivina y Carrera oculta, 20 a la primera)
    total_ms    integer not null default 0,          -- tiempo de respuesta medido en el servidor (desempate, Tarea 8.6)
    created_at  timestamptz not null default now(),
    finished_at timestamptz,
    user_id     uuid                                 -- la cuenta, si se empezó con la sesión abierta (Tarea 8.6)
);

alter table public.game_runs add column if not exists user_id uuid;
create index if not exists game_runs_created_at on public.game_runs (created_at);
-- Una partida por cuenta, reto y día (Tarea 8.6), salvo las del modo libre (Tarea 8B.2)
drop index if exists public.game_runs_user_game_day;
create unique index if not exists game_runs_user_game_day_retos on public.game_runs (user_id, game, day)
    where user_id is not null and game not like 'libre:%';

alter table public.game_runs enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- El par de cada reto y día cuando ya se han borrado sus partidas (Tarea 8.5): cuántas acabaron y su mediana de puntos.
-- Solo totales del día: nada de nadie. Lo escribe `game_run_create` antes de borrar.
create table if not exists public.game_pars (
    game   text not null,
    day    date not null,
    n      integer not null,
    median real not null,
    primary key (game, day)
);

alter table public.game_pars enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- Partidas acabadas y mediana de puntos de un reto en un día: de las partidas si aún están, si no de `game_pars`
create or replace function private.game_par_stats(p_game text, p_day date) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_stats jsonb;
begin
    select jsonb_build_object('n', count(*), 'median', percentile_cont(0.5) within group (order by r.score)) into v_stats
      from public.game_runs r
     where r.game = p_game and r.day = p_day and r.finished_at is not null
    having count(*) > 0;
    if v_stats is null then
        select jsonb_build_object('n', p.n, 'median', p.median) into v_stats from public.game_pars p where p.game = p_game and p.day = p_day;
    end if;
    return v_stats;
end;
$$;
revoke all on function private.game_par_stats(text, date) from public, anon, authenticated;

-- Partida nueva. Con `p_user` (empezada con la sesión abierta, Tarea 8.6), si esa cuenta ya tenía una de ese reto ese
-- día, no se crea otra: devuelve el número de la que ya tenía (si no, `p_id`).
drop function if exists public.game_run_create(text, uuid, text, date, jsonb);
create or replace function public.game_run_create(p_secret text, p_id uuid, p_game text, p_day date, p_state jsonb, p_user uuid default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id uuid;
    v_play jsonb;
    -- Tarea 8B.2: el modo libre del portal
    v_libre boolean := p_game in ('libre:mas-o-menos', 'libre:tiro-ciego', 'libre:radar', 'libre:carrera-oculta', 'libre:3x3');
begin
    perform private.gm_check_secret(p_secret);
    -- El Reto (Tarea 8.17) lleva dentro la partida de su juego: {v: 2, day, game, run: {answers, ...}}
    v_play := case when p_game = 'reto' and p_state ? 'run' then p_state -> 'run' else p_state end;
    if p_game is null or (p_game not in ('reto', 'mas-o-menos', 'adivina', 'carrera', '3x3', 'tiro') and not v_libre) or p_day is null
       or jsonb_typeof(v_play -> 'answers') is distinct from 'array' or jsonb_array_length(v_play -> 'answers') <> 0
       or ((p_game = 'mas-o-menos' or (p_game = 'reto' and p_state ->> 'game' = 'mas-o-menos'))
           and jsonb_typeof(v_play -> 'questions') is distinct from 'array')
       or length(p_state::text) > (case when v_libre then 120000 else 40000 end) then
        raise exception 'Partida no válida';
    end if;

    -- Antes de borrar las partidas, el par de sus días (Tarea 8.5: el ELO de las cuentas lo necesita después).
    -- Las de un día se crean entre sus 7:00 y las 7:00 del siguiente: a partir de su segundo día ya no llegan más.
    insert into public.game_pars (game, day, n, median)
        select r.game, r.day, count(*), percentile_cont(0.5) within group (order by r.score)
          from public.game_runs r
         where r.day <= p_day - 2 and r.finished_at is not null and r.game not like 'libre:%'
         group by r.game, r.day
        on conflict (game, day) do nothing;
    -- Cuatro días: el Pulso (premios.sql) se reparte 48 h después de cerrar el día y dibuja la velocidad de cada respuesta
    delete from public.game_runs where created_at < now() - interval '4 days';

    -- Modo libre: sin límite (el récord lo apunta minijuegos.sql al acabar)
    if v_libre then
        insert into public.game_runs (id, game, day, state, user_id) values (p_id, p_game, p_day, p_state, p_user);
        return p_id;
    end if;

    if p_user is not null then
        select r.id into v_id from public.game_runs r where r.user_id = p_user and r.game = p_game and r.day = p_day;
        if v_id is not null then
            return v_id;
        end if;
    end if;
    insert into public.game_runs (id, game, day, state, user_id) values (p_id, p_game, p_day, p_state, p_user)
        on conflict (user_id, game, day) where user_id is not null and game not like 'libre:%' do nothing;
    if found then
        return p_id;
    end if;
    -- Otra petición de la misma cuenta la creó a la vez: vale esa
    select r.id into v_id from public.game_runs r where r.user_id = p_user and r.game = p_game and r.day = p_day;
    return v_id;
end;
$$;

-- La partida ({game, step, state, user}) o null si no existe o es de hace más de un día
create or replace function public.game_run_get(p_secret text, p_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_run jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select jsonb_build_object('game', r.game, 'step', r.step, 'state', r.state, 'user', r.user_id) into v_run
      from public.game_runs r
     where r.id = p_id and r.created_at > now() - interval '1 day';
    return v_run;
end;
$$;

-- Guarda la respuesta a la pregunta p_step solo si la partida sigue en ella; false = ya estaba contestada
create or replace function public.game_run_advance(
    p_secret text, p_id uuid, p_step integer, p_state jsonb, p_score integer, p_total_ms integer, p_finished boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    -- El Reto (Tarea 8.17): las respuestas van dentro de la partida de su juego
    v_play jsonb := case when p_state ? 'run' then p_state -> 'run' else p_state end;
begin
    perform private.gm_check_secret(p_secret);
    if jsonb_typeof(v_play -> 'answers') is distinct from 'array' or jsonb_array_length(v_play -> 'answers') <> p_step + 1
       or length(p_state::text) > 120000 then
        raise exception 'Respuesta no válida';
    end if;

    update public.game_runs
       set step = p_step + 1,
           state = p_state,
           score = p_score,
           total_ms = p_total_ms,
           finished_at = case when p_finished then now() end
     where id = p_id and step = p_step and finished_at is null;
    return found;
end;
$$;

revoke all on function public.game_run_create(text, uuid, text, date, jsonb, uuid) from public;
revoke all on function public.game_run_get(text, uuid) from public;
revoke all on function public.game_run_advance(text, uuid, integer, jsonb, integer, integer, boolean) from public;
grant execute on function public.game_run_create(text, uuid, text, date, jsonb, uuid) to anon, authenticated;
grant execute on function public.game_run_get(text, uuid) to anon, authenticated;
grant execute on function public.game_run_advance(text, uuid, integer, jsonb, integer, integer, boolean) to anon, authenticated;

-- =============================================================
-- Tareas 8.3, 8.4 y 8.10: la foto del día de Adivina el jugador, Carrera oculta y el 3×3 (iguales para todos).
-- En el 3×3 no hay jugador del día (`target` 0): la foto es el tablero con sus respuestas y la lista de jugadores.
-- La hace la web con el primer jugador del día: el jugador elegido, su radar o su carrera y las pistas de todos los que
-- se pueden decir, tal como estaban a esa hora (el job diario de las 11:30 no las cambia a media mañana). Si dos instancias la
-- hacen a la vez, vale la primera. A la semana se borra la foto y solo queda el jugador, para no repetirlo en dos meses.
-- =============================================================

create table if not exists public.game_days (
    game       text not null,                        -- 'libre:radar'… (Tarea 8B.2); antes 'reto', 'adivina', 'carrera', '3x3' o 'tiro'
    day        date not null,                        -- día del reto (España, cambia a las 7:00)
    target     integer not null,                     -- el jugador del día (nunca sale de aquí hasta acabar la partida); 0 en el modo libre
    state      jsonb,                                -- la foto del día; null pasada una semana
    created_at timestamptz not null default now(),
    primary key (game, day)
);

alter table public.game_days enable row level security;  -- sin policy: nadie la lee ni escribe directamente

-- La foto de ese día o null
create or replace function public.game_day_get(p_secret text, p_game text, p_day date) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_state jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select d.state into v_state from public.game_days d where d.game = p_game and d.day = p_day;
    return v_state;
end;
$$;

-- Guarda la foto si aún no había otra y devuelve la que vale (la primera)
create or replace function public.game_day_create(p_secret text, p_game text, p_day date, p_target integer, p_state jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_state jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if p_game is null or p_game not in ('reto', 'adivina', 'carrera', '3x3', 'tiro', 'libre:radar', 'libre:tiro-ciego', 'libre:carrera-oculta')
       or p_day is null or p_target is null
       or jsonb_typeof(p_state -> 'target') is distinct from 'number' or (p_state ->> 'target')::integer is distinct from p_target
       or length(p_state::text) > (case when p_game = '3x3' then 800000 else 300000 end) then
        raise exception 'Reto no válido';
    end if;

    update public.game_days set state = null where game = p_game and day < p_day - 7 and state is not null;
    delete from public.game_days where game = p_game and day < p_day - 400;
    insert into public.game_days (game, day, target, state) values (p_game, p_day, p_target, p_state)
        on conflict (game, day) do nothing;
    select d.state into v_state from public.game_days d where d.game = p_game and d.day = p_day;
    return v_state;
end;
$$;

-- Los jugadores que han salido desde p_since (para no repetirlos)
create or replace function public.game_day_recent(p_secret text, p_game text, p_since date) returns integer[]
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_targets integer[];
begin
    perform private.gm_check_secret(p_secret);
    select coalesce(array_agg(d.target), '{}') into v_targets from public.game_days d where d.game = p_game and d.day >= p_since;
    return v_targets;
end;
$$;

revoke all on function public.game_day_get(text, text, date) from public;
revoke all on function public.game_day_create(text, text, date, integer, jsonb) from public;
revoke all on function public.game_day_recent(text, text, date) from public;
grant execute on function public.game_day_get(text, text, date) to anon, authenticated;
grant execute on function public.game_day_create(text, text, date, integer, jsonb) to anon, authenticated;
grant execute on function public.game_day_recent(text, text, date) to anon, authenticated;

-- =============================================================
-- ELO (Tarea 8.1, revisada el 28-nov): el "par" de cada reto en un día, lo que sacó la mitad de la gente.
-- La web lo pide al acabar un reto para calcular cuánto ELO da o quita (un día difícil para todos no castiga). Solo
-- totales del día (cuántas partidas acabadas y su mediana de puntos): nada de nadie.
-- =============================================================

create or replace function public.game_day_par(p_secret text, p_day date) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_par jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select coalesce(jsonb_object_agg(g.game, s.stats), '{}'::jsonb) into v_par
      from (values ('reto'), ('mas-o-menos'), ('adivina'), ('carrera'), ('3x3'), ('tiro')) as g(game)
      cross join lateral (select private.game_par_stats(g.game, p_day) as stats) s
     where s.stats is not null;
    return v_par;
end;
$$;

revoke all on function public.game_day_par(text, date) from public;
grant execute on function public.game_day_par(text, date) to anon, authenticated;

-- Partidas de los últimos días:
--   select game, day, count(*) as partidas, count(finished_at) as acabadas, max(score) as mejor
--     from public.game_runs group by game, day order by day desc, game;
-- Jugadores de Adivina y Carrera oculta de los últimos días:
--   select d.game, d.day, p.full_name from public.game_days d join public.players p on p.id = d.target order by d.day desc, d.game;
