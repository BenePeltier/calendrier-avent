// Écran des joueuses : calendrier, ouverture magique des cases, jeu, indice du jour, trésor.
(function () {
  const { rpc, slugDepuisUrl } = window.CalAPI;
  const E = window.Effets;
  const { el } = window.Jeux;

  const contenu = document.getElementById("contenu");
  const bandeau = document.getElementById("bandeau");
  const puceEtoiles = document.getElementById("puce-etoiles");
  const btnJoueuse = document.getElementById("btn-joueuse");
  const btnSon = document.getElementById("btn-son");

  const slug = slugDepuisUrl();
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
  function quand(iso) {
    const d = new Date(iso);
    const h = fmtHeure.format(d).replace(":00", " h").replace(":", " h ");
    return `${fmtDate.format(d)} à ${h}`;
  }
  function majuscule(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }

  // ------------------------------------------------------------ chargement

  async function charger() {
    etat = await rpc("cal_etat", { p_slug: slug, p_joueur: joueur });
    decalage = new Date(etat.maintenant).getTime() - Date.now();
    document.getElementById("titre").textContent = etat.titre;
    document.title = etat.titre;
  }

  async function demarrer() {
    E.neige(document.getElementById("neige"));
    majBoutonSon();
    btnSon.addEventListener("click", () => { E.basculeSon(); majBoutonSon(); });
    btnJoueuse.addEventListener("click", ecranChoix);

    if (!slug) {
      contenu.replaceChildren(el("p", { class: "bandeau", text: "Ce lien est incomplet. Demande le bon lien à l'organisatrice." }));
      return;
    }
    try {
      joueur = lireJoueuse();
      await charger();
      if (!joueur || !etat.joueurs.some((j) => j.id === joueur)) { joueur = null; ecranChoix(); return; }
      dessinerCalendrier();
      surveiller();
    } catch (e) {
      contenu.replaceChildren(el("p", { class: "bandeau", text: `Impossible de charger le calendrier : ${e.message}` }));
    }
  }

  function majBoutonSon() {
    const actif = E.sonActif();
    btnSon.textContent = actif ? "🔔" : "🔕";
    btnSon.setAttribute("aria-label", actif ? "Couper le son" : "Activer le son");
  }

  // ------------------------------------------------------------ choix de la joueuse

  function ecranChoix() {
    bandeau.classList.add("masque");
    btnJoueuse.textContent = "…";
    const boutons = (etat ? etat.joueurs : []).map((j) =>
      el("button", { type: "button", text: j.prenom, onclick: async () => {
        joueur = j.id; ecrireJoueuse(j.id);
        await charger(); dessinerCalendrier(); surveiller();
      } }));
    contenu.replaceChildren(el("p", { class: "sous-titre", text: "Qui joue sur ce téléphone ?" }), el("div", { class: "choix-joueuse" }, boutons));
  }

  // ------------------------------------------------------------ calendrier

  function statut(c) {
    if (!c.disponible) return "verrouillee";
    if (c.trouvee) return "trouvee";
    if (c.ouverte) return "ouverte";
    return "disponible";
  }

  function dessinerCalendrier() {
    const moi = etat.joueurs.find((j) => j.id === joueur);
    btnJoueuse.textContent = moi ? `${moi.prenom} ▾` : "…";
    const total = etat.cases.reduce((s, c) => s + (c.etoiles || 0), 0);
    puceEtoiles.textContent = `★ ${total}`;

    const grille = el("div", { class: "calendrier" }, etat.cases.map((c) => {
      const s = statut(c);
      const taille = c.numero === etat.nb_cases ? " grande" : c.numero === 1 ? " large" : "";
      const interieur = c.trouvee ? el("span", { class: "etoiles", text: "★".repeat(c.etoiles) + "☆".repeat(3 - c.etoiles) })
        : c.resolue ? el("span", { text: "🔍 À trouver" }) : el("span", { text: "✨" });
      const b = el("button", {
        class: `case c${c.numero % 4} ${s}${taille}`, type: "button",
        "aria-label": `Case ${c.numero}, ${s === "verrouillee" ? "pas encore ouverte" : s === "trouvee" ? "trésor trouvé" : "disponible"}`,
      },
        el("div", { class: "interieur" }, interieur),
        el("div", { class: "porte" }, el("span", { class: "numero", text: c.numero }), s === "verrouillee" ? el("span", { class: "cadenas", text: "🔒" }) : null));
      b.addEventListener("click", () => toucherCase(c, b));
      return b;
    }));
    contenu.replaceChildren(grille);
    majBandeau();
  }

  function majBandeau() {
    const dispo = etat.cases.filter((c) => c.disponible);
    const prochaine = etat.cases.filter((c) => !c.disponible).sort((a, b) => a.numero - b.numero)[0];
    const aOuvrir = dispo.filter((c) => !c.ouverte).sort((a, b) => b.numero - a.numero)[0];
    bandeau.classList.remove("masque");
    if (!dispo.length && prochaine) {
      bandeau.replaceChildren("La première case s'ouvrira le ", el("strong", { text: quand(prochaine.ouverture) }), ". Patience…");
    } else if (aOuvrir) {
      bandeau.replaceChildren("✨ ", el("strong", { text: `La case ${aOuvrir.numero} t'attend !` }));
    } else if (prochaine) {
      bandeau.replaceChildren("Prochaine case : ", el("strong", { text: quand(prochaine.ouverture) }));
    } else {
      bandeau.replaceChildren(el("strong", { text: "Joyeux Noël !" }));
    }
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
    if (!c.disponible) {
      bouton.classList.remove("secoue"); void bouton.offsetWidth; bouton.classList.add("secoue");
      E.vibre(30);
      E.toast(`Patience… rendez-vous le ${quand(c.ouverture)}.`);
      return;
    }
    const premiereFois = !c.ouverte;
    const promesse = rpc("cal_ouvrir", { p_slug: slug, p_joueur: joueur, p_numero: c.numero });
    if (premiereFois) {
      bouton.classList.add("anim-ouverture");
      const r = bouton.getBoundingClientRect();
      E.carillon();
      E.vibre([20, 40, 60]);
      setTimeout(() => E.poussiereEtoiles(r.left + r.width / 2, r.top + r.height / 2), 250);
      await new Promise((ok) => setTimeout(ok, 1000));
    }
    try {
      const donnees = await promesse;
      ouvrirFenetre(donnees, c);
    } catch (e) {
      bouton.classList.remove("anim-ouverture");
      E.toast(e.message === "pas encore" ? "Pas encore ! Reviens plus tard." : e.message);
    }
  }

  // ------------------------------------------------------------ fenêtre d'une case

  function ouvrirFenetre(donnees, c) {
    const voile = el("div", { class: "voile", role: "dialog", "aria-modal": "true", "aria-label": `Case ${c.numero}` });
    const fenetre = el("div", { class: "fenetre" });
    voile.appendChild(fenetre);
    document.body.appendChild(voile);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => voile.classList.add("visible"));

    const fermer = async () => {
      voile.classList.remove("visible");
      document.body.style.overflow = "";
      setTimeout(() => voile.remove(), 350);
      try { await charger(); dessinerCalendrier(); surveiller(); } catch (e) {}
    };
    voile.addEventListener("click", (e) => { if (e.target === voile) fermer(); });
    document.addEventListener("keydown", function echap(e) { if (e.key === "Escape") { document.removeEventListener("keydown", echap); fermer(); } });

    let d = donnees;
    const zoneJeu = el("div", { class: "bloc" });

    const outils = {
      repondre: async (texte) => {
        const r = await rpc("cal_repondre", { p_slug: slug, p_joueur: joueur, p_numero: c.numero, p_reponse: texte });
        if (r.ok && r.numero) {
          d = r;
          if (r.etape === "code") window.Jeux.rendre(zoneJeu, d, outils);
          else { celebrerResolution(); dessinerBas(); }
        }
        return r;
      },
    };

    function celebrerResolution() {
      E.carillon(); E.vibre([30, 50, 30]);
      const r = fenetre.getBoundingClientRect();
      E.poussiereEtoiles(r.left + r.width / 2, r.top + 160);
    }

    const zoneBas = el("div");

    function dessinerBas() {
      const parties = [];

      if (!d.resolue) {
        const champ = el("input", { class: "champ", placeholder: "Ta réponse", autocomplete: "off", autocapitalize: "characters", "aria-label": "Ta réponse" });
        const msg = el("p", { class: "message", role: "status" });
        const valider = el("button", { class: "btn", type: "button", text: "Vérifier" });
        const envoyer = async () => {
          if (!champ.value.trim()) return;
          valider.disabled = true;
          try {
            const r = await outils.repondre(champ.value);
            if (r.attente) { msg.className = "message erreur"; msg.textContent = `Trop d'essais d'un coup : patiente ${r.attente} secondes.`; }
            else if (!r.ok) { msg.className = "message erreur"; msg.textContent = "Ce n'est pas ça… essaie encore !"; E.erreur(); E.vibre([40, 40, 40]); champ.select(); }
            else if (r.etape === "code") { msg.className = "message succes"; msg.textContent = r.message_code; }
          } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
          valider.disabled = false;
        };
        valider.addEventListener("click", envoyer);
        champ.addEventListener("keydown", (e) => { if (e.key === "Enter") envoyer(); });

        const indices = el("div", {}, (d.indices || []).map((t, i) => el("p", { class: "indice" }, el("strong", { text: `Indice ${i + 1} : ` }), t)));
        const restants = d.nb_indices - (d.indices || []).length;
        const btnIndice = restants > 0 ? el("button", { class: "btn secondaire plein", type: "button", text: `💡 Un indice (${restants} restant${restants > 1 ? "s" : ""})` }) : null;
        if (btnIndice) btnIndice.addEventListener("click", async () => {
          const deja = (d.indices || []).length;
          if (deja < 2 && !confirm("Un indice te coûtera une étoile pour cette case. On y va ?")) return;
          btnIndice.disabled = true;
          try { d = await rpc("cal_indice", { p_slug: slug, p_joueur: joueur, p_numero: c.numero }); dessinerBas(); }
          catch (e) { E.toast(e.message); btnIndice.disabled = false; }
        });

        parties.push(el("div", { class: "bloc" },
          el("p", { class: "consigne", style: "margin:0", text: "Quelle est la réponse ? Elle te dira dans quelle pièce chercher." }),
          el("div", { class: "ligne-reponse" }, champ, valider), msg, indices, btnIndice));
      } else {
        parties.push(el("div", { class: "revelation" },
          el("div", { class: "etiquette", text: "Indice du jour" }),
          el("div", { text: "Le trésor est caché dans" }),
          el("div", { class: "piece", text: majuscule(d.piece) }),
          d.precision ? el("p", { class: "texte-jeu", style: "margin-top:8px", text: d.precision }) : null));

        if (!d.trouvee) {
          const champ = el("input", { class: "champ", placeholder: "Mot secret", autocomplete: "off", autocapitalize: "characters", "aria-label": "Mot secret" });
          const msg = el("p", { class: "message", role: "status" });
          const valider = el("button", { class: "btn", type: "button", text: "Valider" });
          const envoyer = async () => {
            if (!champ.value.trim()) return;
            valider.disabled = true;
            try {
              const r = await rpc("cal_trouve", { p_slug: slug, p_joueur: joueur, p_numero: c.numero, p_mot: champ.value });
              if (r.ok) { d = r; E.fanfare(); E.confettis(); E.vibre([60, 40, 120]); dessinerBas(); return; }
              msg.className = "message erreur"; msg.textContent = "Ce n'est pas le bon mot secret."; E.erreur();
            } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
            valider.disabled = false;
          };
          valider.addEventListener("click", envoyer);
          champ.addEventListener("keydown", (e) => { if (e.key === "Enter") envoyer(); });
          parties.push(el("div", { class: "bloc" },
            el("p", { class: "consigne", style: "margin:0", text: "Tu as trouvé ta surprise ? Entre le mot secret écrit sur son étiquette." }),
            el("div", { class: "ligne-reponse" }, champ, valider), msg));
        } else {
          parties.push(el("div", { class: "bloc trophee" },
            el("div", { class: "grosses-etoiles", text: "★".repeat(d.etoiles) + "☆".repeat(3 - d.etoiles) }),
            el("p", { style: "margin:6px 0 0" }, "Trésor trouvé ! Mot secret : ", el("strong", { text: d.mot_secret }))));
          if (d.derniere && d.message_final) {
            parties.push(el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "Un dernier message" }), el("p", { class: "texte-jeu", text: d.message_final })));
          }
        }
      }
      zoneBas.replaceChildren(...parties);
    }

    const cas = etat.cases.find((x) => x.numero === c.numero);
    fenetre.append(
      el("div", { class: "fenetre-entete" },
        el("div", {}, el("p", { class: "jour", text: `Case ${c.numero} · ${cas ? fmtDate.format(new Date(cas.ouverture)) : ""}` }), el("h2", { text: d.titre || `Case ${c.numero}` })),
        el("button", { class: "bouton-icone", type: "button", "aria-label": "Fermer", text: "✕", onclick: fermer })),
      zoneJeu, zoneBas);
    window.Jeux.rendre(zoneJeu, d, outils);
    dessinerBas();
  }

  demarrer();
})();
