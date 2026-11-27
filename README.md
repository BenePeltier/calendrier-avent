# Les Mystères de l'Avent

Calendrier de l'Avent à énigmes : chaque matin une case s'ouvre avec un effet magique et lance un jeu. La bonne réponse donne la pièce de la maison où chercher la surprise du jour, cachée la veille par l'organisatrice.

- `index.html` : l'écran des joueuses (lien `?c=<identifiant>`).
- `admin.html` : l'espace organisatrice (même lien, protégé par un code PIN).
- `supabase/001_schema.sql` : la base de données et ses fonctions.

## Anti-triche

Les énigmes, réponses et mots secrets ne sont jamais dans ce dépôt ni dans le code de la page. Ils vivent dans Supabase, dans des tables illisibles depuis le navigateur. Seules des fonctions serveur y accèdent, et elles vérifient la date et l'heure du serveur avant de livrer une case.

## Mise en place

1. Créer un projet Supabase et exécuter `supabase/001_schema.sql`.
2. Charger le contenu des cases (fichier privé, hors dépôt).
3. Renseigner l'adresse du projet et la clé publique dans `js/config.js`.
4. Publier le dossier avec GitHub Pages.
