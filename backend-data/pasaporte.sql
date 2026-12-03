-- =============================================================
-- Tarea 8.12: Pasaporte. Los partidos que cada cuenta marca con "Lo he visto", su nota (del 1 al 10, de medio en medio)
-- y la insignia "Testigo". Ejecutar en Supabase > SQL Editor DESPUÉS de gm.sql y cuentas.sql (usa
-- `private.gm_check_secret` y `public.accounts`). Volver a ejecutarlo no rompe nada.
--
-- Reglas (las mismas que `lib/pasaporte.ts`):
--   - Sin cuenta, el pasaporte vive en el dispositivo; con ella, la web sube cada cambio y baja los de tus otros
--     dispositivos. Para cada partido gana el cambio más reciente (`changed_at`, ms del dispositivo), también al
--     desmarcarlo: el partido se queda como `removed` para que los demás dispositivos lo quiten.
--   - Jornada, hora y equipos salen de `games` (nunca del cliente) y solo se puede marcar un partido que ya ha empezado
--     según el calendario (la ficha enseña "Lo he visto" desde la hora del salto inicial).
--   - "Testigo" solo se guarda si la nota de Hoopmeter del partido es 9,5 o más (la web solo la pide con la nota ya a la
--     vista: Nivel 2 o 3). Nunca sale de aquí la nota de Hoopmeter, el marcador ni el estado de un partido.
--
-- PRIVADA (RLS sin policy) y con la clave del servidor (GM_DB_SECRET en Vercel): la web comprueba antes el token de la
-- sesión y pasa el id del usuario. Se borra con la cuenta (en cascada con `auth.users`). El nivel de spoilers nunca se
-- guarda aquí.
-- =============================================================

create table if not exists public.passport_entries (
    user_id    uuid not null references auth.users (id) on delete cascade,
    game_id    text not null references public.games (id) on delete cascade,
    rating     numeric(3, 1),                        -- tu nota (1-10, de medio en medio) o null
    witness    boolean not null default false,       -- "Testigo": solo en partidos con 9,5 o más
    removed    boolean not null default false,       -- desmarcado (para tus otros dispositivos)
    changed_at bigint not null,                      -- ms del dispositivo que lo cambió: gana el más reciente
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id),
    constraint passport_entries_rating check (rating is null or (rating between 1 and 10 and rating * 2 = floor(rating * 2))),
    constraint passport_entries_removed check (not removed or (rating is null and not witness))
);

alter table public.passport_entries enable row level security;     -- sin policy: nadie la lee ni escribe directamente

-- Todo el pasaporte de una cuenta (también lo desmarcado), con el calendario de cada partido
create or replace function private.passport_json(p_user uuid) returns jsonb
language sql
stable
set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object(
               'game', p.game_id,
               'day', (g.game_datetime_utc at time zone 'America/New_York')::date,
               'utc', g.game_datetime_utc,
               'away', g.away_team_id,
               'home', g.home_team_id,
               'rating', p.rating,
               'witness', p.witness,
               'removed', p.removed,
               'at', p.changed_at
           ) order by g.game_datetime_utc, p.game_id), '[]'::jsonb)
      from public.passport_entries p
      join public.games g on g.id = p.game_id
     where p.user_id = p_user;
$$;
revoke all on function private.passport_json(uuid) from public, anon, authenticated;

-- Apunta los cambios ([{game, rating, witness, removed, at}], ya comprobados por la web) y devuelve todo el pasaporte.
-- Lo que no cuadra (un partido que no existe o que aún no ha empezado, una nota que no vale) no cambia nada.
create or replace function public.passport_sync(p_secret text, p_user uuid, p_changes jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_change  jsonb;
    v_game    public.games;
    v_removed boolean;
    v_rating  numeric;
    v_witness boolean;
    v_at      bigint;
begin
    perform private.gm_check_secret(p_secret);
    if not exists (select 1 from public.accounts a where a.user_id = p_user) then
        raise exception 'Sin cuenta';
    end if;
    if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) > 500 then
        raise exception 'Pasaporte no válido';
    end if;

    for v_change in select value from jsonb_array_elements(p_changes) loop
        continue when jsonb_typeof(v_change) is distinct from 'object'
            or jsonb_typeof(v_change -> 'game') is distinct from 'string'
            or jsonb_typeof(v_change -> 'at') is distinct from 'number';
        v_at := floor((v_change ->> 'at')::numeric);
        continue when v_at <= 0 or v_at > 9007199254740991;

        select g.* into v_game from public.games g where g.id = v_change ->> 'game';
        continue when v_game.id is null or v_game.game_datetime_utc > now();

        v_removed := coalesce(v_change -> 'removed' = 'true'::jsonb, false);
        v_rating := case when not v_removed and jsonb_typeof(v_change -> 'rating') = 'number' then (v_change ->> 'rating')::numeric end;
        if v_rating is not null and not (v_rating between 1 and 10 and v_rating * 2 = floor(v_rating * 2)) then
            v_rating := null;
        end if;
        v_witness := not v_removed and coalesce(v_change -> 'witness' = 'true'::jsonb, false)
            and coalesce(v_game.excitement_score >= 9.5, false);

        -- Una cuenta no pasa de 3.000 partidos (una temporada entera son ~1.300)
        continue when not exists (select 1 from public.passport_entries p where p.user_id = p_user and p.game_id = v_game.id)
            and (select count(*) from public.passport_entries p where p.user_id = p_user) >= 3000;

        insert into public.passport_entries as p (user_id, game_id, rating, witness, removed, changed_at, updated_at)
        values (p_user, v_game.id, v_rating, v_witness, v_removed, v_at, now())
        on conflict (user_id, game_id) do update
            set rating = excluded.rating,
                -- Testigo ganado se queda (un dispositivo sin sincronizar no lo quita), salvo al desmarcarlo
                witness = excluded.witness or (p.witness and not excluded.removed),
                removed = excluded.removed,
                changed_at = excluded.changed_at,
                updated_at = now()
          where p.changed_at < excluded.changed_at;
    end loop;

    return private.passport_json(p_user);
end;
$$;

revoke all on function public.passport_sync(text, uuid, jsonb) from public;
grant execute on function public.passport_sync(text, uuid, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Consultas útiles (solo lectura, en el SQL Editor):
-- Cuántas cuentas usan el pasaporte y cuántos partidos han marcado:
--   select count(distinct user_id) as cuentas, count(*) filter (where not removed) as vistos,
--          count(*) filter (where rating is not null) as con_nota, count(*) filter (where witness) as testigos
--     from public.passport_entries;
