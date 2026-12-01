# Le Coffre de l'Avent

Calendrier de l'Avent à énigmes : chaque matin une case s'ouvre et lance un jeu. Chaque jeu rapporte des points, et les points s'échangent contre des cadeaux d'un catalogue.

- `index.html` : l'écran des joueurs (lien `?c=<identifiant>`).
- `admin.html` : l'espace parent (même lien, protégé par un code PIN).
- `coffre/` : page d'entrée avec le titre et l'image d'aperçu du lien (générée par `outils/pages-apercu.py`).
- `supabase/001_schema.sql` : la base de données et ses fonctions.

## Anti-triche

Les énigmes, réponses, codes et identifiants ne sont jamais dans ce dépôt public. Ils vivent dans Supabase, dans des tables illisibles depuis le navigateur, et dans un dépôt privé séparé. Seules des fonctions serveur y accèdent, et elles vérifient la date et l'heure du serveur avant de livrer une case.

## Mise en place

1. Créer un projet Supabase et exécuter `supabase/001_schema.sql`.
2. Charger le contenu des cases (fichier privé, hors dépôt).
3. Renseigner l'adresse du projet et la clé publique dans `js/config.js`.
4. Publier avec GitHub Pages (branche `main`, dossier racine).

D'après le calendrier d'origine de benedictepeltierLS/calendrier-avent.
