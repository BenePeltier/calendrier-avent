// Garde-fou : append / prepend / replaceChildren ignorent null et undefined (sinon le navigateur écrit « null »).
["append", "prepend", "replaceChildren"].forEach((m) => {
  for (const P of [Element.prototype, DocumentFragment.prototype]) {
    const orig = P[m];
    if (orig && !orig.__sansNull) {
      const f = function (...xs) { return orig.apply(this, xs.filter((x) => x !== null && x !== undefined)); };
      f.__sansNull = true; P[m] = f;
    }
  }
});

// Effets magiques : neige, poussière d'étoiles, confettis, sons et vibrations.
(function () {
  const reduit = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------ neige de fond
  // Thème de nuit : petits points blancs. Thème « botanique » (papier clair) : points et cristaux blancs
  // ourlés d'une ombre douce pour rester visibles, qui tombent devant les portes en tournant doucement.
  function lutin(rayon, cristal, lueur) {
    const r = window.devicePixelRatio || 1;
    const t = Math.ceil((rayon * 2 + 8) * r);
    const c = document.createElement("canvas");
    c.width = c.height = t;
    const x = c.getContext("2d");
    x.scale(r, r);
    const m = t / r / 2;
    x.translate(m, m);
    if (lueur) {
      // Vrai cristal de neige : six bras fins et longs, des petites branches en V, une lueur légère.
      x.shadowColor = "rgba(210, 230, 255, 0.8)"; x.shadowBlur = Math.max(1.5, rayon / 5);
      x.strokeStyle = "#ffffff";
      x.lineCap = "round";
      x.lineWidth = Math.max(0.7, rayon / 16);
      const branches = rayon < 5 ? [] : rayon < 8 ? [[0.55, 0.32]] : [[0.38, 0.26], [0.62, 0.3], [0.82, 0.16]];
      for (let k = 0; k < 6; k++) {
        x.save(); x.rotate((k * Math.PI) / 3);
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -rayon);
        for (const [p, b] of branches) {
          const L = rayon * b, ax = Math.sin(Math.PI / 3) * L, ay = Math.cos(Math.PI / 3) * L;
          x.moveTo(0, -rayon * p); x.lineTo(-ax, -rayon * p - ay);
          x.moveTo(0, -rayon * p); x.lineTo(ax, -rayon * p - ay);
        }
        x.stroke(); x.restore();
      }
      return { c, m };
    }
    else { x.shadowColor = "rgba(40, 60, 45, 0.45)"; x.shadowBlur = 2.5; x.shadowOffsetY = 0.6; }
    x.fillStyle = x.strokeStyle = "#ffffff";
    if (!cristal) {
      x.beginPath(); x.arc(0, 0, rayon, 0, Math.PI * 2); x.fill();
    } else {
      x.lineCap = "round";
      x.lineWidth = Math.max(1, rayon / 6);
      for (let k = 0; k < 6; k++) {
        x.save(); x.rotate((k * Math.PI) / 3);
        x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -rayon);
        for (const p of [0.45, 0.72]) {
          const b = rayon * (0.32 - p * 0.12);
          x.moveTo(0, -rayon * p); x.lineTo(-b, -rayon * p - b * 0.9);
          x.moveTo(0, -rayon * p); x.lineTo(b, -rayon * p - b * 0.9);
        }
        x.stroke(); x.restore();
      }
      x.beginPath(); x.arc(0, 0, rayon * 0.14, 0, Math.PI * 2); x.fill();
    }
    return { c, m };
  }
  function neige(canvas) {
    const ctx = canvas.getContext("2d");
    let flocons = [];
    let l = 0, h = 0;
    let lutins = null;
    const clair = () => (document.documentElement.dataset.theme || "").startsWith("botanique");
    const coffre = () => (document.documentElement.dataset.theme || "").startsWith("coffre");
    // Thème « coffre » : de vrais flocons, de toutes tailles. Les proches sont grands, lumineux et rapides ;
    // les lointains petits, pâles et lents : ça donne de la profondeur.
    const TAILLES = [3.5, 5.5, 8, 11, 15];
    function taille() {
      const r = window.devicePixelRatio || 1;
      l = window.innerWidth; h = Math.max(window.innerHeight, (window.screen && window.screen.height) || 0);
      canvas.width = l * r; canvas.height = h * r;
      canvas.style.width = l + "px"; canvas.style.height = h + "px";
      ctx.setTransform(r, 0, 0, r, 0, 0);
      lutins = null;
      const n = Math.round(Math.min(90, (l * h) / 9000));
      flocons = Array.from({ length: n }, () => ({
        x: Math.random() * l, y: Math.random() * h,
        r: 0.6 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.8,
        d: Math.random() * Math.PI * 2, a: 0.35 + Math.random() * 0.55,
        // Thème clair : un flocon sur quatre est un cristal, qui tourne.
        cristal: Math.random() < 0.25, rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.02,
        z: Math.pow(Math.random(), 1.8),
      }));
    }
    function boucle() {
      ctx.clearRect(0, 0, l, h);
      if (coffre()) {
        if (!lutins || !lutins.coffre) lutins = { coffre: TAILLES.map((r) => lutin(r, true, true)) };
        for (const f of flocons) {
          const z = f.z;
          f.y += 0.25 + z * 1.1; f.d += 0.008 + z * 0.01; f.x += Math.sin(f.d) * (0.2 + z * 0.5); f.rot += f.vr * (0.5 + z);
          if (f.y > h + 20) { f.y = -20; f.x = Math.random() * l; }
          const s = lutins.coffre[Math.min(4, Math.floor(z * 5))];
          ctx.globalAlpha = 0.35 + z * 0.6;
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
          ctx.drawImage(s.c, -s.m, -s.m, s.m * 2, s.m * 2); ctx.restore();
        }
        ctx.globalAlpha = 1;
        if (!reduit) requestAnimationFrame(boucle);
        return;
      }
      const theme = clair();
      if (theme && !lutins) lutins = { points: [1.4, 2.1, 2.9].map((r) => lutin(r, false)), cristaux: [5, 7, 9].map((r) => lutin(r, true)) };
      for (const f of flocons) {
        f.y += f.v * (theme ? 0.8 : 1); f.d += 0.01; f.x += Math.sin(f.d) * 0.35; f.rot += f.vr;
        if (f.y > h + 12) { f.y = -12; f.x = Math.random() * l; }
        if (theme) {
          const t = Math.min(2, Math.floor((f.r - 0.6) / 0.75));
          const s = f.cristal ? lutins.cristaux[t] : lutins.points[t];
          ctx.globalAlpha = 0.55 + f.a * 0.45;
          if (f.cristal) {
            ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot);
            ctx.drawImage(s.c, -s.m, -s.m, s.m * 2, s.m * 2); ctx.restore();
          } else ctx.drawImage(s.c, f.x - s.m, f.y - s.m, s.m * 2, s.m * 2);
        } else {
          ctx.globalAlpha = f.a;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (!reduit) requestAnimationFrame(boucle);
    }
    // Sur iPhone, la barre de Safari change la hauteur en défilant : on ne recrée la neige que si la largeur change.
    let largeurVue = window.innerWidth;
    window.addEventListener("resize", () => { if (window.innerWidth !== largeurVue) { largeurVue = window.innerWidth; taille(); } });
    taille(); boucle();
    // Mouvement réduit : une seule image, redessinée quand le thème arrive.
    if (reduit) new MutationObserver(boucle).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  // ------------------------------------------------------------ calque de particules
  let calque, cctx, particules = [], enCours = false;
  function prepareCalque() {
    if (calque) return;
    calque = document.createElement("canvas");
    calque.id = "effets";
    document.body.appendChild(calque);
    cctx = calque.getContext("2d");
    const taille = () => {
      const r = window.devicePixelRatio || 1;
      calque.width = innerWidth * r; calque.height = innerHeight * r;
      calque.style.width = innerWidth + "px"; calque.style.height = innerHeight + "px";
      cctx.setTransform(r, 0, 0, r, 0, 0);
    };
    window.addEventListener("resize", taille);
    taille();
  }
  function anime() {
    cctx.clearRect(0, 0, innerWidth, innerHeight);
    particules = particules.filter((p) => p.vie > 0);
    for (const p of particules) {
      p.vie -= 1; p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += p.vr;
      const a = Math.max(0, Math.min(1, p.vie / p.vieMax * 1.4));
      cctx.save();
      cctx.globalAlpha = a;
      cctx.translate(p.x, p.y); cctx.rotate(p.rot);
      cctx.fillStyle = p.couleur;
      if (p.forme === "etoile") etoile(cctx, p.t);
      else if (p.forme === "rect") cctx.fillRect(-p.t / 2, -p.t / 4, p.t, p.t / 2);
      else { cctx.beginPath(); cctx.arc(0, 0, p.t / 2, 0, Math.PI * 2); cctx.fill(); }
      cctx.restore();
    }
    if (particules.length) requestAnimationFrame(anime);
    else { enCours = false; cctx.clearRect(0, 0, innerWidth, innerHeight); }
  }
  function lance() { if (!enCours) { enCours = true; requestAnimationFrame(anime); } }
  function etoile(c, t) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? t * 0.22 : t * 0.55;
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      c.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    c.closePath(); c.fill();
  }

  const ORS = ["#fff6d6", "#f7e3a8", "#e8c470", "#ffd56b", "#ffffff"];

  function poussiereEtoiles(x, y) {
    if (reduit) return;
    prepareCalque();
    for (let i = 0; i < 90; i++) {
      const ang = Math.random() * Math.PI * 2;
      const v = 1.5 + Math.random() * 6;
      const vie = 50 + Math.random() * 50;
      particules.push({
        x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 2, g: 0.06,
        t: 4 + Math.random() * 9, couleur: ORS[i % ORS.length],
        forme: Math.random() < 0.55 ? "etoile" : "rond",
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, vie, vieMax: vie,
      });
    }
    lance();
  }

  function confettis() {
    if (reduit) return;
    prepareCalque();
    const th = document.documentElement.dataset.theme || "";
    const couleurs = th === "coffre-boudoir" ? ["#f6d6d6", "#e8b4b8", "#f2c879", "#ffe7b5", "#c2185b", "#ffffff"] : th === "coffre" ? ["#ffe7b5", "#f2c879", "#ffffff", "#ffd38a", "#f2a65a", "#e9eefc"] : ["#e8c470", "#c0392b", "#27ae60", "#f7e3a8", "#ffffff", "#5dade2"];
    for (let i = 0; i < 160; i++) {
      const vie = 120 + Math.random() * 80;
      particules.push({
        x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.4,
        vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, g: 0.03,
        t: 7 + Math.random() * 7, couleur: couleurs[i % couleurs.length],
        forme: Math.random() < 0.25 ? "etoile" : "rect",
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, vie, vieMax: vie,
      });
    }
    lance();
  }


  // ------------------------------------------------------------ ouverture « waouh » d'une case
  const MOTS_DOUX = ["Rien que pour toi", "Un peu de magie pour aujourd’hui", "Préparé avec amour", "Ouvre grand les yeux", "La magie continue"];
  function ouverture(rect, numero) {
    const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
    if (reduit) return attendre(200);
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
    const racine = el("div", "wahoo");
    racine.setAttribute("aria-hidden", "true");
    const coffret = el("div", "wahoo-coffret");
    const fondCoffret = "radial-gradient(circle at 50% 120%, #ffb466 0%, #b8543a 38%, #5a1730 72%, #2a0b1c 100%)";
    const g = el("div", "battant g"), d = el("div", "battant d");
    g.style.background = d.style.background = fondCoffret;
    g.style.backgroundSize = d.style.backgroundSize = "200% 100%";
    d.style.backgroundPosition = "100% 0";
    const noeud = el("div", "noeud", String(numero));
    coffret.append(el("div", "lumiere"), g, d, noeud);
    const texte = el("div", "wahoo-texte");
    texte.append(el("small", null, "Jour"), el("b", null, String(numero)), el("span", null, MOTS_DOUX[numero % MOTS_DOUX.length]));
    racine.append(el("div", "wahoo-voile"), el("div", "wahoo-rayons"), el("div", "wahoo-flash"), coffret, texte);
    // Le coffret part de la case touchée et vient se poser au centre de l'écran.
    const cote = Math.min(innerWidth * 0.7, 300);
    const cx = innerWidth / 2, cy = innerHeight * 0.45;
    Object.assign(coffret.style, { left: `${cx - cote / 2}px`, top: `${cy - cote / 2}px`, width: `${cote}px`, height: `${cote}px` });
    document.body.appendChild(racine);
    const dx = rect.left + rect.width / 2 - cx, dy = rect.top + rect.height / 2 - cy;
    const k = Math.max(rect.width, rect.height) / cote;
    coffret.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${k})`, filter: "brightness(1)" },
      { transform: "translate(0, -12px) scale(1.06)", filter: "brightness(1.15)", offset: 0.75 },
      { transform: "translate(0, 0) scale(1)", filter: "brightness(1)" },
    ], { duration: 700, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "both" });
    requestAnimationFrame(() => racine.classList.add("actif"));
    vibre([15, 60, 15]);
    return (async () => {
      await attendre(720);
      racine.classList.add("tremble");
      vibre([10, 30, 10, 30, 10]);
      await attendre(520);
      racine.classList.add("ouvre", "eclat");
      carillon();
      vibre([40, 30, 90]);
      poussiereEtoiles(cx, cy);
      setTimeout(() => poussiereEtoiles(cx, cy), 140);
      setTimeout(confettis, 200);
      await attendre(420);
      racine.classList.add("revele");
      await attendre(1500);
      racine.classList.add("fin");
      setTimeout(() => racine.remove(), 600);
    })();
  }

  // ------------------------------------------------------------ sons
  let audio;
  function sonActif() {
    try { return localStorage.getItem("cal-son") !== "non"; } catch (e) { return true; }
  }
  function basculeSon() {
    const actif = !sonActif();
    try { localStorage.setItem("cal-son", actif ? "oui" : "non"); } catch (e) {}
    return actif;
  }
  function contexte() {
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  function note(freq, debut, duree, volume, type) {
    const a = contexte(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    const t = a.currentTime + debut;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + duree + 0.05);
  }
  function carillon() {
    if (!sonActif()) return;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => note(f, i * 0.09, 1.2, 0.12, "triangle"));
    note(2637, 0.4, 1.4, 0.05, "sine");
  }
  function fanfare() {
    if (!sonActif()) return;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.12, 0.5, 0.12, "triangle"));
  }
  function erreur() {
    if (!sonActif()) return;
    note(220, 0, 0.25, 0.08, "square");
  }
  function morse(code) {
    const a = contexte(); if (!a) return 0;
    const point = 0.09;
    let t = 0;
    for (const ch of code) {
      if (ch === ".") { note(660, t, point, 0.18, "sine"); t += point * 2; }
      else if (ch === "-") { note(660, t, point * 3, 0.18, "sine"); t += point * 4; }
      else if (ch === "/") { t += point * 4; }
      else if (ch === " ") { t += point * 2; }
    }
    return t;
  }
  // Une note de clochette (Simon) : une fondamentale et une harmonique qui s'éteignent doucement.
  function clochette(freq, duree) {
    const d = duree || 0.6;
    note(freq, 0, d, 0.16, "sine");
    note(freq * 2.01, 0, d * 0.6, 0.05, "sine");
  }
  // Une mélodie : [["E4", 1], ["G4", 0.5], ["R", 1]…] en temps, à un tempo donné. Renvoie sa durée en secondes.
  const DEMI_TONS = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
  function frequence(nom) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(nom);
    if (!m) return 0;
    const n = DEMI_TONS[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12;
    return 440 * Math.pow(2, n / 12);
  }
  // Renvoie { duree, arreter } : arreter() coupe la mélodie en cours (question suivante, réécoute).
  function melodie(notes, bpm) {
    const a = contexte();
    if (!a || !notes) return { duree: 0, arreter: () => {} };
    const bus = a.createGain();
    bus.gain.value = 1;
    bus.connect(a.destination);
    const temps = 60 / (bpm || 120);
    const debut = a.currentTime + 0.05;
    let t = 0;
    const joue = (f, quand, duree, volume, type) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, debut + quand);
      g.gain.linearRampToValueAtTime(volume, debut + quand + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, debut + quand + duree);
      o.connect(g); g.connect(bus);
      o.start(debut + quand); o.stop(debut + quand + duree + 0.05);
    };
    for (const [nom, duree] of notes) {
      const f = frequence(nom);
      if (f) {
        joue(f, t, Math.max(0.2, duree * temps * 0.95), 0.18, "triangle");
        joue(f * 2, t, Math.max(0.12, duree * temps * 0.5), 0.035, "sine");
      }
      t += duree * temps;
    }
    return { duree: t, arreter: () => { try { bus.disconnect(); } catch (e) {} } };
  }
  function vibre(motif) {
    try { if (navigator.vibrate) navigator.vibrate(motif); } catch (e) {}
  }

  // ------------------------------------------------------------ petit message
  let minuteur;
  function toast(texte, duree) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = texte;
    requestAnimationFrame(() => t.classList.add("visible"));
    clearTimeout(minuteur);
    minuteur = setTimeout(() => t.classList.remove("visible"), duree || 2800);
  }

  window.Effets = { neige, poussiereEtoiles, confettis, ouverture, carillon, fanfare, erreur, morse, clochette, melodie, contexte, vibre, toast, sonActif, basculeSon };
})();
