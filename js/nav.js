// Navigazione: sezione corrente, indicatore di avanzamento, ancora nell'URL (D10),
// cambio lingua che conserva l'ancora (D25), menu richiudibile con Esc. Lo scroll resta quello nativo.

export function initNav() {
  const root = document.documentElement;
  const top = document.querySelector(".top");
  const sections = [...document.querySelectorAll("main > section[id]")];
  const links = new Map([...document.querySelectorAll(".progress a")].map(a => [a.hash.slice(1), a]));
  const lang = document.querySelector("a.lang");
  const langBase = lang.getAttribute("href");
  const first = sections[0].id, last = sections[sections.length - 1].id;
  const menus = document.querySelectorAll(".menu details, .settings");
  let current = null;

  const set = id => {
    if (id === current || "arrivo" in root.dataset) return;
    current = id;
    root.toggleAttribute("data-inizio", id === first);  // in apertura la testata è nascosta (L7)
    if (id === first) menus.forEach(m => { m.open = false; });
    links.forEach((a, key) => (key === id ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
    lang.setAttribute("href", langBase + "#" + id);
    if (location.hash || id !== first) history.replaceState(null, "", "#" + id);
  };

  // La sezione corrente è quella che attraversa una linea di lettura posta al 45% della finestra. Si calcola al momento:
  // un osservatore asincrono può segnalare la sezione precedente subito dopo un salto.
  const onLine = () => {
    const line = window.innerHeight * 0.45;
    return ([...sections].reverse().find(s => s.getBoundingClientRect().top <= line) || sections[0]).id;
  };

  const atBottom = () => window.scrollY + window.innerHeight >= root.scrollHeight - 2;
  const onScroll = () => {
    const max = root.scrollHeight - window.innerHeight;
    root.style.setProperty("--progress", max > 0 ? (window.scrollY / max).toFixed(4) : "0");
    set(atBottom() && window.scrollY > 0 ? last : onLine());
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });

  // Altezza reale della testata: serve alla carta fissa e al margine di arrivo delle ancore (focus mai coperto).
  const head = () => root.style.setProperty("--head-h", top.offsetHeight + "px");
  new ResizeObserver(head).observe(top);
  head();
  new ResizeObserver(onScroll).observe(document.querySelector("main"));
  onScroll();

  // Un collegamento verso una capacità o una scheda ne apre la tendina.
  // Si usa l'ancora del collegamento: durante lo scorrimento l'indirizzo passa alla sezione corrente.
  const unfold = hash => { const box = /^#(cap|prj)-[\w-]+$/.test(hash) && document.querySelector(hash + " .tenda"); if (box) box.open = true; };
  unfold(location.hash);
  document.addEventListener("click", e => { const a = e.target.closest('a[href^="#cap-"], a[href^="#prj-"]'); if (a) unfold(a.hash); });

  for (const menu of menus) {
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
    });
    menu.addEventListener("focusout", e => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false; });
    document.addEventListener("click", e => {
      if (menu.open && (!menu.contains(e.target) || e.target.closest("a"))) menu.open = false;
    });
  }
}
