-- Liens personnels : cal_etat ne renvoie plus la clé (id) des joueurs, seulement leur prénom.
-- Chaque joueur entre avec son propre lien ?j=<id> : impossible de jouer à la place d'un autre.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.cal_etat(text, uuid)'::regprocedure);
  d := replace(d, $r$jsonb_build_object('id', j.id, 'prenom', j.prenom)$r$, $r$jsonb_build_object('prenom', j.prenom)$r$);
  execute d;
end $$;
