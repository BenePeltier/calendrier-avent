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

  // Extraits musicaux : un seul lecteur, débloqué par le bouton « C'est parti » (obligatoire sur iPhone),
  // et l'aperçu de 30 secondes du morceau, cherché sur iTunes au moment de la question.
  const lecteur = new Audio();
  lecteur.preload = "auto";
  const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  function debloquerSon() {
    try { lecteur.src = SILENCE; const p = lecteur.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    window.Effets.contexte();
  }
  const cacheExtraits = {};
  function chercheExtrait(x) {
    const cle = `${x.artiste}|${x.titre}`;
    if (cacheExtraits[cle]) return cacheExtraits[cle];
    const promesse = new Promise((ok, ko) => {
      const nom = `cal_itunes_${Math.random().toString(36).slice(2)}`;
      const s = document.createElement("script");
      const fin = () => { delete window[nom]; s.remove(); };
      const minuteur = setTimeout(() => { fin(); ko(new Error("délai")); }, 8000);
      window[nom] = (r) => {
        clearTimeout(minuteur); fin();
        const res = (r && r.results) || [];
        const norme = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const bon = res.find((t) => t.previewUrl && norme(t.artistName).includes(norme(x.artiste)) && norme(t.trackName).includes(norme(x.titre).slice(0, 8)))
          || res.find((t) => t.previewUrl && norme(t.artistName).includes(norme(x.artiste))) || res.find((t) => t.previewUrl);
        if (bon) ok(bon.previewUrl); else ko(new Error("introuvable"));
      };
      s.src = `https://itunes.apple.com/search?term=${encodeURIComponent(`${x.artiste} ${x.titre}`)}&media=music&entity=song&limit=10&country=FR&callback=${nom}`;
      s.onerror = () => { clearTimeout(minuteur); fin(); ko(new Error("réseau")); };
      document.head.appendChild(s);
    });
    cacheExtraits[cle] = promesse;
    promesse.catch(() => { delete cacheExtraits[cle]; });
    return promesse;
  }
  function extrait(x) {
    let arrete = false;
    chercheExtrait(x).then((url) => {
      if (arrete) return;
      lecteur.src = url;
      const p = lecteur.play();
      if (p && p.catch) p.catch(() => window.Effets.toast("Touche « Réécouter » pour lancer la musique."));
    }).catch(() => { if (!arrete) window.Effets.toast("La musique ne se charge pas. Vérifie ta connexion, puis touche « Réécouter »."); });
    return { duree: 30, arreter: () => { arrete = true; try { lecteur.pause(); } catch (e) {} } };
  }

  // Coffre à code couleur : une lettre par couleur.
  const NOMS_COULEURS = { R: "rouge", V: "vert", B: "bleu", J: "jaune", O: "orange", P: "violet", W: "blanc", M: "marron" };
  const EMOJI_COULEURS = { R: "🔴", V: "🟢", B: "🔵", J: "🟡", O: "🟠", P: "🟣", W: "⚪", M: "🟤" };
  const code = (texte) => String(texte || "").split("").map((l) => EMOJI_COULEURS[l] || l).join(" ");

  // Image du taquin quand l'organisatrice n'a pas mis de photo : une nuit de Noël.
  const IMAGE_TAQUIN = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1d4a"/><stop offset="1" stop-color="#4161b5"/></linearGradient>
<radialGradient id="lune" cx="0.4" cy="0.4" r="0.7"><stop offset="0" stop-color="#fff8d8"/><stop offset="1" stop-color="#f0d27a"/></radialGradient></defs>
<rect width="400" height="400" fill="url(#ciel)"/>
<circle cx="330" cy="70" r="40" fill="url(#lune)"/><circle cx="348" cy="58" r="34" fill="#13265a"/>
<g fill="#fff8d8"><circle cx="40" cy="40" r="3"/><circle cx="95" cy="85" r="2"/><circle cx="150" cy="30" r="2.5"/><circle cx="260" cy="40" r="2"/><circle cx="285" cy="130" r="3"/><circle cx="60" cy="140" r="2.5"/><circle cx="370" cy="170" r="2"/><circle cx="25" cy="210" r="2"/><circle cx="120" cy="190" r="2"/></g>
<path d="M0 290 Q90 262 200 285 T400 280 V400 H0Z" fill="#eaf1ff"/>
<path d="M0 330 Q120 310 230 335 T400 325 V400 H0Z" fill="#cfdcf7"/>
<rect x="186" y="318" width="28" height="34" fill="#7a4a24"/>
<polygon points="200,78 150,160 172,160 128,232 160,232 108,322 292,322 240,232 272,232 228,160 250,160" fill="#1d7a41" stroke="#0f5a2d" stroke-width="3"/>
<polygon points="200,46 208,68 232,68 213,82 220,105 200,91 180,105 187,82 168,68 192,68" fill="#ffd34d" stroke="#e0a800" stroke-width="2"/>
<path d="M160 168 Q200 190 240 168 M140 244 Q200 270 262 244" stroke="#f3e3a1" stroke-width="5" fill="none"/>
<g><circle cx="182" cy="140" r="8" fill="#e23b3b"/><circle cx="222" cy="190" r="9" fill="#3b7be2"/><circle cx="168" cy="210" r="8" fill="#f2c230"/><circle cx="240" cy="280" r="10" fill="#e23b3b"/><circle cx="150" cy="292" r="9" fill="#b04fd8"/><circle cx="205" cy="250" r="8" fill="#f28c30"/><circle cx="262" cy="214" r="7" fill="#f2c230"/></g>
<g><circle cx="62" cy="318" r="36" fill="#fff"/><circle cx="62" cy="262" r="25" fill="#fff"/><rect x="44" y="222" width="36" height="20" fill="#222"/><rect x="36" y="238" width="52" height="6" fill="#222"/><circle cx="54" cy="258" r="3" fill="#222"/><circle cx="70" cy="258" r="3" fill="#222"/><polygon points="62,265 86,270 62,272" fill="#f28c30"/><path d="M40 284 Q62 296 84 284" stroke="#e23b3b" stroke-width="8" fill="none"/><circle cx="62" cy="310" r="4" fill="#222"/><circle cx="62" cy="330" r="4" fill="#222"/></g>
<g><rect x="296" y="300" width="46" height="40" rx="3" fill="#e23b3b"/><rect x="315" y="300" width="8" height="40" fill="#ffd34d"/><rect x="296" y="315" width="46" height="8" fill="#ffd34d"/>
<rect x="346" y="318" width="38" height="30" rx="3" fill="#3b7be2"/><rect x="361" y="318" width="7" height="30" fill="#fff"/><rect x="346" y="329" width="38" height="7" fill="#fff"/></g>
<text x="200" y="385" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="#b3202a">JOYEUX NOËL</text>
</svg>`);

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
    cryptogramme: (c, etat, outils) => {
      const cle = `crypto-${etat.numero}`;
      const table = memoire[cle] || (memoire[cle] = { ...(lireLocal(cle) || {}), ...(c.donnees || {}) });
      const champs = [];
      const PONCTUATION = /^[’',.;:!?…-]$/;
      const mots = (c.mots || []).map((mot) => el("div", { class: "crypto-mot" }, mot.map((sym) => {
        if (PONCTUATION.test(sym)) return el("div", { class: "crypto-case ponctuation" }, el("span", { class: "sym", text: " " }), el("span", { class: "ponct", text: sym }));
        const fixe = c.donnees && c.donnees[sym];
        const inp = el("input", { maxlength: "1", autocapitalize: "characters", autocomplete: "off", value: table[sym] || "", readonly: fixe ? true : null, class: fixe ? "fixe" : null, "aria-label": `Lettre pour le symbole ${sym}` });
        inp.dataset.sym = sym;
        champs.push(inp);
        inp.addEventListener("focus", () => champs.forEach((x) => x.parentNode.classList.toggle("meme", x.dataset.sym === sym)));
        inp.addEventListener("input", () => {
          const l = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(-1);
          table[sym] = l;
          ecrireLocal(cle, table);
          champs.forEach((x) => { if (x.dataset.sym === sym) x.value = l; });
        });
        return el("div", { class: "crypto-case" }, el("span", { class: "sym", text: sym }), inp);
      })));
      const parts = [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, el("div", { class: "crypto" }, mots)];
      if (c.verifier && !etat.resolue) {
        // Le message décodé part au serveur, lettre par lettre dans l'ordre.
        const msg = message();
        const bouton = el("button", { class: "btn plein", type: "button", text: "Vérifier mon message décodé" });
        bouton.addEventListener("click", async () => {
          const lettres = (c.mots || []).flat().filter((s) => !PONCTUATION.test(s)).map((s) => table[s] || "");
          const manque = lettres.filter((l) => !l).length;
          if (manque) { msg.className = "message erreur"; msg.textContent = `Il manque encore ${manque} lettre${manque > 1 ? "s" : ""}.`; return; }
          bouton.disabled = true;
          try { const r = await outils.repondre(lettres.join("")); if (!r.ok) erreurJeu(msg, r); }
          catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
          bouton.disabled = false;
        });
        parts.push(el("div", { style: "margin-top:14px" }, bouton), msg);
      }
      if (etat.resolue) parts.push(el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "✓ Message décodé !" })));
      return parts;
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
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          if (e.key === "Enter") { e.preventDefault(); touche("ENTREE"); }
          else if (e.key === "Backspace") { e.preventDefault(); touche("EFFACER"); }
          else if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); touche(e.key.toUpperCase()); }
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
        const photos = (c.images || []).slice(0, c.max_photos || 10);
        const avecPhotos = photos.length >= 4;
        const paires = avecPhotos ? photos : (c.cartes || []);
        const jeu = hasard([...paires.keys(), ...paires.keys()]);
        const cols = avecPhotos ? 4 : (c.colonnes || 4);
        const affichage = el("p", { class: "chrono", text: "0 s" });
        let debut = null, minuteur = null, premiere = null, bloque = false, trouvees = 0;
        const grille = el("div", { class: "memory", style: `grid-template-columns:repeat(${cols},1fr)` });
        const cartes = jeu.map((k, i) => {
          const face = avecPhotos ? el("span", { class: "face photo" }, el("img", { src: paires[k], alt: "" })) : el("span", { class: "face", text: paires[k] });
          const b = el("button", { type: "button", class: `carte-memory${avecPhotos ? " carte-photo" : ""}`, "aria-label": `Carte ${i + 1}` }, el("span", { class: "dos", text: "❄" }), face);
          b.dataset.k = k;
          b.addEventListener("click", () => {
            if (bloque || b.classList.contains("retournee")) return;
            if (!debut) { debut = performance.now(); minuteur = setInterval(() => (affichage.textContent = chrono((performance.now() - debut) / 1000)), 250); }
            b.classList.add("retournee");
            if (!premiere) { premiere = b; return; }
            if (premiere.dataset.k === b.dataset.k) {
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
      // Les extraits sont cherchés dès le départ, pour que chaque chanson démarre sans attendre.
      const precharger = () => questions.forEach((x) => { if (x.extrait) chercheExtrait(x.extrait).catch(() => {}); });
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
          if (ecoute) ecoute.arreter();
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
        let ecoute = null;
        const rejouer = q.melodie || q.extrait ? el("button", { class: "btn secondaire", type: "button", text: "🔁 Réécouter" }) : null;
        const jouer = () => {
          if (ecoute) ecoute.arreter();
          if (q.extrait) { ecoute = extrait(q.extrait); return; }
          ecoute = window.Effets.melodie(q.melodie, q.tempo);
          if (!ecoute.duree) window.Effets.toast("Le son ne marche pas sur ce téléphone.");
        };
        if (rejouer) { rejouer.addEventListener("click", jouer); setTimeout(jouer, 150); }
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
          el("div", { class: "quiz-question" }, el("div", { class: "q", text: q.q }), rejouer ? el("div", { class: "rangee centre", style: "margin:10px 0" }, rejouer) : null, reponse));
      }
      if (partie.reponses.length) {
        // Partie commencée puis fermée : on reprend là où elle s'est arrêtée (la question en cours est perdue).
        const suivante = partie.reponses.length;
        zone.replaceChildren(el("p", { class: "consigne centre-texte", text: `Tu avais commencé : on reprend à la question ${Math.min(suivante + 1, questions.length)}.` }),
          el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: "Continuer", onclick: () => { debloquerSon(); precharger(); question(suivante); } })));
      } else {
        zone.replaceChildren(el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: "C’est parti !", onclick: () => {
          debloquerSon(); precharger();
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
            e.texte ? el("span", { class: "texte-element", text: e.texte }) : null,
            e.rebus ? el("span", { class: "rebus-illustre" }, e.rebus.map((m, j) => [
              j ? el("span", { class: "plus", text: "+" }) : null,
              m.img ? el("img", { src: m.img, alt: "", class: "rebus-img" }) : el("span", { class: "rebus-lettre", text: m.lettre || "" })])) : null);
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
    // ------------------------------------------------------------ jeux 8 à 14

    // Enquête : des indices à barrer et des grilles à cocher (✗ puis ✓). La réponse s'écrit en bas.
    grille_logique: (c, etat) => {
      const personnes = c.personnes || [];
      const attributs = c.attributs || [];
      const cle = `logique-${etat.apercu ? "apercu-" : ""}${window.CalAPI.slugDepuisUrl()}-${etat.numero}-${etat.niveau}`;
      const zone = el("div");
      const symbole = (v) => (v === 1 ? "✗" : v === 2 ? "✓" : "");
      function dessine() {
        const marques = lireLocal(cle) || { cases: {}, barres: [] };
        const sauver = () => ecrireLocal(cle, marques);
        const indices = el("ol", { class: "indices-enquete" }, (c.enquete || []).map((t, i) => {
          const li = el("li", { class: marques.barres.includes(i) ? "barre" : null, text: t });
          li.addEventListener("click", () => {
            const k = marques.barres.indexOf(i);
            if (k >= 0) marques.barres.splice(k, 1); else marques.barres.push(i);
            li.classList.toggle("barre");
            sauver();
          });
          return li;
        }));
        const grilles = attributs.map((a, ia) => {
          const boutons = {};
          const poser = (k, v) => { marques.cases[k] = v; boutons[k].className = `marque m${v}`; boutons[k].textContent = symbole(v); };
          const table = el("table", { class: "grille-enquete" },
            el("thead", {}, el("tr", {}, el("th", {}), a.valeurs.map((v) => el("th", { scope: "col" }, el("span", { text: v }))))),
            el("tbody", {}, personnes.map((p, ip) => el("tr", {}, el("th", { scope: "row", text: p }), a.valeurs.map((v, iv) => {
              const k = `${ia}-${ip}-${iv}`;
              const b = el("button", { type: "button", class: `marque m${marques.cases[k] || 0}`, "aria-label": `${p} et ${v}`, text: symbole(marques.cases[k]) });
              boutons[k] = b;
              b.addEventListener("click", () => {
                const nv = ((marques.cases[k] || 0) + 1) % 3;
                poser(k, nv);
                if (nv === 2) {
                  // Un ✓ exclut le reste de sa ligne et de sa colonne.
                  personnes.forEach((_, jp) => { const k2 = `${ia}-${jp}-${iv}`; if (jp !== ip && !marques.cases[k2]) poser(k2, 1); });
                  a.valeurs.forEach((_, jv) => { const k2 = `${ia}-${ip}-${jv}`; if (jv !== iv && !marques.cases[k2]) poser(k2, 1); });
                }
                sauver();
              });
              return el("td", {}, b);
            })))));
          return el("div", { class: "bloc-enquete" }, el("p", { class: "etiquette-bloc", text: a.nom }), el("div", { class: "defile" }, table));
        });
        const effacer = el("button", { class: "btn secondaire", type: "button", text: "Effacer mes croix", onclick: () => {
          if (!confirm("Effacer toutes tes croix et tes indices barrés ?")) return;
          ecrireLocal(cle, null); dessine();
        } });
        zone.replaceChildren(
          el("p", { class: "etiquette-bloc", style: "margin-top:14px", text: "Les indices" }), indices,
          el("p", { class: "consigne", style: "margin-top:14px", text: "Touche une case une fois pour ✗ (impossible), deux fois pour ✓ (c’est ça), trois fois pour l’effacer. Touche un indice pour le barrer." }),
          ...grilles, el("div", { class: "rangee centre", style: "margin-top:10px" }, effacer));
      }
      dessine();
      return [c.texte ? el("p", { class: "texte-jeu", text: c.texte }) : null, zone,
        c.question ? el("p", { class: "grand-texte", style: "font-size:1.3rem;margin-top:14px", text: c.question }) : null];
    },

    // Simon : répète la suite des clochettes, qui s'allonge d'une note à chaque tour.
    simon: (c, etat, outils) => {
      const n = c.cloches || 4;
      const freqs = n <= 4 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const zone = el("div");
      const restant = etat.tentatives_max - etat.tentatives;
      function accueil() {
        const parts = [];
        if (etat.meilleur !== null && etat.meilleur !== undefined) parts.push(el("p", { class: "consigne centre-texte", text: `Ton record : ${Number(etat.meilleur)} clochette${Number(etat.meilleur) > 1 ? "s" : ""} retenue${Number(etat.meilleur) > 1 ? "s" : ""}` }));
        if (restant > 0) parts.push(el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: etat.tentatives ? `Rejouer (${restant} tentative${restant > 1 ? "s" : ""})` : "Commencer", onclick: partie })));
        zone.replaceChildren(...parts);
      }
      function partie() {
        const suite = [];
        let pos = 0, ecoute = false;
        const info = el("p", { class: "chrono", text: "Écoute bien…" });
        const cloches = Array.from({ length: n }, (_, i) => el("button", { type: "button", class: `cloche-simon k${i}`, "aria-label": `Clochette ${i + 1}`, text: "🔔" }));
        const allume = (i, ms) => {
          cloches[i].classList.add("allumee");
          window.Effets.clochette(freqs[i], ms / 1000 + 0.25);
          setTimeout(() => cloches[i].classList.remove("allumee"), ms);
        };
        const vitesse = () => Math.max(280, (c.vitesse || 600) - suite.length * 20);
        function tour() {
          suite.push(Math.floor(Math.random() * n));
          pos = 0; ecoute = false;
          info.textContent = `Écoute… ${suite.length} clochette${suite.length > 1 ? "s" : ""}`;
          const ms = vitesse();
          suite.forEach((k, j) => setTimeout(() => allume(k, ms * 0.7), 700 + j * ms));
          setTimeout(() => { ecoute = true; info.textContent = "À toi !"; }, 700 + suite.length * ms);
        }
        function fin() {
          ecoute = false;
          const score = suite.length - 1;
          window.Effets.erreur(); window.Effets.vibre([60, 40, 60]);
          info.textContent = `Raté ! Tu as retenu ${score} clochette${score > 1 ? "s" : ""}.`;
          setTimeout(() => outils.score({ valeur: score }).catch((e) => window.Effets.toast(e.message)), 1400);
        }
        cloches.forEach((b, i) => b.addEventListener("click", () => {
          if (!ecoute) return;
          allume(i, 230);
          if (i !== suite[pos]) { fin(); return; }
          pos++;
          if (pos === suite.length) { ecoute = false; window.Effets.vibre(15); info.textContent = "Bravo ! Une de plus…"; setTimeout(tour, 900); }
        }));
        zone.replaceChildren(info, el("div", { class: `simon simon-${n}` }, cloches));
        tour();
      }
      accueil();
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone];
    },

    // Sudoku : la grille complète part au serveur, qui la compare à la solution.
    sudoku: (c, etat, outils) => {
      const n = c.taille || 9;
      const [br, bc] = c.blocs || [3, 3];
      const depart = (c.grille || "").split("");
      const cle = `sudoku-${etat.apercu ? "apercu-" : ""}${window.CalAPI.slugDepuisUrl()}-${etat.numero}-${etat.niveau}`;
      const lu = lireLocal(cle);
      const saisie = depart.map((x, i) => (x !== "." ? x : (lu && lu[i]) || ""));
      let choisie = null;
      const cases = depart.map((x, i) => {
        const r = Math.floor(i / n), k = i % n;
        const cls = ["sudoku-case", x !== "." ? "donnee" : "", (k + 1) % bc === 0 && k < n - 1 ? "bord-d" : "", (r + 1) % br === 0 && r < n - 1 ? "bord-b" : ""].join(" ");
        const b = el("button", { type: "button", class: cls, "aria-label": `Ligne ${r + 1}, colonne ${k + 1}` });
        b.addEventListener("click", () => { choisie = x === "." && !etat.resolue ? i : null; maj(saisie[i]); });
        return b;
      });
      function groupes() {
        const g = [];
        for (let r = 0; r < n; r++) g.push(Array.from({ length: n }, (_, k) => r * n + k));
        for (let k = 0; k < n; k++) g.push(Array.from({ length: n }, (_, r) => r * n + k));
        for (let R = 0; R < n; R += br) for (let K = 0; K < n; K += bc) {
          const b = [];
          for (let r = R; r < R + br; r++) for (let k = K; k < K + bc; k++) b.push(r * n + k);
          g.push(b);
        }
        return g;
      }
      const GROUPES = groupes();
      function maj(surbrillance) {
        const conflits = new Set();
        for (const g of GROUPES) {
          const vus = {};
          for (const i of g) if (saisie[i]) (vus[saisie[i]] = vus[saisie[i]] || []).push(i);
          for (const v in vus) if (vus[v].length > 1) vus[v].forEach((i) => conflits.add(i));
        }
        const v = surbrillance || (choisie !== null ? saisie[choisie] : "");
        cases.forEach((b, i) => {
          b.textContent = saisie[i] || "";
          b.classList.toggle("choisie", i === choisie);
          b.classList.toggle("conflit", conflits.has(i) && depart[i] === ".");
          b.classList.toggle("meme", !!v && saisie[i] === v && i !== choisie);
        });
      }
      const grille = el("div", { class: `sudoku s${n}`, style: `grid-template-columns:repeat(${n},1fr)` }, cases);
      maj();
      const consigne = c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null;
      if (etat.resolue) return [consigne, grille, el("div", { class: "revelation" }, el("div", { class: "etiquette", text: "✓ Grille parfaite !" }))];
      const ecrire = (t) => {
        if (choisie === null) { window.Effets.toast("Touche d’abord une case vide de la grille."); return; }
        saisie[choisie] = t;
        ecrireLocal(cle, saisie);
        maj();
      };
      const pave = el("div", { class: "pave-sudoku", style: `grid-template-columns:repeat(${n <= 6 ? n + 1 : 5},1fr)` },
        Array.from({ length: n }, (_, j) => el("button", { type: "button", class: "touche", text: String(j + 1), onclick: () => ecrire(String(j + 1)) })),
        el("button", { type: "button", class: "touche", "aria-label": "Effacer la case", text: "⌫", onclick: () => ecrire("") }));
      const msg = message();
      const verifier = el("button", { class: "btn plein", type: "button", text: "Vérifier ma grille" });
      verifier.addEventListener("click", async () => {
        const vides = saisie.filter((x) => !x).length;
        if (vides) { msg.className = "message erreur"; msg.textContent = `Il reste ${vides} case${vides > 1 ? "s" : ""} vide${vides > 1 ? "s" : ""}.`; return; }
        verifier.disabled = true;
        try {
          const r = await outils.repondre(saisie.join(""));
          if (!r.ok) erreurJeu(msg, r);
        } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; }
        verifier.disabled = false;
      });
      return [consigne, grille, pave, el("p", { class: "consigne centre-texte", style: "font-size:.9rem", text: "Les chiffres en double sur une ligne, une colonne ou un bloc s’affichent en rouge." }), verifier, msg];
    },

    // Taquin : fais glisser les morceaux pour reformer l'image. Le nombre de coups compte (moins, c'est mieux).
    taquin: (c, etat, outils) => {
      const n = c.taille || 3;
      const zone = el("div");
      const restant = etat.tentatives_max - etat.tentatives;
      const source = (c.images && c.images[0]) || IMAGE_TAQUIN;
      const voisines = (i) => {
        const r = Math.floor(i / n), k = i % n, v = [];
        if (r > 0) v.push(i - n); if (r < n - 1) v.push(i + n); if (k > 0) v.push(i - 1); if (k < n - 1) v.push(i + 1);
        return v;
      };
      async function carree(src) {
        if (src.startsWith("data:image/svg")) return src;
        try {
          const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
          const cote = Math.min(img.naturalWidth, img.naturalHeight);
          const cv = document.createElement("canvas");
          cv.width = cv.height = Math.min(cote, 900);
          cv.getContext("2d").drawImage(img, (img.naturalWidth - cote) / 2, (img.naturalHeight - cote) / 2, cote, cote, 0, 0, cv.width, cv.height);
          return cv.toDataURL("image/jpeg", 0.85);
        } catch (e) { return src; }
      }
      function accueil() {
        const parts = [el("img", { class: "taquin-modele", src: source, alt: "L’image à reconstituer" })];
        if (etat.meilleur !== null && etat.meilleur !== undefined) parts.push(el("p", { class: "consigne centre-texte", text: `Ton meilleur score : ${Number(etat.meilleur)} coups` }));
        if (restant > 0) parts.push(el("div", { class: "rangee centre" }, el("button", { class: "btn", type: "button", text: etat.tentatives ? `Rejouer (${restant} tentative${restant > 1 ? "s" : ""})` : "Mélanger et commencer", onclick: partie })));
        zone.replaceChildren(...parts);
      }
      async function partie() {
        zone.replaceChildren(el("p", { class: "chargement", text: "Je mélange…" }));
        const img = await carree(source);
        const pos = Array.from({ length: n * n }, (_, i) => i); // pos[place] = morceau ; le dernier morceau est le trou
        let trou = n * n - 1, avant = -1;
        do {
          for (let k = 0; k < (c.melange || n * n * 8); k++) {
            const v = voisines(trou).filter((x) => x !== avant);
            const x = v[Math.floor(Math.random() * v.length)];
            [pos[trou], pos[x]] = [pos[x], pos[trou]];
            avant = trou; trou = x;
          }
        } while (pos.every((m, i) => m === i));
        let coups = 0, fini = false;
        const info = el("p", { class: "chrono", text: "0 coup" });
        const plateau = el("div", { class: "taquin", style: `--n:${n}` });
        const morceaux = {};
        for (let m = 0; m < n * n - 1; m++) {
          const x = m % n, y = Math.floor(m / n);
          const b = el("button", { type: "button", class: "morceau", "aria-label": `Morceau ${m + 1}`,
            style: `background-image:url("${img}");background-position:${(x / (n - 1)) * 100}% ${(y / (n - 1)) * 100}%` },
            c.numeros ? el("span", { class: "num", text: m + 1 }) : null);
          b.addEventListener("click", () => bouger(m));
          morceaux[m] = b;
          plateau.append(b);
        }
        function placer() {
          pos.forEach((m, i) => { if (morceaux[m]) { morceaux[m].style.left = `${((i % n) * 100) / n}%`; morceaux[m].style.top = `${(Math.floor(i / n) * 100) / n}%`; } });
        }
        function bouger(m) {
          if (fini) return;
          const i = pos.indexOf(m);
          const ri = Math.floor(i / n), ki = i % n, rt = Math.floor(trou / n), kt = trou % n;
          if (ri !== rt && ki !== kt) { window.Effets.vibre(20); return; }
          // Toute la rangée glisse vers le trou (chaque morceau déplacé compte pour un coup).
          const pas = ri === rt ? (ki > kt ? 1 : -1) : (ri > rt ? n : -n);
          while (trou !== i) { const s = trou + pas; [pos[trou], pos[s]] = [pos[s], pos[trou]]; trou = s; coups++; }
          info.textContent = `${coups} coup${coups > 1 ? "s" : ""}`;
          placer();
          if (pos.every((x, k) => x === k)) {
            fini = true;
            plateau.append(el("div", { class: "taquin-complet", style: `background-image:url("${img}")` }));
            info.textContent = `Image reformée en ${coups} coups !`;
            setTimeout(() => outils.score({ valeur: coups }).catch((e) => window.Effets.toast(e.message)), 1300);
          }
        }
        placer();
        zone.replaceChildren(info, plateau);
      }
      accueil();
      return [c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null, zone];
    },

    // Coffre à code couleur : le serveur compte les pions bien placés et mal placés.
    mastermind: (c, etat, outils) => {
      const n = c.longueur || 4, max = c.essais_max || 10;
      const palette = (c.couleurs || "RVBJOP").split("");
      const essais = etat.essais || [];
      const fini = etat.resolue;
      const saisie = [];
      let occupe = false;
      const msg = message();
      const lignes = el("div", { class: "mm-lignes" });
      const pion = (l, attrs) => el(attrs && attrs.onclick ? "button" : "span", { class: `mm-pion p${l}`, title: NOMS_COULEURS[l] || l, "aria-label": NOMS_COULEURS[l] || l, type: attrs && attrs.onclick ? "button" : null, ...(attrs || {}) });
      function dessine() {
        const rangs = essais.map((e, i) => el("div", { class: "mm-ligne" },
          el("span", { class: "mm-num", text: i + 1 }),
          el("div", { class: "mm-pions" }, e.essai.split("").map((l) => pion(l))),
          el("div", { class: "mm-retour", "aria-label": `${e.bien} bien placé${e.bien > 1 ? "s" : ""}, ${e.mal} mal placé${e.mal > 1 ? "s" : ""}` },
            Array.from({ length: e.bien }, () => el("span", { class: "mm-bien" })), Array.from({ length: e.mal }, () => el("span", { class: "mm-mal" })))));
        if (!fini) rangs.push(el("div", { class: "mm-ligne courante" },
          el("span", { class: "mm-num", text: essais.length + 1 }),
          el("div", { class: "mm-pions" }, Array.from({ length: n }, (_, k) => saisie[k]
            ? pion(saisie[k], { onclick: () => { saisie.splice(k, 1); dessine(); }, "aria-label": `Retirer ${NOMS_COULEURS[saisie[k]] || saisie[k]}` })
            : el("span", { class: "mm-pion vide" })))));
        lignes.replaceChildren(...rangs);
      }
      async function essayer() {
        if (occupe) return;
        if (saisie.length < n) { msg.className = "message erreur"; msg.textContent = `Il faut ${n} couleurs.`; return; }
        occupe = true;
        try { await outils.essai(saisie.join("")); } catch (e) { msg.className = "message erreur"; msg.textContent = e.message; occupe = false; }
      }
      dessine();
      const reste = max - essais.length;
      return [
        c.consigne ? el("p", { class: "consigne", text: c.consigne }) : null,
        el("p", { class: "legende-mot" }, el("span", { class: "leg" }, el("span", { class: "mm-bien" }), " bonne couleur bien placée"), el("span", { class: "leg" }, el("span", { class: "mm-mal" }), " bonne couleur mal placée")),
        lignes,
        fini ? null : el("p", { class: "consigne centre-texte", text: `${reste} essai${reste > 1 ? "s" : ""} restant${reste > 1 ? "s" : ""}` }),
        msg,
        fini ? null : el("div", { class: "mm-palette" }, palette.map((l) => pion(l, { onclick: () => { if (saisie.length < n) { saisie.push(l); msg.textContent = ""; dessine(); } } }))),
        fini ? null : el("div", { class: "rangee centre" },
          el("button", { class: "btn secondaire", type: "button", text: "Effacer", onclick: () => { saisie.length = 0; dessine(); } }),
          el("button", { class: "btn", type: "button", text: "Essayer ce code", onclick: essayer })),
      ];
    },
  };

  // Les jeux qui ont leur propre façon de répondre (pas de champ « Ta réponse » en bas).
  function saisieIntegree(etat) {
    if (["liste", "essais", "score", "quiz", "defi"].includes(etat.type_score)) return true;
    if (etat.mecanique === "cadenas" || etat.mecanique === "sudoku") return true;
    if (etat.mecanique === "cryptogramme" && (etat.contenu || {}).verifier) return true;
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
      localStorage.removeItem(`crypto-${numero}`);
    } catch (e) {}
  }

  function rendre(conteneur, etat, outils) {
    const c = etat.contenu || {};
    const f = jeux[etat.mecanique] || jeux.texte;
    conteneur.replaceChildren(...[f(c, etat, outils || {})].flat(3).filter(Boolean));
  }

  window.Jeux = { rendre, el, saisieIntegree, oublier, code, mecaniques: Object.keys(jeux) };
})();
