// Forme del liquido (spec sito-liquido, L2 e L3): segni ad anello e mappe a bordo pagina.
// Ogni forma assegna alle stesse N gocce posizione, raggio, densità e quota di colore, in pixel della finestra.
import { CARTA } from "./carta-data.js";

export const N = 2600;
const TAU = Math.PI * 2, { ridge: RIDGE, places: PLACES, shapes: SHAPES } = CARTA;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

// Generatore pseudocasuale con seme fisso: le forme sono identiche a ogni visita.
export function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());

function inside(x, y, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[j];
    if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
}

// N punti distribuiti in modo uniforme sull'Italia stilizzata, e area coperta da ciascuno.
const LAND = (() => {
  const rnd = rng(7), all = [], step = 3.1;
  for (let y = 0; y < CARTA.h; y += step) {
    for (let x = 0; x < CARTA.w; x += step) {
      const px = x + (rnd() - 0.5) * step * 0.7, py = y + (rnd() - 0.5) * step * 0.7;
      if (SHAPES.some(s => inside(px, py, s))) all.push([px, py]);
    }
  }
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return { pts: Array.from({ length: N }, (_, i) => all[i % all.length]), area: (all.length * step * step) / N };
})();

function onRidge(u) {
  const f = clamp(u, 0, 0.9999) * (RIDGE.length - 1), k = Math.floor(f), t = f - k;
  return [RIDGE[k][0] + (RIDGE[k + 1][0] - RIDGE[k][0]) * t, RIDGE[k][1] + (RIDGE[k + 1][1] - RIDGE[k][1]) * t];
}

// Le gocce sono ordinate per angolo: passando da una forma all'altra il liquido scorre senza incroci caotici.
function pack(drops, cx, cy, meta) {
  const list = drops.map(d => ({ ...d, ang: Math.atan2(d.x - cx, cy - d.y) })).sort((a, b) => a.ang - b.ang);
  const f = { ...meta, cx, cy, x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), s: new Float32Array(N) };
  list.forEach((d, i) => {
    f.x[i] = d.x; f.y[i] = d.y; f.r[i] = d.r; f.a[i] = d.a ?? 0.26; f.c[i] = d.c || 0;
    f.s[i] = d.s || 0;
  });
  return f;
}

// Segno ad anello: un tratto che va dal filo alla macchia, filamenti con la goccia in punta, schizzi. Disegno originale, ricavato dal seme.
export function sign(seed, cx, cy, R, color) {
  const rnd = rng(seed), waves = [2, 3, 5].map(k => [k, rnd() * TAU, (0.008 + rnd() * 0.014) * (3 / k)]);
  const first = rnd() * TAU, blots = [[0, 0.34, 0.1], [2.3, 0.2, 0.06], [3.9, 0.42, 0.075]].map(([t, w, h]) => [first + t + (rnd() - 0.5) * 0.7, w, h]);
  const near = (t, c) => Math.abs(((t - c + Math.PI * 3) % TAU + TAU) % TAU - Math.PI);
  const edge = t => R * (1 + waves.reduce((s, [k, p, a]) => s + a * Math.sin(k * t + p), 0));
  const thick = t => R * (Math.max(0.0075, 2.6 / R) + blots.reduce((s, [c, w, h]) => s + h * Math.exp(-((near(t, c) / w) ** 2)), 0) * (0.72 + 0.28 * Math.sin(t * 23 + 2 * Math.sin(t * 9))));
  const drops = [], put = (t, rr, r, a, c) => drops.push({ x: cx + rr * Math.sin(t), y: cy - rr * Math.cos(t), r, a: clamp(a, 0.01, 0.9), c });
  const ARMS = 34, M = 20, SPOTS = 40, D = 1.25;
  for (let k = 0; k < ARMS; k++) {
    const b = blots[[0, 0, 1, 2, 2][k % 5]], t0 = b[0] + gauss(rnd) * b[1] * 0.75, out = rnd() < 0.72 ? 1 : -1, len = R * (0.07 + 0.24 * rnd() ** 1.5) * (out > 0 ? 1 : 0.6);
    const lean = (rnd() - 0.5) * 0.16, root = edge(t0) + out * thick(t0) * 0.6, fat = 0.7 + rnd() * 0.6;
    for (let j = 0; j < M; j++) {
      const u = j / (M - 1), r = Math.max(3, R * fat * (0.026 * (1 - u) ** 2 + 0.0095 + (u > 0.88 ? 0.009 : 0)));
      put(t0 + lean * u * u, root + out * len * u, r, (D * len) / (M * r * 1.07), u * 0.7);
    }
  }
  for (let k = 0; k < SPOTS; k++) {  // gocce staccate, lanciate oltre i filamenti
    const b = blots[k % 3], t = b[0] + gauss(rnd) * b[1], s = rnd();
    put(t, edge(t) + (rnd() < 0.75 ? 1 : -0.6) * (thick(t) + R * (0.08 + 0.2 * s)), Math.max(3, R * (0.018 - 0.01 * s)), 0.9, 0.8);
  }
  // Il corpo: più gocce dove il tratto è largo, densità corretta perché il filo e la macchia siano pieni allo stesso modo.
  const body = N - drops.length, bins = 720, cum = [];
  let sum = 0;
  for (let k = 0; k < bins; k++) cum.push(sum += thick((k / bins) * TAU) + R * 0.012);
  for (let i = 0, k = 0; i < body; i++) {
    const v = ((i + rnd()) / body) * sum;
    while (k < bins - 1 && cum[k] < v) k++;
    const t = ((k + rnd()) / bins) * TAU, T = thick(t), r = clamp(T * 1.1, Math.max(3.5, R * 0.014), R * 0.036), dens = (body * (T + R * 0.012)) / (sum * (TAU / bins) * R);
    put(t, edge(t) + (rnd() * 2 - 1) * Math.max(0, T - r * 0.4), r, D / (dens * r * Math.min(1.07, (Math.PI * r) / (6 * T))), 0);
  }
  return pack(drops, cx, cy, { color, kind: "segno" });
}

// Il crinale dell'apertura: due vette, versanti in ombra più spessi, speroni a pennello, crinali lontani. Disegno originale.
// run(i, reach, o) serve all'ingresso: l'inchiostro parte dalla vetta e scende sui due lati fino alla quota reach (0 a 1).
export function mountain(w, h, wide, color) {
  const rnd = rng(17), S = wide ? h : Math.min(h * 0.75, w * 1.15), px = list => list.map(([x, y]) => [x * w, y * h]);
  const rough = (P, k, n) => { for (; n > 0; n--) P = P.flatMap((a, i) => { if (!i) return [a]; const b = P[i - 1], d = (rnd() - 0.5) * k; return [[(a[0] + b[0]) / 2 - (a[1] - b[1]) * d, (a[1] + b[1]) / 2 + (a[0] - b[0]) * d], a]; }); return P; };
  const crest = rough(px(wide
    ? [[-0.04, 0.82], [0.09, 0.64], [0.19, 0.52], [0.27, 0.37], [0.335, 0.25], [0.385, 0.175], [0.43, 0.235], [0.465, 0.21], [0.55, 0.115], [0.61, 0.17], [0.69, 0.225], [0.755, 0.345], [0.83, 0.48], [0.91, 0.66], [1.04, 0.8]]
    : [[-0.05, 0.4], [0.08, 0.34], [0.19, 0.27], [0.29, 0.21], [0.37, 0.237], [0.43, 0.22], [0.57, 0.168], [0.67, 0.217], [0.77, 0.255], [0.88, 0.32], [1.05, 0.39]]), 0.34, 3);
  const walk = P => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return L; };
  const at = (P, L, v) => { let i = 1; while (i < P.length - 1 && L[i] < v) i++; const t = clamp((v - L[i - 1]) / (L[i] - L[i - 1] || 1)), a = P[i - 1], b = P[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)]; };
  const CL = walk(crest), top = CL[crest.reduce((m, p, i) => (p[1] < crest[m][1] ? i : m), 0)], far = Math.max(top, CL.at(-1) - top), place = s => at(crest, CL, top + s * far);
  // ogni tratto: punti, semispessore T(u), quota lungo il crinale s(u), colore
  const shade = u => { let v = 0; for (let k = -3; k <= 3; k++) v += at(crest, CL, u * CL.at(-1) + k * S * 0.02)[2]; return clamp(v / 7 + 0.15); };
  const strokes = [{ P: crest, T: u => S * (0.0035 + 0.024 * shade(u) * (0.35 + 0.65 * Math.sin(u * 19 + 1) ** 2)), s: u => (u * CL.at(-1) - top) / far, c: 0, below: 1 }];
  for (let k = 0; k < 19; k++) {
    const s0 = ((k + rnd()) / 19) * 1.9 - 0.95, [x, y] = place(s0), mid = Math.abs(x / w - 0.5) < 0.24, side = s0 < 0 ? -1 : 1, len = S * (mid ? 0.05 + 0.06 * rnd() : 0.08 + 0.2 * rnd()), lean = side * (0.25 + 0.75 * rnd());
    for (let j = 0, m = 1 + Math.floor(rnd() * 2); j < m; j++) {
      const l = len * (1 - j * 0.28), ox = side * j * S * 0.013;
      strokes.push({ P: rough([[x + ox, y + S * 0.004], [x + ox + lean * l * 0.45, y + l * 0.5], [x + ox + lean * l, y + l]], 0.3, 2), T: u => S * (0.0075 - 0.002 * j) * (1 - u) ** 1.3 + S * 0.0012, s: () => s0, c: 0.25 });
    }
  }
  for (const P of wide ? [[[-0.03, 0.5], [0.05, 0.41], [0.1, 0.36], [0.15, 0.42], [0.2, 0.47]], [[0.82, 0.41], [0.87, 0.35], [0.92, 0.29], [0.96, 0.35], [1.03, 0.4]]] : [[[-0.05, 0.25], [0.05, 0.21], [0.14, 0.255]], [[0.82, 0.235], [0.92, 0.185], [1.05, 0.24]]])
    strokes.push({ P: rough(px(P), 0.32, 3), T: () => S * 0.0024, s: () => (P[0][0] < 0.5 ? -0.8 : 0.8), c: 1 });
  const drops = [], thin = Math.max(1.5, S * 0.004), D = 1.3;
  const put = (x, y, r, a, c, s) => drops.push({ x, y, r, a: clamp(a, 0.01, 0.9), c, s });
  for (let k = 0; k < 30; k++) { const s = (rnd() * 2 - 1) * 0.9, [x, y] = place(s); put(x + gauss(rnd) * S * 0.05, y + (rnd() - 0.35) * S * 0.16, Math.max(3, S * (0.004 + 0.006 * rnd())), 0.9, 0.6, s); }
  // le gocce si dividono in proporzione all'inchiostro steso, la densità è corretta per avere tratti pieni a ogni spessore
  const cells = [];
  let sum = 0;
  for (const k of strokes) { const L = walk(k.P), n = Math.max(6, Math.round(L.at(-1) / 5)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, T = Math.max(k.T(u), 1.1); sum += (T + thin) * (L.at(-1) / n); cells.push([sum, k, L, u, 1 / n, T]); } }
  const M = N - drops.length;
  for (let i = 0, j = 0; i < M; i++) {
    const v = ((i + rnd()) / M) * sum;
    while (j < cells.length - 1 && cells[j][0] < v) j++;
    const [, k, L, u0, du, T] = cells[j], u = clamp(u0 + (rnd() - 0.5) * du), [x, y] = at(k.P, L, u * L.at(-1)), r = clamp(T * 1.15, Math.max(3.2, S * 0.0055), S * 0.014), room = Math.max(0, T - r * 0.4);
    put(x, y + (k.below ? rnd() * 2 * room : (rnd() * 2 - 1) * room), r, D / (((M * (T + thin)) / sum) * r * Math.min(1.07, (Math.PI * r) / (6 * T))), k.c, k.s(u));
  }
  const f = pack(drops, w / 2, h * (wide ? 0.5 : 0.3), { color, kind: "segno" });
  f.run = (i, reach, o) => { const s = f.s[i]; if (Math.abs(s) <= reach) { o[0] = f.x[i]; o[1] = f.y[i]; } else { const p = place(Math.sign(s) * reach); o[0] = p[0]; o[1] = p[1]; } };
  return f;
}

// Mappa: il punto (mx, my) della carta cade in (sx, sy) sullo schermo, con la scala data. fn ritocca le singole gocce.
export function map({ at: [mx, my], to: [sx, sy], scale, color, fn }) {
  const rnd = rng(31), r = 2.7 * Math.sqrt(LAND.area) * scale;
  const P = ([x, y]) => [(x - mx) * scale + sx, (y - my) * scale + sy];
  const drops = LAND.pts.map((p, i) => {
    const d = { m: p, r, a: 0.26, c: 0 };
    if (fn) fn(d, i, rnd, scale);
    const [x, y] = P(d.m);
    return { x, y, r: d.r, a: d.a, c: d.c };
  });
  const [cx, cy] = P([200, 210]);
  return pack(drops, cx, cy, { color, kind: "mappa", P: lab => PLACES[lab] && P(PLACES[lab]) });
}

// Appennino come vena: quasi metà del liquido corre lungo la dorsale, il resto si separa in gocce.
const vein = (width, crater) => (d, i, rnd, scale) => {
  const k = i % 20;
  if (k < 9) {
    const u = rnd(), [x, y] = onRidge(u), swell = 0.55 + 0.45 * Math.sin(u * 17) ** 2;
    d.m = [x + gauss(rnd) * width * swell, y + gauss(rnd) * width * swell]; d.r = 4.6 * scale; d.c = 1; d.a = 0.2;
  } else if (k < 12) {
    const q = rnd() * TAU, s = Math.sqrt(rnd()) * crater;
    d.m = [PLACES.interne[0] + s * Math.cos(q), PLACES.interne[1] + s * Math.sin(q)]; d.r = 4.4 * scale; d.c = 1; d.a = 0.2;
  } else {
    // Le gocce sciolte si agganciano a una griglia esagonale: il lato digitale della carta.
    const s = 7.4, row = Math.round(d.m[1] / (s * 0.866)), off = row % 2 ? s / 2 : 0;
    d.m = [Math.round((d.m[0] - off) / s) * s + off, row * s * 0.866]; d.r = (2 + 1.5 * rnd()) * scale; d.a = 0.42;
  }
};

const places = (d) => {
  for (const [lab, p] of Object.entries(PLACES)) {
    const q = Math.hypot(d.m[0] - p[0], d.m[1] - p[1]);
    if (q < 9) { d.c = 1; d.lab = lab; }
  }
};

// Densità di ogni goccia perché N gocce di raggio r coprano l'area A senza buchi né eccessi.
const amp = (A, r, D = 1.35, n = N) => clamp((D * 3 * A) / (n * Math.PI * r * r), 0.01, 0.9);
const free = (cx, cy, color, seed, fn, meta) => {
  const rnd = rng(seed);
  return pack(Array.from({ length: N }, (_, i) => fn(i, rnd)), cx, cy, { color, kind: "forma", ...meta });
};
const disc = (rnd, R) => { const q = rnd() * TAU, s = Math.sqrt(rnd()) * R; return [s * Math.cos(q), s * Math.sin(q)]; };
// Nodi e filamenti: una quota delle gocce riempie i nodi in proporzione all'area, il resto corre sui collegamenti.
function web(cx, cy, color, seed, nodes, edges, thin, share = 0.62) {
  const area = nodes.reduce((s, n) => s + n[2] ** 2, 0), len = edges.reduce((s, [a, b]) => s + Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]), 0);
  const rn = nodes.reduce((s, n) => s + n[2], 0) / nodes.length * 0.5, inNodes = Math.round(N * share);
  const pick = (list, size, v) => { for (let k = 0; k < list.length; k++) { v -= size(list[k]); if (v <= 0) return k; } return list.length - 1; };
  const L = ([a, b]) => Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
  return free(cx, cy, color, seed, (i, rnd) => {
    if (i < inNodes) {
      const [x, y, R, c = 0] = nodes[pick(nodes, n => n[2] ** 2, rnd() * area)], [dx, dy] = disc(rnd, R * 0.82);
      return { x: x + dx, y: y + dy, r: rn, a: amp(Math.PI * area, rn, 1.4, inNodes), c };
    }
    const [a, b] = edges[pick(edges, L, rnd() * len)], u = rnd(), bow = Math.sin(u * Math.PI) * ((a * 7 + b * 3) % 5 - 2) * 9;
    const [ax, ay, , ac = 0] = nodes[a], [bx, by, , bc = 0] = nodes[b], l = Math.hypot(bx - ax, by - ay) || 1;
    return { x: ax + (bx - ax) * u - ((by - ay) / l) * bow, y: ay + (by - ay) * u + ((bx - ax) / l) * bow, r: thin, a: amp(len * thin * 1.1, thin, 1.3, N - inNodes), c: ac + (bc - ac) * u };
  });
}

// ---------- le immagini delle sezioni ----------
const IMG = {
  capacita(w, h, wide) {
    const cx = w * (wide ? 0.8 : 0.5), cy = h * (wide ? 0.54 : 0.27), S = wide ? Math.min(h * 0.4, w * 0.24) : Math.min(w * 0.34, h * 0.2), rnd = rng(23), nodes = [[cx, cy, S * 0.17, 0.4]];
    for (let k = 0; k < 11; k++) { const q = k * 2.4 + 0.5, d = S * (0.42 + 0.62 * ((k * 0.618) % 1)); nodes.push([cx + d * Math.cos(q), cy + d * Math.sin(q) * (wide ? 1.05 : 0.6), S * (0.05 + 0.075 * rnd()), 0]); }
    const edges = nodes.slice(1).map((_, k) => [0, k + 1]);
    for (let k = 1; k < 12; k++) edges.push([k, 1 + ((k + 2) % 11)]);
    const labs = ["interne", "migrazioni", "elezioni", "politica", "foresight", "altre"];  // un nodo per laboratorio
    return Object.assign(web(cx, cy, null, 23, nodes, edges, wide ? 9 : 7), { P: lab => nodes[labs.indexOf(lab) + 1], labs: true });
  },
  // Correnti: le gocce scorrono davvero da un bordo all'altro e i letti si stringono al centro, come un corridoio.
  migrazioni(w, h, wide) {
    const lanes = 6, M = 80, W = w + 2 * M, u = new Float32Array(N), lane = new Uint8Array(N), off = new Float32Array(N), rnd = rng(61);
    const width = [15, 7, 20, 9, 13, 6].map(v => v * (wide ? 1 : 0.6)), mid = wide ? 0.55 : 0.3, open = wide ? 0.17 : 0.08;
    for (let i = 0; i < N; i++) { u[i] = rnd(); lane[i] = i % lanes; off[i] = gauss(rnd) * 0.5; }
    const at = (i, t, o) => {
      const l = lane[i], v = (u[i] + t * (0.016 + 0.007 * ((l * 5) % 3)) * (l % 2 ? -1 : 1) + 100) % 1;
      const spread = (l - 2.5) * open * (0.3 + 0.7 * Math.abs(2 * v - 1) ** 1.3);
      o[0] = v * W - M; o[1] = h * (mid + spread + 0.028 * Math.sin(v * 7 + l * 1.9 + t * 0.25)) + off[i] * width[l];
    };
    const o = [0, 0], r = wide ? 17 : 11, form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), color: "migrazioni", kind: "forma", move: at };
    for (let i = 0; i < N; i++) { at(i, 0, o); form.x[i] = o[0]; form.y[i] = o[1]; form.r[i] = r * (0.7 + width[lane[i]] / 34); form.a[i] = amp(W * lanes * r, r, 1.7); form.c[i] = lane[i] % 2 ? 1 : 0.15; }
    return form;
  },
  elezioni(w, h, wide) {
    const cx = w * (wide ? 0.68 : 0.5), cy = h * (wide ? 0.58 : 0.27), wx = wide ? 1.75 : 1, R = (wide ? h : h * 0.55) * 0.052, S = h * (wide ? 0.24 : 0.21), cells = [], rnd = rng(77), hw = R * Math.sqrt(3);
    for (let row = -9; row <= 9; row++) for (let k = -12; k <= 12; k++) {
      const x = (k + (row & 1 ? 0.5 : 0)) * hw, y = row * R * 1.5, q = Math.atan2(y, x / wx);
      if (Math.hypot(x / wx, y) < S * (0.86 + 0.13 * Math.sin(3 * q) + 0.09 * Math.cos(5 * q))) cells.push([cx + x, cy + y, [0, 0.3, 0.65, 1][clamp(Math.floor((0.5 + 0.34 * Math.sin(x / S * 3.1) + 0.24 * Math.cos(y / S * 3.7) + (rnd() - 0.5) * 0.5) * 4), 0, 3)]]);
    }
    const r = R * 0.36;
    return free(cx, cy, "elezioni", 78, (i, g) => {
      const [x, y, c] = cells[i % cells.length], q = Math.floor(g() * 6) * TAU / 6, a = Math.sqrt(g()), b = g(), k = R * 0.78;
      const p = z => [Math.sin(z) * k, -Math.cos(z) * k], [x1, y1] = p(q), [x2, y2] = p(q + TAU / 6);
      return { x: x + a * (x1 + (x2 - x1) * b), y: y + a * (y1 + (y2 - y1) * b), r, a: amp(cells.length * 2.6 * k * k, r, 1.1), c };
    });
  },
  politica(w, h, wide) {
    const cx = w * (wide ? 0.17 : 0.5), cy = h * (wide ? 0.78 : 0.4), k = wide ? h : Math.min(w * 0.95, h * 0.6), seats = [], r = k * 0.0135;
    for (let row = 0; row < 7; row++) { const R = k * (0.2 + row * 0.058), n = Math.round((Math.PI * R) / (k * 0.047)); for (let j = 0; j <= n; j++) seats.push([cx - R * Math.cos((Math.PI * j) / n), cy - R * Math.sin((Math.PI * j) / n), row / 6]); }
    return free(cx, cy - k * 0.2, "politica", 81, (i, g) => { const [x, y, c] = seats[i % seats.length], [dx, dy] = disc(g, r * 0.55); return { x: x + dx, y: y + dy, r: r * 1.05, a: 0.11, c }; });
  },
  politica2(w, h, wide) {
    const P = wide ? [[0.2, 0.75], [0.12, 0.4], [0.25, 0.19]] : [[0.72, 0.36], [0.45, 0.28], [0.18, 0.18]], S = wide ? h : h * 0.6;
    const nodes = P.map(([x, y], i) => [w * x, h * y, S * [0.085, 0.06, 0.07][i], 1]);
    for (let k = 0; k < 9; k++) { const b = nodes[k % 3], q = k * 2.1; nodes.push([b[0] + S * 0.15 * Math.cos(q), b[1] + S * 0.13 * Math.sin(q), S * 0.014, 0]); }
    return web(w * 0.19, h * 0.45, "politica", 83, nodes, [[0, 1], [1, 2], [2, 0], ...Array.from({ length: 9 }, (_, k) => [k % 3, k + 3])], wide ? 8 : 5, 0.6);
  },
  // Cono dei futuri: dal presente si aprono traiettorie sempre più larghe.
  foresight(w, h, wide) {
    const x0 = w * (wide ? 0.56 : 0.06), x1 = w * 1.03, cy = h * (wide ? 0.52 : 0.27), H = h * (wide ? 0.4 : 0.15), n = 9, r = wide ? 8 : 5;
    return free(x0 + (x1 - x0) * 0.4, cy, "foresight", 91, (i, g) => {
      if (i % 9 === 0) { const [dx, dy] = disc(g, r * 3.4); return { x: x0 + dx, y: cy + dy, r: r * 1.8, a: 0.12, c: 0 }; }
      const b = i % n - (n - 1) / 2, u = Math.pow(g(), 0.8), fork = u > 0.55 ? (g() < 0.5 ? -1 : 1) * (u - 0.55) ** 1.4 * 0.42 : 0;
      return { x: x0 + (x1 - x0) * u, y: cy + H * ((b / 4) * u ** 1.35 + fork) + Math.sin(u * 9 + b) * 5 + gauss(g) * 1.4, r: r * (1.25 - 0.3 * u), a: 0.32, c: u };
    });
  },
  foresight2(w, h, wide) {
    const cx = w * (wide ? 0.86 : 0.5), cy = h * (wide ? 0.52 : 0.27), d = (wide ? h * 0.17 : h * 0.075), R = d * 0.62, r = R * 0.3;
    return free(cx, cy, "foresight", 93, (i, g) => {
      const q = i % 4, sx = q % 2 ? 1 : -1, sy = q > 1 ? 1 : -1, t = g() * TAU, edge = R * (1 + 0.16 * Math.sin(3 * t + q * 2) + 0.09 * Math.sin(5 * t + q)), s = i % 9 === 0 ? 1.15 + g() * 0.5 : Math.sqrt(g());
      return { x: cx + sx * d + s * edge * Math.cos(t), y: cy + sy * d + s * edge * Math.sin(t), r: i % 9 === 0 ? r * 0.35 : r, a: i % 9 === 0 ? 0.5 : amp(4 * Math.PI * R * R, r, 1.4), c: [1, 0.55, 0.25, 0][q] };
    });
  },
  // Arcipelago alla deriva: ogni isola gira lentamente attorno al proprio punto.
  altre(w, h, wide) {
    const n = wide ? 34 : 18, rnd = rng(101), isle = Array.from({ length: n }, (_, k) => {
      const edge = k % 3 !== 0, x = wide ? (edge ? (k % 2 ? 0.8 + rnd() * 0.22 : rnd() * 0.14 - 0.02) : rnd()) : rnd();
      return [w * x, h * (wide ? 0.1 + ((k * 0.618) % 1) * 0.85 : 0.12 + rnd() * 0.3), (wide ? h : w) * (0.012 + 0.05 * rnd() ** 2.2), rnd() * TAU];
    });
    const area = isle.reduce((s, a) => s + a[2] ** 2, 0), who = new Uint8Array(N), dx = new Float32Array(N), dy = new Float32Array(N);
    const form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N), a: new Float32Array(N), c: new Float32Array(N), color: null, kind: "forma" };
    let i = 0;
    isle.forEach(([, , R], k) => { const m = k === n - 1 ? N - i : Math.min(N - i, Math.max(12, Math.floor((N * R * R) / area))); for (let j = 0; j < m; j++, i++) { [dx[i], dy[i]] = disc(rnd, R * 0.85); who[i] = k; form.r[i] = Math.max(6, R * 0.5); form.a[i] = clamp(4.2 * R * R / (m * form.r[i] ** 2), 0.02, 0.6); } });
    form.move = (j, t, o) => { const [x, y, R, q] = isle[who[j]], s = 0.12 + 0.6 / R; o[0] = x + dx[j] + Math.cos(q + t * s) * 26; o[1] = y + dy[j] + Math.sin(q * 1.7 + t * s) * 20; };
    const o = [0, 0];
    for (let j = 0; j < N; j++) { form.move(j, 0, o); form.x[j] = o[0]; form.y[j] = o[1]; }
    return form;
  },
  // Barre che pulsano come un suono: la sala che si riempie.
  eventi(w, h, wide) {
    const n = wide ? 44 : 20, gap = w / n, cy = h * (wide ? 0.66 : 0.27), H = h * (wide ? 0.24 : 0.12), u = new Float32Array(N), rnd = rng(111), r = Math.min(13, gap * 0.36);
    const form = { x: new Float32Array(N), y: new Float32Array(N), r: new Float32Array(N).fill(r), a: new Float32Array(N), c: new Float32Array(N), color: null, kind: "forma" };
    const tall = (k, t) => 0.12 + 0.88 * Math.abs(Math.sin(k * 0.37 + t * 0.9) * Math.sin(k * 0.113 - t * 0.41 + 1) * Math.cos(k * 0.9 + t * 0.6) ** 2 + 0.25 * Math.sin(k * 0.21 + t * 0.5));
    for (let i = 0; i < N; i++) { u[i] = rnd() * 2 - 1; form.x[i] = (i % n + 0.5) * gap + gauss(rnd) * 0.8; form.a[i] = amp(n * H * 1.1 * r, r, 1.25); }
    form.move = (i, t, o) => { o[0] = form.x[i]; o[1] = cy + u[i] * H * tall(i % n, t); };
    const o = [0, 0];
    for (let i = 0; i < N; i++) { form.move(i, 0, o); form.y[i] = o[1]; }
    return form;
  },
  metodo(w, h, wide) {
    const x0 = w * (wide ? 0.6 : 0), x1 = w * 1.03, r = wide ? 13 : 8, top = wide ? 0.24 : 0.14, dy = wide ? 0.18 : 0.075;
    return free((x0 + x1) / 2, h * (top + dy * 1.5), null, 121, (i, g) => {
      const k = i % 4, u = g(), mess = [1, 0.5, 0.18, 0][k], loose = g() < mess * 0.45;
      return { x: x0 + (x1 - x0) * u + (k === 3 ? 0 : gauss(g) * 5 * mess), y: h * (top + dy * k) + Math.sin(u * (9 - k * 1.5) + k) * h * 0.02 * (1.6 - k * 0.45) + gauss(g) * (4 + 34 * mess * (loose ? 1 : 0.28)), r: loose ? r * 0.45 : r, a: loose ? 0.6 : 0.16, c: 0 };
    });
  },
  // Impronta fatta di isolinee: identità e cartografia nello stesso disegno.
  chi(w, h, wide) {
    const cx = w * (wide ? 0.8 : 0.5), cy = h * (wide ? 0.52 : 0.27), S = wide ? h * 0.4 : h * 0.16, n = 10, r = S * 0.021, tot = n * (n + 1) / 2;
    return free(cx, cy, null, 131, (i, g) => {
      let v = g() * tot, k = 1; while (v > k && k < n) { v -= k; k++; }
      let t = g() * TAU; const cut = (k * 2.17) % TAU; if (Math.abs(((t - cut + Math.PI * 3) % TAU) - Math.PI) < 0.2) t += 0.45;
      const R = (S * k) / n * (1 + 0.05 * Math.sin(2 * t + k * 0.5) + 0.035 * Math.sin(3 * t - k * 0.3));
      return { x: cx + R * 0.76 * Math.cos(t) + S * 0.02 * k * Math.sin(k), y: cy + R * Math.sin(t) + (n - k) * S * 0.022 + gauss(g), r: r * 1.35, a: 0.27, c: 0 };
    });
  },
};

export function buildForms(ids, w, h, colors) {
  const wide = w >= 1024, unit = h / CARTA.h, forms = {};
  forms["segno:apertura"] = mountain(w, h, wide, "ink");
  forms["mappa:apertura"] = map({ at: [200, 224], to: wide ? [w * 0.2, h * 0.53] : [w * 0.5, h * 0.27], scale: unit * (wide ? 1.12 : 0.42), color: "ink", fn: places });
  forms["mappa:interne"] = map({ at: [222, 205], to: [w * (wide ? 0.8 : 0.5), h * (wide ? 0.52 : 0.27)], scale: unit * (wide ? 1.75 : 0.95), color: "interne", fn: vein(2.4, 9) });
  forms["mappa:interne2"] = map({ at: PLACES.interne, to: [w * (wide ? 0.86 : 0.7), h * (wide ? 0.5 : 0.2)], scale: unit * (wide ? 3.1 : 1.5), color: "interne", fn: vein(1.7, 13) });
  forms["segno:contatto"] = sign(29, w / 2, h * (wide ? 0.53 : 0.305), wide ? Math.min(h * 0.4, w * 0.33) : Math.min(w * 0.38, h * 0.14), "ink");
  for (const [name, make] of Object.entries(IMG)) if (ids.includes(name.replace(/\d$/, ""))) forms["forma:" + name] = make(w, h, wide);
  return forms;
}
