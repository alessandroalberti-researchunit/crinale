// Simulatore di coalizioni con liste di fantasia e voti sintetici (S6): somma di voti, nessuna previsione.
// La barra è disegnata dal CSS a partire dalle caselle. Qui si calcola e si annuncia la somma.

export function initCoalition() {
  for (const demo of document.querySelectorAll('.demo[data-demo="coalizione"]')) {
    const boxes = [...demo.querySelectorAll('.demo__opts input[type="checkbox"]')];
    const out = demo.querySelector(".demo__out");
    const initial = boxes.map(b => b.checked);
    const total = boxes.reduce((sum, b) => sum + Number(b.dataset.value), 0);

    const sync = () => {
      const sum = boxes.reduce((s, b) => s + (b.checked ? Number(b.dataset.value) : 0), 0);
      const verdict = sum * 2 > total ? out.dataset.over : sum * 2 === total ? out.dataset.equal : out.dataset.under;
      out.textContent = out.dataset.sum + " " + sum + " " + out.dataset.of + " " + total + ". " + verdict;
      demo.dataset.state = String(sum);
    };
    demo.addEventListener("change", sync);
    demo.addEventListener("keydown", e => {
      if (e.key === "Escape") { boxes.forEach((b, i) => { b.checked = initial[i]; }); sync(); }
    });
    sync();
  }
}
