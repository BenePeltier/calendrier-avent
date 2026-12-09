-- La Vitrine : des cadeaux que chaque joueur achète avec ses points, à partir d'une date.
-- Le classement reste sur les points GAGNÉS ; le solde = gagnés - dépensés.
alter table public.occasion add column if not exists vitrine_a_partir_de timestamptz;
alter table public.occasion add column if not exists vitrine_titre text not null default 'La Vitrine du Père Noël';
alter table public.occasion add column if not exists vitrine_message text;   -- petit mot affiché dans la vitrine (facultatif)

create table if not exists public.vitrine_article (
  id          uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references public.occasion(id) on delete cascade,
  joueur_id   uuid references public.joueur(id) on delete cascade,   -- null = pour tout le monde
  ordre       int  not null default 0,
  nom         text not null,
  description text,
  points      int  not null check (points > 0),
  image       text,
  created_at  timestamptz not null default now()
);
create table if not exists public.vitrine_achat (
  article_id uuid not null references public.vitrine_article(id) on delete cascade,
  joueur_id  uuid not null references public.joueur(id) on delete cascade,
  points     int  not null,
  achete_at  timestamptz not null default now(),
  primary key (article_id, joueur_id)
);
alter table public.vitrine_article enable row level security;
alter table public.vitrine_achat   enable row level security;

create or replace function public._depense(p_joueur uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.vitrine_achat where joueur_id = p_joueur
$$;
revoke all on function public._depense(uuid) from public, anon, authenticated;

-- cal_etat : la vitrine est-elle ouverte, et le solde du joueur.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.cal_etat(text, uuid)'::regprocedure);
  if position('vitrine_ouverte' in d) = 0 then
    d := replace(d, $r$'prix_flocon', o.prix_flocon,$r$,
                    $r$'prix_flocon', o.prix_flocon,
    'vitrine', case when o.vitrine_a_partir_de is null then null else jsonb_build_object(
                 'titre', o.vitrine_titre, 'message', o.vitrine_message, 'a_partir_de', o.vitrine_a_partir_de,
                 'vitrine_ouverte', now() >= o.vitrine_a_partir_de or coalesce(moi.test, false)) end,
    'solde', case when moi.id is null then null else public._total(o, moi.id) - public._depense(moi.id) end,$r$);
    if position('vitrine_ouverte' in d) = 0 then raise exception 'cal_etat : remplacement impossible'; end if;
    execute d;
  end if;
end $$;

create or replace function public.cal_vitrine(p_slug text, p_joueur uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o public.occasion; moi public.joueur;
begin
  o := public._occ(p_slug);
  select * into moi from public.joueur where id = p_joueur and occasion_id = o.id;
  if moi.id is null then raise exception 'joueur inconnu'; end if;
  if o.vitrine_a_partir_de is null or (now() < o.vitrine_a_partir_de and not moi.test) then raise exception 'La vitrine n''est pas encore ouverte'; end if;
  return jsonb_build_object(
    'titre', o.vitrine_titre,
    'message', o.vitrine_message,
    'solde', public._total(o, moi.id) - public._depense(moi.id),
    'gagnes', public._total(o, moi.id),
    'articles', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'nom', a.nom, 'description', a.description, 'points', a.points, 'image', a.image,
        'achete', exists (select 1 from public.vitrine_achat va where va.article_id = a.id and va.joueur_id = moi.id))
        order by a.ordre, a.points), '[]')
      from public.vitrine_article a where a.occasion_id = o.id and (a.joueur_id is null or a.joueur_id = moi.id)));
end $$;

create or replace function public.cal_acheter(p_slug text, p_joueur uuid, p_article uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion; moi public.joueur; a public.vitrine_article; solde int;
begin
  o := public._occ(p_slug);
  select * into moi from public.joueur where id = p_joueur and occasion_id = o.id for update;
  if moi.id is null then raise exception 'joueur inconnu'; end if;
  if o.vitrine_a_partir_de is null or (now() < o.vitrine_a_partir_de and not moi.test) then raise exception 'La vitrine n''est pas encore ouverte'; end if;
  select * into a from public.vitrine_article where id = p_article and occasion_id = o.id and (joueur_id is null or joueur_id = moi.id);
  if a.id is null then raise exception 'Ce cadeau n''existe pas'; end if;
  if exists (select 1 from public.vitrine_achat where article_id = a.id and joueur_id = moi.id) then raise exception 'Tu l''as déjà réservé'; end if;
  solde := public._total(o, moi.id) - public._depense(moi.id);
  if solde < a.points then raise exception 'Il te manque % points', a.points - solde; end if;
  insert into public.vitrine_achat (article_id, joueur_id, points) values (a.id, moi.id, a.points);
  return jsonb_build_object('ok', true, 'solde', solde - a.points);
end $$;

-- Organisateur : achats visibles dans l'espace admin.
create or replace function public.adm_vitrine(p_slug text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.occasion;
begin
  o := public._occ_admin(p_slug, p_pin);
  return jsonb_build_object(
    'a_partir_de', o.vitrine_a_partir_de,
    'joueurs', (select coalesce(jsonb_agg(jsonb_build_object('prenom', j.prenom, 'gagnes', public._total(o, j.id),
                   'solde', public._total(o, j.id) - public._depense(j.id)) order by j.ordre), '[]')
                from public.joueur j where j.occasion_id = o.id and not j.test),
    'articles', (select coalesce(jsonb_agg(jsonb_build_object('nom', a.nom, 'points', a.points,
                   'pour', (select prenom from public.joueur where id = a.joueur_id),
                   'achats', (select coalesce(jsonb_agg(jsonb_build_object('prenom', j.prenom, 'le', va.achete_at) order by va.achete_at), '[]')
                              from public.vitrine_achat va join public.joueur j on j.id = va.joueur_id where va.article_id = a.id and not j.test))
                   order by a.joueur_id, a.ordre, a.points), '[]')
                 from public.vitrine_article a where a.occasion_id = o.id));
end $$;

revoke all on function public.cal_vitrine(text, uuid) from public;
revoke all on function public.cal_acheter(text, uuid, uuid) from public;
revoke all on function public.adm_vitrine(text, text) from public;
grant execute on function public.cal_vitrine(text, uuid)        to anon, authenticated;
grant execute on function public.cal_acheter(text, uuid, uuid)  to anon, authenticated;
grant execute on function public.adm_vitrine(text, text)        to anon, authenticated;
