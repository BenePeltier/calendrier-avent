-- Passage de la version 1 (chasses au trésor) à la version 2 (un jeu par jour, des points, deux niveaux).
-- À exécuter une seule fois sur une base qui a reçu l'ancien 001_schema.sql, AVANT le nouveau 001_schema.sql.
-- Garde le calendrier et les joueuses ; remplace les cases et efface la progression.

drop function if exists public.cal_trouve(text, uuid, int, text);
drop function if exists public.cal_repondre(text, uuid, int, text);
drop function if exists public.adm_progression(text, text, uuid, int, text);
drop function if exists public.adm_maj_joueur(text, text, uuid, text);
drop table if exists public.progression cascade;
drop table if exists public.case_jour cascade;

alter table public.occasion add column if not exists paliers jsonb not null default '[]'::jsonb;
alter table public.occasion add column if not exists classement_visible boolean not null default true;
alter table public.occasion add column if not exists prix_flocon int not null default 50;
alter table public.joueur   add column if not exists niveau text not null default 'expert';
