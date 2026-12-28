// Ingresso unico del JavaScript del sito (S5, S6, S7). Tutto è locale e facoltativo:
// ogni parte parte in un blocco protetto, così un errore lascia in piedi il resto e il sito statico.
import { initStage } from "./liquid.js";
import { initNav } from "./nav.js";
import { initChoices } from "./demos/scelta.js";
import { initCoalition } from "./demos/coalizione.js";
import { initMatrix } from "./demos/matrice.js";

const root = document.documentElement;
const arrival = location.hash;
const safe = (name, fn) => {
  try { return fn(); } catch (err) { console.warn("[sito] " + name + " non disponibile", err); return null; }
};

root.classList.add("js");
const target = arrival.length > 1 && safe("ancora", () => document.getElementById(decodeURIComponent(arrival.slice(1))));
if (target) root.dataset.arrivo = "";  // la navigazione non tocca l'indirizzo finché l'arrivo non è concluso
const stage = safe("carta", initStage);
if (stage) window.liquido = stage.stats; else root.classList.remove("carta");
safe("navigazione", initNav);
safe("dimostratori", initChoices);
safe("coalizioni", initCoalition);
safe("matrice", initMatrix);

// Il layout con il liquido cambia l'altezza della pagina: l'ancora di arrivo va raggiunta di nuovo, anche a caricamento
// concluso (il browser ripete il proprio salto), salvo che chi visita abbia già iniziato a scorrere.
if (target) {
  let moved = false;
  const land = () => { if (!moved) target.scrollIntoView({ behavior: "instant", block: "start" }); };
  for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) window.addEventListener(ev, () => { moved = true; }, { once: true, passive: true });
  const done = () => { land(); requestAnimationFrame(() => { delete root.dataset.arrivo; window.dispatchEvent(new Event("scroll")); }); };
  const again = () => requestAnimationFrame(() => { land(); setTimeout(done, 80); });
  land();
  if (document.readyState === "complete") again(); else window.addEventListener("load", again, { once: true });
}
