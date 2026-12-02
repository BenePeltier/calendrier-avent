#!/usr/bin/env python3
"""Recrée les pages d'entrée propres à chaque calendrier (ex. chalendrier/index.html).

Quand on envoie un lien (Messages, WhatsApp…), l'aperçu lit le titre et l'image du HTML,
sans exécuter le JavaScript. Chaque calendrier a donc son dossier, copie de index.html
avec son titre et <base href="../"> pour charger les mêmes fichiers.
L'identifiant du calendrier reste dans le lien (?c=…), jamais dans ce dépôt public.

À relancer après chaque modification de index.html : python3 outils/pages-apercu.py
"""
import pathlib, re

RACINE = pathlib.Path(__file__).resolve().parent.parent
PAGES = {
    "coffre": ("Le Coffre de l’Avent", None),
    # Pages personnelles : le joueur vient de sa clé secrète dans le lien (?j=…), jamais de ce dépôt.
    "anthony": ("Le Coffre de l’Avent · Anthony", None),
    "matteo": ("Le Coffre de l’Avent · Matteo", None),
    # Calendrier de Béné : son thème, son nom d'appli et sa description.
    "bene": ("24 nuits pour toi", None),
}
# Réglages propres à une page : thème affiché dès le chargement, nom sur l'écran d'accueil, couleur, description.
OPTIONS = {
    "bene": {"theme": "coffre-boudoir", "appli": "24 nuits", "couleur": "#12050b", "description": "Une nuit, un jeu, un mot doux. Jusqu’à Noël.", "icone": "img/icones/bene"},
}

source = (RACINE / "index.html").read_text(encoding="utf-8")
for dossier, (titre, joueur) in PAGES.items():
    tete = '<meta charset="utf-8">\n  <base href="../">' + (f'\n  <meta name="joueur" content="{joueur}">' if joueur else "")
    page = source.replace('<meta charset="utf-8">', tete, 1)
    page = re.sub(r"<title>[^<]*</title>", f"<title>{titre}</title>", page, count=1)
    page = re.sub(r'(<meta property="og:title" content=")[^"]*(">)', rf"\g<1>{titre}\g<2>", page, count=1)
    o = OPTIONS.get(dossier)
    if o:
        page = page.replace('|| "coffre";', f'|| "{o['theme']}";', 1)
        page = re.sub(r'(<meta name="apple-mobile-web-app-title" content=")[^"]*(">)', rf"\g<1>{o['appli']}\g<2>", page, count=1)
        page = re.sub(r'(<meta name="theme-color" content=")[^"]*(">)', rf'\g<1>{o["couleur"]}\g<2>\n  <meta name="couleur-appli" content="{o["couleur"]}">', page, count=1)
        page = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*(">)', rf"\g<1>{o['description']}\g<2>", page)
        if o.get("icone"):
            # Icônes propres à ce calendrier (onglet, écran d'accueil, aperçu du lien) : <préfixe>-64/180/512.png
            i = o["icone"]
            page = page.replace('href="icone-64.png"', f'href="{i}-64.png"', 1).replace('href="icone-180.png"', f'href="{i}-180.png"', 1)
            page = page.replace('/icone-512.png"', f'/{i}-512.png"', 1)
            page = page.replace('<link rel="manifest"', f'<meta name="icone-appli" content="{i}">\n  <link rel="manifest"', 1)
    page = page.replace("<!doctype html>", f"<!doctype html>\n<!-- Copie générée par outils/pages-apercu.py : ne pas modifier à la main. -->", 1)
    (RACINE / dossier).mkdir(exist_ok=True)
    (RACINE / dossier / "index.html").write_text(page, encoding="utf-8")
    print(f"{dossier}/index.html : {titre}")
