// Il liquido (spec sito-liquido, L1, L8, L9, L11): una tela WebGL2 fissa dietro al testo, senza librerie.
// Lo scroll sceglie l'immagine, la trasformazione dall'una all'altra si completa da sola nel tempo (L2).
// Le gocce seguono la forma scelta; la scheda grafica sparge attorno a ognuna i granelli di polvere che le spettano,
// in proporzione al pigmento, così la grana è uniforme a ogni spessore. Vicino ai testi la polvere si dirada.
// La tela è decorativa (aria-hidden). Se WebGL2 manca, initStage solleva un errore e resta il sito statico.
import { CARTA } from "./carta-data.js";
import { N, buildForms, clamp, rng } from "./scenes.js";

const DRY_MAX = 24, FLOATS = 6, GRAINS = 48;  // granelli al massimo per goccia
const MORPH = 1, PULSE = 3.4;  // secondi: durata della trasformazione, periodo della pulsazione
const TOKENS = ["ink", "interne", "migrazioni", "elezioni", "politica", "foresight", "acqua", "verde", "ametista"].flatMap(k => ["l-" + k, "l-" + k + "-b"]);
// Pigmenti oltre ai due colori della forma: verde, ocra, terra di Siena, ametista, malachite. Parte intera = pigmento, decimali = forza.
const PIGMENTS = ["verde", "foresight", "interne", "ametista", "migrazioni"];
const DRY = "h1, h2:not(:has(.riga)), h2 .riga, h3.sub, .eyebrow, .lede, .transparency, .start, .blk, .entry, .hub__row, .demo, .card, .cap, .names summary, .tenda__testo, .voci > div, .contact li, .foot";
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 d; layout(location=1) in float c; layout(location=2) in float g0;
uniform vec2 uView; uniform float uTime, uPx, uLift, uVeil, uGrain; uniform vec3 uInk, uAcc, uPig[${PIGMENTS.length}];
uniform vec4 uDry[${DRY_MAX}]; uniform int uDryN; out vec4 v; flat out float turn;
uint s;
float rnd() { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float(((w >> 22u) ^ w) >> 8) / 16777215.; }
void main() {
  gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; v = vec4(0.);
  s = uint(gl_InstanceID) * 64u + uint(gl_VertexID); rnd();
  if (float(gl_VertexID) + rnd() > d.w * d.z * d.z * uGrain) return;
  float q = rnd() * 6.2832, u = rnd(), far = step(rnd(), .13), k = rnd(), g = rnd();
  // il grosso resta nel segno, una parte vola attorno; durante la trasformazione tutto si solleva
  float reach = d.z * mix(.74 * sqrt(u), .7 + 2.8 * u * u, far) * (1. + uLift * (.6 + 3.4 * k * k));
  vec2 p = d.xy + reach * vec2(cos(q), sin(q)) + vec2(sin(uTime * (.25 + .5 * k) + q * 3.), cos(uTime * (.2 + .5 * g) + q * 5.)) * mix(.7, 5., far);
  float dry = 1.;
  for (int i = 0; i < uDryN; i++) dry = min(dry, smoothstep(4., 72., length(max(abs(p - uDry[i].xy) - uDry[i].zw, 0.))));
  if (rnd() > mix(dry, .16, uVeil)) return;
  gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.);
  gl_PointSize = max(1.2, uPx * (1.7 + 4.3 * g * g * g) * mix(1., .75, far)); turn = q * 7.; gl_PointSize = max(1.2, gl_PointSize);
  float a = mix(.75, 1., rnd()) * mix(1., .6, far) * mix(1., .05, uVeil);  // con il velo l'immagine è tenue e uniforme dietro al testo
  vec3 hue = mix(uInk, uAcc, clamp(c + (k - .5) * .3, 0., 1.));
  if (g0 >= 1.) hue = mix(hue, uPig[int(g0) - 1], fract(g0));
  v = vec4(clamp(hue * (.9 + .18 * rnd()), 0., 1.) * a, a);
}`;
const FS = `#version 300 es
precision mediump float; in vec4 v; flat in float turn; out vec4 o;
void main() {  // scheggia irregolare, diversa per ogni granello
  vec2 p = gl_PointCoord * 2. - 1.; float t = atan(p.y, p.x) + turn;
  o = v * (1. - smoothstep(.62, .92, length(p) * (1. + .17 * sin(t * 3.) + .12 * sin(t * 5. + turn))));
}`;

function program(gl, vs, fs) {
  const prg = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(sh));
    gl.attachShader(prg, sh);
  }
  gl.linkProgram(prg);
  if (!gl.getProgramParameter(prg, gl.LINK_STATUS)) throw new Error("programma: " + gl.getProgramInfoLog(prg));
  const u = {}, n = gl.getProgramParameter(prg, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(prg, i).name; u[name.replace("[0]", "")] = gl.getUniformLocation(prg, name); }
  return { prg, u };
}

export function initStage() {
  const root = document.documentElement;
  const sections = [...document.querySelectorAll("main > section[id]")], ids = sections.map(s => s.id);
  const names = new Map([...document.querySelectorAll(".progress a")].map(a => [a.hash.slice(1), a.textContent.trim()]));
  const stage = document.createElement("aside");
  stage.className = "stage"; stage.setAttribute("aria-hidden", "true");
  stage.innerHTML = '<canvas></canvas><div class="nodi"></div>';
  const canvas = stage.querySelector("canvas"), tags = stage.querySelector(".nodi");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("WebGL2 non disponibile");
  const dust = program(gl, VS, FS);
  document.querySelector(".top").before(stage);

  const data = new Float32Array(N * FLOATS), vao = gl.createVertexArray(), buf = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, FLOATS * 4, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, FLOATS * 4, 16);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, FLOATS * 4, 20);
  gl.vertexAttribDivisor(2, 1); gl.vertexAttribDivisor(0, 1); gl.vertexAttribDivisor(1, 1);

  const button = document.querySelector(".motion");
  const rnd = rng(5), lag = Float32Array.from({ length: N }, () => 5 + rnd() * 7), late = Float32Array.from({ length: N }, () => rnd() * 0.3);
  const px = new Float32Array(N), py = new Float32Array(N), from = new Float32Array(N * FLOATS), spot = [0, 0], pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0 };
  let w = 1, h = 1, quality = 1, forms = {}, frames = [], bands = [], rects = [], color = {}, lit = [], litK = 0;
  let form = null, name = "", morph = 1, tint = null, tintFrom = null, raf = 0, last = 0, clock = 0, intro = 1, fresh = true, slow = 0, count = -6, cost = [], tired = false;
  // La scelta di chi visita, ricordata nel browser, ferma il movimento, che altrimenti è attivo per tutti (L11).
  let choice = null;
  try { choice = localStorage.getItem("movimento"); } catch (e) { choice = null; }
  const still = () => (tired || choice === "no");

  const readColors = () => {
    const style = getComputedStyle(root);
    for (const name of TOKENS) { const hex = style.getPropertyValue("--" + name).trim().slice(1); color[name] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); }
  };
  const duo = k => color["l-" + k] ? [...color["l-" + k + "-b"], ...color["l-" + k]] : duo("ink");  // colore compagno e colore principale

  const resize = () => {
    w = root.clientWidth; h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  };

  // Ogni immagine entra quando il suo elemento supera la linea posta al 62% della finestra.
  const measure = () => {
    const y0 = window.scrollY, top = el => el.getBoundingClientRect().top + y0;
    frames = [{ s: -1e9, form: "segno:" + ids[0] }];
    sections.forEach((sec, i) => {
      if (!i) return;
      const key = ["forma:", "mappa:", "segno:"].map(k => k + sec.id).find(k => forms[k]);
      if (key) frames.push({ s: top(sec), form: key });
      const demo = sec.querySelector(".demo");
      if (key && demo && forms[key + "2"]) frames.push({ s: top(demo), form: key + "2" });
    });
    bands = sections.map((sec, i) => [i ? top(sec) : -1e9, top(i ? sec.querySelector(".sec__head") : sec.querySelector(".sec__rest :is(h2, .blk)") || sections[1])]);
    const range = document.createRange();
    rects = [...document.querySelectorAll(DRY)].filter(el => !el.checkVisibility || el.checkVisibility()).map(el => {
      let b = el.getBoundingClientRect();
      if (!el.matches(".demo, .card, .transparency")) { range.selectNodeContents(el); b = range.getBoundingClientRect(); }
      return { x: b.left + b.width / 2, y: b.top + y0 + b.height / 2, w: b.width / 2, h: b.height / 2 };
    }).filter(b => b.w > 0);
  };

  const choose = () => {
    const line = window.scrollY + h * 0.62;
    let i = 0;
    while (i < frames.length - 1 && frames[i + 1].s <= line) i++;
    if (frames[i].form === name && form === forms[name]) return;
    const next = frames[i].form, moved = next !== name;
    name = next; form = forms[name];
    if (!moved) return;  // stessa immagine ricalcolata per una nuova finestra
    from.set(data); tintFrom = tint; morph = fresh || still() ? 1 : 0;
  };

  const step = dt => {
    const b = form, live = !still(), drift = live ? 1 : 0, S = Math.min(w, h);
    if (morph < 1) morph = live ? Math.min(1, morph + dt / MORPH) : 1;
    const swirl = morph < 1 ? Math.sin(Math.PI * morph) : 0, hue = litColor(), glow = b.glow || 4200, places = b.lights ? lit.flatMap(l => b.lights(l).map(p => [p, true])) : b.P ? lit.map(l => [b.P(l), !b.labs || l === hue]).filter(p => p[0]) : [];
    pointer.vx *= Math.exp(-dt * 5); pointer.vy *= Math.exp(-dt * 5);
    // Ingresso: la goccia cade sulla vetta, l'inchiostro scende sui due versanti e disegna il crinale.
    const fall = clamp(intro / 0.24), reach = ease(clamp((intro - 0.2) / 0.8)), opening = intro < 1 && name === "segno:" + ids[0];
    for (let i = 0; i < N; i++) {
      const o = i * FLOATS;
      let bx = b.x[i], by = b.y[i], br = b.r[i];
      if (b.move) { b.move(i, clock, spot); bx = spot[0]; by = spot[1]; }
      if (opening) {
        b.run(i, reach, spot); if (Math.abs(b.s[i]) > reach) br *= 0.8;
        bx = spot[0]; by = spot[1] - (1 - fall * fall) * h * 0.5;
      }
      const e = morph < 1 ? ease(clamp((morph - late[i]) / 0.7)) : 1;
      let x = lerp(from[o], bx, e), y = lerp(from[o + 1], by, e);
      const n = x * 0.006 + i * 0.0007, m = y * 0.006;
      const u = Math.sin(m * 1.7 + clock * 0.33) + Math.sin((n + m) * 2.9 - clock * 0.21), v = Math.cos(n * 1.9 - clock * 0.27) + Math.sin((n - m) * 2.3 + clock * 0.24);
      const wave = 2.6 * drift + swirl * S * 0.045;
      x += u * wave; y += v * wave;
      if (live) {
        const dx = x - pointer.x, dy = y - pointer.y, q = dx * dx + dy * dy;
        if (q < 4600) { const k = Math.exp(-q / 1000), l = Math.sqrt(q) + 1; x += (dx / l) * 22 * k + pointer.vx * 20 * k; y += (dy / l) * 22 * k + pointer.vy * 20 * k; }
      }
      const k = fresh || !live || (b.move && (Math.abs(x - px[i]) > (b.hopx || w * 0.6) || Math.abs(y - py[i]) > (b.hop || 1e9))) ? 1 : 1 - Math.exp(-dt * lag[i] * (opening ? 2.4 : morph < 1 ? 2 : 1));
      px[i] += (x - px[i]) * k; py[i] += (y - py[i]) * k;
      // Pulsazione: un'onda attraversa la forma, più rapida a gonfiarsi che a distendersi.
      const beat = drift * (1 - swirl) * (Math.exp(1.2 * Math.sin(clock * 6.2832 / PULSE - (bx + by * 0.6) / S * 2.2)) - 1);
      let r = lerp(from[o + 2], br, e) * (1 + 0.45 * swirl + 0.04 * beat - 0.03 * drift * (1 - swirl)), c = lerp(from[o + 4], b.c[i], e);
      if (litK > 0.01) for (const [p, tinted] of places) { const q = Math.exp(-((bx - p[0]) ** 2 + (by - p[1]) ** 2) / glow) * litK; r *= 1 + q * (b.labs && tinted ? 0.35 : 0.7); if (tinted) c = Math.max(c, q); }
      data[o] = px[i]; data[o + 1] = py[i]; data[o + 2] = r; data[o + 3] = lerp(from[o + 3], b.a[i], e) * (1 + 0.5 * swirl); data[o + 4] = c;
      // il pigmento sfuma nella trasformazione: vale quello della forma nuova, o quello di partenza se la nuova non ne ha
      const g = b.g ? b.g[i] : 0, g1 = from[o + 5]; data[o + 5] = Math.floor(g || g1) + lerp(g1 % 1, g % 1, e);
    }
    fresh = false;
  };

  // Nella rete delle capacità il colore è quello del primo laboratorio acceso che ne ha uno, i nodi accesi mostrano il nome.
  const litColor = () => lit.find(l => color["l-" + l]);
  const label = () => {
    const on = form.labs && w >= 1024 && morph >= 1 ? lit : [], key = [w, h, ...on].join();
    if (key === tags.dataset.key) return;
    tags.dataset.key = key;
    tags.replaceChildren(...on.map(l => {
      const [x, y, r] = form.P(l), el = document.createElement("span");
      el.textContent = names.get(l); el.style.left = Math.min(x, w - 90) + "px"; el.style.top = y + r * 1.4 + 14 + "px";
      return el;
    }));
  };

  // Sotto 1024 px l'immagine è piena quando la sezione arriva e si riduce a un velo quando il testo le scorre sopra.
  const veil = () => {
    if (w >= 1024) return 0;
    const y0 = window.scrollY, open = bands.map(([start, text]) => Math.min(ease(clamp((h * 0.62 - start + y0) / (h * 0.32))), ease(clamp((text - y0 - h * 0.06) / (h * 0.2)))));
    return 1 - Math.max(...open);
  };

  const draw = () => {
    const base = duo(form.color), hue = duo(litColor()), goal = form.labs && lit.length ? base.map((v, i) => i < 3 ? v : lerp(v, hue[i], litK)) : base;
    tint = tintFrom && morph < 1 ? goal.map((v, i) => lerp(tintFrom[i], v, morph)) : goal;
    const u = dust.u, y0 = window.scrollY, dry = [];
    for (const b of rects) { const y = b.y - y0; if (y + b.h > -80 && y - b.h < h + 80 && dry.length < DRY_MAX * 4) dry.push(b.x, y, b.w, b.h); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(dust.prg); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.uniform1i(u.uDryN, dry.length / 4); if (dry.length) gl.uniform4fv(u.uDry, dry);
    gl.uniform2f(u.uView, w, h); gl.uniform1f(u.uPx, canvas.width / w); gl.uniform1f(u.uTime, clock); gl.uniform1f(u.uVeil, veil());
    gl.uniform1f(u.uLift, morph < 1 ? Math.sin(Math.PI * morph) : 0); gl.uniform1f(u.uGrain, (w < 1024 ? 1 : 0.62) * quality);
    gl.uniform3fv(u.uInk, tint.slice(0, 3)); gl.uniform3fv(u.uAcc, tint.slice(3)); gl.uniform3fv(u.uPig, PIGMENTS.flatMap(k => color["l-" + k]));
    gl.drawArraysInstanced(gl.POINTS, 0, Math.round(GRAINS * quality), N);
    label();
    const [kind, id] = name.split(":");
    root.dataset.carta = id.replace(/\d$/, ""); root.dataset.forma = name;
  };

  const tick = now => {
    raf = 0;
    const raw = (now - last) / 1000, dt = clamp(raw, 0.001, 0.05); last = now;
    if (!still()) { clock += dt; if (intro < 1) intro = Math.min(1, intro + dt / 2.8); }
    litK = still() ? (lit.length ? 1 : 0) : litK + ((lit.length ? 1 : 0) - litK) * (1 - Math.exp(-dt * 6));
    choose(); step(dt); draw();
    // Risoluzione adattiva: se 40 fotogrammi (o due secondi) superano in media 24 ms la tela si riduce, fino a metà.
    // Se resta sopra 45 ms (niente scheda grafica) l'immagine si ferma e il pulsante permette di riattivarla.
    if (raw > 0 && !still() && ++count > 0) {
      const ms = Math.min(raw, 0.5); cost.push(ms * 1000); if (cost.length > 240) cost.shift(); slow += ms;
      if (count >= 40 || slow > 2) {
        const mean = slow / count; slow = 0; count = 0;
        if (mean > 0.045 && quality <= 0.5 && choice !== "si") { tired = true; motion(); }
        else if (mean > 0.024 && quality > 0.5) { quality = mean > 0.07 ? 0.5 : quality - 0.25; resize(); }
      }
    }
    if (!still() && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const request = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const rebuild = () => {
    resize(); readColors();
    forms = buildForms(ids, w, h, Object.fromEntries(sections.map(s => [s.id, s.dataset.color])));
    measure(); request();
  };
  const refresh = () => { readColors(); request(); };
  let motion = () => {};

  rebuild(); fresh = true;
  if (!location.hash && window.scrollY < 10 && !still()) intro = 0;
  new ResizeObserver(() => { measure(); request(); }).observe(document.querySelector("main"));
  // una tendina può aprirsi senza cambiare l'altezza della pagina: la polvere va comunque scostata dal testo
  const clear = () => { measure(); request(); };
  document.addEventListener("toggle", () => { clear(); setTimeout(clear, 320); }, true);
  window.addEventListener("resize", rebuild, { passive: true });
  window.addEventListener("scroll", () => { if (window.scrollY > h * 0.1) intro = 1; request(); }, { passive: true });
  window.addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    if (pointer.x > -1e3) { pointer.vx = clamp(pointer.vx + (e.clientX - pointer.x) * 0.03, -1.6, 1.6); pointer.vy = clamp(pointer.vy + (e.clientY - pointer.y) * 0.03, -1.6, 1.6); }
    pointer.x = e.clientX; pointer.y = e.clientY;
  }, { passive: true });
  root.addEventListener("pointerleave", () => { pointer.x = pointer.y = -1e4; });
  document.addEventListener("visibilitychange", request);
  document.addEventListener("change", e => { if (e.target.name === "theme") requestAnimationFrame(refresh); });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);
  const tag = button && button.querySelector("span");
  motion = () => {
    root.dataset.motion = still() ? "static" : "scroll";
    if (tag) tag.textContent = still() ? button.dataset.start : button.dataset.stop;
    if (still()) { intro = 1; fresh = true; }
    request();
  };
  if (button) button.addEventListener("click", () => {
    choice = still() ? "si" : "no"; tired = false; count = -6; slow = 0;
    try { localStorage.setItem("movimento", choice); } catch (e) { /* vale per la visita in corso */ }
    if (choice === "si" && window.scrollY < 10) intro = 0;
    motion();
  });
  motion();
  canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(raf); raf = -1; stage.remove(); root.classList.remove("carta"); delete document.documentElement.dataset.motion; });

  // Gli ingressi e la matrice delle capacità accendono il luogo corrispondente nella mappa.
  const light = labs => { lit = labs; request(); };
  document.querySelectorAll(".entry").forEach(a => {
    for (const ev of ["pointerenter", "focus"]) a.addEventListener(ev, () => light([a.dataset.color]));
    for (const ev of ["pointerleave", "blur"]) a.addEventListener(ev, () => light([]));
  });
  document.addEventListener("carta:luoghi", e => light(e.detail || []));

  // I testi affiorano entrando nella finestra. Nessuno stato nascosto resta nella pagina se l'animazione non parte.
  const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target, boundingClientRect }) => {
    if (!isIntersecting) return;
    seen.unobserve(target);
    if (!still() && boundingClientRect.top > h * 0.6) target.animate([{ opacity: 0, filter: "blur(9px)", translate: "0 34px" }, { opacity: 1, filter: "blur(0)", translate: "0 0" }], { duration: 425, easing: "cubic-bezier(.2,.7,.2,1)" });
  }), { threshold: 0 });
  document.querySelectorAll("main :is(h2, .lede, .blk, .entry, .hub__row, .demo, .card, .cap, .names li, .contact li)").forEach(el => seen.observe(el));

  return {
    stats: () => ({ ms: cost.reduce((s, v) => s + v, 0) / (cost.length || 1), n: cost.length, quality }),
  };
}
