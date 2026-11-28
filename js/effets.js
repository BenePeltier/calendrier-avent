// Effets magiques : neige, poussière d'étoiles, confettis, sons et vibrations.
(function () {
  const reduit = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------ neige de fond
  function neige(canvas) {
    const ctx = canvas.getContext("2d");
    let flocons = [];
    let l = 0, h = 0;
    function taille() {
      const r = window.devicePixelRatio || 1;
      l = window.innerWidth; h = window.innerHeight;
      canvas.width = l * r; canvas.height = h * r;
      canvas.style.width = l + "px"; canvas.style.height = h + "px";
      ctx.setTransform(r, 0, 0, r, 0, 0);
      const n = Math.round(Math.min(90, (l * h) / 9000));
      flocons = Array.from({ length: n }, () => ({
        x: Math.random() * l, y: Math.random() * h,
        r: 0.6 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.8,
        d: Math.random() * Math.PI * 2, a: 0.35 + Math.random() * 0.55,
      }));
    }
    function boucle() {
      ctx.clearRect(0, 0, l, h);
      for (const f of flocons) {
        f.y += f.v; f.d += 0.01; f.x += Math.sin(f.d) * 0.35;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * l; }
        ctx.globalAlpha = f.a;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!reduit) requestAnimationFrame(boucle);
    }
    window.addEventListener("resize", taille);
    taille(); boucle();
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
    const couleurs = ["#e8c470", "#c0392b", "#27ae60", "#f7e3a8", "#ffffff", "#5dade2"];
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

  window.Effets = { neige, poussiereEtoiles, confettis, carillon, fanfare, erreur, morse, clochette, melodie, contexte, vibre, toast, sonActif, basculeSon };
})();
