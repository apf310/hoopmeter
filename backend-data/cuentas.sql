-- =============================================================
-- Tarea 8.5: cuentas (Supabase Auth con Google): alias, favoritos y resultados de los juegos.
-- Ejecutar en Supabase > SQL Editor DESPUÉS de gm.sql y juegos.sql (usa `private.gm_check_secret` y
-- `private.game_par_stats`), y antes de ranking.sql (Tarea 8.6) y premios.sql (Tarea 8.7). Volver a ejecutarlo no rompe nada.
--
-- Quién es cada uno lo dice Supabase Auth (`auth.users`: el id y el email que da Google). Aquí solo va lo de la app: el
-- alias, los favoritos y los resultados. Las dos tablas son PRIVADAS (RLS sin policy) y las funciones piden la clave del
-- servidor (GM_DB_SECRET en Vercel): la web comprueba antes el token de la sesión y pasa el id del usuario. Con la anon
-- key, que es pública, nadie puede leer ni escribir una cuenta.
--
-- Los puntos nunca los dice el cliente: cada resultado llega con el recibo que firmó el servidor del reto al acabar la
-- partida (`lib/game-receipt.ts`), la web lo comprueba y solo entonces llama a `account_claim`. Cada partida vale una vez
-- en todo Hoopmeter (`run_id` único) y cada reto cuenta una vez al día por cuenta (el primero que llega).
-- Tarea 8.6: un resultado puntúa en el ranking (`ranked`) solo si su partida se empezó con la sesión de esa cuenta y llega
-- antes de que cierre su día (lo decide la web con el recibo: `countsForRanking`). El ELO de cada cuenta lo calcula la
-- web con los resultados de aquí y lo guarda con `account_set_elo` (para enseñar la división de cada uno en el ranking).
-- Tarea 8.13: el Reto del día ('reto') y `accounts.elo` guarda ya los **puntos del Reto** de la temporada (no un ELO): con
-- ellos se ordena el ranking general (`ranking_puntos`, ranking.sql) y se enseña la liga de cada uno. Tarea 8.18:
-- `accounts.elo_at` = cuándo cambiaron por última vez; a igualdad de puntos, va delante quien llegó antes a ellos.
--
-- Tarea 8.22: imagen de perfil en `accounts.avatar` (null = la inicial del alias; 'a:balon' = un avatar de dibujo de
-- `AVATARS` en lib/avatars.ts; 'p:<id>' = su foto de `account_photos`, que la web solo guarda después de que la revise
-- Gemini). Las fotos se denuncian desde el perfil público (`account_photo_report`): con 3 denuncias de cuentas distintas se
-- quita y su dueño no puede subir otra en 7 días. Nunca la foto de Google.
--
-- Borrar la cuenta (`account_delete`) borra el usuario de Auth y, con él, todo lo suyo (también sus piezas, Tarea 8.7, y
-- su foto, Tarea 8.22).
-- Quien entra con Google y no llega a elegir alias no tiene cuenta: lo que dio Google se borra a los 7 días.
-- El nivel de spoilers nunca se guarda aquí.
-- =============================================================

create table if not exists public.accounts (
    user_id          uuid primary key references auth.users (id) on delete cascade,
    alias            text not null,                  -- como lo escribió ("Triple_23")
    alias_key        text not null unique,           -- para que no haya dos iguales: minúsculas y sin ñ (`aliasKey`)
    alias_changed_at timestamptz,                    -- último cambio (el primero, al crearla, no cuenta)
    favorites        jsonb not null default '{"teams": [], "players": []}'::jsonb,
    favorites_at     bigint not null default 0,      -- ms del dispositivo que los cambió: gana el cambio más reciente
    elo              integer not null default 0,     -- ELO tras su último reto (Tarea 8.6, `eloOf` en lib/elo.ts)…
    elo_season       integer,                        -- …y la temporada de ese reto (la web aplica el reinicio de octubre)
    elo_at           timestamptz not null default now(),  -- cuándo cambiaron por última vez (desempate del ranking, Tarea 8.18)
    seal             text,                           -- su mejor pieza, junto al alias en el ranking (Tarea 8.7, premios.sql)
    showcase         uuid[],                         -- las 3 piezas de su perfil público (null = sus 3 mejores)
    created_at       timestamptz not null default now(),
    constraint accounts_alias_format check (alias ~ '^[A-Za-zÑñ0-9_]{3,16}$'),
    constraint accounts_alias_key_format check (alias_key ~ '^[a-z0-9_]{3,16}$')
);

create table if not exists public.account_results (
    seq        bigint generated always as identity,  -- orden en que llegaron (dentro de un día, el de juego)
    user_id    uuid not null references auth.users (id) on delete cascade,
    game       text not null check (game in ('reto', 'mas-o-menos', 'adivina', 'carrera', '3x3', 'tiro')),
    day        date not null,                        -- día del reto (España, cambia a las 7:00)
    points     smallint not null check (points between 0 and 60),
    total_ms   integer not null default 0 check (total_ms >= 0),   -- tiempo de respuesta (desempate, Tarea 8.6)
    rows       text[] not null default '{}',         -- cuadros para compartir ("oocx"), nunca la solución
    run_id     uuid not null unique,                 -- la partida del recibo: vale una sola vez
    par_n      integer,                              -- el par del día al apuntarlo: partidas acabadas…
    par_median real,                                 -- …y su mediana de puntos (`parOf` en lib/elo.ts)
    ranked     boolean not null default false,       -- puntúa en el ranking (Tarea 8.6): partida con sesión y a tiempo
    claimed_at timestamptz not null default now(),
    primary key (user_id, game, day)
);

-- Tarea 8.6, en bases de datos con las tablas ya creadas
alter table public.accounts add column if not exists elo integer not null default 0;
alter table public.accounts add column if not exists elo_season integer;
alter table public.account_results add column if not exists ranked boolean not null default false;
-- Tarea 8.7
alter table public.accounts add column if not exists seal text;
alter table public.accounts add column if not exists showcase uuid[];
-- Tarea 8.18: cuándo llegó cada uno a sus puntos (para las cuentas de antes: su último resultado del Reto o, sin él, su alta)
do $$
begin
    if not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'accounts' and column_name = 'elo_at') then
        alter table public.accounts add column elo_at timestamptz not null default now();
        update public.accounts a
           set elo_at = coalesce((select max(r.claimed_at) from public.account_results r where r.user_id = a.user_id and r.game = 'reto'), a.created_at);
    end if;
end;
$$;
-- Tareas 8.10 y 8.11: el 3×3 y Tiro Ciego; Tarea 8.13: el Reto
alter table public.account_results drop constraint if exists account_results_game_check;
alter table public.account_results add constraint account_results_game_check check (game in ('reto', 'mas-o-menos', 'adivina', 'carrera', '3x3', 'tiro'));
-- El ranking suma por días
create index if not exists account_results_ranked_day on public.account_results (day, user_id) where ranked;

-- Tarea 8.22: imagen de perfil (null = la inicial; 'a:…' = avatar de dibujo; 'p:…' = su foto) y el tope de fotos por día
alter table public.accounts add column if not exists avatar text;
alter table public.accounts add column if not exists photo_day date;
alter table public.accounts add column if not exists photo_tries smallint not null default 0;
alter table public.accounts add column if not exists photo_blocked_until timestamptz;   -- tras quitarle una foto denunciada
alter table public.accounts drop constraint if exists accounts_avatar_format;
alter table public.accounts add constraint accounts_avatar_format check (avatar is null or avatar ~ '^(a:[a-z0-9-]{2,20}|p:[0-9a-f]{32})$');

-- La foto, ya revisada (WebP o JPEG de 192 px, unos 10-20 KB). Solo una por cuenta: al cambiarla, la anterior se borra.
create table if not exists public.account_photos (
    id         text primary key check (id ~ '^[0-9a-f]{32}$'),   -- al azar: en el ranking nunca va el id de la cuenta
    user_id    uuid not null references auth.users (id) on delete cascade,
    mime       text not null check (mime in ('image/webp', 'image/jpeg')),
    image      bytea not null check (octet_length(image) between 100 and 65536),
    created_at timestamptz not null default now()
);
create index if not exists account_photos_user on public.account_photos (user_id);

-- Denuncias de una foto: una por cuenta (se borran con la foto)
create table if not exists public.account_photo_reports (
    photo_id   text not null references public.account_photos (id) on delete cascade,
    reporter   uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (photo_id, reporter)
);

alter table public.accounts enable row level security;         -- sin policy: nadie las lee ni escribe directamente
alter table public.account_results enable row level security;
alter table public.account_photos enable row level security;
alter table public.account_photo_reports enable row level security;

-- Los resultados de una cuenta, por días y en el orden en que llegaron
create or replace function private.account_results_json(p_user uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'day', r.day, 'game', r.game, 'points', r.points, 'rows', to_jsonb(r.rows),
               'par_n', r.par_n, 'par_median', r.par_median, 'ranked', r.ranked
           ) order by r.day, r.seq), '[]'::jsonb)
      from public.account_results r
     where r.user_id = p_user;
$$;
revoke all on function private.account_results_json(uuid) from public, anon, authenticated;

-- La cuenta ({alias, alias_changed_at, created_at, favorites, favorites_at, elo, elo_season, avatar, results}) o null si
-- aún no ha elegido alias
create or replace function public.account_get(p_secret text, p_user uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select jsonb_build_object(
               'alias', a.alias, 'alias_changed_at', a.alias_changed_at, 'created_at', a.created_at,
               'favorites', a.favorites, 'favorites_at', a.favorites_at,
               'elo', a.elo, 'elo_season', a.elo_season, 'avatar', a.avatar,
               'results', private.account_results_json(a.user_id)
           ) into v_account
      from public.accounts a
     where a.user_id = p_user;
    return v_account;
end;
$$;

-- Crea la cuenta con su alias (ya comprobado por la web: formato y palabras ofensivas). 'ok', 'taken' o 'exists'.
create or replace function public.account_create(p_secret text, p_user uuid, p_alias text, p_key text) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_user is null or p_alias is null or p_alias !~ '^[A-Za-zÑñ0-9_]{3,16}$' or p_key is null or p_key !~ '^[a-z0-9_]{3,16}$' then
        raise exception 'Alias no válido';
    end if;

    -- Quien entró con Google y no eligió alias en una semana: fuera lo que dio Google
    delete from auth.users u
     where u.created_at < now() - interval '7 days'
       and u.id <> p_user
       and not exists (select 1 from public.accounts a where a.user_id = u.id);

    if exists (select 1 from public.accounts a where a.user_id = p_user) then
        return 'exists';
    end if;
    begin
        insert into public.accounts (user_id, alias, alias_key) values (p_user, p_alias, p_key);
    exception when unique_violation then
        if exists (select 1 from public.accounts a where a.user_id = p_user) then
            return 'exists';
        end if;
        return 'taken';
    end;
    return 'ok';
end;
$$;

-- Cambia el alias: una vez por semana (cambiar solo mayúsculas, siempre). {status: 'ok'|'same'|'taken'|'too-soon', next}
create or replace function public.account_rename(p_secret text, p_user uuid, p_alias text, p_key text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account public.accounts;
begin
    perform private.gm_check_secret(p_secret);
    if p_alias is null or p_alias !~ '^[A-Za-zÑñ0-9_]{3,16}$' or p_key is null or p_key !~ '^[a-z0-9_]{3,16}$' then
        raise exception 'Alias no válido';
    end if;
    select * into v_account from public.accounts a where a.user_id = p_user for update;
    if not found then
        raise exception 'Sin cuenta';
    end if;
    if v_account.alias = p_alias then
        return jsonb_build_object('status', 'same');
    end if;
    if v_account.alias_key = p_key then
        update public.accounts set alias = p_alias where user_id = p_user;
        return jsonb_build_object('status', 'ok');
    end if;
    if v_account.alias_changed_at is not null and v_account.alias_changed_at > now() - interval '7 days' then
        return jsonb_build_object('status', 'too-soon', 'next', v_account.alias_changed_at + interval '7 days');
    end if;
    begin
        update public.accounts set alias = p_alias, alias_key = p_key, alias_changed_at = now() where user_id = p_user;
    exception when unique_violation then
        return jsonb_build_object('status', 'taken');
    end;
    return jsonb_build_object('status', 'ok');
end;
$$;

-- Apunta resultados con recibo ya comprobado por la web ([{game, day, points, total_ms, rows, run_id, ranked}], en el orden
-- en que se jugaron). Una partida ya apuntada (en esta cuenta o en otra) o un reto que ya tenía resultado ese día no cambian nada.
-- Cada uno se guarda con el par de su día en ese momento. Devuelve todos los resultados de la cuenta.
create or replace function public.account_claim(p_secret text, p_user uuid, p_results jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if jsonb_typeof(p_results) is distinct from 'array' or jsonb_array_length(p_results) > 500 or length(p_results::text) > 200000 then
        raise exception 'Resultados no válidos';
    end if;
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        raise exception 'Sin cuenta';
    end if;

    insert into public.account_results (user_id, game, day, points, total_ms, rows, run_id, par_n, par_median, ranked)
        select p_user, x.game, x.day, x.points, x.total_ms, x.rows, x.run_id,
               (s.stats ->> 'n')::integer, (s.stats ->> 'median')::real, x.ranked
          from (
            select e.value ->> 'game' as game,
                   (e.value ->> 'day')::date as day,
                   (e.value ->> 'points')::smallint as points,
                   coalesce((e.value ->> 'total_ms')::integer, 0) as total_ms,
                   coalesce(array(select jsonb_array_elements_text(e.value -> 'rows')), '{}') as rows,
                   (e.value ->> 'run_id')::uuid as run_id,
                   coalesce((e.value ->> 'ranked')::boolean, false) as ranked,
                   e.ord
              from jsonb_array_elements(p_results) with ordinality as e(value, ord)
          ) x
          cross join lateral (select private.game_par_stats(x.game, x.day) as stats) s
         order by x.ord
        on conflict do nothing;

    return private.account_results_json(p_user);
end;
$$;

-- Guarda los favoritos si son más recientes que los de la cuenta. Devuelve los que valen: {favorites, favorites_at}.
create or replace function public.account_favorites(p_secret text, p_user uuid, p_favorites jsonb, p_at bigint) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_saved jsonb;
begin
    perform private.gm_check_secret(p_secret);
    if jsonb_typeof(p_favorites) is distinct from 'object' or length(p_favorites::text) > 20000 or p_at is null then
        raise exception 'Favoritos no válidos';
    end if;
    update public.accounts set favorites = p_favorites, favorites_at = p_at where user_id = p_user and favorites_at < p_at;
    select jsonb_build_object('favorites', a.favorites, 'favorites_at', a.favorites_at) into v_saved
      from public.accounts a
     where a.user_id = p_user;
    if v_saved is null then
        raise exception 'Sin cuenta';
    end if;
    return v_saved;
end;
$$;

-- Los puntos del Reto de la cuenta (Tarea 8.13; antes, el ELO de la 8.6), calculados por la web con sus resultados. Si
-- cambian, `elo_at` = ahora (Tarea 8.18: a igualdad de puntos, va delante quien llegó antes); si son los mismos, nada.
create or replace function public.account_set_elo(p_secret text, p_user uuid, p_elo integer, p_season integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_elo is null or p_elo < 0 or p_elo > 100000 or (p_season is not null and (p_season < 2000 or p_season > 3000)) then
        raise exception 'ELO no válido';
    end if;
    update public.accounts
       set elo = p_elo, elo_season = p_season, elo_at = now()
     where user_id = p_user and (elo is distinct from p_elo or elo_season is distinct from p_season);
end;
$$;

-- Borra la cuenta: sus resultados, su alias, sus favoritos, sus ligas (en cascada) y el usuario de Auth (el id y el
-- email de Google). Sus partidas de hoy dejan de ser suyas.
create or replace function public.account_delete(p_secret text, p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    delete from public.account_results where user_id = p_user;
    delete from public.accounts where user_id = p_user;
    update public.game_runs set user_id = null where user_id = p_user;
    delete from auth.users where id = p_user;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Tarea 8.22: imagen de perfil

-- Un avatar de dibujo ('a:balon') o la inicial (null). Si tenía foto, se borra.
create or replace function public.account_set_avatar(p_secret text, p_user uuid, p_avatar text) returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform private.gm_check_secret(p_secret);
    if p_avatar is not null and p_avatar !~ '^a:[a-z0-9-]{2,20}$' then
        raise exception 'Avatar no válido';
    end if;
    update public.accounts set avatar = p_avatar where user_id = p_user;
    if not found then
        raise exception 'Sin cuenta';
    end if;
    delete from public.account_photos where user_id = p_user;
    return p_avatar;
end;
$$;

-- Antes de revisar una foto, cuenta el intento (aprobada o no): 'ok', 'limit' (ya lleva `p_max` hoy) o 'blocked' (le
-- quitaron una por denuncias hace menos de 7 días).
create or replace function public.account_photo_try(p_secret text, p_user uuid, p_today date, p_max integer) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_account public.accounts;
begin
    perform private.gm_check_secret(p_secret);
    if p_today is null or p_max is null or p_max < 1 then
        raise exception 'Intento no válido';
    end if;
    select * into v_account from public.accounts where user_id = p_user for update;
    if not found then
        raise exception 'Sin cuenta';
    end if;
    if v_account.photo_blocked_until > now() then
        return 'blocked';
    end if;
    if v_account.photo_day is not distinct from p_today and v_account.photo_tries >= p_max then
        return 'limit';
    end if;
    update public.accounts
       set photo_tries = case when photo_day is not distinct from p_today then photo_tries + 1 else 1 end,
           photo_day = p_today
     where user_id = p_user;
    return 'ok';
end;
$$;

-- Guarda la foto ya revisada (en base64) y la pone de imagen; la anterior se borra. Devuelve su id.
create or replace function public.account_photo_save(p_secret text, p_user uuid, p_mime text, p_image text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id text := replace(gen_random_uuid()::text, '-', '');
begin
    perform private.gm_check_secret(p_secret);
    if p_mime is null or p_mime not in ('image/webp', 'image/jpeg') or p_image is null then
        raise exception 'Foto no válida';
    end if;
    if not exists (select 1 from public.accounts where user_id = p_user) then
        raise exception 'Sin cuenta';
    end if;
    delete from public.account_photos where user_id = p_user;
    insert into public.account_photos (id, user_id, mime, image) values (v_id, p_user, p_mime, decode(p_image, 'base64'));
    update public.accounts set avatar = 'p:' || v_id where user_id = p_user;
    return v_id;
end;
$$;

-- Una foto para enseñarla ({mime, data} en base64), solo mientras siga siendo la imagen de su cuenta.
create or replace function public.account_photo_get(p_secret text, p_id text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_photo jsonb;
begin
    perform private.gm_check_secret(p_secret);
    select jsonb_build_object('mime', p.mime, 'data', encode(p.image, 'base64')) into v_photo
      from public.account_photos p
      join public.accounts a on a.user_id = p.user_id and a.avatar = 'p:' || p.id
     where p.id = p_id;
    return v_photo;
end;
$$;

-- Denuncia la foto de un alias (quien denuncia tiene que tener cuenta): 'ok', 'removed' (con esta llega a `p_limit`
-- denuncias: se quita y su dueño no puede subir otra en 7 días), 'none' (no tiene foto) o 'self'.
create or replace function public.account_photo_report(p_secret text, p_reporter uuid, p_alias_key text, p_limit integer) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_owner public.accounts;
    v_photo text;
begin
    perform private.gm_check_secret(p_secret);
    if p_limit is null or p_limit < 1 then
        raise exception 'Denuncia no válida';
    end if;
    if not exists (select 1 from public.accounts where user_id = p_reporter) then
        raise exception 'Sin cuenta';
    end if;
    select * into v_owner from public.accounts where alias_key = p_alias_key for update;
    if not found or v_owner.avatar is null or v_owner.avatar not like 'p:%' then
        return 'none';
    end if;
    if v_owner.user_id = p_reporter then
        return 'self';
    end if;
    v_photo := substr(v_owner.avatar, 3);
    insert into public.account_photo_reports (photo_id, reporter) values (v_photo, p_reporter) on conflict do nothing;
    if (select count(*) from public.account_photo_reports where photo_id = v_photo) >= p_limit then
        update public.accounts set avatar = null, photo_blocked_until = now() + interval '7 days' where user_id = v_owner.user_id;
        delete from public.account_photos where id = v_photo;
        return 'removed';
    end if;
    return 'ok';
end;
$$;

revoke all on function public.account_get(text, uuid) from public;
revoke all on function public.account_create(text, uuid, text, text) from public;
revoke all on function public.account_rename(text, uuid, text, text) from public;
revoke all on function public.account_claim(text, uuid, jsonb) from public;
revoke all on function public.account_favorites(text, uuid, jsonb, bigint) from public;
revoke all on function public.account_set_elo(text, uuid, integer, integer) from public;
revoke all on function public.account_delete(text, uuid) from public;
revoke all on function public.account_set_avatar(text, uuid, text) from public;
revoke all on function public.account_photo_try(text, uuid, date, integer) from public;
revoke all on function public.account_photo_save(text, uuid, text, text) from public;
revoke all on function public.account_photo_get(text, text) from public;
revoke all on function public.account_photo_report(text, uuid, text, integer) from public;
grant execute on function public.account_get(text, uuid) to anon, authenticated;
grant execute on function public.account_create(text, uuid, text, text) to anon, authenticated;
grant execute on function public.account_rename(text, uuid, text, text) to anon, authenticated;
grant execute on function public.account_claim(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.account_favorites(text, uuid, jsonb, bigint) to anon, authenticated;
grant execute on function public.account_set_elo(text, uuid, integer, integer) to anon, authenticated;
grant execute on function public.account_delete(text, uuid) to anon, authenticated;
grant execute on function public.account_set_avatar(text, uuid, text) to anon, authenticated;
grant execute on function public.account_photo_try(text, uuid, date, integer) to anon, authenticated;
grant execute on function public.account_photo_save(text, uuid, text, text) to anon, authenticated;
grant execute on function public.account_photo_get(text, text) to anon, authenticated;
grant execute on function public.account_photo_report(text, uuid, text, integer) to anon, authenticated;

-- Cuentas y retos jugados:
--   select a.alias, a.created_at, count(r.*) as resultados, sum(r.points) as puntos
--     from public.accounts a left join public.account_results r on r.user_id = a.user_id
--    group by a.user_id order by a.created_at;
