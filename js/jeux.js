// Affichage des jeux de chaque case. Chaque mécanique lit son « contenu » et dessine le jeu.
// Aucun jeu ne connaît la réponse : la vérification se fait toujours sur le serveur.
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
    for (const e of enfants.flat()) if (e !== null && e !== undefined) n.append(e.nodeType ? e : document.createTextNode(e));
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
    return el("p", { class: "consigne", text: "Ce jeu n'est pas encore tout à fait prêt. Patience, il arrive !" });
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

  const jeux = {
    texte: (c) => base(c),
    finale: (c) => base(c),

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
      const curseur = el("input", { type: "range", min: "-13", max: "13", value: "0", style: "width:100%" });
      curseur.addEventListener("input", () => {
        const d = Number(curseur.value);
        valeur.textContent = (d > 0 ? "+" : "") + d;
        sortie.textContent = texte.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + d + 26) % 26) + 65));
      });
      const outil = el("details", { class: "bloc" },
        el("summary", { text: "Besoin de la roue de décodage ?" }),
        el("p", { class: "consigne", style: "margin-top:10px" }, "Décalage : ", valeur),
        curseur);
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, sortie, outil];
    },

    morse: (c) => {
      const bouton = el("button", { class: "btn secondaire", type: "button", text: "🔊 Écouter le message" });
      bouton.addEventListener("click", () => {
        bouton.disabled = true;
        const duree = window.Effets.morse(c.code || "");
        setTimeout(() => (bouton.disabled = false), duree * 1000 + 300);
      });
      return [
        c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        el("p", { class: "morse-code", text: c.code || "" }),
        el("div", { class: "rangee centre" }, bouton),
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
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, lignes.map((l) => l.noeud), el("p", { class: "consigne", style: "margin-top:12px", text: "Premières lettres :" }), initiales];
    },

    logique: (c) => [
      c.texte ? el("p", { class: "texte-jeu", text: c.texte }) : null,
      el("div", { class: "panneaux", style: "margin-top:12px" },
        (c.panneaux || []).map((p) => el("div", { class: "panneau" }, el("div", { class: "nom", text: p.piece }), el("div", { class: "dit", text: `« ${p.dit} »` })))),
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

    quiz: (c) => {
      const questions = c.questions || [];
      if (!questions.length) return [base({ texte: c.texte }), aCompleter()];
      const choix = questions.map(() => null);
      const mot = el("p", { class: "code-texte", text: questions.map(() => "_").join(" ") });
      const blocs = questions.map((q, i) => {
        const boutons = q.choix.map((ch) => el("button", { type: "button", text: ch.texte }));
        boutons.forEach((b, k) => b.addEventListener("click", () => {
          choix[i] = q.choix[k].lettre;
          boutons.forEach((x) => x.classList.toggle("choisie", x === b));
          mot.textContent = choix.map((l) => l || "_").join(" ");
        }));
        return el("div", { class: "quiz-question" }, el("div", { class: "q", text: `${i + 1}. ${q.q}` }), el("div", { class: "quiz-choix" }, boutons));
      });
      return [c.texte ? el("p", { class: "consigne", text: c.texte }) : null, blocs, el("p", { class: "consigne", text: "Tes lettres :" }), mot];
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
        el("p", { class: "consigne", style: "margin-top:10px;text-align:center", text: "Touche une lettre pour la barrer, et un mot quand tu l'as trouvé." })];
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
        bravo.textContent = lire().every((m, i) => m === i) ? "Bravo ! Quelle pièce reconnais-tu ?" : "";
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

    cadenas: (c, etat, outils) => {
      const chiffres = [0, 0, 0, 0];
      const vues = chiffres.map(() => el("div", { class: "chiffre", text: "0" }));
      const roues = chiffres.map((_, i) => el("div", { class: "roue" },
        el("button", { type: "button", "aria-label": `Chiffre ${i + 1} plus`, text: "▲", onclick: () => { chiffres[i] = (chiffres[i] + 1) % 10; vues[i].textContent = chiffres[i]; } }),
        vues[i],
        el("button", { type: "button", "aria-label": `Chiffre ${i + 1} moins`, text: "▼", onclick: () => { chiffres[i] = (chiffres[i] + 9) % 10; vues[i].textContent = chiffres[i]; } })));
      const msg = el("p", { class: "message" });
      const ouvert = el("div", { class: "revelation" + (etat.message_code ? "" : " masque") }, el("div", { class: "etiquette", text: "🔓 Ouvert !" }), el("p", { class: "texte-jeu", text: etat.message_code || "" }));
      const bouton = el("button", { class: "btn plein", type: "button", text: "Essayer ce code" });
      bouton.addEventListener("click", async () => {
        bouton.disabled = true;
        try {
          const r = await outils.repondre(chiffres.join(""));
          if (r.etape === "code") {
            ouvert.querySelector("p").textContent = r.message_code;
            ouvert.classList.remove("masque");
            zoneCadenas.classList.add("masque");
            window.Effets.carillon();
          } else if (r.attente) {
            msg.className = "message erreur"; msg.textContent = `Trop d'essais : patiente ${r.attente} secondes.`;
          } else if (!r.ok) {
            msg.className = "message erreur"; msg.textContent = "Le cadenas ne bouge pas…"; window.Effets.erreur(); window.Effets.vibre([40, 40, 40]);
          }
        } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
        bouton.disabled = false;
      });
      const zoneCadenas = el("div", { class: etat.message_code ? "masque" : "" }, el("div", { class: "cadenas-roues" }, roues), bouton, msg);
      return [base(c), zoneCadenas, ouvert];
    },
  };

  function rendre(conteneur, etat, outils) {
    const c = etat.contenu || {};
    const f = jeux[etat.mecanique] || jeux.texte;
    conteneur.replaceChildren(...[f(c, etat, outils || {})].flat(3).filter(Boolean));
  }

  window.Jeux = { rendre, el, mecaniques: Object.keys(jeux) };
})();
