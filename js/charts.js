// Wykresy SVG bez bibliotek. Każdy rysuje się na szerokość kontenera; dotyk lub mysz pokazuje wartości.
import { esc } from "./util.js";
import { ZCOL } from "./model.js";

const nice = (span, n) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw * 0.999); };
export function ticks(lo, hi, n = 3) {
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const s = nice(hi - lo, n), a = Math.floor(lo / s + 1e-9) * s, out = [];
  for (let v = a; v < hi + s * 0.999; v += s) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
// Podziałka tempa: okrągłe wartości min/km, dane w m/s
export function paceTicks(lo, hi) {
  const a = 1000 / Math.max(hi, 0.5), b = 1000 / Math.max(lo, 0.5), s = [5, 10, 15, 30, 60, 120, 300].find(x => (b - a) / x <= 3.5) || 600, out = [];
  for (let p = Math.ceil(b / s) * s; p > 0 && p > a - s * 0.999; p -= s) out.push(1000 / p);
  return out;
}
// Rysowanie po wstawieniu do strony i po zmianie szerokości
const observers = new WeakMap();
function mount(el, draw) {
  observers.get(el)?.disconnect();
  let w = 0;
  const ro = new ResizeObserver(() => { const x = Math.floor(el.clientWidth); if (x && x !== w) { w = x; draw(x); } });
  observers.set(el, ro); ro.observe(el);
}
function pointer(el, svg, n, xOf, show, hide) {
  const move = e => {
    const r = svg.getBoundingClientRect(), x = e.clientX - r.left;
    let best = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.abs(xOf(i) - x); if (d < bd) { bd = d; best = i; } }
    show(best);
  };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", hide); svg.addEventListener("pointercancel", hide);
}
const tipHtml = (title, rows) => `<b>${esc(title)}</b>${rows.map(r => `<span>${r.color ? `<i style="background:${r.color}"></i>` : ""}${esc(r.name)} <strong>${esc(r.text)}</strong></span>`).join("")}`;
function placeTip(tip, x, w) { tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(w - tw, x - tw / 2)) + "px"; }

// ---------- Wspólny widok: zakres osi X (sekundy albo dni) i kursor dla kilku wykresów ----------
export function clampView(a, b, min, max, minSpan) {
  const span = Math.round(Math.min(max - min, Math.max(minSpan, b - a))), mid = (a + b) / 2;
  const lo = Math.round(Math.min(max - span, Math.max(min, b - a < minSpan || b - a > max - min ? mid - span / 2 : a)));
  return [lo, lo + span];
}
// Krawędź zakresu ciągnięta do x: drugi koniec (fix) stoi, x nie wychodzi poza oś ani bliżej niż minSpan
export const edgeRange = (k, x, fix, min, max, minSpan) => k === "a" ? [Math.round(Math.max(min, Math.min(x, fix - minSpan))), fix] : [fix, Math.round(Math.min(max, Math.max(x, fix + minSpan)))];
export function chartView({ min = 0, max, a = min, b = max, minSpan = 10 }) {
  const subs = new Map(); let raf = 0, dx = 0, dz = 0;
  minSpan = Math.min(minSpan, max - min);
  const v = {
    min, max, a, b, cur: null, rev: 0,
    get full() { return v.a <= min && v.b >= max; },
    sub(el, f) { subs.set(el, f); },
    emit() { raf = raf || requestAnimationFrame(() => { raf = 0; subs.forEach((f, el) => el.isConnected ? f() : subs.delete(el)); }); },
    set(x, y) { const [p, q] = clampView(x, y, min, max, minSpan); if (p !== v.a || q !== v.b) { v.a = p; v.b = q; v.rev++; } v.cur = null; v.emit(); },
    // k < 1 przybliża; c zostaje w tym samym miejscu ekranu
    zoom(k, c = (v.a + v.b) / 2) { v.set(c - (c - v.a) * k, c + (v.b - c) * k); },
    pan(d) { const s = v.b - v.a, x = Math.min(max - s, Math.max(min, v.a + d)); v.set(x, x + s); },
    edge(k, x, fix) { v.set(...edgeRange(k, x, fix, min, max, minSpan)); },
    // Gładzik wysyła ruchy mniejsze niż jeden dzień albo sekunda: sumują się do pełnego kroku
    scroll(d) { dx += d; const n = Math.trunc(dx); if (n) { dx -= n; v.pan(n); } },
    pinch(d, c) { dz = dz * d < 0 ? d : dz + d; const r = v.rev; v.zoom(Math.exp(dz), c); if (v.rev !== r) dz = 0; },
    at(t) { v.cur = t === null ? null : Math.min(v.b, Math.max(v.a, t)); v.emit(); },
    reset() { v.set(min, max); },
  };
  return v;
}
// Gesty: dwa palce = przybliżanie i przesuwanie, jeden palec = przesuwanie (gdy przybliżone) albo odczyt,
// dotknięcie lub przytrzymanie = odczyt, dwa szybkie dotknięcia = przybliżenie. Mysz: najechanie, przeciąganie, szczypanie na gładziku.
function gestures(el, view, right) {
  const P = new Map(); let mode = "", x0 = 0, a0 = 0, pair = null, hold = 0, lastTap = 0, moved = false;
  const box = () => { const r = el.getBoundingClientRect(); return { l: r.left, w: Math.max(1, r.width - right) }; };
  const frac = x => { const b = box(); return (x - b.l) / b.w; }, time = x => view.a + Math.min(1, Math.max(0, frac(x))) * (view.b - view.a);
  const startPair = () => { const [p, q] = [...P.values()]; mode = "pinch"; clearTimeout(hold); pair = { p: time(p), q: time(q) }; view.at(null); };
  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button) return;
    P.set(e.pointerId, e.clientX); if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId);
    if (P.size === 2) return startPair();
    if (P.size > 2) return;
    mode = ""; moved = false; x0 = e.clientX; a0 = view.a;
    if (e.pointerType !== "mouse") hold = setTimeout(() => { mode = "read"; view.at(time(x0)); }, 220);
  });
  el.addEventListener("pointermove", e => {
    if (!P.has(e.pointerId)) { if (e.pointerType === "mouse") view.at(time(e.clientX)); return; }
    P.set(e.pointerId, e.clientX);
    if (mode === "pinch") {
      if (P.size < 2) return;
      const [f, g] = [...P.values()].map(frac), span = (pair.q - pair.p) / (g - f);
      if (Math.abs(g - f) > 0.03 && span > 0) view.set(pair.p - f * span, pair.p + (1 - f) * span);
      return;
    }
    if (!mode && Math.abs(e.clientX - x0) > 7) { clearTimeout(hold); moved = true; mode = view.full ? "read" : "pan"; }
    if (mode === "read") view.at(time(e.clientX));
    if (mode === "pan") { const s = view.b - view.a; view.pan(a0 - (e.clientX - x0) / box().w * s - view.a); }
  });
  const end = e => {
    if (!P.delete(e.pointerId)) return;
    clearTimeout(hold);
    if (P.size) return;
    if (e.type === "pointerup" && !mode && !moved) { // dotknięcie
      const now = Date.now(); if (now - lastTap < 320) { lastTap = 0; view.zoom(0.4, time(e.clientX)); } else { lastTap = now; view.at(time(e.clientX)); }
    }
    mode = "";
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  el.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !P.size) view.at(null); });
  el.addEventListener("wheel", e => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); view.pinch(Math.max(-60, Math.min(60, e.deltaY)) * 0.012, time(e.clientX)); }
    else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !view.full) { e.preventDefault(); view.scroll(e.deltaX / box().w * (view.b - view.a)); }
  }, { passive: false });
  // Safari: dwa palce na wykresie nie powiększają całej strony
  el.addEventListener("touchmove", e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener("gesturestart", e => e.preventDefault());
}
// Krzywa przez wszystkie punkty, bez wyskoków ponad dane (monotoniczna)
function curve(pts, f) {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join("");
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  let s = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) { const h = (pts[i + 1][0] - pts[i][0]) / 3; s += `C${f(pts[i][0] + h)} ${f(pts[i][1] + m[i] * h)} ${f(pts[i + 1][0] - h)} ${f(pts[i + 1][1] - m[i + 1] * h)} ${f(pts[i + 1][0])} ${f(pts[i + 1][1])}`; }
  return s;
}
let uid = 0;
// o: { name, unit, height, min, max, yText, label, zones: [{ lo, hi, color }], data(a, b), readout(i, p) }
// data zwraca { n, series: [{ name, color, values, text(v), area, dots, width, fill(v) }], band: { lo, hi }, xTicks: [{ i, text }], title(i) } dla zakresu a-b.
// readout: HTML nad wykresem; i = punkt pod kursorem albo null
export function lineChart(el, o, view) {
  el.classList.add("chart");
  el.innerHTML = `<div class="ch"><h3>${esc(o.name)}${o.unit ? `<small>${esc(o.unit)}</small>` : ""}</h3><div class="rd" aria-live="off"></div></div><div class="plot"></div>`;
  const rd = el.querySelector(".rd"), plot = el.lastChild, R = 32, L = 1, T = 8, id = `g${++uid}`, f = x => x.toFixed(1);
  let W = 0, rev = -1, p = null, X = null, Y = null;
  const std = i => {
    const at = i ?? p.series.reduce((m, s) => { for (let k = p.n - 1; k >= 0; k--) if (Number.isFinite(s.values[k])) return Math.max(m, k); return m; }, -1);
    const rows = at < 0 ? [] : p.series.filter(s => Number.isFinite(s.values[at]));
    return rows.length ? rows.map(s => `<span><i style="background:${s.color}${s.dots ? ";opacity:.5" : ""}"></i>${rows.length > 1 ? esc(s.name) + " " : ""}<b>${esc((s.text || o.yText || String)(s.values[at]))}</b></span>`).join("") + `<em>${esc(p.title(at))}</em>` : i === null ? "" : `<em>${esc(p.title(at < 0 ? 0 : at))}: brak danych</em>`;
  };
  function cursor() {
    const i = view.cur === null || !p ? null : Math.round((view.cur - view.a) / ((view.b - view.a) || 1) * (p.n - 1));
    rd.innerHTML = p ? (o.readout || std)(i, p) : "";
    const g = plot.querySelector(".cur"); if (!g) return;
    g.innerHTML = i === null ? "" : `<line x1="${f(X(i))}" x2="${f(X(i))}" y1="0" y2="${g.dataset.h}"/>${p.series.filter(s => Number.isFinite(s.values[i])).map(s => `<circle cx="${f(X(i))}" cy="${f(Y(s.values[i]))}" r="4" fill="${s.color}"/>`).join("")}`;
  }
  function draw() {
    rev = view.rev; p = o.data(view.a, view.b);
    const B = p.xTicks?.length ? 20 : 4, H = o.height || 170, all = [...p.series.flatMap(s => s.values), ...(p.band ? [...p.band.lo, ...p.band.hi] : [])].filter(Number.isFinite);
    if (!all.length) { plot.innerHTML = `<p class="empty" style="height:${H}px">Brak danych w tym okresie.</p>`; return cursor(); }
    const lo0 = o.min ?? Math.min(...all), hi0 = o.max ?? Math.max(...all), yt = (o.ticks || ticks)(lo0, hi0), lo = o.min ?? Math.min(yt[0], lo0), hi = Math.max(yt[yt.length - 1], hi0), n = p.n, w = W - L - R;
    X = i => L + w * (n > 1 ? i / (n - 1) : 0.5); Y = v => T + (H - T - B) * (hi - v) / ((hi - lo) || 1);
    const y0 = Y(Math.max(lo, Math.min(hi, 0)));
    const runs = v => { const out = []; let r = []; v.forEach((y, i) => { if (Number.isFinite(y)) r.push([X(i), Y(y)]); else if (r.length) { out.push(r); r = []; } }); if (r.length) out.push(r); return out; };
    const line = r => n <= 200 ? curve(r, f) : r.map((q, i) => `${i ? "L" : "M"}${f(q[0])} ${f(q[1])}`).join("");
    let defs = "", g = (o.zones || []).map(z => { const a = Math.max(lo, z.lo), b = Math.min(hi, z.hi); return b > a ? `<rect x="${L}" width="${w}" y="${f(Y(b))}" height="${f(Y(a) - Y(b))}" fill="${z.color}" opacity=".16"/>` : ""; }).join("");
    g += yt.filter(v => v >= lo && v <= hi).map(v => `<line class="grid" x1="${L}" x2="${L + w}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text x="${W}" y="${f(Y(v) + 3.5)}" text-anchor="end">${esc((o.yText || String)(v))}</text>`).join("");
    if (p.band) { // pasmo normy: ciągłe odcinki
      let seg = []; const flush = () => { if (seg.length > 1) g += `<path class="band" d="M${seg.map(i => `${f(X(i))} ${f(Y(p.band.hi[i]))}`).join("L")}L${[...seg].reverse().map(i => `${f(X(i))} ${f(Y(p.band.lo[i]))}`).join("L")}Z"/>`; seg = []; };
      for (let i = 0; i < n; i++) Number.isFinite(p.band.lo[i]) && Number.isFinite(p.band.hi[i]) ? seg.push(i) : flush(); flush();
    }
    p.series.forEach((s, k) => {
      if (s.fill) { // słupki w kolorach stref, ta sama strefa w jednej ścieżce
        const by = {}, h = (X(1) - X(0)) / 2 + 0.2;
        s.values.forEach((y, i) => { if (Number.isFinite(y)) { const c = s.fill(y); (by[c] = by[c] || []).push(`M${f(Math.max(L, X(i) - h))} ${f(y0)}V${f(Y(y))}H${f(Math.min(L + w, X(i) + h))}V${f(y0)}Z`); } });
        g += Object.entries(by).map(([c, d]) => `<path d="${d.join("")}" fill="${c}" opacity=".9"/>`).join(""); return;
      }
      if (s.dots) { g += s.values.map((y, i) => Number.isFinite(y) ? `<circle cx="${f(X(i))}" cy="${f(Y(y))}" r="${n > 200 ? 1.2 : n > 60 ? 2 : 3}" fill="${s.color}" opacity=".35"/>` : "").join(""); return; }
      const rs = runs(s.values);
      if (s.area) { defs += `<linearGradient id="${id}-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".32"/><stop offset="1" stop-color="${s.color}" stop-opacity=".02"/></linearGradient>`; g += rs.filter(r => r.length > 1).map(r => `<path d="${line(r)}L${f(r[r.length - 1][0])} ${f(H - B)}L${f(r[0][0])} ${f(H - B)}Z" fill="url(#${id}-${k})"/>`).join(""); }
      g += rs.map(r => r.length > 1 ? `<path d="${line(r)}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.25}" stroke-linejoin="round" stroke-linecap="round"/>` : `<circle cx="${f(r[0][0])}" cy="${f(r[0][1])}" r="1.8" fill="${s.color}"/>`).join("");
    });
    g += (p.xTicks || []).map(t => `<text x="${f(X(t.i))}" y="${H - 3}" text-anchor="${X(t.i) > L + w - 16 ? "end" : X(t.i) < L + 16 ? "start" : "middle"}">${esc(t.text)}</text>`).join("");
    plot.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.label || o.name)}"><defs>${defs}</defs>${g}<g class="cur" data-h="${H - B}"></g></svg>`;
    cursor();
  }
  mount(plot, w => { W = w; draw(); });
  view.sub(el, () => { if (!W) return; if (rev !== view.rev) draw(); else cursor(); });
  gestures(plot, view, R);
}
// Pasek całości: okno pokazuje widoczny fragment; okno się przesuwa, krawędzie zmieniają zakres
export function brush(el, values, color, view) {
  el.classList.add("brush"); el.innerHTML = `<div class="plot"></div>`;
  const plot = el.firstChild, H = 40, ok = values.filter(Number.isFinite), lo = Math.min(...ok), hi = Math.max(...ok), at = t => (t - view.min) / ((view.max - view.min) || 1);
  let W = 0, drag = null;
  const place = () => { const w = plot.querySelector(".win"); if (!w) return; w.style.left = `${at(view.a) * 100}%`; w.style.width = `${(at(view.b) - at(view.a)) * 100}%`; };
  mount(plot, w => {
    W = w; let d = ""; values.forEach((v, i) => { const x = (i / (values.length - 1) * w).toFixed(1), y = (H - 3 - (Number.isFinite(v) ? (v - lo) / ((hi - lo) || 1) : 0) * (H - 8)).toFixed(1); d += `L${x} ${y}`; });
    plot.innerHTML = `<svg width="${w}" height="${H}" aria-hidden="true"><path d="M0 ${H}${d}L${w} ${H}Z" fill="${color}" opacity=".35"/></svg><div class="win"><i></i><i></i></div>`; place();
  });
  view.sub(el, place);
  const t = e => view.min + (e.clientX - plot.getBoundingClientRect().left) / (W || 1) * (view.max - view.min);
  plot.addEventListener("pointerdown", e => {
    const x = t(e), px = (view.max - view.min) / (W || 1), near = 18 * px, s = view.b - view.a;
    plot.setPointerCapture(e.pointerId);
    const da = Math.abs(x - view.a), db = Math.abs(x - view.b);
    if (Math.min(da, db) < near && (da < near && x < view.a + s * 0.3 || db < near && x > view.b - s * 0.3)) drag = da < db ? { k: "a", fix: view.b } : { k: "b", fix: view.a };
    else { if (x < view.a || x > view.b) view.pan(x - (view.a + view.b) / 2); drag = { k: "m", x, a: view.a }; }
  });
  plot.addEventListener("pointermove", e => {
    if (!drag) return; const x = t(e);
    if (drag.k === "m") view.pan(drag.a + x - drag.x - view.a);
    else view.edge(drag.k, x, drag.fix);
  });
  ["pointerup", "pointercancel"].forEach(n => plot.addEventListener(n, () => { drag = null; }));
}
// Przyciski: oddal, przybliż, całość; label(view) = opis zakresu albo kursora
export function zoomBar(el, view, label) {
  el.classList.add("zbar");
  el.innerHTML = `<span class="zl" aria-live="off"></span><button type="button" data-z="reset">Całość</button><button type="button" data-z="out" aria-label="Oddal">−</button><button type="button" data-z="in" aria-label="Przybliż">+</button>`;
  const upd = () => { el.querySelector(".zl").textContent = label(view); el.querySelectorAll('[data-z="reset"],[data-z="out"]').forEach(b => { b.disabled = view.full; }); };
  el.addEventListener("click", e => { const z = e.target.dataset?.z; if (z === "in") view.zoom(0.5, view.cur ?? undefined); if (z === "out") view.zoom(2); if (z === "reset") view.reset(); });
  view.sub(el, upd); upd();
}
// bars: [{ label, value, ghost, color, tip: { title, rows } }]; ghost = plan (obrys za słupkiem)
export function barChart(el, { bars, height = 130, yText = String, label, onPick }) {
  el.classList.add("chart");
  mount(el, W => {
    const few = bars.length <= 8, L = 0, R = few ? 0 : 30, T = few ? 18 : 8, B = 20, H = height, max = Math.max(0, ...bars.flatMap(b => [b.value || 0, b.ghost || 0]));
    if (!max) { el.innerHTML = `<p class="empty">Brak danych w tym okresie.</p>`; return; }
    const yt = ticks(0, max), hi = yt[yt.length - 1], sw = (W - L - R) / bars.length, bw = Math.min(36, sw - Math.max(3, sw * 0.3)), Y = v => T + (H - T - B) * (1 - v / hi), X = i => L + sw * (i + 0.5);
    const bar = (i, v, cls, fill) => { if (!(v > 0)) return ""; const y = Y(v), x = X(i) - bw / 2, h = H - B - y, r = Math.min(6, h, bw / 2); return `<path class="${cls}" ${fill ? `fill="${fill}"` : ""} d="M${x} ${H - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${H - B}Z"/>`; };
    const every = Math.ceil(bars.length / Math.floor((W - L) / 38));
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(label || "")}">${yt.map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/>${few ? "" : `<text x="${W}" y="${Y(v) + 3.5}" text-anchor="end">${esc(yText(v))}</text>`}`).join("")}
      ${bars.map((b, i) => bar(i, b.ghost, "ghost") + bar(i, b.value, "bar", b.color || "var(--acc)") + (few && (b.value > 0 || b.ghost > 0) ? `<text class="val" x="${X(i)}" y="${Y(Math.max(b.value || 0, b.ghost || 0)) - 5}" text-anchor="middle">${esc(yText(b.value > 0 ? b.value : b.ghost))}</text>` : "") + ((bars.length - 1 - i) % every ? "" : `<text x="${X(i)}" y="${H - 4}" text-anchor="middle"${b.strong ? ' class="strong"' : ""}>${esc(b.label)}</text>`)).join("")}</svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, tip = el.lastChild;
    pointer(el, svg, bars.length, X, i => { tip.innerHTML = tipHtml(bars[i].tip.title, bars[i].tip.rows); placeTip(tip, X(i), W); }, () => { tip.hidden = true; });
    if (onPick) svg.addEventListener("click", e => onPick(Math.max(0, Math.min(bars.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left - L) / sw)))));
  });
}
// Profil treningu: szerokość = czas, wysokość = % progu. steps: [{ secs, pct, ramp, color, title, text }]
export function stepChart(el, { steps, height = 84, label }) {
  el.classList.add("chart");
  mount(el, W => {
    const H = height, total = steps.reduce((s, x) => s + x.secs, 0), top = Math.max(110, ...steps.map(s => Math.max(s.pct || 0, ...(s.ramp || [])) * 1.05)), Y = p => H - Math.max(4, H * p / top), mids = [];
    let t = 0;
    const g = steps.map(s => {
      const x0 = t / total * W, x1 = (t + s.secs) / total * W; t += s.secs; mids.push((x0 + x1) / 2);
      const gap = x1 - x0 > 5 ? 1 : 0, a = s.ramp ? s.ramp[0] : s.pct ?? 30, b = s.ramp ? s.ramp[1] : s.pct ?? 30;
      if (!s.ramp) { const r = Math.min(3, (x1 - x0) / 3), y = Y(a), e = x1 - gap; return `<path d="M${x0.toFixed(1)} ${H}V${(y + r).toFixed(1)}q0 ${-r} ${r} ${-r}H${(e - r).toFixed(1)}q${r} 0 ${r} ${r}V${H}Z" fill="${s.color || "var(--none)"}"/>`; }
      return `<path d="M${x0.toFixed(1)} ${H}V${Y(a).toFixed(1)}L${(x1 - gap).toFixed(1)} ${Y(b).toFixed(1)}V${H}Z" fill="${s.color || "var(--none)"}"/>`;
    }).join("");
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(label || "")}"><line class="thr" x1="0" x2="${W}" y1="${Y(100)}" y2="${Y(100)}"/>${g}</svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, tip = el.lastChild;
    let c = 0; const ends = steps.map(s => (c += s.secs) / total * W);
    const show = e => { const x = e.clientX - svg.getBoundingClientRect().left, i = Math.max(0, ends.findIndex(v => x <= v)); tip.innerHTML = tipHtml(steps[i].title, [{ name: steps[i].text, text: "" }]); placeTip(tip, mids[i], W); };
    svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show); svg.addEventListener("pointerleave", () => { tip.hidden = true; }); svg.addEventListener("pointercancel", () => { tip.hidden = true; });
  });
}
// Udział stref jako jeden pasek
export const zoneStripe = secs => `<div class="stripe" aria-hidden="true">${secs.map((s, i) => s > 0 ? `<i style="flex:${Math.round(s)};background:${ZCOL[Math.min(6, i)]}"></i>` : "").join("")}</div>`;
// Poziome paski stref (HTML)
export function zoneBars(secs, fmtTime) {
  const last = secs.reduce((m, s, i) => s > 0 ? i : m, 0), z = secs.slice(0, last + 1), sum = z.reduce((a, b) => a + b, 0), max = Math.max(...z);
  return `<div class="zones">${z.map((s, i) => `<span class="zn">Z${i + 1}</span><span class="zb"><i style="width:${(s / max * 100).toFixed(1)}%;background:${ZCOL[i]}"></i></span><span class="zt">${fmtTime(s)}</span><span class="zp">${Math.round(s / sum * 100)}%</span>`).join("")}</div>`;
}
