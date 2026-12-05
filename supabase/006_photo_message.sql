-- Le dernier jour : quand la dernière case est réussie, la photo entière apparaît, avec un message écrit dessus.
-- Le message reste secret (non envoyé) tant que la dernière case n'est pas réussie.
alter table public.joueur add column if not exists photo_message text;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.cal_etat(text, uuid)'::regprocedure);
  if position('fond_complet' in d) = 0 then
    d := replace(d, $r$'fond_ouverte', coalesce(moi.photo_des_ouverture, false),$r$,
                    $r$'fond_ouverte', coalesce(moi.photo_des_ouverture, false),
    'fond_complet', exists (select 1 from public.progression pz join public.case_jour cz on cz.id = pz.case_id
                             where pz.joueur_id = moi.id and cz.occasion_id = o.id and cz.numero = o.nb_cases and pz.resolue_at is not null),
    'fond_message', (select moi.photo_message where exists (select 1 from public.progression pz join public.case_jour cz on cz.id = pz.case_id
                             where pz.joueur_id = moi.id and cz.occasion_id = o.id and cz.numero = o.nb_cases and pz.resolue_at is not null)),$r$);
    if position('fond_complet' in d) = 0 then raise exception 'cal_etat : remplacement impossible'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('public.adm_tout(text, text)'::regprocedure);
  if position($r$- 'photo_fond' - 'photo_message'$r$ in d) = 0 then
    d := replace(d, $r$(to_jsonb(j) - 'photo_fond')$r$, $r$(to_jsonb(j) - 'photo_fond' - 'photo_message')$r$);
    execute d;
  end if;
end $$;
