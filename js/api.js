// Appels aux fonctions de la base (RPC Supabase), sans bibliothèque.
(function () {
  const cfg = window.CAL_CONFIG;

  async function rpc(fonction, args) {
    let reponse;
    try {
      reponse = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${fonction}`, {
        method: "POST",
        headers: { apikey: cfg.supabaseCle, "Content-Type": "application/json" },
        body: JSON.stringify(args || {}),
      });
    } catch (e) {
      throw new Error("Pas de connexion internet ?");
    }
    const texte = await reponse.text();
    const donnees = texte ? JSON.parse(texte) : null;
    if (!reponse.ok) {
      const msg = (donnees && (donnees.message || donnees.hint)) || "Erreur inattendue";
      throw new Error(msg);
    }
    return donnees;
  }

  function slugDepuisUrl() {
    const p = new URLSearchParams(location.search);
    const c = p.get("c");
    if (c) {
      try { localStorage.setItem("cal-slug", c); } catch (e) {}
      return c;
    }
    try { return localStorage.getItem("cal-slug"); } catch (e) { return null; }
  }

  window.CalAPI = { rpc, slugDepuisUrl };
})();
