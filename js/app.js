// Écran des joueuses : calendrier, ouverture magique des cases, jeu du jour, points et flocons.
(function () {
  const { rpc, slugDepuisUrl } = window.CalAPI;
  const E = window.Effets;
  const { el } = window.Jeux;

  const contenu = document.getElementById("contenu");
  const bandeau = document.getElementById("bandeau");
  const puceScore = document.getElementById("puce-etoiles");
  const btnJoueuse = document.getElementById("btn-joueuse");
  const btnSon = document.getElementById("btn-son");

  const slug = slugDepuisUrl();
  // Mode test de l'organisatrice : lien ?t=<joueuse d'essai>, jamais enregistré sur le téléphone.
  const testId = new URLSearchParams(location.search).get("t");
  let etat = null;
  let decalage = 0; // heure du serveur moins heure du téléphone
  let joueur = null;
  let minuteur = null;

  const cleJoueuse = () => `cal-joueuse-${slug}`;
  const maintenant = () => new Date(Date.now() + decalage);

  function lireJoueuse() { try { return localStorage.getItem(cleJoueuse()); } catch (e) { return null; } }
  function ecrireJoueuse(id) { try { localStorage.setItem(cleJoueuse(), id); } catch (e) {} }

  const fmtDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
  const fmtHeure = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });
  const fmtNombre = new Intl.NumberFormat("fr-FR");
  function quand(iso) {
    const d = new Date(iso);
    const h = fmtHeure.format(d).replace(":00", " h").replace(":", " h ");
    return `${fmtDate.format(d).replace(/ 1 /, " 1er ")} à ${h}`;
  }
  const pts = (n) => `${fmtNombre.format(n)} point${Math.abs(n) > 1 ? "s" : ""}`;

  // ------------------------------------------------------------ chargement

  async function charger() {
    etat = await rpc("cal_etat", { p_slug: slug, p_joueur: joueur });
    decalage = new Date(etat.maintenant).getTime() - Date.now();
    dessinerTitre();
    document.title = etat.titre;
    appliquerTheme(etat.theme);
  }

  // En-tête : le nom en deux temps (« Le Coffre » / « de l'Avent ») et un mot personnel avec le compte à rebours.
  function dessinerTitre() {
    const t = String(etat.titre || "");
    const i = t.search(/ (de|du|des|pour) /i);
    const titre = document.getElementById("titre");
    if (i > 0) titre.replaceChildren(el("span", { class: "mot", text: t.slice(0, i) }), el("span", { class: "suite" }, el("span", { text: t.slice(i + 1) })));
    else titre.textContent = t;
    const st = document.getElementById("sous-titre");
    if (!etat.moi) return;
    const maint = maintenant();
    const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "numeric", timeZone: "Europe/Paris" }).format(maint).split("/").map(Number);
    const heure = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hour12: false, timeZone: "Europe/Paris" }).format(maint));
    const salut = heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";
    const nuits = jour[1] === 12 ? 25 - jour[0] : null;
    const compte = nuits === null || nuits < 0 ? "" : nuits === 0 ? " · Joyeux Noël !" : nuits === 1 ? " · Noël, c’est demain" : ` · encore ${nuits} nuits avant Noël`;
    st.replaceChildren(el("span", { class: "salut", text: `${salut} ${etat.moi.prenom}` }), compte);
  }

  // Apparence choisie par l'organisatrice (« nuit-hiver » par défaut, « botanique » ou une variante « botanique-… »).
  // Une variante reprend tout le thème « botanique » et change seulement ses ornements.
  const themeDeBase = (t) => (t && t.startsWith("botanique") ? "botanique" : t && t.startsWith("coffre") ? "coffre" : t);
  // Gardée sur le téléphone pour l'appliquer dès le chargement suivant, sans éclair de l'autre thème.
  const COULEUR_BARRE = { botanique: "#f3ead8", coffre: "#070b1a", "coffre-boudoir": "#12050b" };
  function appliquerTheme(theme) {
    const t = theme && theme !== "nuit-hiver" ? theme : "";
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", COULEUR_BARRE[t] || COULEUR_BARRE[themeDeBase(t)] || "#0a1330");
    try { if (t) localStorage.setItem(`cal-theme:${slug}`, t); else localStorage.removeItem(`cal-theme:${slug}`); } catch (e) {}
  }

  async function demarrer() {
    E.neige(document.getElementById("neige"));
    majBoutonSon();
    btnSon.addEventListener("click", () => { E.basculeSon(); majBoutonSon(); });
    if (!testId) btnJoueuse.addEventListener("click", ecranChoix);
    puceScore.addEventListener("click", () => { if (etat && etat.moi) panneauScore(); });

    if (!slug) {
      contenu.replaceChildren(el("p", { class: "bandeau", text: "Ce lien est incomplet. Demande le bon lien à l’organisateur." }));
      return;
    }
    try {
      // Lien personnel ?j=<clé du joueur> : chacun a le sien, on ne peut pas jouer à la place de l'autre.
      const cle = new URLSearchParams(location.search).get("j");
      if (cle && !testId) ecrireJoueuse(cle);
      joueur = testId || lireJoueuse();
      await charger();
      if (testId && !etat.moi) {
        contenu.replaceChildren(el("p", { class: "bandeau", text: "Ce lien de test ne marche plus. Rouvre-le depuis l’espace parent." }));
        return;
      }
      if ((!joueur || !etat.moi) && !testId && etat.joueurs.length === 1) {
        // Une seule personne joue : pas besoin de lui demander qui elle est.
        joueur = etat.joueurs[0].id; ecrireJoueuse(joueur); await charger();
      }
      if (!joueur || !etat.moi) { joueur = null; ecranChoix(); return; }
      dessinerCalendrier();
      surveiller();
      if (!testId) setTimeout(proposerRaccourci, 1200);
    } catch (e) {
      contenu.replaceChildren(el("p", { class: "bandeau", text: `Impossible de charger le calendrier : ${e.message}` }));
    }
  }

  function majBoutonSon() {
    const actif = E.sonActif();
    btnSon.textContent = actif ? "🔔" : "🔕";
    btnSon.classList.toggle("muet", !actif);
    btnSon.setAttribute("aria-label", actif ? "Couper le son" : "Activer le son");
  }

  // ------------------------------------------------------------ choix de la joueuse

  function ecranChoix() {
    // Les clés des joueurs ne sont plus envoyées : sans lien personnel, pas de choix possible.
    const avecCles = etat && etat.joueurs.some((j) => j.id);
    if (!avecCles) {
      if (etat && etat.moi) return;
      bandeau.classList.add("masque");
      btnJoueuse.textContent = "…";
      contenu.replaceChildren(el("p", { class: "bandeau", text: "Ce lien n’est pas complet : ouvre le lien personnel que Papa t’a envoyé." }));
      return;
    }
    bandeau.classList.add("masque");
    btnJoueuse.textContent = "…";
    const boutons = (etat ? etat.joueurs : []).map((j) =>
      el("button", { type: "button", text: j.prenom, onclick: async () => {
        joueur = j.id; ecrireJoueuse(j.id);
        await charger(); dessinerCalendrier(); surveiller();
      } }));
    contenu.replaceChildren(el("p", { class: "sous-titre", text: "Qui joue sur ce téléphone ?" }), el("div", { class: "choix-joueuse" }, boutons));
  }

  // ------------------------------------------------------------ calendrier

  function statut(c) {
    if (!c.disponible) return "verrouillee";
    if (c.resolue) return "terminee";
    if (c.ouverte) return "ouverte";
    return "disponible";
  }

  // Petits motifs sur certaines portes (thèmes botaniques) : motif et coin (bg, bd, hd).
  const DECOS = {
    botanique: { 6: "baies hd", 13: "pin bg", 14: "baies hd", 15: "houx bg", 23: "houx bd", 24: "grand-pin bg" },
    "botanique-chat": {
      1: "brin-baies hd", 2: "rameau bd", 3: "houx-1 bg", 6: "rameau-2 bd", 7: "brindille hd", 8: "brin-baies-2 hd", 9: "souris bg", 13: "sapin hd",
      14: "houx-2 bd", 15: "brin-g hd", 18: "houx-1 hd", 19: "branche-baies bg", 20: "brin-baies-2 bg", 21: "houx-2 bg", 23: "brin-g bd", 24: "couronne",
    },
  };

  // ------------------------------------------------------------ raccourci sur l'écran d'accueil
  // Le manifeste démarre sur l'adresse exacte (avec ?c= et ?j=) : l'icône ouvre toujours le bon calendrier.
  // Nom court de l'appli, propre à chaque page d'entrée (« Le Coffre », « 24 nuits »…).
  const nomAppli = (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content || "Le Coffre";
  const couleurAppli = (document.querySelector('meta[name="couleur-appli"]') || {}).content || "#070b1a";
  const icone = (document.querySelector('meta[name="icone-appli"]') || {}).content || "icone";
  try {
    const lien = document.querySelector('link[rel="manifest"]');
    if (lien && slug) {
      const abs = (f) => new URL(f, document.baseURI).href;
      const m = { name: document.title, short_name: nomAppli, start_url: location.href, scope: abs("./"), display: "standalone",
        background_color: couleurAppli, theme_color: couleurAppli, lang: "fr",
        icons: [{ src: abs(icone + "-512.png"), sizes: "512x512", type: "image/png" }, { src: abs(icone + "-180.png"), sizes: "180x180", type: "image/png" }] };
      lien.href = "data:application/manifest+json," + encodeURIComponent(JSON.stringify(m));
    }
  } catch (e) {}
  let invite = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; });

  function proposerRaccourci() {
    const installe = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    let vu = 0;
    try { vu = Number(localStorage.getItem("cal-raccourci") || 0); } catch (e) {}
    if (installe || vu >= 2 || document.querySelector(".voile, .raccourci")) return;
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios && !/Android/.test(ua)) return;
    const svg = (d) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = d; return el("span", { class: "pictos" }, s); };
    const partager = () => svg('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>');
    const plus = () => svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>');
    const fermer = (fait) => {
      try { localStorage.setItem("cal-raccourci", fait ? 9 : vu + 1); } catch (e) {}
      fond.remove();
    };
    let etapes;
    if (ios) etapes = [
      el("li", {}, el("span", {}, "Touche ", partager(), " « Partager », en bas de Safari (ou en haut à droite).")),
      el("li", {}, el("span", {}, "Fais défiler et choisis ", plus(), " « Sur l’écran d’accueil »."))
      , el("li", {}, el("span", { text: `Touche « Ajouter ». ${nomAppli} s’ouvrira comme une vraie appli, en plein écran.` })),
    ];
    else etapes = [
      el("li", {}, el("span", { text: "Touche le menu ⋮ en haut à droite de Chrome." })),
      el("li", {}, el("span", { text: "Choisis « Ajouter à l’écran d’accueil » (ou « Installer l’application »)." })),
      el("li", {}, el("span", { text: `Confirme. ${nomAppli} s’ouvrira comme une vraie appli.` })),
    ];
    const actions = el("div", { class: "actions" },
      el("button", { type: "button", class: "btn secondaire", text: "Plus tard", onclick: () => fermer(false) }),
      invite && !ios
        ? el("button", { type: "button", class: "btn", text: "Installer", onclick: async () => { invite.prompt(); const r = await invite.userChoice; fermer(r.outcome === "accepted"); } })
        : el("button", { type: "button", class: "btn", text: "C’est fait", onclick: () => fermer(true) }));
    const fond = el("div", { class: "raccourci", role: "dialog", "aria-modal": "true" },
      el("div", { class: "feuille" },
        el("h2", { text: nomAppli === "Le Coffre" ? "Garde ton Coffre sous la main" : `Garde « ${nomAppli} » sous la main` }),
        el("p", { text: "Ajoute-le à ton écran d’accueil : une icône rien qu’à toi, et chaque matin ta case du jour en un geste." }),
        el("ol", {}, etapes), actions));
    fond.addEventListener("click", (e) => { if (e.target === fond) fermer(false); });
    document.body.appendChild(fond);
  }

  // Toutes les cases sur un seul écran de téléphone : la hauteur des rangées s'adapte à la place restante.
  let hauteurEcran = 0, largeurEcran = 0;
  function ajusterGrille() {
    const g = contenu.querySelector(".calendrier");
    if (!g) return;
    const gap = parseFloat(getComputedStyle(g).rowGap) || 10;
    const cellules = [...g.children].reduce((n, c) => {
      const st = getComputedStyle(c), span = (v) => Number((v.match(/span (\d+)/) || [0, 1])[1]);
      return n + span(st.gridColumnStart + " " + st.gridColumnEnd) * span(st.gridRowStart + " " + st.gridRowEnd);
    }, 0);
    const lignes = Math.ceil(cellules / 4);
    const haut = g.getBoundingClientRect().top + window.scrollY;
    const bas = parseFloat(getComputedStyle(document.querySelector(".page")).paddingBottom) || 16;
    // Hauteur prise une seule fois : sur iPhone, la barre de Safari qui se replie en défilant ne doit rien faire bouger.
    if (!hauteurEcran || window.innerWidth !== largeurEcran) { hauteurEcran = window.innerHeight; largeurEcran = window.innerWidth; }
    const dispo = hauteurEcran - haut - bas;
    const largeur = (g.clientWidth - 3 * gap) / 4;
    const h = Math.max(48, Math.min(largeur, (dispo - (lignes - 1) * gap) / lignes));
    g.style.gridAutoRows = `${Math.floor(h)}px`;
  }
  window.addEventListener("resize", () => { if (window.innerWidth !== largeurEcran) { hauteurEcran = 0; ajusterGrille(); } });
  new MutationObserver(ajusterGrille).observe(contenu, { childList: true });
  new MutationObserver(ajusterGrille).observe(bandeau, { childList: true, attributes: true });

  function dessinerCalendrier() {
    btnJoueuse.textContent = etat.moi ? `${etat.moi.prenom}${etat.joueurs.some((j) => j.id) ? " ▾" : ""}` : "…";
    // Classement visible : une médaille sur la puce du score (1er, 2e…), le détail en la touchant.
    const rang = etat.moi && etat.classement && etat.classement.length > 1 && etat.moi.total > 0
      ? etat.classement.findIndex((x) => x.prenom === etat.moi.prenom) : -1;
    const medaille = ["🥇", "🥈", "🥉"][rang];
    puceScore.replaceChildren(medaille ? el("span", { class: "medaille", text: medaille }) : el("span", { class: "symbole-score", "aria-hidden": "true" }), fmtNombre.format(etat.moi ? etat.moi.total : 0));
    puceScore.setAttribute("aria-label", `Mon score : ${pts(etat.moi ? etat.moi.total : 0)}. Voir le détail`);

    // La case du jour (la plus récente déjà ouverte par la date) est mise en avant ; en mode test avant le début, la première à faire.
    const ouvertesParDate = etat.cases.filter((c) => new Date(c.ouverture) <= maintenant() && !c.resolue);
    const duJour = ouvertesParDate.sort((a, b) => b.numero - a.numero)[0]
      || (etat.moi && etat.moi.test ? etat.cases.filter((c) => !c.resolue).sort((a, b) => a.numero - b.numero)[0] : null);
    const grille = el("div", { class: "calendrier" }, etat.cases.map((c) => {
      const s = statut(c);
      const taille = c.numero === etat.nb_cases ? " grande" : c.numero === 1 ? " large" : "";
      const interieur = s === "terminee"
        ? [c.lettre ? el("span", { class: "flocon-case", text: c.lettre }) : el("span", { text: "✓" }), el("span", { class: "points-case", text: `${c.points}\u00a0pts` })]
        : el("span", { class: "etincelle", text: "✨" });
      const libelle = { verrouillee: "pas encore ouverte", terminee: `terminée, ${pts(c.points)}`, ouverte: "commencée", disponible: "disponible" }[s];
      const jour = duJour && duJour.numero === c.numero && s !== "verrouillee" ? " aujourdhui" : "";
      const decos = DECOS[etat.theme] || DECOS.botanique;
      const deco = decos[c.numero] ? el("span", { class: `deco ${decos[c.numero]}`, "aria-hidden": "true" }) : null;
      const b = el("button", { class: `case c${c.numero % 4} ${s}${taille}${jour}`, "data-n": c.numero, type: "button", "aria-label": `Case ${c.numero}, ${libelle}` },
        el("div", { class: "interieur" }, interieur),
        el("div", { class: "porte" }, deco, el("span", { class: "numero", text: c.numero }), s === "verrouillee" ? el("span", { class: "cadenas", text: "🔒" }) : null));
      b.addEventListener("click", () => toucherCase(c, b));
      return b;
    }));
    const tout = (etat.cases.length > 0 && etat.cases.every((c) => c.resolue)) || !!etat.fond_complet;
    let basculer = null;
    if (etat.fond_complet) {
      basculer = el("button", { class: "btn", type: "button", text: "🎄 Revoir mes cases" });
      basculer.addEventListener("click", () => {
        const cases = grille.classList.toggle("voir-cases");
        basculer.textContent = cases ? "🖼️ Revoir la photo" : "🎄 Revoir mes cases";
      });
    }
    const voirImage = tout ? el("div", { class: "rangee centre", style: "margin-top:16px;gap:10px;flex-wrap:wrap" }, basculer,
      el("button", { class: "btn", type: "button", text: "🖼️ Voir l’image en entier", onclick: imageEntiere })) : null;
    contenu.replaceChildren(grille, voirImage || "");
    majBandeau();
    placerFond(grille);
    proposerSurprise();
    majVitrine();
  }

  // ------------------------------------------------------------ la Vitrine : des cadeaux achetés avec les points
  // Un bouton 🎁 dans l'en-tête dès l'ouverture ; la première fois, une révélation plein écran.

  function majVitrine() {
    const v = etat && etat.vitrine;
    let btn = document.getElementById("btn-vitrine");
    if (!v || !v.vitrine_ouverte || !etat.moi) { if (btn) btn.remove(); return; }
    if (!btn) {
      btn = el("button", { class: "puce puce-vitrine", id: "btn-vitrine", type: "button", "aria-label": v.titre, text: "🎁" });
      btn.addEventListener("click", ouvrirVitrine);
      btnJoueuse.before(btn);
    }
    const cle = `cal-vitrine-vue-${slug}-${joueur}`;
    let vue = false;
    try { vue = localStorage.getItem(cle) === "1"; } catch (e) {}
    if (!vue && !document.querySelector(".voile")) {
      try { localStorage.setItem(cle, "1"); } catch (e) {}
      revelerVitrine();
    }
  }

  function revelerVitrine() {
    const v = etat.vitrine;
    const { fenetre, fermer } = fenetreModale(v.titre);
    const boite = el("div", { class: "cadeau-boite", "aria-hidden": "true", text: "🎁" });
    const entrer = el("button", { class: "btn plein", type: "button", text: "Entrer dans la vitrine" });
    entrer.addEventListener("click", () => { fermer(); setTimeout(ouvrirVitrine, 380); });
    fenetre.append(el("div", { class: "fenetre-entete" }, el("div", {}), boutonFermer(fermer)),
      el("div", { class: "cadeau-zone vitrine-revelation" }, boite,
        el("p", { class: "etiquette-cadeau", text: "Surprise !" }),
        el("h2", { class: "cadeau-titre", text: v.titre }),
        el("p", { class: "consigne centre-texte", text: "Le Père Noël a ouvert sa vitrine rien que pour toi. Tes points sont devenus une monnaie : choisis les cadeaux que tu veux, quand tu veux. Achète petit tout de suite, ou économise pour le plus beau." }),
        v.message ? el("p", { class: "consigne centre-texte vitrine-message", text: v.message }) : null,
        el("p", { class: "vitrine-solde-grand" }, el("strong", { text: fmtNombre.format(etat.solde || 0) }), " points à dépenser"),
        entrer));
    setTimeout(() => { E.fanfare(); E.confettis(); E.vibre([20, 40, 20]); }, 300);
  }

  async function ouvrirVitrine() {
    if (document.querySelector(".voile")) return;
    const { fenetre, fermer, quandFerme } = fenetreModale(etat.vitrine.titre);
    let achat = false;
    quandFerme(async () => { if (achat) { try { await charger(); dessinerCalendrier(); } catch (e) {} } });
    const corps = el("div", {}, el("p", { class: "chargement", text: "La vitrine s’illumine…" }));
    fenetre.append(el("div", { class: "fenetre-entete" }, el("div", {}, el("p", { class: "jour", text: etat.moi.prenom }), el("h2", { text: etat.vitrine.titre })), boutonFermer(fermer)), corps);
    async function dessiner() {
      let d;
      try { d = await rpc("cal_vitrine", { p_slug: slug, p_joueur: joueur }); }
      catch (e) { corps.replaceChildren(el("p", { class: "consigne", text: e.message || "La vitrine est fermée pour l’instant." })); return; }
      const articles = d.articles || [];
      const solde = el("div", { class: "vitrine-solde" }, el("span", { text: "Mon solde" }), el("strong", { text: pts(d.solde) }));
      const liste = el("div", { class: "vitrine-grille" }, articles.map((a) => {
        const manque = a.points - d.solde;
        const bouton = el("button", { class: `btn ${a.achete ? "" : "plein"}`, type: "button", disabled: a.achete || manque > 0 ? "" : null,
          text: a.achete ? "✓ Réservé" : manque > 0 ? `Encore ${fmtNombre.format(manque)} pts` : "Je le veux" });
        let confirme = false;
        bouton.addEventListener("click", async () => {
          if (a.achete || manque > 0) return;
          if (!confirme) { confirme = true; bouton.textContent = `Confirmer : −${fmtNombre.format(a.points)} pts`; bouton.classList.add("confirmer"); return; }
          bouton.disabled = true;
          try {
            await rpc("cal_acheter", { p_slug: slug, p_joueur: joueur, p_article: a.id });
            achat = true; E.fanfare(); E.confettis(); E.vibre([20, 40, 20]);
            E.toast(`🎁 ${a.nom} : réservé ! Le Père Noël est prévenu.`, 3500);
            dessiner();
          } catch (e) { bouton.disabled = false; E.toast(e.message || "Oups, réessaie."); }
        });
        return el("div", { class: `vitrine-article ${a.achete ? "achete" : ""}` },
          a.image ? el("div", { class: "vitrine-image" }, el("img", { src: a.image, alt: "", loading: "lazy" })) : el("div", { class: "vitrine-image vide", text: "🎁" }),
          el("div", { class: "vitrine-texte" },
            el("p", { class: "vitrine-nom", text: a.nom }),
            a.description ? el("p", { class: "vitrine-desc", text: a.description }) : null,
            el("p", { class: "vitrine-prix", text: pts(a.points) })),
          bouton);
      }));
      corps.replaceChildren(...[solde,
        d.message ? el("p", { class: "consigne centre-texte vitrine-message", text: d.message }) : null,
        articles.length ? liste : el("p", { class: "consigne centre-texte", text: "Le Père Noël installe encore ses cadeaux… Reviens un peu plus tard !" }),
        el("p", { class: "consigne centre-texte vitrine-note", text: "Tes points gagnés comptent toujours pour le classement, même quand tu les dépenses ici." })].filter(Boolean));
    }
    dessiner();
  }

  // ------------------------------------------------------------ image derrière les portes
  // Chaque case terminée dévoile son morceau d'une grande image (photo choisie par l'organisatrice,
  // ou l'illustration de Noël). L'image n'est téléchargée qu'une fois, puis gardée sur le téléphone.

  const FOND_DEFAUT = "img/fond-noel.svg";
  const FONDS_THEME = { botanique: "img/fond-botanique.svg" };
  let fond = { version: undefined, src: null, img: null };

  async function chargerFond() {
    const version = etat.fond || `defaut-${etat.theme || ""}`;
    if (fond.version === version && fond.img) return fond;
    // Thème « coffre » : pas d'illustration par défaut, seulement la photo choisie par l'organisateur.
    if (!etat.fond && themeDeBase(etat.theme) === "coffre") { fond = { version, src: null, img: null }; return fond; }
    let src = FONDS_THEME[themeDeBase(etat.theme)] || FOND_DEFAUT;
    if (etat.fond) {
      const cle = `cal-fond-${slug}-${joueur || ""}`;
      let cache = null;
      try { cache = JSON.parse(localStorage.getItem(cle) || "null"); } catch (e) {}
      let data = cache && cache.v === etat.fond ? cache.data : null;
      if (!data) {
        try { data = await rpc("cal_fond", { p_slug: slug, p_joueur: joueur || null }); } catch (e) {}
        if (data) { try { localStorage.setItem(cle, JSON.stringify({ v: etat.fond, data })); } catch (e) {} }
      }
      if (data) {
        // Une adresse courte (blob:) plutôt que la photo entière recopiée dans le style de 24 cases.
        try { src = URL.createObjectURL(await (await fetch(data)).blob()); } catch (e) { src = data; }
      }
    }
    const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    fond = { version, src, img };
    return fond;
  }

  async function placerFond(grille) {
    const f = await chargerFond();
    if (!f.img || !grille.isConnected) return;
    const g = grille.getBoundingClientRect();
    const iw = f.img.naturalWidth || 400, ih = f.img.naturalHeight || 700;
    const k = Math.max(g.width / iw, g.height / ih);
    const bw = iw * k, bh = ih * k, ox = (bw - g.width) / 2, oy = (bh - g.height) / 2;
    // Le dernier jour (dernière case réussie) : la photo entière, sans les cadres, avec le message éventuel.
    const complet = !!etat.fond_complet;
    if (complet) {
      grille.classList.add("photo-complete");
      grille.style.backgroundImage = `url("${f.src}")`;
      grille.style.backgroundSize = `${bw}px ${bh}px`;
      grille.style.backgroundPosition = `${-ox}px ${-oy}px`;
      if (etat.fond_message && !grille.querySelector(".message-photo")) {
        grille.append(el("div", { class: "message-photo", "aria-hidden": "true" }, el("p", { text: etat.fond_message })));
      }
    }
    for (const b of grille.querySelectorAll(complet ? ".case" : etat.fond_ouverte ? ".case.terminee, .case.ouverte" : ".case.terminee")) {
      const r = b.getBoundingClientRect();
      const int = b.querySelector(".interieur");
      b.classList.add("avec-fond");
      int.style.backgroundImage = `url("${f.src}")`;
      int.style.backgroundSize = `${bw}px ${bh}px`;
      int.style.backgroundPosition = `${-(r.left - g.left + ox)}px ${-(r.top - g.top + oy)}px`;
    }
  }
  let finRedim = null;
  window.addEventListener("resize", () => {
    clearTimeout(finRedim);
    finRedim = setTimeout(() => { const g = document.querySelector(".calendrier"); if (g) placerFond(g); }, 150);
  });

  function imageEntiere() {
    const { fenetre, fermer } = fenetreModale("L’image en entier");
    fenetre.append(
      el("div", { class: "fenetre-entete" }, el("div", {}, el("h2", { text: "L’image en entier" })), boutonFermer(fermer)),
      el("div", { class: "image-entiere-cadre" },
        el("img", { class: "image-entiere", src: fond.src || FOND_DEFAUT, alt: "L’image cachée derrière les portes" }),
        etat.fond_message ? el("div", { class: "message-photo" }, el("p", { text: etat.fond_message })) : null));
  }

  // ------------------------------------------------------------ cadeau surprise
  // L'organisatrice l'envoie depuis son espace ; il s'ouvre la prochaine fois que le calendrier s'affiche.

  const surprisesMontrees = new Set();
  function proposerSurprise() {
    const s = etat && etat.surprise;
    if (!s || surprisesMontrees.has(s.id) || document.querySelector(".voile")) return;
    surprisesMontrees.add(s.id);
    const { fenetre, fermer, quandFerme } = fenetreModale("Cadeau surprise");
    const boite = el("div", { class: "cadeau-boite", "aria-hidden": "true", text: "🎁" });
    const ouvrir = el("button", { class: "btn plein", type: "button", text: "Ouvrir mon cadeau" });
    const zone = el("div", { class: "cadeau-zone" }, boite,
      el("h2", { class: "cadeau-titre", text: "Une surprise t’attend !" }),
      el("p", { class: "consigne centre-texte", text: "Quelqu’un a pensé à toi aujourd’hui…" }), ouvrir);
    let ouvert = false;
    ouvrir.addEventListener("click", () => {
      if (ouvert) return;
      ouvert = true;
      rpc("cal_surprise_vue", { p_slug: slug, p_joueur: joueur, p_id: s.id }).catch(() => {});
      boite.classList.add("ouvre");
      E.fanfare(); E.confettis(); E.vibre([20, 40, 20]);
      setTimeout(() => {
        zone.replaceChildren(
          el("p", { class: "etiquette-cadeau", text: "🎁 Ta surprise" }),
          el("p", { class: "cadeau-message", text: s.message }),
          s.image ? el("img", { class: "cadeau-image", src: s.image, alt: "" }) : null,
          el("button", { class: "btn plein", type: "button", text: "Merci !", onclick: fermer }));
      }, 700);
    });
    // Fermée sans l'ouvrir : elle reviendra au prochain affichage du calendrier.
    quandFerme(() => { if (!ouvert) surprisesMontrees.delete(s.id); });
    fenetre.append(el("div", { class: "fenetre-entete" }, el("div", {}), boutonFermer(fermer)), zone);
  }

  function majBandeau() {
    const dispo = etat.cases.filter((c) => c.disponible);
    const prochaine = etat.cases.filter((c) => !c.disponible).sort((a, b) => a.numero - b.numero)[0];
    const aJouer = dispo.filter((c) => !c.resolue).sort((a, b) => b.numero - a.numero)[0];
    bandeau.classList.remove("masque");
    if (etat.moi && etat.moi.test) {
      bandeau.replaceChildren("✎ ", el("strong", { text: "Mode test" }), " · Toutes les cases sont accessibles");
    } else if (!dispo.length && prochaine) {
      bandeau.replaceChildren("La première case s’ouvrira le ", el("strong", { text: quand(prochaine.ouverture) }), ". Patience…");
    } else if (aJouer) {
      bandeau.replaceChildren("✨ ", el("strong", { text: `La case ${aJouer.numero} t’attend !` }));
    } else if (prochaine) {
      bandeau.replaceChildren("Prochaine case : ", el("strong", { text: quand(prochaine.ouverture) }));
    } else {
      bandeau.replaceChildren(el("strong", { text: "Joyeux Noël !" }));
    }
    // Un seul bloc de texte (le thème « botanique » l'encadre de deux filets).
    bandeau.replaceChildren(el("span", { class: "texte-bandeau" }, [...bandeau.childNodes]));
  }

  // Recharge quand une nouvelle case s'ouvre, et toutes les 5 minutes.
  function surveiller() {
    clearTimeout(minuteur);
    const prochaine = etat.cases.filter((c) => !c.disponible).sort((a, b) => a.numero - b.numero)[0];
    let attente = 5 * 60 * 1000;
    if (prochaine) attente = Math.min(attente, Math.max(1000, new Date(prochaine.ouverture) - maintenant() + 1500));
    minuteur = setTimeout(async () => {
      if (!document.querySelector(".voile")) { try { await charger(); dessinerCalendrier(); } catch (e) {} }
      surveiller();
    }, attente);
  }
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && etat && joueur && !document.querySelector(".voile")) {
      try { await charger(); dessinerCalendrier(); surveiller(); } catch (e) {}
    }
  });

  async function toucherCase(c, bouton) {
    if (document.querySelector(".voile")) return; // une case est déjà ouverte
    if (!c.disponible) {
      bouton.classList.remove("secoue"); void bouton.offsetWidth; bouton.classList.add("secoue");
      E.vibre(30);
      E.toast(`Patience… rendez-vous le ${quand(c.ouverture)}.`);
      return;
    }
    const premiereFois = !c.ouverte;
    const promesse = rpc("cal_ouvrir", { p_slug: slug, p_joueur: joueur, p_numero: c.numero });
    if (premiereFois) {
      const r = bouton.getBoundingClientRect();
      bouton.classList.add("anim-ouverture");
      await E.ouverture(r, c.numero);
    }
    try {
      const donnees = await promesse;
      ouvrirFenetre(donnees, c);
    } catch (e) {
      bouton.classList.remove("anim-ouverture");
      E.toast(e.message === "pas encore" ? "Pas encore ! Reviens plus tard." : e.message);
    }
  }

  // ------------------------------------------------------------ fenêtres

  function fenetreModale(titreAria) {
    const voile = el("div", { class: "voile", role: "dialog", "aria-modal": "true", "aria-label": titreAria });
    const fenetre = el("div", { class: "fenetre", tabindex: "-1" });
    voile.appendChild(fenetre);
    document.body.appendChild(voile);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    contenu.inert = true;
    setTimeout(() => fenetre.focus({ preventScroll: true }), 50);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => voile.classList.add("visible"));
    let surFermeture = null;
    const fermer = () => {
      voile.classList.remove("visible");
      document.body.style.overflow = "";
      if (!document.querySelectorAll(".voile.visible").length) contenu.inert = false;
      setTimeout(() => voile.remove(), 350);
      document.removeEventListener("keydown", echap);
      if (surFermeture) surFermeture();
    };
    function echap(e) { if (e.key === "Escape") fermer(); }
    voile.addEventListener("click", (e) => { if (e.target === voile) fermer(); });
    document.addEventListener("keydown", echap);
    return { fenetre, fermer, quandFerme: (f) => (surFermeture = f) };
  }

  function boutonFermer(fermer) {
    return el("button", { class: "bouton-icone", type: "button", "aria-label": "Fermer", text: "✕", onclick: fermer });
  }

  // Le détail du score : total, paliers, classement, flocons.
  function panneauScore() {
    const { fenetre, fermer } = fenetreModale("Mon score");
    const total = etat.moi.total;
    const paliers = (etat.paliers || []).slice().sort((a, b) => a.points - b.points);
    const maxi = Math.max(paliers.length ? paliers[paliers.length - 1].points : 1000, total) * 1.08;
    const prochain = paliers.find((p) => total < p.points);
    const barre = el("div", { class: "jauge" },
      el("div", { class: "jauge-remplie", style: `width:${Math.min(100, (total / maxi) * 100)}%` }),
      paliers.map((p) => el("div", { class: `jauge-palier ${total >= p.points ? "atteint" : ""}`, style: `left:${(p.points / maxi) * 100}%` })));
    const legende = el("div", { class: "legende-paliers" }, paliers.map((p, i) => el("span", { class: `palier ${total >= p.points ? "atteint" : ""}` },
      `${total >= p.points ? "✓" : i === 0 ? "🎁" : "⭐"} ${p.nom} : ${fmtNombre.format(p.points)}`)));
    const lettres = etat.cases.filter((c) => c.numero < etat.nb_cases).sort((a, b) => a.numero - b.numero);
    fenetre.append(
      el("div", { class: "fenetre-entete" }, el("div", {}, el("p", { class: "jour", text: etat.moi.prenom }), el("h2", { text: "Mon score" })), boutonFermer(fermer)),
      el("div", { class: "bloc centre-texte" },
        el("div", { class: "grand-score", text: fmtNombre.format(total) }),
        el("p", { class: "consigne", style: "margin:0", text: "points" }),
        barre, legende,
        el("p", { class: "texte-jeu", style: "margin-top:12px", text: prochain ? `Encore ${pts(prochain.points - total)} pour « ${prochain.nom} ».` : (paliers.length ? "Tous les paliers sont atteints. Bravo !" : "") })),
      etat.classement ? el("div", { class: "bloc" }, el("p", { class: "etiquette-bloc", text: "Les scores de la famille" }),
        el("ol", { class: "classement" }, etat.classement.map((x) => el("li", { class: x.prenom === etat.moi.prenom ? "moi" : null },
          el("span", {}, x.prenom, x.faites !== undefined ? el("small", { class: "faites", text: `${x.faites} jeu${x.faites > 1 ? "x" : ""} terminé${x.faites > 1 ? "s" : ""}` }) : null),
          el("strong", { text: fmtNombre.format(x.total) }))))) : null,
      etat.flocons === false ? null : el("div", { class: "bloc" }, el("p", { class: "etiquette-bloc", text: "Mes flocons" }),
        el("p", { class: "consigne", text: "Chaque jeu terminé donne un flocon et sa lettre. Garde-les précieusement : ils serviront le 24." }),
        el("div", { class: "flocons" }, lettres.map((c) => el("div", { class: `flocon ${c.lettre ? "gagne" : ""}`, title: `Case ${c.numero}` },
          el("span", { class: "lettre-flocon", text: c.lettre || "❄" }), el("span", { class: "jour-flocon", text: c.numero }))))),
      el("div", { class: "bloc" }, el("p", { class: "etiquette-bloc", text: "Comment gagner des points" }),
        el("ul", { class: "regles" },
          el("li", { text: "Chaque jeu rapporte jusqu’à 100 points." }),
          el("li", { text: "Un indice coûte 15 points." }),
          el("li", { text: "Un jeu terminé un autre jour que le sien perd 20 points." }),
          el("li", { text: "Pour les jeux à score, la meilleure tentative compte." }))));
  }

  function ouvrirFenetre(donnees, c) {
    const { fenetre, fermer, quandFerme } = fenetreModale(`Case ${c.numero}`);
    quandFerme(async () => { try { await charger(); dessinerCalendrier(); surveiller(); } catch (e) {} });

    let d = donnees;
    const zoneJeu = el("div", { class: "bloc zone-jeu" });
    const zoneBas = el("div");
    const args = (extra) => ({ p_slug: slug, p_joueur: joueur, p_numero: c.numero, ...extra });

    function traiter(r) {
      if (!r || r.numero === undefined) return r;
      const avant = d;
      d = r;
      rafraichir();
      if (!avant.resolue && d.resolue) celebrer(r);
      else if (r.etape_ok || (d.items_ok || []).length > (avant.items_ok || []).length) { E.carillon(); E.vibre([30, 50, 30]); }
      else if (r.points_obtenus !== undefined) E.toast(r.points_obtenus >= avant.points ? `Nouveau record : ${pts(r.points_obtenus)} !` : `${pts(r.points_obtenus)} pour cette partie. Ton record reste ${pts(avant.points)}.`);
      return r;
    }

    const outils = {
      repondre: async (texte, item) => traiter(await rpc("cal_repondre", args({ p_reponse: texte, p_item: item === undefined ? null : item }))),
      essai: async (texte) => traiter(await rpc("cal_essai", args({ p_essai: texte }))),
      score: async (resultat) => traiter(await rpc("cal_score", args({ p_resultat: resultat }))),
      // Finale : acheter le flocon d’une case non terminée, puis relire la case.
      flocon: async (numero) => { await rpc("cal_flocon", { p_slug: slug, p_joueur: joueur, p_numero: numero }); return traiter(await rpc("cal_ouvrir", args())); },
    };

    function celebrer(r) {
      const perdu = r && r.gagne === false;
      if (perdu) { E.carillon(); } else { E.fanfare(); E.confettis(); }
      E.vibre([60, 40, 120]);
    }

    function rafraichir() {
      window.Jeux.rendre(zoneJeu, d, outils);
      dessinerBas();
    }

    function blocIndices() {
      const indices = el("div", {}, (d.indices || []).map((t, i) => el("p", { class: "indice" }, el("strong", { text: `Indice ${i + 1} : ` }), t)));
      const restants = d.nb_indices - (d.indices || []).length;
      const btnIndice = restants > 0 ? el("button", { class: "btn secondaire plein", type: "button", text: `💡 Un indice (−15 points, ${restants} restant${restants > 1 ? "s" : ""})` }) : null;
      if (btnIndice) btnIndice.addEventListener("click", async () => {
        if (!confirm("Un indice coûte 15 points sur cette case. On y va ?")) return;
        btnIndice.disabled = true;
        try { d = await rpc("cal_indice", args()); rafraichir(); }
        catch (e) { E.toast(e.message); btnIndice.disabled = false; }
      });
      return [indices, btnIndice];
    }

    function dessinerBas() {
      const parties = [];
      const t = d.type_score;

      if (!d.resolue) {
        if (t === "enigme" && !window.Jeux.saisieIntegree(d)) {
          const champ = el("input", { class: "champ", placeholder: "Ta réponse", autocomplete: "off", autocapitalize: "characters", "aria-label": "Ta réponse" });
          const msg = el("p", { class: "message", role: "status" });
          const valider = el("button", { class: "btn", type: "button", text: "Vérifier" });
          const envoyer = async () => {
            if (!champ.value.trim()) return;
            valider.disabled = true;
            try {
              const r = await outils.repondre(champ.value);
              if (r.attente) { msg.className = "message erreur"; msg.textContent = `Trop d’essais d’un coup : patiente ${r.attente} secondes.`; }
              else if (!r.ok) { msg.className = "message erreur"; msg.textContent = "Ce n’est pas ça… essaie encore !"; E.erreur(); E.vibre([40, 40, 40]); champ.select(); }
            } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
            valider.disabled = false;
          };
          valider.addEventListener("click", envoyer);
          champ.addEventListener("keydown", (e) => { if (e.key === "Enter") envoyer(); });
          const cc = d.contenu || {};
          const libelle = d.mecanique !== "escape" ? "Quelle est la réponse ?" : (d.etape || 0) >= d.nb_etapes && cc.libelle_final ? cc.libelle_final : `${cc.libelle || "Le mot qui ouvre le cadenas n°"} ${(d.etape || 0) + 1}`;
          parties.push(el("div", { class: "bloc" }, el("p", { class: "consigne", style: "margin:0", text: libelle }),
            el("div", { class: "ligne-reponse" }, champ, valider), msg, blocIndices()));
        } else if (t === "enigme" || t === "liste") {
          const extra = [];
          if (t === "liste") {
            const n = (d.items_ok || []).length;
            extra.push(el("p", { class: "consigne", style: "margin:0", text: `${n} trouvé${n > 1 ? "s" : ""} sur ${d.nb_items}.` }));
            const stop = el("button", { class: "btn secondaire plein", type: "button", text: "Je m’arrête là et je garde mes points" });
            stop.addEventListener("click", async () => {
              if (!confirm("Tu gardes les points de ce que tu as trouvé, et la case sera terminée. Sûre ?")) return;
              stop.disabled = true;
              try { traiter(await rpc("cal_terminer", args())); } catch (e) { E.toast(e.message); stop.disabled = false; }
            });
            extra.push(blocIndices(), stop);
          } else extra.push(blocIndices());
          parties.push(el("div", { class: "bloc" }, extra));
        } else if (t === "defi") {
          parties.push(el("div", { class: "bloc" }, el("p", { class: "consigne", style: "margin:0", text: (d.contenu && d.contenu.validation) || "Défi relevé ? Envoie ta photo sur le groupe de la famille : l’organisateur validera tes points ici." })));
        }
      } else {
        const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        const dernier = (d.essais || [])[(d.essais || []).length - 1];
        const perdu = t === "essais" && !!dernier && norm(dernier.essai) !== norm(d.solution);
        const titre = perdu ? (d.mecanique === "mastermind" ? `Le code était ${window.Jeux.code(d.solution)}` : `Le mot était ${d.solution}.`) : t === "defi" ? "Défi validé !" : "Bravo !";
        const resultat = el("div", { class: "revelation resultat" },
          el("div", { class: "etiquette", text: titre }),
          el("div", { class: "points-gagnes", text: `+${d.points}` }),
          el("div", { text: "points" }),
          d.lettre ? el("div", { class: "flocon-gagne" }, el("span", { class: "lettre-flocon", text: d.lettre }), el("span", { text: "Flocon gagné !" })) : null);
        parties.push(resultat);
        // Une récompense cachée dans le jeu (par exemple un bon dans un coffre), révélée à la fin.
        const cr = d.contenu || {};
        if (cr.recompense || (cr.recompense_images || []).length) {
          parties.push(el("div", { class: "revelation" }, el("div", { class: "etiquette", text: cr.recompense_titre || "🎁 Ta récompense" }),
            cr.recompense ? el("p", { class: "texte-jeu", text: cr.recompense }) : null,
            (cr.recompense_images || []).map((src) => el("img", { class: "photo-recompense", src, alt: "Ta récompense" }))));
        }
        if (t === "score" && d.tentatives < d.tentatives_max) {
          const n = d.tentatives_max - d.tentatives;
          parties.push(el("p", { class: "consigne centre-texte", text: `Tu peux rejouer pour battre ton record : encore ${n} tentative${n > 1 ? "s" : ""}.` }));
        }
        if (d.derniere && d.message_final) {
          parties.push(el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "Un dernier message" }), el("p", { class: "texte-jeu", text: d.message_final })));
          parties.push(el("button", { class: "btn plein", type: "button", text: "🏆 Voir mon score final", onclick: async () => { try { await charger(); } catch (e) {} panneauScore(); } }));
        }
      }
      zoneBas.replaceChildren(...parties);
    }

    const cas = etat.cases.find((x) => x.numero === c.numero);
    fenetre.append(
      el("div", { class: "fenetre-entete" },
        el("div", {}, el("p", { class: "jour", text: `Case ${c.numero} · ${cas ? fmtDate.format(new Date(cas.ouverture)) : ""}${d.famille ? " · " + d.famille : ""}` }), el("h2", { text: d.titre || `Case ${c.numero}` })),
        boutonFermer(fermer)),
      zoneJeu, zoneBas,
      etat.moi && etat.moi.test ? el("div", { class: "bloc" }, el("button", { class: "btn secondaire plein", type: "button", text: "↺ Rejouer ce jeu depuis le début (mode test)", onclick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        try {
          await rpc("cal_rejouer", args());
          window.Jeux.oublier(c.numero);
          d = await rpc("cal_ouvrir", args());
          rafraichir();
          zoneJeu.scrollIntoView({ behavior: "smooth", block: "start" });
          E.toast("Jeu remis à zéro.");
        } catch (e) { E.toast(e.message); }
        b.disabled = false;
      } })) : null);
    rafraichir();
  }

  demarrer();
})();
