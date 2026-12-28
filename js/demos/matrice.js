// Capacità e progetti collegati (S6, D8). I collegamenti sono quelli reali del file dati, già scritti nel markup:
// qui si evidenziano i progetti di una capacità e si avvisa la carta, che accende i laboratori corrispondenti.

export function initMatrix() {
  for (const demo of document.querySelectorAll('.demo[data-demo="matrice"]')) {
    const caps = [...demo.querySelectorAll(".mx__cap")];
    const projects = [...demo.querySelectorAll(".mx__prj a")];
    const status = demo.querySelector(".demo__status");

    const select = cap => {
      caps.forEach(b => b.setAttribute("aria-pressed", String(b === cap)));
      const id = cap ? cap.dataset.cap : null;
      const linked = projects.filter(a => {
        const on = id !== null && a.dataset.caps.split(" ").includes(id);
        a.classList.toggle("is-on", on);
        return on;
      });
      status.textContent = cap
        ? cap.textContent.trim() + ". " + (linked.length ? status.dataset.linked + ", " + linked.map(a => a.textContent.trim()).join(", ") + "." : status.dataset.empty)
        : status.dataset.none;
      demo.dataset.state = id || "";
      document.dispatchEvent(new CustomEvent("carta:luoghi", { detail: cap && cap.dataset.labs ? cap.dataset.labs.split(" ") : [] }));
    };

    demo.addEventListener("click", e => {
      const cap = e.target.closest(".mx__cap");
      if (cap) select(cap.getAttribute("aria-pressed") === "true" ? null : cap);
    });
    demo.addEventListener("keydown", e => { if (e.key === "Escape") select(null); });
  }
}
