// Espace organisatrice : ce soir, édition des cases, suivi des joueuses, réglages.
(function () {
  const { rpc, slugDepuisUrl } = window.CalAPI;
  const E = window.Effets;
  const { el } = window.Jeux;

  const contenu = document.getElementById("contenu");
  const slug = slugDepuisUrl();
  let pin = null;
  let donnees = null;
  let onglet = "soir";

  const fmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });
  const fmtJour = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });

  const MECANIQUES = {
    texte: "Texte (devinette, charade, logique…)", rebus: "Rébus", anagramme: "Anagramme", cesar: "Code César",
    morse: "Morse", miroir: "Texte miroir", acrostiche: "Mots croisés express", logique: "Panneaux logiques",
    photos: "Photo(s)", photos_ordre: "Photos à remettre dans l'ordre", cadenas: "Cadenas à code", quiz: "Quiz",
    motsmeles: "Mots mêlés", puzzle: "Puzzle photo", audio: "Sons", t9: "Vieux téléphone", finale: "Grande finale",
  };

  // ------------------------------------------------------------ connexion

  function ecranConnexion(message) {
    const champ = el("input", { class: "champ", type: "password", inputmode: "numeric", placeholder: "Code PIN", autocomplete: "current-password", "aria-label": "Code PIN" });
    const msg = el("p", { class: "message erreur", text: message || "" });
    const bouton = el("button", { class: "btn plein", type: "button", text: "Entrer" });
    const go = async () => {
      bouton.disabled = true;
      try {
        pin = champ.value.trim();
        await charger();
        try { sessionStorage.setItem(`cal-pin-${slug}`, pin); } catch (e) {}
        dessiner();
      } catch (e) { msg.textContent = e.message; bouton.disabled = false; }
    };
    bouton.addEventListener("click", go);
    champ.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    contenu.replaceChildren(el("div", { class: "bloc" }, el("label", { text: "Code PIN de l'organisatrice" }), champ, msg, bouton));
    champ.focus();
  }

  async function charger() {
    donnees = await rpc("adm_tout", { p_slug: slug, p_pin: pin });
    document.getElementById("sous-titre").textContent = donnees.occasion.titre;
  }

  async function demarrer() {
    E.neige(document.getElementById("neige"));
    if (!slug) { contenu.replaceChildren(el("p", { class: "bandeau", text: "Il manque l'identifiant du calendrier dans le lien (?c=…)." })); return; }
    try { pin = sessionStorage.getItem(`cal-pin-${slug}`); } catch (e) {}
    if (pin) { try { await charger(); dessiner(); return; } catch (e) { pin = null; } }
    ecranConnexion();
  }

  // ------------------------------------------------------------ squelette

  function dessiner() {
    const noms = { soir: "Ce soir", cases: "Cases", suivi: "Suivi", reglages: "Réglages" };
    const onglets = el("div", { class: "onglets", role: "tablist" }, Object.entries(noms).map(([k, v]) =>
      el("button", { type: "button", role: "tab", class: onglet === k ? "actif" : null, "aria-selected": onglet === k ? "true" : "false", text: v,
        onclick: () => { onglet = k; dessiner(); } })));
    const vues = { soir: vueSoir, cases: vueCases, suivi: vueSuivi, reglages: vueReglages };
    contenu.replaceChildren(onglets, vues[onglet]());
  }

  const maintenant = () => new Date(donnees.maintenant);

  // ------------------------------------------------------------ ce soir

  function vueSoir() {
    const aVenir = donnees.cases.filter((c) => new Date(c.ouverture) > maintenant()).sort((a, b) => a.numero - b.numero);
    if (!aVenir.length) return el("div", { class: "bandeau", text: "Toutes les cases sont ouvertes. Joyeux Noël !" });
    const c = aVenir[0];
    const planque = el("input", { class: "champ", value: c.planque || "", placeholder: "Ex. : derrière le pot de fleurs" });
    const precision = el("input", { class: "champ", value: c.precision || "", placeholder: "Facultatif, ex. : près de quelque chose de froid" });
    const msg = el("p", { class: "message" });
    const enregistrer = el("button", { class: "btn", type: "button", text: "Enregistrer" });
    enregistrer.addEventListener("click", async () => {
      enregistrer.disabled = true;
      try {
        await rpc("adm_maj_case", { p_slug: slug, p_pin: pin, p_numero: c.numero, p_data: { planque: planque.value, precision: precision.value } });
        await charger(); msg.className = "message succes"; msg.textContent = "Enregistré.";
      } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
      enregistrer.disabled = false;
    });
    const nbJoueuses = donnees.joueurs.length;
    return el("div", {},
      el("div", { class: "bloc" },
        el("p", { class: "jour", style: "color:var(--or);margin:0;font-weight:800;letter-spacing:.1em;text-transform:uppercase;font-size:13px", text: `À cacher pour la case ${c.numero}` }),
        el("p", { style: "margin:4px 0 0", text: `Ouverture : ${fmt.format(new Date(c.ouverture))}` }),
        c.a_completer ? el("p", { class: "message erreur", text: "⚠ Ce jeu attend encore une photo, un son ou des questions : ouvre-le dans « Les 24 cases »." }) : null,
        el("label", { text: "Pièce (donnée par le jeu)" }), el("div", { style: "font-size:22px;font-weight:800", text: c.piece }),
        el("label", { text: `Surprise (× ${nbJoueuses})` }), el("div", { style: "font-size:18px", text: c.surprise || "—" }),
        el("label", { text: `Mot secret à écrire sur les ${nbJoueuses} étiquettes` }), el("div", { class: "grand-mot", text: c.mot_secret }),
        el("label", { text: "Ma planque dans la pièce" }), planque,
        el("label", { text: "Précision affichée aux filles après la bonne réponse" }), precision,
        el("div", { class: "actions" }, enregistrer, el("button", { class: "btn secondaire", type: "button", text: "Voir le jeu", onclick: () => apercu(c) })), msg),
      el("div", { class: "bloc" }, el("label", { style: "margin-top:0", text: "Les jours suivants" }),
        aVenir.slice(1, 4).map((x) => el("p", { style: "margin:6px 0" }, el("strong", { text: `Case ${x.numero}` }), ` · ${fmtJour.format(new Date(x.ouverture))} · ${x.piece} · ${x.surprise || ""}`, x.a_completer ? el("span", { class: "badge", style: "margin-left:6px", text: "à compléter" }) : null))));
  }

  // ------------------------------------------------------------ liste des cases

  function vueCases() {
    return el("div", { class: "liste-cases" }, donnees.cases.map((c) =>
      el("button", { class: "ligne-case", type: "button", onclick: () => editer(c) },
        el("span", { class: "n", text: c.numero }),
        el("span", {}, el("div", { class: "t", text: c.titre || MECANIQUES[c.mecanique] }), el("div", { class: "s", text: `${fmtJour.format(new Date(c.ouverture))} · ${c.piece}` })),
        c.a_completer ? el("span", { class: "badge", text: "à compléter" }) : el("span", { class: "badge ok", text: "prête" }))));
  }

  // ------------------------------------------------------------ édition d'une case

  function compresserImage(fichier, max) {
    return new Promise((ok, ko) => {
      const lecteur = new FileReader();
      lecteur.onload = () => {
        const img = new Image();
        img.onload = () => {
          const r = Math.min(1, (max || 1100) / Math.max(img.width, img.height));
          const cv = document.createElement("canvas");
          cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          ok(cv.toDataURL("image/jpeg", 0.8));
        };
        img.onerror = () => ko(new Error("Image illisible"));
        img.src = lecteur.result;
      };
      lecteur.onerror = () => ko(new Error("Fichier illisible"));
      lecteur.readAsDataURL(fichier);
    });
  }
  function lireFichier(fichier) {
    return new Promise((ok, ko) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = ko; l.readAsDataURL(fichier); });
  }

  function fenetre(titre) {
    const voile = el("div", { class: "voile", role: "dialog", "aria-modal": "true", "aria-label": titre });
    const f = el("div", { class: "fenetre" });
    voile.appendChild(f);
    document.body.appendChild(voile);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => voile.classList.add("visible"));
    const fermer = () => { voile.classList.remove("visible"); document.body.style.overflow = ""; setTimeout(() => voile.remove(), 350); };
    voile.addEventListener("click", (e) => { if (e.target === voile) fermer(); });
    return { f, fermer };
  }

  function apercu(c, contenuLocal) {
    const { f, fermer } = fenetre("Aperçu");
    const zone = el("div", { class: "bloc" });
    f.append(el("div", { class: "fenetre-entete" },
      el("div", {}, el("p", { class: "jour", text: `Aperçu · case ${c.numero}` }), el("h2", { text: c.titre })),
      el("button", { class: "bouton-icone", type: "button", "aria-label": "Fermer", text: "✕", onclick: fermer })), zone,
      el("p", { class: "consigne", text: `Bonne réponse : ${(c.reponses || []).join(" / ")} → pièce : ${c.piece}` }));
    window.Jeux.rendre(zone, { mecanique: c.mecanique, contenu: contenuLocal || c.contenu, message_code: null }, {
      repondre: async (code) => (code === c.code ? { ok: true, etape: "code", message_code: c.message_code } : { ok: false }),
    });
  }

  function editer(c) {
    const { f, fermer } = fenetre(`Case ${c.numero}`);
    const cont = JSON.parse(JSON.stringify(c.contenu || {}));

    const titre = el("input", { class: "champ", value: c.titre || "" });
    const meca = el("select", { class: "champ" }, Object.entries(MECANIQUES).map(([k, v]) => el("option", { value: k, selected: k === c.mecanique, text: v })));
    const consigne = el("textarea", { class: "champ" }); consigne.value = cont.consigne || "";
    const texte = el("textarea", { class: "champ" }); texte.value = cont.texte || "";

    // Médias
    const zoneMedias = el("div");
    function dessinerMedias() {
      const m = meca.value;
      const parties = [];
      if (["photos", "texte", "rebus", "finale", "logique", "audio"].includes(m) || (cont.images && cont.images.length)) {
        cont.images = cont.images || [];
        const entree = el("input", { type: "file", accept: "image/*", multiple: true, class: "champ" });
        entree.addEventListener("change", async () => {
          for (const fi of entree.files) cont.images.push(await compresserImage(fi));
          dessinerMedias();
        });
        parties.push(el("label", { text: "Photos" }), entree, el("div", { class: "vignettes" }, cont.images.map((src, i) =>
          el("div", { class: "vignette" }, el("img", { src, alt: "" }), el("button", { type: "button", "aria-label": "Retirer", text: "✕", onclick: () => { cont.images.splice(i, 1); dessinerMedias(); } })))));
      }
      if (m === "photos_ordre") {
        cont.photos = cont.photos || [];
        const entree = el("input", { type: "file", accept: "image/*", multiple: true, class: "champ" });
        entree.addEventListener("change", async () => {
          for (const fi of entree.files) cont.photos.push({ img: await compresserImage(fi), lettre: "" });
          dessinerMedias();
        });
        parties.push(el("label", { text: "Photos, dans l'ordre chronologique, avec la lettre de chacune" }), entree, el("div", { class: "vignettes" }, cont.photos.map((p, i) => {
          const lettre = el("input", { class: "champ", maxlength: "2", value: p.lettre || "", "aria-label": `Lettre de la photo ${i + 1}` });
          lettre.addEventListener("input", () => (p.lettre = lettre.value.toUpperCase()));
          return el("div", { class: "vignette" }, el("img", { src: p.img, alt: "" }), el("button", { type: "button", "aria-label": "Retirer", text: "✕", onclick: () => { cont.photos.splice(i, 1); dessinerMedias(); } }), lettre);
        })));
      }
      if (m === "puzzle") {
        const entree = el("input", { type: "file", accept: "image/*", class: "champ" });
        entree.addEventListener("change", async () => { if (entree.files[0]) cont.image = await compresserImage(entree.files[0], 900); dessinerMedias(); });
        parties.push(el("label", { text: "Photo du puzzle (carrée de préférence)" }), entree, cont.image ? el("div", { class: "vignettes" }, el("div", { class: "vignette" }, el("img", { src: cont.image, alt: "" }))) : null);
      }
      if (m === "audio" || (cont.audios && cont.audios.length)) {
        cont.audios = cont.audios || [];
        const entree = el("input", { type: "file", accept: "audio/*", multiple: true, class: "champ" });
        entree.addEventListener("change", async () => {
          for (const fi of entree.files) {
            if (fi.size > 2.5e6) { E.toast("Son trop long : garde quelques secondes."); continue; }
            cont.audios.push(await lireFichier(fi));
          }
          dessinerMedias();
        });
        parties.push(el("label", { text: "Sons (quelques secondes chacun)" }), entree, el("div", {}, cont.audios.map((src, i) =>
          el("div", { class: "rangee", style: "margin-top:6px" }, el("audio", { src, controls: true }), el("button", { class: "btn secondaire", type: "button", text: "Retirer", onclick: () => { cont.audios.splice(i, 1); dessinerMedias(); } })))));
      }
      if (m === "quiz") {
        cont.questions = cont.questions || [];
        const liste = el("div", {}, cont.questions.map((q, i) => {
          const qq = el("input", { class: "champ", value: q.q || "", placeholder: "La question" });
          qq.addEventListener("input", () => (q.q = qq.value));
          return el("div", { class: "quiz-ed" }, el("label", { style: "margin-top:0", text: `Question ${i + 1}` }), qq,
            q.choix.map((ch, k) => {
              const t = el("input", { class: "champ", value: ch.texte || "", placeholder: `Réponse ${k + 1}` });
              const l = el("input", { class: "champ", value: ch.lettre || "", maxlength: "1", placeholder: "Lettre", style: "width:80px" });
              t.addEventListener("input", () => (ch.texte = t.value));
              l.addEventListener("input", () => (ch.lettre = l.value.toUpperCase()));
              return el("div", { class: "ligne-reponse", style: "grid-template-columns:1fr 80px" }, t, l);
            }),
            el("button", { class: "btn secondaire", type: "button", style: "margin-top:8px", text: "Supprimer la question", onclick: () => { cont.questions.splice(i, 1); dessinerMedias(); } }));
        }));
        parties.push(el("label", { text: "Questions (la lettre de la bonne réponse forme le mot)" }), liste,
          el("button", { class: "btn secondaire", type: "button", style: "margin-top:8px", text: "+ Ajouter une question",
            onclick: () => { cont.questions.push({ q: "", choix: [{ texte: "", lettre: "" }, { texte: "", lettre: "" }, { texte: "", lettre: "" }] }); dessinerMedias(); } }));
      }
      zoneMedias.replaceChildren(...parties.filter(Boolean));
    }
    meca.addEventListener("change", () => { dessinerMedias(); majCode(); });
    dessinerMedias();

    // Contenu avancé (données propres à certains jeux)
    const avance = el("textarea", { class: "champ", style: "font-family:monospace;font-size:13px;min-height:140px" });
    const autres = () => { const o = { ...cont }; ["texte", "consigne", "images", "photos", "audios", "questions", "image"].forEach((k) => delete o[k]); return o; };
    avance.value = JSON.stringify(autres(), null, 2);

    const reponses = el("input", { class: "champ", value: (c.reponses || []).join(", ") });
    const code = el("input", { class: "champ", value: c.code || "" });
    const messageCode = el("input", { class: "champ", value: c.message_code || "" });
    const zoneCode = el("div", {}, el("div", { class: "deux" }, el("div", {}, el("label", { text: "Code du cadenas" }), code), el("div", {}, el("label", { text: "Message quand le code est bon" }), messageCode)));
    function majCode() { zoneCode.classList.toggle("masque", meca.value !== "cadenas" && !code.value); }
    majCode();
    const piece = el("input", { class: "champ", value: c.piece || "" });
    const precision = el("input", { class: "champ", value: c.precision || "" });
    const indices = [0, 1, 2].map((i) => el("input", { class: "champ", value: (c.indices || [])[i] || "", placeholder: `Indice ${i + 1}` }));
    const surprise = el("input", { class: "champ", value: c.surprise || "" });
    const mot = el("input", { class: "champ", value: c.mot_secret || "" });
    const planque = el("input", { class: "champ", value: c.planque || "" });
    const aCompleter = el("input", { type: "checkbox", checked: c.a_completer });

    function lireContenu() {
      let extra = {};
      try { extra = JSON.parse(avance.value || "{}"); } catch (e) { throw new Error("Le contenu avancé n'est pas un JSON valide."); }
      const res = { ...extra };
      if (consigne.value.trim()) res.consigne = consigne.value; else delete res.consigne;
      if (texte.value.trim()) res.texte = texte.value;
      ["images", "photos", "audios", "questions", "image"].forEach((k) => { if (cont[k] !== undefined && cont[k] !== null && !(Array.isArray(cont[k]) && !cont[k].length)) res[k] = cont[k]; });
      return res;
    }

    const msg = el("p", { class: "message" });
    const enregistrer = el("button", { class: "btn", type: "button", text: "Enregistrer" });
    enregistrer.addEventListener("click", async () => {
      enregistrer.disabled = true;
      try {
        const data = {
          titre: titre.value, mecanique: meca.value, contenu: lireContenu(),
          reponses: reponses.value.split(",").map((s) => s.trim()).filter(Boolean),
          code: code.value, message_code: messageCode.value, piece: piece.value, precision: precision.value,
          indices: indices.map((x) => x.value.trim()), surprise: surprise.value, mot_secret: mot.value.trim(),
          planque: planque.value, a_completer: aCompleter.checked,
        };
        if (!data.reponses.length) throw new Error("Il faut au moins une réponse acceptée.");
        if (!data.mot_secret) throw new Error("Il faut un mot secret.");
        await rpc("adm_maj_case", { p_slug: slug, p_pin: pin, p_numero: c.numero, p_data: data });
        await charger();
        fermer();
        dessiner();
        E.toast(`Case ${c.numero} enregistrée.`);
        return;
      } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
      enregistrer.disabled = false;
    });
    const voir = el("button", { class: "btn secondaire", type: "button", text: "Aperçu" });
    voir.addEventListener("click", () => {
      try { apercu({ ...c, titre: titre.value, mecanique: meca.value, piece: piece.value, code: code.value, message_code: messageCode.value, reponses: reponses.value.split(",") }, lireContenu()); }
      catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
    });

    f.append(
      el("div", { class: "fenetre-entete" },
        el("div", {}, el("p", { class: "jour", text: `Case ${c.numero} · ${fmt.format(new Date(c.ouverture))}` }), el("h2", { text: c.titre || "Nouvelle case" })),
        el("button", { class: "bouton-icone", type: "button", "aria-label": "Fermer", text: "✕", onclick: fermer })),
      el("label", { text: "Titre" }), titre,
      el("label", { text: "Type de jeu" }), meca,
      el("label", { text: "Consigne (facultative)" }), consigne,
      el("label", { text: "Texte du jeu" }), texte,
      zoneMedias,
      el("details", { style: "margin-top:12px" }, el("summary", { text: "Données propres au jeu (avancé)" }), avance),
      el("label", { text: "Réponses acceptées, séparées par des virgules" }), reponses,
      zoneCode,
      el("div", { class: "deux" }, el("div", {}, el("label", { text: "Pièce révélée" }), piece), el("div", {}, el("label", { text: "Précision (facultative)" }), precision)),
      el("label", { text: "Indices, du plus discret au plus clair" }), el("div", { style: "display:grid;gap:6px" }, indices),
      el("div", { class: "deux" }, el("div", {}, el("label", { text: "Surprise" }), surprise), el("div", {}, el("label", { text: "Mot secret" }), mot)),
      el("label", { text: "Ma planque" }), planque,
      el("label", { style: "display:flex;gap:8px;align-items:center" }, aCompleter, "Jeu encore à compléter"),
      el("div", { class: "actions" }, enregistrer, voir), msg);
  }

  // ------------------------------------------------------------ suivi

  function vueSuivi() {
    const progres = {};
    for (const p of donnees.progression) progres[`${p.joueur_id}-${p.numero}`] = p;
    const ouvertes = donnees.cases.filter((c) => new Date(c.ouverture) <= maintenant());
    if (!ouvertes.length) return el("div", { class: "bandeau", text: "Aucune case n'est encore ouverte. Le suivi apparaîtra le 1er décembre." });
    const symbole = (p) => !p ? "·" : p.trouvee_at ? "★".repeat(p.etoiles) : p.resolue_at ? "🔍" : "👀";
    return el("div", { class: "bloc", style: "overflow-x:auto" },
      el("p", { class: "consigne", text: "👀 ouverte · 🔍 jeu résolu, trésor à trouver · ★ trésor trouvé. Touche une case pour la valider ou l'effacer." }),
      el("table", { class: "suivi" },
        el("thead", {}, el("tr", {}, el("th", { text: "Case" }), donnees.joueurs.map((j) => el("th", { text: j.prenom })))),
        el("tbody", {}, ouvertes.slice().reverse().map((c) => el("tr", {},
          el("td", { text: `${c.numero} · ${c.piece}` }),
          donnees.joueurs.map((j) => {
            const p = progres[`${j.id}-${c.numero}`];
            return el("td", {}, el("button", { type: "button", text: symbole(p), title: p ? `${p.indices_utilises} indice(s), ${p.erreurs} erreur(s)` : "pas ouverte",
              onclick: async () => {
                const action = p && p.trouvee_at
                  ? (confirm(`Effacer la progression de ${j.prenom} sur la case ${c.numero} ?`) ? "effacer" : null)
                  : (confirm(`Valider la case ${c.numero} pour ${j.prenom} (si elle est bloquée) ?`) ? "valider" : null);
                if (!action) return;
                try { await rpc("adm_progression", { p_slug: slug, p_pin: pin, p_joueur: j.id, p_numero: c.numero, p_action: action }); await charger(); dessiner(); }
                catch (e) { E.toast(e.message); }
              } }));
          }))))));
  }

  // ------------------------------------------------------------ réglages

  function vueReglages() {
    const o = donnees.occasion;
    const titre = el("input", { class: "champ", value: o.titre });
    const debut = el("input", { class: "champ", type: "date", value: o.date_debut });
    const heure = el("input", { class: "champ", type: "time", value: (o.heure_ouverture || "07:00").slice(0, 5) });
    const final = el("textarea", { class: "champ", style: "min-height:140px" }); final.value = o.message_final || "";
    const msg = el("p", { class: "message" });
    const enregistrer = el("button", { class: "btn", type: "button", text: "Enregistrer les réglages" });
    enregistrer.addEventListener("click", async () => {
      enregistrer.disabled = true;
      try {
        await rpc("adm_maj_occasion", { p_slug: slug, p_pin: pin, p_data: { titre: titre.value, date_debut: debut.value, heure_ouverture: heure.value, message_final: final.value } });
        for (const [id, champ] of champsJoueuses) if (champ.value.trim()) await rpc("adm_maj_joueur", { p_slug: slug, p_pin: pin, p_joueur: id, p_prenom: champ.value.trim() });
        await charger(); msg.className = "message succes"; msg.textContent = "Enregistré.";
      } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
      enregistrer.disabled = false;
    });
    const champsJoueuses = donnees.joueurs.map((j) => [j.id, el("input", { class: "champ", value: j.prenom, "aria-label": "Prénom" })]);
    const base = location.href.split("?")[0].replace(/admin\.html$/, "");
    const lienJeu = `${base}?c=${encodeURIComponent(slug)}`;
    const copier = el("button", { class: "btn secondaire", type: "button", text: "Copier le lien" });
    copier.addEventListener("click", async () => { try { await navigator.clipboard.writeText(lienJeu); E.toast("Lien copié !"); } catch (e) { E.toast("Copie impossible : sélectionne le lien à la main."); } });
    return el("div", {},
      el("div", { class: "bloc" },
        el("label", { style: "margin-top:0", text: "Lien à envoyer aux filles" }), el("p", { class: "lien", text: lienJeu }), copier),
      el("div", { class: "bloc" },
        el("label", { style: "margin-top:0", text: "Titre du calendrier" }), titre,
        el("div", { class: "deux" }, el("div", {}, el("label", { text: "Premier jour" }), debut), el("div", {}, el("label", { text: "Heure d'ouverture" }), heure)),
        el("label", { text: "Prénoms des joueuses" }), el("div", { style: "display:grid;gap:6px" }, champsJoueuses.map(([, c]) => c)),
        el("label", { text: "Message final (affiché le 24 après le dernier trésor)" }), final,
        el("div", { class: "actions" }, enregistrer), msg),
      el("button", { class: "btn secondaire plein", type: "button", text: "Se déconnecter", onclick: () => { try { sessionStorage.removeItem(`cal-pin-${slug}`); } catch (e) {} pin = null; ecranConnexion(); } }));
  }

  demarrer();
})();
