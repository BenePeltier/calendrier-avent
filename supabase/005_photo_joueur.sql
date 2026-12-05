-- Photo cachée propre à chaque joueur : chaque case terminée (ou ouverte, selon le réglage) en dévoile un morceau,
-- et le dernier jour elle est complète. Sans photo de joueur, on garde l'image de l'occasion (image_fond).
alter table public.joueur add column if not exists photo_fond text;
alter table public.joueur add column if not exists photo_des_ouverture boolean not null default false;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.cal_etat(text, uuid)'::regprocedure);
  if position('fond_ouverte' in d) = 0 then
    d := replace(d, $r$'fond', case when o.image_fond is null then null else md5(o.image_fond) end,$r$,
                    $r$'fond', case when coalesce(moi.photo_fond, o.image_fond) is null then null else md5(coalesce(moi.photo_fond, o.image_fond)) end,
    'fond_ouverte', coalesce(moi.photo_des_ouverture, false),$r$);
    if position('fond_ouverte' in d) = 0 then raise exception 'cal_etat : remplacement de fond impossible'; end if;
    execute d;
  end if;
  -- L'espace organisateur n'a pas besoin de recevoir les photos entières.
  d := pg_get_functiondef('public.adm_tout(text, text)'::regprocedure);
  if position($r$to_jsonb(j) - 'photo_fond'$r$ in d) = 0 then
    d := replace(d, 'to_jsonb(j) ||', $r$(to_jsonb(j) - 'photo_fond') ||$r$);
    execute d;
  end if;
end $$;

-- La photo n'est donnée qu'au joueur lui-même (sa clé secrète ?j=).
create or replace function public.cal_fond(p_slug text, p_joueur uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(j.photo_fond, o.image_fond)
    from public.occasion o left join public.joueur j on j.id = p_joueur and j.occasion_id = o.id
   where o.slug = p_slug
$$;
revoke all on function public.cal_fond(text, uuid) from public;
grant execute on function public.cal_fond(text, uuid) to anon, authenticated;
