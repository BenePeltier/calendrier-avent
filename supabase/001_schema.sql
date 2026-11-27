-- Les Mystères de l'Avent : schéma, sécurité et fonctions
-- Principe anti-triche : aucune table n'est lisible directement depuis le navigateur.
-- Tout passe par des fonctions SECURITY DEFINER qui vérifient la date et l'heure du serveur.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------- tables

create table if not exists public.occasion (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null,
  type            text not null default 'avent',       -- avent, voyage, anniversaire, autre
  titre           text not null,
  date_debut      date not null,
  nb_cases        int  not null default 24,
  heure_ouverture time not null default '07:00',
  fuseau          text not null default 'Europe/Paris',
  theme           text not null default 'nuit-hiver',
  message_final   text,
  pin_hash        text not null,
  created_at      timestamptz not null default now()
);

create table if not exists public.joueur (
  id          uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references public.occasion on delete cascade,
  prenom      text not null,
  ordre       int  not null default 0
);

create table if not exists public.case_jour (
  id           uuid primary key default gen_random_uuid(),
  occasion_id  uuid not null references public.occasion on delete cascade,
  numero       int  not null,
  position     int  not null,
  mecanique    text not null default 'texte',
  titre        text not null default '',
  contenu      jsonb not null default '{}'::jsonb,
  reponses     text[] not null default '{}',
  code         text,              -- étape intermédiaire facultative (cadenas)
  message_code text,              -- message affiché quand le code est bon
  piece        text not null,     -- l'indice du jour : la pièce où chercher
  precision    text,              -- précision facultative ajoutée par l'organisatrice
  indices      text[] not null default '{}',
  surprise     text,
  mot_secret   text not null,
  planque      text,              -- visible uniquement par l'organisatrice
  a_completer  boolean not null default false,
  unique (occasion_id, numero)
);

create table if not exists public.progression (
  joueur_id        uuid not null references public.joueur on delete cascade,
  case_id          uuid not null references public.case_jour on delete cascade,
  ouverte_at       timestamptz,
  code_ok_at       timestamptz,
  resolue_at       timestamptz,
  trouvee_at       timestamptz,
  indices_utilises int not null default 0,
  erreurs          int not null default 0,
  derniere_erreur  timestamptz,
  primary key (joueur_id, case_id)
);

alter table public.occasion    enable row level security;
alter table public.joueur      enable row level security;
alter table public.case_jour   enable row level security;
alter table public.progression enable row level security;
-- Aucune policy : l'accès direct est refusé à anon et authenticated.

-- ---------------------------------------------------------------- utilitaires

create or replace function public._norm(t text) returns text
language sql stable set search_path = public, extensions as $$
  select upper(regexp_replace(extensions.unaccent(coalesce(t, '')), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public._ouverture(o public.occasion, numero int) returns timestamptz
language sql stable as $$
  select (((o.date_debut + (numero - 1)) + o.heure_ouverture)::timestamp) at time zone o.fuseau
$$;

create or replace function public._etoiles(p public.progression) returns int
language sql immutable as $$
  select case when p.trouvee_at is null then 0
              else greatest(1, 3 - least(p.indices_utilises, 2)) end
$$;

create or replace function public._occ(p_slug text) returns public.occasion
language plpgsql stable security definer set search_path = public as $$
declare o public.occasion;
begin
  select * into o from public.occasion where slug = p_slug;
  if not found then raise exception 'calendrier introuvable'; end if;
  return o;
end $$;

create or replace function public._occ_admin(p_slug text, p_pin text) returns public.occasion
language plpgsql stable security definer set search_path = public, extensions as $$
declare o public.occasion;
begin
  o := public._occ(p_slug);
  if o.pin_hash <> extensions.crypt(coalesce(p_pin, ''), o.pin_hash) then
    raise exception 'code PIN incorrect';
  end if;
  return o;
end $$;

-- La case doit appartenir à l'occasion, le joueur aussi, et la date doit être passée.
create or replace function public._case_ouverte(o public.occasion, p_joueur uuid, p_numero int)
returns public.case_jour
language plpgsql stable security definer set search_path = public as $$
declare c public.case_jour;
begin
  if not exists (select 1 from public.joueur j where j.id = p_joueur and j.occasion_id = o.id) then
    raise exception 'joueur inconnu';
  end if;
  select * into c from public.case_jour where occasion_id = o.id and numero = p_numero;
  if not found then raise exception 'case inconnue'; end if;
  if now() < public._ouverture(o, p_numero) then
    raise exception 'pas encore';
  end if;
  return c;
end $$;

create or replace function public._etat_case(c public.case_jour, p public.progression, o public.occasion)
returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'numero', c.numero,
    'titre', c.titre,
    'mecanique', c.mecanique,
    'contenu', c.contenu,
    'nb_indices', coalesce(array_length(c.indices, 1), 0),
    'indices', to_jsonb(c.indices[1:coalesce(p.indices_utilises, 0)]),
    'a_code', c.code is not null,
    'message_code', case when p.code_ok_at is not null then c.message_code end,
    'resolue', p.resolue_at is not null,
    'piece', case when p.resolue_at is not null then c.piece end,
    'precision', case when p.resolue_at is not null then c.precision end,
    'trouvee', p.trouvee_at is not null,
    'mot_secret', case when p.trouvee_at is not null then c.mot_secret end,
    'etoiles', public._etoiles(p),
    'derniere', c.numero = o.nb_cases,
    'message_final', case when p.trouvee_at is not null and c.numero = o.nb_cases then o.message_final end
  )
$$;

-- ---------------------------------------------------------------- côté joueuse

create or replace function public.cal_etat(p_slug text, p_joueur uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o public.occasion;
begin
  o := public._occ(p_slug);
  return jsonb_build_object(
    'titre', o.titre,
    'type', o.type,
    'theme', o.theme,
    'nb_cases', o.nb_cases,
    'maintenant', now(),
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'prenom', j.prenom) order by j.ordre), '[]')
                from public.joueur j where j.occasion_id = o.id),
    'cases', (select coalesce(jsonb_agg(jsonb_build_object(
                  'numero', c.numero,
                  'position', c.position,
                  'ouverture', public._ouverture(o, c.numero),
                  'disponible', now() >= public._ouverture(o, c.numero),
                  'ouverte', p.ouverte_at is not null,
                  'resolue', p.resolue_at is not null,
                  'trouvee', p.trouvee_at is not null,
                  'etoiles', coalesce(public._etoiles(p), 0)
                ) order by c.position), '[]')
              from public.case_jour c
              left join public.progression p on p.case_id = c.id and p.joueur_id = p_joueur
              where c.occasion_id = o.id)
  );
end $$;

create or replace function public.cal_ouvrir(p_slug text, p_joueur uuid, p_numero int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion; c public.case_jour; p public.progression;
begin
  o := public._occ(p_slug);
  c := public._case_ouverte(o, p_joueur, p_numero);
  insert into public.progression (joueur_id, case_id, ouverte_at)
  values (p_joueur, c.id, now())
  on conflict (joueur_id, case_id) do nothing;
  select * into p from public.progression where joueur_id = p_joueur and case_id = c.id;
  return public._etat_case(c, p, o);
end $$;

create or replace function public.cal_repondre(p_slug text, p_joueur uuid, p_numero int, p_reponse text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion; c public.case_jour; p public.progression; r text; attente int;
begin
  o := public._occ(p_slug);
  c := public._case_ouverte(o, p_joueur, p_numero);
  select * into p from public.progression where joueur_id = p_joueur and case_id = c.id for update;
  if not found then raise exception 'case non ouverte'; end if;
  if p.resolue_at is not null then return public._etat_case(c, p, o) || '{"ok": true}'; end if;

  -- Après 3 erreurs, une pause de 2 minutes entre deux essais (contre les réponses au hasard).
  if p.erreurs >= 3 and p.derniere_erreur > now() - interval '2 minutes' then
    attente := ceil(extract(epoch from (p.derniere_erreur + interval '2 minutes' - now())));
    return jsonb_build_object('ok', false, 'attente', attente);
  end if;

  r := public._norm(p_reponse);

  if c.code is not null and p.code_ok_at is null then
    if r = public._norm(c.code) then
      update public.progression set code_ok_at = now() where joueur_id = p_joueur and case_id = c.id
      returning * into p;
      return public._etat_case(c, p, o) || '{"ok": true, "etape": "code"}';
    end if;
  end if;

  if exists (select 1 from unnest(c.reponses) a where public._norm(a) = r) and r <> '' then
    update public.progression set resolue_at = now() where joueur_id = p_joueur and case_id = c.id
    returning * into p;
    return public._etat_case(c, p, o) || '{"ok": true}';
  end if;

  update public.progression set erreurs = erreurs + 1, derniere_erreur = now()
  where joueur_id = p_joueur and case_id = c.id;
  return jsonb_build_object('ok', false);
end $$;

create or replace function public.cal_indice(p_slug text, p_joueur uuid, p_numero int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion; c public.case_jour; p public.progression;
begin
  o := public._occ(p_slug);
  c := public._case_ouverte(o, p_joueur, p_numero);
  update public.progression
     set indices_utilises = least(indices_utilises + 1, coalesce(array_length(c.indices, 1), 0))
   where joueur_id = p_joueur and case_id = c.id and resolue_at is null
  returning * into p;
  if p is null then
    select * into p from public.progression where joueur_id = p_joueur and case_id = c.id;
  end if;
  return public._etat_case(c, p, o);
end $$;

create or replace function public.cal_trouve(p_slug text, p_joueur uuid, p_numero int, p_mot text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion; c public.case_jour; p public.progression;
begin
  o := public._occ(p_slug);
  c := public._case_ouverte(o, p_joueur, p_numero);
  select * into p from public.progression where joueur_id = p_joueur and case_id = c.id;
  if p.resolue_at is null then return jsonb_build_object('ok', false, 'raison', 'jeu'); end if;
  if public._norm(p_mot) <> public._norm(c.mot_secret) then
    return jsonb_build_object('ok', false);
  end if;
  update public.progression set trouvee_at = coalesce(trouvee_at, now())
   where joueur_id = p_joueur and case_id = c.id
  returning * into p;
  return public._etat_case(c, p, o) || '{"ok": true}';
end $$;

-- ---------------------------------------------------------------- côté organisatrice

create or replace function public.adm_tout(p_slug text, p_pin text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare o public.occasion;
begin
  o := public._occ_admin(p_slug, p_pin);
  return jsonb_build_object(
    'occasion', to_jsonb(o) - 'pin_hash',
    'maintenant', now(),
    'joueurs', (select coalesce(jsonb_agg(to_jsonb(j) order by j.ordre), '[]')
                from public.joueur j where j.occasion_id = o.id),
    'cases', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('ouverture', public._ouverture(o, c.numero))
                                         order by c.numero), '[]')
              from public.case_jour c where c.occasion_id = o.id),
    'progression', (select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('numero', c.numero, 'etoiles', public._etoiles(p))), '[]')
                    from public.progression p
                    join public.case_jour c on c.id = p.case_id
                    where c.occasion_id = o.id)
  );
end $$;

create or replace function public.adm_maj_case(p_slug text, p_pin text, p_numero int, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.occasion;
begin
  o := public._occ_admin(p_slug, p_pin);
  update public.case_jour set
    titre        = coalesce(p_data->>'titre', titre),
    mecanique    = coalesce(p_data->>'mecanique', mecanique),
    contenu      = coalesce(p_data->'contenu', contenu),
    reponses     = coalesce((select array_agg(x) from jsonb_array_elements_text(p_data->'reponses') x), reponses),
    code         = case when p_data ? 'code' then nullif(p_data->>'code', '') else code end,
    message_code = case when p_data ? 'message_code' then nullif(p_data->>'message_code', '') else message_code end,
    piece        = coalesce(p_data->>'piece', piece),
    precision    = case when p_data ? 'precision' then nullif(p_data->>'precision', '') else precision end,
    indices      = coalesce((select array_agg(x) from jsonb_array_elements_text(p_data->'indices') x where x <> ''), case when p_data ? 'indices' then '{}' else indices end),
    surprise     = coalesce(p_data->>'surprise', surprise),
    mot_secret   = coalesce(p_data->>'mot_secret', mot_secret),
    planque      = case when p_data ? 'planque' then nullif(p_data->>'planque', '') else planque end,
    a_completer  = coalesce((p_data->>'a_completer')::boolean, a_completer)
  where occasion_id = o.id and numero = p_numero;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.adm_maj_occasion(p_slug text, p_pin text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.occasion;
begin
  o := public._occ_admin(p_slug, p_pin);
  update public.occasion set
    titre           = coalesce(p_data->>'titre', titre),
    date_debut      = coalesce((p_data->>'date_debut')::date, date_debut),
    heure_ouverture = coalesce((p_data->>'heure_ouverture')::time, heure_ouverture),
    message_final   = case when p_data ? 'message_final' then p_data->>'message_final' else message_final end
  where id = o.id;
  return jsonb_build_object('ok', true);
end $$;

-- Valider une case à la place d'une joueuse (en cas de blocage), ou tout remettre à zéro.
create or replace function public.adm_progression(p_slug text, p_pin text, p_joueur uuid, p_numero int, p_action text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.occasion; c public.case_jour;
begin
  o := public._occ_admin(p_slug, p_pin);
  select * into c from public.case_jour where occasion_id = o.id and numero = p_numero;
  if p_action = 'valider' then
    insert into public.progression (joueur_id, case_id, ouverte_at, resolue_at, trouvee_at)
    values (p_joueur, c.id, now(), now(), now())
    on conflict (joueur_id, case_id) do update
      set resolue_at = coalesce(progression.resolue_at, now()),
          trouvee_at = coalesce(progression.trouvee_at, now());
  elsif p_action = 'effacer' then
    delete from public.progression where joueur_id = p_joueur and case_id = c.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Renommer une joueuse, ou en ajouter une (p_joueur null).
create or replace function public.adm_maj_joueur(p_slug text, p_pin text, p_joueur uuid, p_prenom text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.occasion;
begin
  o := public._occ_admin(p_slug, p_pin);
  if p_joueur is null then
    insert into public.joueur (occasion_id, prenom, ordre)
    values (o.id, p_prenom, (select coalesce(max(ordre), -1) + 1 from public.joueur where occasion_id = o.id));
  else
    update public.joueur set prenom = p_prenom where id = p_joueur and occasion_id = o.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- droits

-- On ne touche qu'aux fonctions du calendrier (le projet peut contenir d'autres choses).
revoke all on function public._norm(text) from public, anon, authenticated;
revoke all on function public._ouverture(public.occasion, int) from public, anon, authenticated;
revoke all on function public._etoiles(public.progression) from public, anon, authenticated;
revoke all on function public._occ(text) from public, anon, authenticated;
revoke all on function public._occ_admin(text, text) from public, anon, authenticated;
revoke all on function public._case_ouverte(public.occasion, uuid, int) from public, anon, authenticated;
revoke all on function public._etat_case(public.case_jour, public.progression, public.occasion) from public, anon, authenticated;
revoke all on function public.cal_etat(text, uuid) from public;
revoke all on function public.cal_ouvrir(text, uuid, int) from public;
revoke all on function public.cal_repondre(text, uuid, int, text) from public;
revoke all on function public.cal_indice(text, uuid, int) from public;
revoke all on function public.cal_trouve(text, uuid, int, text) from public;
revoke all on function public.adm_tout(text, text) from public;
revoke all on function public.adm_maj_case(text, text, int, jsonb) from public;
revoke all on function public.adm_maj_occasion(text, text, jsonb) from public;
revoke all on function public.adm_progression(text, text, uuid, int, text) from public;
revoke all on function public.adm_maj_joueur(text, text, uuid, text) from public;
grant execute on function public.cal_etat(text, uuid)                    to anon, authenticated;
grant execute on function public.cal_ouvrir(text, uuid, int)             to anon, authenticated;
grant execute on function public.cal_repondre(text, uuid, int, text)     to anon, authenticated;
grant execute on function public.cal_indice(text, uuid, int)             to anon, authenticated;
grant execute on function public.cal_trouve(text, uuid, int, text)       to anon, authenticated;
grant execute on function public.adm_tout(text, text)                    to anon, authenticated;
grant execute on function public.adm_maj_case(text, text, int, jsonb)    to anon, authenticated;
grant execute on function public.adm_maj_occasion(text, text, jsonb)     to anon, authenticated;
grant execute on function public.adm_progression(text, text, uuid, int, text) to anon, authenticated;
grant execute on function public.adm_maj_joueur(text, text, uuid, text) to anon, authenticated;
