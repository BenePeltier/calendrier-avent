-- Classement : on ajoute le nombre de jeux terminés de chacun (« faites »), à côté de son total.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.cal_etat(text, uuid)'::regprocedure);
  if position('''faites''' in d) = 0 then
    d := replace(d, $r$jsonb_build_object('prenom', j.prenom, 'total', public._total(o, j.id))$r$,
                    $r$jsonb_build_object('prenom', j.prenom, 'total', public._total(o, j.id), 'faites',
                       (select count(*) from public.progression pf join public.case_jour cf on cf.id = pf.case_id
                         where pf.joueur_id = j.id and cf.occasion_id = o.id and pf.resolue_at is not null))$r$);
    execute d;
  end if;
end $$;
