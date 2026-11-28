// Affichage des jeux de chaque case. Chaque mécanique lit son « contenu » et dessine le jeu.
// Aucun jeu ne connaît la solution : la vérification et les points sont calculés sur le serveur.
(function () {
  function el(tag, attrs, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const e of enfants.flat(Infinity)) if (e !== null && e !== undefined) n.append(e.nodeType ? e : document.createTextNode(e));
    return n;
  }

  function melange(liste, graine) {
    const a = liste.slice();
    let s = graine || 7;
    for (let i = a.length - 1; i > 0; i--) {
      s = (s * 9301 + 49297) % 233280;
      const j = Math.floor((s / 233280) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function hasard(liste) {
    const a = liste.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Petite mémoire locale (ce que la joueuse a tapé), pour ne rien perdre quand le jeu se redessine.
  const memoire = {};
  function lireLocal(cle) { try { return JSON.parse(localStorage.getItem(cle) || "null"); } catch (e) { return null; } }
  function ecrireLocal(cle, val) { try { if (val === null) localStorage.removeItem(cle); else localStorage.setItem(cle, JSON.stringify(val)); } catch (e) {} }

  function zoom(src) {
    const z = el("div", { class: "zoom", onclick: () => z.remove() }, el("img", { src, alt: "Photo agrandie" }));
    document.body.appendChild(z);
  }

  function galerie(images) {
    if (!images || !images.length) return null;
    return el("div", { class: "galerie" },
      images.map((src, i) => el("img", { src, alt: `Photo ${i + 1}`, loading: "lazy", onclick: () => zoom(src) })));
  }

  function audios(liste) {
    if (!liste || !liste.length) return null;
    return el("div", { class: "rangee", style: "flex-direction:column;align-items:stretch" },
      liste.map((src, i) => el("div", {}, el("div", { class: "consigne", text: `Son n° ${i + 1}` }), el("audio", { src, controls: true, preload: "none", style: "width:100%" }))));
  }

  function base(c) {
    return [
      c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
      c.texte ? el("p", { class: "texte-jeu", text: c.texte }) : null,
      galerie(c.images),
      audios(c.audios),
    ];
  }

  function aCompleter() {
    return el("p", { class: "consigne", text: "Ce jeu n’est pas encore tout à fait prêt. Patience, il arrive !" });
  }

  function message(texte, genre) {
    return el("p", { class: `message ${genre || ""}`, role: "status", text: texte || "" });
  }
  function erreurJeu(msg, r) {
    msg.className = "message erreur";
    msg.textContent = r && r.attente ? `Trop d’essais d’un coup : patiente ${r.attente} secondes.` : "Ce n’est pas ça… essaie encore !";
    window.Effets.erreur(); window.Effets.vibre([40, 40, 40]);
  }

  // Échange de deux éléments au toucher (anagramme, photos, puzzle).
  function echangeur(conteneur, elements, rendu) {
    let choisi = null;
    function dessine() {
      conteneur.replaceChildren(...elements.map((e, i) => {
        const b = rendu(e, i);
        if (choisi === i) b.classList.add("choisie");
        b.addEventListener("click", () => {
          if (choisi === null) { choisi = i; }
          else if (choisi === i) { choisi = null; }
          else { [elements[choisi], elements[i]] = [elements[i], elements[choisi]]; choisi = null; }
          dessine();
          conteneur.dispatchEvent(new CustomEvent("change-ordre"));
        });
        return b;
      }));
    }
    dessine();
    return () => elements;
  }

  function chrono(secondes) {
    const m = Math.floor(secondes / 60), s = Math.floor(secondes % 60);
    return m ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
  }

  // Clavier AZERTY à l'écran (mot gelé).
  function clavier(onTouche, etats) {
    const rangs = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"];
    return el("div", { class: "clavier" }, rangs.map((r, i) => el("div", { class: "clavier-rang" },
      i === 2 ? el("button", { type: "button", class: "touche large", text: "Entrée", onclick: () => onTouche("ENTREE") }) : null,
      r.split("").map((l) => el("button", { type: "button", class: `touche ${etats[l] || ""}`, text: l, onclick: () => onTouche(l) })),
      i === 2 ? el("button", { type: "button", class: "touche large", "aria-label": "Effacer", text: "⌫", onclick: () => onTouche("EFFACER") }) : null)));
  }

  const jeux = {
    texte: (c) => base(c),
    finale: (c) => base(c),
    defi: (c) => [base(c), c.images && c.images.length ? null : el("p", { class: "consigne", text: "Les photos arrivent bientôt dans cette case." })],

    rebus: (c) => [
      c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
      el("p", { class: "grand-texte", text: c.texte || "" }),
    ],

    anagramme: (c) => {
      const lettres = (c.lettres || "").split("");
      const zone = el("div", { class: "rangee centre" });
      echangeur(zone, lettres, (l) => el("button", { class: "tuile", type: "button", text: l }));
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone];
    },

    cesar: (c) => {
      const texte = (c.texte || "").toUpperCase();
      const sortie = el("p", { class: "code-texte", text: texte });
      const valeur = el("span", { text: "0" });
      const curseur = el("input", { type: "range", min: "-13", max: "13", value: "0", style: "width:100%", "aria-label": "Décalage" });
      curseur.addEventListener("input", () => {
        const d = Number(curseur.value);
        valeur.textContent = (d > 0 ? "+" : "") + d;
        sortie.textContent = texte.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + d + 26) % 26) + 65));
      });
      const outil = el("details", { class: "bloc" },
        el("summary", { text: "La roue de décodage" }),
        el("p", { class: "consigne", style: "margin-top:10px" }, "Décalage : ", valeur),
        curseur);
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, sortie, outil];
    },

    // Chaque lettre remplacée par un symbole. Taper une lettre sous un symbole la recopie partout.
    cryptogramme: (c, etat) => {
      const cle = `crypto-${etat.numero}`;
      const table = memoire[cle] || (memoire[cle] = { ...(c.donnees || {}) });
      const champs = [];
      const mots = (c.mots || []).map((mot) => el("div", { class: "crypto-mot" }, mot.map((sym) => {
        const fixe = c.donnees && c.donnees[sym];
        const inp = el("input", { maxlength: "1", autocapitalize: "characters", autocomplete: "off", value: table[sym] || "", readonly: fixe ? true : null, class: fixe ? "fixe" : null, "aria-label": `Lettre pour le symbole ${sym}` });
        inp.dataset.sym = sym;
        champs.push(inp);
        inp.addEventListener("focus", () => champs.forEach((x) => x.parentNode.classList.toggle("meme", x.dataset.sym === sym)));
        inp.addEventListener("input", () => {
          const l = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(-1);
          table[sym] = l;
          champs.forEach((x) => { if (x.dataset.sym === sym) x.value = l; });
        });
        return el("div", { class: "crypto-case" }, el("span", { class: "sym", text: sym }), inp);
      })));
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, el("div", { class: "crypto" }, mots)];
    },

    morse: (c) => {
      const bouton = el("button", { class: "btn secondaire", type: "button", text: "🔊 Écouter le message" });
      bouton.addEventListener("click", () => {
        bouton.disabled = true;
        const duree = window.Effets.morse(c.code || "");
        if (!duree) window.Effets.toast("Active le son (la cloche en haut) pour écouter.");
        setTimeout(() => (bouton.disabled = false), duree * 1000 + 300);
      });
      return [
        c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        c.cache ? null : el("p", { class: "morse-code", text: c.code || "" }),
        el("div", { class: "rangee centre" }, bouton),
        c.alphabet ? el("details", { class: "bloc" }, el("summary", { text: "L’alphabet morse" }), el("p", { class: "alphabet-morse", text: c.alphabet })) : null,
      ];
    },

    miroir: (c) => [
      el("p", { class: "consigne", text: c.consigne || "Ce message a traversé un miroir…" }),
      el("p", { class: "miroir", text: c.texte || "" }),
    ],

    acrostiche: (c) => {
      const defs = c.definitions || [];
      const initiales = el("p", { class: "code-texte", text: defs.map(() => "_").join(" ") });
      const lignes = defs.map((d, i) => {
        const cases = Array.from({ length: d.longueur }, (_, k) =>
          el("input", { maxlength: "1", inputmode: "text", autocapitalize: "characters", class: k === 0 ? "premiere" : null, "aria-label": `Mot ${i + 1}, lettre ${k + 1}` }));
        cases.forEach((inp, k) => {
          inp.addEventListener("input", () => {
            inp.value = inp.value.toUpperCase().slice(-1);
            if (inp.value && cases[k + 1]) cases[k + 1].focus();
            majInitiales();
          });
          inp.addEventListener("keydown", (e) => { if (e.key === "Backspace" && !inp.value && cases[k - 1]) cases[k - 1].focus(); });
        });
        return { cases, noeud: el("div", { class: "acrostiche-ligne" }, el("div", { class: "definition", text: `${i + 1}. ${d.def} (${d.longueur} lettres)` }), el("div", { class: "cases-lettres" }, cases)) };
      });
      function majInitiales() { initiales.textContent = lignes.map((l) => l.cases[0].value || "_").join(" "); }
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, lignes.map((l) => l.noeud), el("p", { class: "consigne", style: "margin-top:12px", text: "Premières lettres :" }), initiales];
    },

    logique: (c) => [
      c.texte ? el("p", { class: "texte-jeu", text: c.texte }) : null,
      el("div", { class: "panneaux", style: "margin-top:12px" },
        (c.panneaux || []).map((p) => el("div", { class: "panneau" }, el("div", { class: "nom", text: p.piece }), el("div", { class: "dit", text: `« ${p.dit} »` })))),
    ],

    photos: (c) => (c.images && c.images.length ? base(c) : [base(c), aCompleter()]),

    audio: (c) => (c.audios && c.audios.length ? base(c) : [base(c), aCompleter()]),

    photos_ordre: (c) => {
      const photos = melange(c.photos || [], 11);
      if (!photos.length) return [base({ texte: c.texte }), aCompleter()];
      const zone = el("div", { class: "galerie" });
      const mot = el("p", { class: "code-texte" });
      const lire = echangeur(zone, photos, (p, i) =>
        el("button", { class: "photo-ordre", type: "button", "aria-label": `Photo ${i + 1}` }, el("img", { src: p.img, alt: "" }), el("span", { class: "lettre", text: p.lettre || "?" })));
      const maj = () => (mot.textContent = lire().map((p) => p.lettre || "?").join(""));
      zone.addEventListener("change-ordre", maj);
      maj();
      return [c.texte ? el("p", { class: "consigne", text: c.texte }) : null, el("p", { class: "consigne", text: "Touche deux photos pour les échanger." }), zone, mot];
    },

    motsmeles: (c) => {
      const grille = c.grille || [];
      const n = grille.length ? grille[0].length : 0;
      const zone = el("div", { class: "grille-mots", style: `grid-template-columns:repeat(${n},1fr)` },
        grille.flatMap((ligne, r) => ligne.split("").map((ch, k) => {
          const b = el("button", { type: "button", text: ch, "aria-label": `Ligne ${r + 1}, colonne ${k + 1}, ${ch}` });
          b.addEventListener("click", () => b.classList.toggle("barree"));
          return b;
        })));
      const mots = el("div", { class: "liste-mots" }, (c.mots || []).map((m) => {
        const b = el("button", { type: "button", text: m });
        b.addEventListener("click", () => b.classList.toggle("trouve"));
        return b;
      }));
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone, mots,
        el("p", { class: "consigne", style: "margin-top:10px;text-align:center", text: "Touche une lettre pour la barrer, et un mot quand tu l’as trouvé." })];
    },

    puzzle: (c) => {
      if (!c.image) return [base({ texte: c.texte }), aCompleter()];
      const morceaux = melange([0, 1, 2, 3, 4, 5, 6, 7, 8], 5);
      const zone = el("div", { class: "puzzle" });
      const bravo = el("p", { class: "message succes", style: "text-align:center" });
      const lire = echangeur(zone, morceaux, (m) => {
        const x = (m % 3) * 50, y = Math.floor(m / 3) * 50;
        return el("button", { type: "button", "aria-label": "Morceau de puzzle", style: `background-image:url(${c.image});background-position:${x}% ${y}%` });
      });
      zone.addEventListener("change-ordre", () => {
        bravo.textContent = lire().every((m, i) => m === i) ? "Bravo !" : "";
      });
      return [c.texte ? el("p", { class: "consigne", text: c.texte }) : null, zone, bravo];
    },

    t9: (c) => {
      const touches = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "␣"], ["#", ""]];
      return [
        c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        el("p", { class: "code-texte", text: c.code || "" }),
        el("div", { class: "clavier-t9" }, touches.map(([ch, l]) => el("div", {}, el("div", { class: "chiffre", text: ch }), el("div", { class: "lettres", text: l })))),
      ];
    },

    // Cadenas à 4 chiffres : la réponse part directement au serveur.
    cadenas: (c, etat, outils) => {
      const chiffres = [0, 0, 0, 0];
      const vues = chiffres.map(() => el("div", { class: "chiffre", text: "0" }));
      const roues = chiffres.map((_, i) => el("div", { class: "roue" },
        el("button", { type: "button", "aria-label": `Chiffre ${i + 1} plus`, text: "▲", onclick: () => { chiffres[i] = (chiffres[i] + 1) % 10; vues[i].textContent = chiffres[i]; } }),
        vues[i],
        el("button", { type: "button", "aria-label": `Chiffre ${i + 1} moins`, text: "▼", onclick: () => { chiffres[i] = (chiffres[i] + 9) % 10; vues[i].textContent = chiffres[i]; } })));
      const msg = message();
      const bouton = el("button", { class: "btn plein", type: "button", text: "Essayer ce code" });
      bouton.addEventListener("click", async () => {
        bouton.disabled = true;
        try {
          const r = await outils.repondre(chiffres.join(""));
          if (!r.ok) erreurJeu(msg, r);
        } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
        bouton.disabled = false;
      });
      if (etat.resolue) return [base(c), el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "🔓 Ouvert !" }))];
      return [base(c), el("div", { class: "cadenas-roues" }, roues), bouton, msg];
    },

    // ------------------------------------------------------------ nouveaux jeux

    // Le mot gelé : chaque essai part au serveur, qui colore les lettres.
    mot: (c, etat, outils) => {
      const n = c.longueur || 5, max = c.essais_max || 6;
      const essais = etat.essais || [];
      const fini = etat.resolue;
      let saisie = "";
      const etats = {};
      for (const e of essais) e.essai.split("").forEach((l, k) => {
        const val = ["absente", "ailleurs", "bonne"][e.retour[k]];
        const rang = { absente: 0, ailleurs: 1, bonne: 2 };
        if (!etats[l] || rang[val] > rang[etats[l]]) etats[l] = val;
      });
      const grille = el("div", { class: `mot-grille${n > 8 ? " long" : ""}`, style: `--n:${n}` });
      const msg = message();
      let occupe = false;
      function dessine() {
        const lignes = [];
        for (let i = 0; i < max; i++) {
          const e = essais[i];
          const cases = [];
          for (let k = 0; k < n; k++) {
            let ch = "", cls = "mot-case";
            if (e) { ch = e.essai[k]; cls += " " + ["absente", "ailleurs", "bonne"][e.retour[k]]; }
            else if (i === essais.length && !fini) { ch = saisie[k] || ""; if (ch) cls += " tapee"; }
            cases.push(el("div", { class: cls, text: ch }));
          }
          lignes.push(el("div", { class: "mot-ligne", "aria-label": e ? `Essai ${i + 1} : ${e.essai}` : null }, cases));
        }
        grille.replaceChildren(...lignes);
      }
      async function touche(t) {
        if (fini || occupe) return;
        if (t === "EFFACER") saisie = saisie.slice(0, -1);
        else if (t === "ENTREE") {
          if (saisie.length < n) { msg.className = "message erreur"; msg.textContent = `Il faut ${n} lettres.`; return; }
          occupe = true;
          try { await outils.essai(saisie); } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; occupe = false; }
          return;
        } else if (saisie.length < n) saisie += t;
        msg.textContent = "";
        dessine();
      }
      dessine();
      if (!fini) {
        const physique = (e) => {
          if (!document.body.contains(grille)) { document.removeEventListener("keydown", physique); return; }
          if (e.target && e.target.tagName === "INPUT") return;
          if (e.key === "Enter") touche("ENTREE");
          else if (e.key === "Backspace") touche("EFFACER");
          else if (/^[a-zA-Z]$/.test(e.key)) touche(e.key.toUpperCase());
        };
        document.addEventListener("keydown", physique);
      }
      const reste = max - essais.length;
      return [
        c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        c.definition ? el("p", { class: "definition-mot" }, "Définition : ", el("strong", { text: c.definition })) : null,
        el("p", { class: "legende-mot" }, el("span", { class: "pastille bonne" }), " bien placée ", el("span", { class: "pastille ailleurs" }), " ailleurs ", el("span", { class: "pastille absente" }), " absente"),
        grille,
        fini ? null : el("p", { class: "consigne centre-texte", text: `${reste} essai${reste > 1 ? "s" : ""} restant${reste > 1 ? "s" : ""}` }),
        msg,
        fini ? null : clavier(touche, etats),
      ];
    },

    // Memory : le temps de la partie est envoyé au serveur, qui calcule les points.
    memory: (c, etat, outils) => {
      const zone = el("div");
      const restant = etat.tentatives_max - etat.tentatives;
      function accueil() {
        const parts = [];
        if (etat.meilleur !== null && etat.meilleur !== undefined) parts.push(el("p", { class: "consigne centre-texte", text: `Ton meilleur temps : ${chrono(Number(etat.meilleur))}` }));
        if (restant > 0) parts.push(el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: etat.tentatives ? `Rejouer (${restant} tentative${restant > 1 ? "s" : ""})` : "Commencer", onclick: partie })));
        zone.replaceChildren(...parts);
      }
      function partie() {
        const paires = c.cartes || [];
        const jeu = hasard([...paires, ...paires]);
        const cols = c.colonnes || 4;
        const affichage = el("p", { class: "chrono", text: "0 s" });
        let debut = null, minuteur = null, premiere = null, bloque = false, trouvees = 0;
        const grille = el("div", { class: "memory", style: `grid-template-columns:repeat(${cols},1fr)` });
        const cartes = jeu.map((sym, i) => {
          const b = el("button", { type: "button", class: "carte-memory", "aria-label": `Carte ${i + 1}` }, el("span", { class: "dos", text: "❄" }), el("span", { class: "face", text: sym }));
          b.addEventListener("click", () => {
            if (bloque || b.classList.contains("retournee")) return;
            if (!debut) { debut = performance.now(); minuteur = setInterval(() => (affichage.textContent = chrono((performance.now() - debut) / 1000)), 250); }
            b.classList.add("retournee");
            if (!premiere) { premiere = b; return; }
            if (premiere.lastChild.textContent === sym) {
              premiere.classList.add("trouvee"); b.classList.add("trouvee"); premiere = null; trouvees++;
              window.Effets.vibre(15);
              if (trouvees === paires.length) {
                clearInterval(minuteur);
                const secondes = Math.round((performance.now() - debut) / 100) / 10;
                affichage.textContent = `Terminé en ${chrono(secondes)} !`;
                outils.score({ valeur: secondes }).catch((e) => window.Effets.toast(e.message));
              }
            } else {
              bloque = true;
              const autre = premiere; premiere = null;
              setTimeout(() => { autre.classList.remove("retournee"); b.classList.remove("retournee"); bloque = false; }, 750);
            }
          });
          return b;
        });
        grille.append(...cartes);
        zone.replaceChildren(affichage, grille);
      }
      accueil();
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone];
    },

    // Quiz chronométré : les réponses sont corrigées par le serveur à la fin.
    quiz_chrono: (c, etat, outils) => {
      const questions = c.questions || [];
      const duree = c.duree || 15;
      const zone = el("div");
      const cle = `quiz-${etat.apercu ? "apercu-" : ""}${window.CalAPI.slugDepuisUrl()}-${etat.numero}-${etat.niveau}`;

      if (etat.resolue) {
        const corr = etat.essais || [];
        const bons = corr.filter((x) => x.ok).length;
        ecrireLocal(cle, null);
        return [el("p", { class: "consigne centre-texte", text: `${bons} bonne${bons > 1 ? "s" : ""} réponse${bons > 1 ? "s" : ""} sur ${questions.length}` }),
          el("div", { class: "correction" }, questions.map((q, i) => el("div", { class: `ligne-correction ${corr[i] && corr[i].ok ? "ok" : "ko"}` },
            el("span", { class: "marque", text: corr[i] && corr[i].ok ? "✓" : "✗" }),
            el("div", {}, el("div", { class: "q", text: q.q }), corr[i] && !corr[i].ok ? el("div", { class: "bonne", text: `Réponse : ${corr[i].bonne}` }) : null))))];
      }

      const partie = lireLocal(cle) || { reponses: [], temps: [] };
      function envoyer() {
        zone.replaceChildren(el("p", { class: "chargement", text: "Correction…" }));
        outils.score({ reponses: partie.reponses, temps: partie.temps }).catch((e) => { zone.replaceChildren(message(e.message, "erreur")); });
      }
      function question(i) {
        if (i >= questions.length) { envoyer(); return; }
        const q = questions[i];
        const t0 = performance.now();
        let fait = false;
        const barre = el("div", { class: "barre-temps" }, el("div", { class: "remplissage" }));
        const repondre = (val) => {
          if (fait) return; fait = true;
          clearInterval(tic);
          partie.reponses[i] = val;
          partie.temps[i] = Math.min(duree, Math.round((performance.now() - t0) / 100) / 10);
          ecrireLocal(cle, partie);
          setTimeout(() => question(i + 1), 250);
        };
        const tic = setInterval(() => {
          const ecoule = (performance.now() - t0) / 1000;
          barre.firstChild.style.width = `${Math.max(0, 100 - (ecoule / duree) * 100)}%`;
          if (ecoule >= duree) repondre("");
        }, 100);
        let reponse;
        if (q.choix && q.choix.length) {
          reponse = el("div", { class: "quiz-choix" }, q.choix.map((ch) => el("button", { type: "button", text: ch, onclick: (e) => { e.currentTarget.classList.add("choisie"); repondre(ch); } })));
        } else {
          const champ = el("input", { class: "champ", autocomplete: "off", placeholder: "Ta réponse", "aria-label": "Ta réponse" });
          champ.addEventListener("keydown", (e) => { if (e.key === "Enter") repondre(champ.value); });
          reponse = el("div", { class: "ligne-reponse" }, champ, el("button", { class: "btn", type: "button", text: "OK", onclick: () => repondre(champ.value) }));
          setTimeout(() => champ.focus(), 50);
        }
        zone.replaceChildren(el("p", { class: "compteur-quiz", text: `Question ${i + 1} / ${questions.length}` }), barre,
          el("div", { class: "quiz-question" }, el("div", { class: "q", text: q.q }), reponse));
      }
      if (partie.reponses.length) {
        // Partie commencée puis fermée : on reprend là où elle s'est arrêtée (la question en cours est perdue).
        const suivante = partie.reponses.length;
        zone.replaceChildren(el("p", { class: "consigne centre-texte", text: `Tu avais commencé : on reprend à la question ${Math.min(suivante + 1, questions.length)}.` }),
          el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: "Continuer", onclick: () => question(suivante) })));
      } else {
        zone.replaceChildren(el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: "C’est parti !", onclick: () => {
          partie.reponses = []; partie.temps = []; ecrireLocal(cle, partie); question(0);
        } })));
      }
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone];
    },

    // Escape game : plusieurs cadenas à la suite, chacun avec son propre jeu.
    escape: (c, etat, outils) => {
      const etapes = c.etapes || [];
      const k = etat.resolue ? etapes.length : Math.min(etat.etape || 0, etapes.length - 1);
      const faites = etapes.slice(0, k).map((e, i) => el("div", { class: "etape-faite" },
        el("div", { class: "titre-etape", text: `🔓 ${e.titre}` }),
        etat.messages_etapes && etat.messages_etapes[i] ? el("p", { class: "texte-jeu", text: etat.messages_etapes[i] }) : null));
      const courante = !etat.resolue && etapes[k]
        ? el("div", { class: "etape-courante" }, el("div", { class: "titre-etape", text: `🔒 ${etapes[k].titre}` }),
          [(jeux[etapes[k].mecanique] || jeux.texte)(etapes[k].contenu || {}, { ...etat, resolue: false }, outils)].flat(3).filter(Boolean))
        : null;
      return [c.intro ? el("p", { class: "texte-jeu", text: c.intro }) : null, faites, courante,
        etat.resolue ? el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "🚪 La porte s’ouvre !" }), el("p", { class: "texte-jeu", text: "Le Père Noël peut rentrer à l’atelier. Merci !" })) : null];
    },

    // Une liste d'éléments (rébus, devinettes, films…) : chaque réponse est vérifiée à part.
    liste: (c, etat, outils) => {
      const elements = c.elements || [];
      const ok = etat.items_ok || [];
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        el("div", { class: "liste-jeu" }, elements.map((e, i) => {
          const cle = `liste-${etat.numero}-${i}`;
          const trouve = ok.includes(i);
          const tete = el("div", { class: "element-tete" },
            el("span", { class: "numero-element", text: `${i + 1}` }),
            e.grand ? el("span", { class: "grand-element", text: e.grand }) : null,
            e.texte ? el("span", { class: "texte-element", text: e.texte }) : null);
          const img = e.image ? el("img", { src: e.image, alt: "", class: "image-element", onclick: () => zoom(e.image) }) : null;
          if (trouve) return el("div", { class: "element ok" }, tete, img, el("p", { class: "message succes", text: `✓ ${memoire[cle] || (etat.solution ? etat.solution[i] : "Trouvé !")}` }));
          if (etat.resolue) return el("div", { class: "element" }, tete, img, el("p", { class: "message", text: `Réponse : ${etat.solution ? etat.solution[i] : "?"}` }));
          const champ = el("input", { class: "champ", autocomplete: "off", placeholder: "Ta réponse", "aria-label": `Réponse ${i + 1}` });
          const msg = message();
          const bouton = el("button", { class: "btn", type: "button", text: "OK" });
          const envoyer = async () => {
            if (!champ.value.trim()) return;
            bouton.disabled = true;
            try {
              memoire[cle] = champ.value.trim();
              const r = await outils.repondre(champ.value, i);
              if (!r.ok) { erreurJeu(msg, r); champ.select(); }
            } catch (err) { msg.className = "message erreur"; msg.textContent = err.message; }
            bouton.disabled = false;
          };
          bouton.addEventListener("click", envoyer);
          champ.addEventListener("keydown", (ev) => { if (ev.key === "Enter") envoyer(); });
          return el("div", { class: "element" }, tete, img, el("div", { class: "ligne-reponse" }, champ, bouton), msg);
        }))];
    },
  };

  // Les jeux qui ont leur propre façon de répondre (pas de champ « Ta réponse » en bas).
  function saisieIntegree(etat) {
    if (["liste", "essais", "score", "quiz", "defi"].includes(etat.type_score)) return true;
    if (etat.mecanique === "cadenas") return true;
    if (etat.mecanique === "escape") {
      const e = ((etat.contenu || {}).etapes || [])[etat.etape || 0];
      return !!(e && e.mecanique === "cadenas");
    }
    return false;
  }

  // Mode test : oublie ce qui a été tapé localement pour une case (avant de la rejouer).
  function oublier(numero) {
    for (const k of Object.keys(memoire)) if (k === `crypto-${numero}` || k.startsWith(`liste-${numero}-`)) delete memoire[k];
    try {
      const motif = new RegExp(`-${numero}-(junior|expert)$`);
      for (const k of Object.keys(localStorage)) if (/^(quiz|sudoku|logique)-/.test(k) && motif.test(k)) localStorage.removeItem(k);
    } catch (e) {}
  }

  function rendre(conteneur, etat, outils) {
    const c = etat.contenu || {};
    const f = jeux[etat.mecanique] || jeux.texte;
    conteneur.replaceChildren(...[f(c, etat, outils || {})].flat(3).filter(Boolean));
  }

  window.Jeux = { rendre, el, saisieIntegree, oublier, mecaniques: Object.keys(jeux) };
})();
