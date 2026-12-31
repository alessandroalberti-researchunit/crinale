// Script classico, caricato nell'intestazione prima del primo disegno (nessun modulo, nessuna dipendenza).
// 1. Tema: ripristina la scelta salvata nel browser (D15). 2. Prenota il layout della carta fissa (classe .carta).
// Se il modulo principale non parte, la classe viene tolta e resta il sito statico (D16).
(function () {
  var root = document.documentElement, KEY = "tema", saved = null;
  try { saved = window.localStorage.getItem(KEY); } catch (e) { saved = null; }
  if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);
  root.classList.add("carta");
  // In apertura la testata è nascosta (L7): qui si evita che compaia per un attimo, poi decide nav.js.
  if (/^(#apertura)?$/.test(location.hash)) root.setAttribute("data-inizio", "");

  document.addEventListener("DOMContentLoaded", function () {
    var radios = document.querySelectorAll('input[name="theme"]');
    for (var i = 0; i < radios.length; i++) {
      if (saved && radios[i].id === "theme-" + saved) radios[i].checked = true;
      radios[i].addEventListener("change", function () {
        var value = this.id.replace("theme-", "");
        try {
          if (value === "auto") window.localStorage.removeItem(KEY);
          else window.localStorage.setItem(KEY, value);
        } catch (e) { /* memoria non disponibile: la scelta vale per la visita in corso */ }
      });
    }
    root.removeAttribute("data-theme");
  });

  window.addEventListener("load", function () {
    window.setTimeout(function () {
      if (!document.querySelector(".stage")) root.classList.remove("carta");
      if (!root.classList.contains("js")) root.removeAttribute("data-inizio");
    }, 2500);
  });
})();
