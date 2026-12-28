// Dimostratori a scelta e a passi (S6). Lo stato è nei radio nativi e il CSS lo legge con :has():
// qui si aggiungono l'annuncio per i lettori di schermo, i pulsanti dei passi e il ritorno allo stato iniziale con Esc.

export function initChoices() {
  for (const demo of document.querySelectorAll(".demo")) {
    const radios = [...demo.querySelectorAll('.demo__opts input[type="radio"]')];
    if (!radios.length) continue;
    const initial = radios.filter(r => r.checked);
    const status = demo.querySelector(".demo__status");
    const steps = [...demo.querySelectorAll(".demo__opts .o1, .demo__opts .o2, .demo__opts .o3, .demo__opts .o4, .demo__opts .o5")];
    const buttons = { prev: demo.querySelector('[data-act="prev"]'), next: demo.querySelector('[data-act="next"]') };

    const sync = announce => {
      const on = radios.filter(r => r.checked);
      demo.dataset.state = on.map(r => r.id.split("-").pop()).join("_");
      const index = steps.findIndex(r => r.checked);
      if (buttons.prev) buttons.prev.disabled = index <= 0;
      if (buttons.next) buttons.next.disabled = index >= steps.length - 1;
      if (announce && status) {
        const shown = [...demo.querySelectorAll(".demo__panel")].filter(p => getComputedStyle(p).display !== "none");
        const panel = shown[shown.length - 1];
        status.textContent = panel ? panel.textContent.replace(/\s+/g, " ").trim() : "";
      }
    };
    const reset = () => { initial.forEach(r => { r.checked = true; }); sync(true); };
    const move = delta => {
      const index = steps.findIndex(r => r.checked) + delta;
      if (steps[index]) { steps[index].checked = true; sync(true); }
    };

    demo.addEventListener("change", () => sync(true));
    demo.addEventListener("keydown", e => { if (e.key === "Escape") reset(); });
    demo.addEventListener("click", e => {
      const act = e.target.closest("[data-act]");
      if (!act) return;
      if (act.dataset.act === "reset") { reset(); (radios.find(r => r.checked) || act).focus(); }
      else {
        move(act.dataset.act === "next" ? 1 : -1);
        if (act.disabled) (act === buttons.next ? buttons.prev : buttons.next).focus();
      }
    });
    sync(false);
  }
}
