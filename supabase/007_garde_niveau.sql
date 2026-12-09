-- Verrou : le niveau (junior / expert) d'un vrai joueur ne peut plus changer une fois qu'il a commencé à jouer.
create or replace function public._garde_niveau() returns trigger language plpgsql as $$
begin
  if new.niveau is distinct from old.niveau and not old.test
     and exists (select 1 from public.progression p where p.joueur_id = old.id)
     and coalesce(current_setting('cal.changer_niveau', true), '') <> 'oui' then
    raise exception 'Le niveau de % ne peut plus changer : il a déjà joué (set cal.changer_niveau = oui pour forcer).', old.prenom;
  end if;
  return new;
end $$;
drop trigger if exists garde_niveau on public.joueur;
create trigger garde_niveau before update of niveau on public.joueur for each row execute function public._garde_niveau();
