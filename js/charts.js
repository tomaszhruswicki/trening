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

// o: { n, series: [{ name, color, values, width, area, dots, text(v) }], band: { lo:[], hi:[] }, height, yText, xTicks: [{ i, text }], title(i), label, pad, min, max, invert, zones: [{ lo, hi, color }] tło }; seria z fill(v) = słupki w kolorze strefy pod linią
export function lineChart(el, o) {
  el.classList.add("chart");
  mount(el, W => {
    const H = o.height || 150, L = 32, R = 6, T = 8, B = o.xTicks?.length ? 20 : 6;
    const all = [...o.series.flatMap(s => s.values), ...(o.band ? [...o.band.lo, ...o.band.hi] : [])].filter(Number.isFinite);
    if (!all.length) { el.innerHTML = `<p class="empty">Brak danych w tym okresie.</p>`; return; }
    const lo0 = o.min ?? Math.min(...all), hi0 = o.max ?? Math.max(...all), yt = ticks(lo0, hi0), lo = o.min ?? Math.min(yt[0], lo0), hi = Math.max(yt[yt.length - 1], hi0);
    const X = i => L + (W - L - R) * (o.n > 1 ? i / (o.n - 1) : 0.5), Y = v => T + (H - T - B) * (o.invert ? (v - lo) : (hi - v)) / ((hi - lo) || 1), f = x => x.toFixed(1);
    const path = v => { let d = "", pen = false; v.forEach((y, i) => { if (!Number.isFinite(y)) { pen = false; return; } d += `${pen ? "L" : "M"}${f(X(i))} ${f(Y(y))}`; pen = true; }); return d; };
    let g = yt.filter(v => v >= lo && v <= hi).map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text x="${L - 5}" y="${f(Y(v) + 3.5)}" text-anchor="end">${esc((o.yText || String)(v))}</text>`).join("");
    if (o.zones) g = o.zones.map(z => { const a = Math.max(lo, z.lo), b = Math.min(hi, z.hi); return b > a ? `<rect x="${L}" width="${W - L - R}" y="${f(Y(b))}" height="${f(Y(a) - Y(b))}" fill="${z.color}" opacity=".2"/>` : ""; }).join("") + g;
    if (o.band) { // pasmo normy: ciągłe odcinki
      let seg = []; const flush = () => { if (seg.length > 1) g += `<path class="band" d="M${seg.map(i => `${f(X(i))} ${f(Y(o.band.hi[i]))}`).join("L")}L${[...seg].reverse().map(i => `${f(X(i))} ${f(Y(o.band.lo[i]))}`).join("L")}Z"/>`; seg = []; };
      for (let i = 0; i < o.n; i++) Number.isFinite(o.band.lo[i]) && Number.isFinite(o.band.hi[i]) ? seg.push(i) : flush(); flush();
    }
    for (const s of o.series) {
      if (s.fill) { // sąsiednie punkty tej samej strefy w jednej ścieżce
        const v = s.values, by = {}, h = (X(1) - X(0)) / 2 + 0.2, y0 = f(Y(Math.max(lo, 0)));
        v.forEach((y, i) => { if (Number.isFinite(y)) (by[s.fill(y)] = by[s.fill(y)] || []).push(`M${f(X(i) - h)} ${y0}V${f(Y(y))}H${f(X(i) + h)}V${y0}Z`); });
        g += Object.entries(by).map(([c, d]) => `<path d="${d.join("")}" fill="${c}"/>`).join("");
      }
      if (s.area) { const v = s.values; let a = -1; for (let i = 0; i <= o.n; i++) { const ok = i < o.n && Number.isFinite(v[i]); if (ok && a < 0) a = i; if (!ok && a >= 0) { g += `<path d="${path(v.map((y, k) => k >= a && k < i ? y : null))}L${f(X(i - 1))} ${f(Y(o.invert ? hi : Math.max(lo, 0)))}L${f(X(a))} ${f(Y(o.invert ? hi : Math.max(lo, 0)))}Z" fill="${s.color}" opacity=".16"/>`; a = -1; } } }
      if (s.dots) g += s.values.map((y, i) => Number.isFinite(y) ? `<circle cx="${f(X(i))}" cy="${f(Y(y))}" r="${o.n > 120 ? 1.3 : 2}" fill="${s.color}" opacity=".45"/>` : "").join("");
      else if (!s.fill) g += `<path d="${path(s.values)}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    g += (o.xTicks || []).map((t, k, a) => `<text x="${f(X(t.i))}" y="${H - 4}" text-anchor="${X(t.i) > W - 26 ? "end" : X(t.i) < L + 14 ? "start" : "middle"}">${esc(t.text)}</text>`).join("");
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.label || "")}">${g}<line class="cross" y1="${T}" y2="${H - B}" hidden/></svg><div class="tip" hidden></div>`;
    const svg = el.firstChild, cross = svg.querySelector(".cross"), tip = el.lastChild;
    const hide = () => { cross.setAttribute("hidden", ""); tip.hidden = true; };
    pointer(el, svg, o.n, X, i => {
      const rows = o.series.filter(s => Number.isFinite(s.values[i])).map(s => ({ name: s.name, color: s.color, text: (s.text || o.yText || String)(s.values[i]) }));
      if (!rows.length) return hide();
      cross.removeAttribute("hidden"); cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i));
      tip.innerHTML = tipHtml(o.title(i), rows); placeTip(tip, X(i), W);
    }, hide);
  });
}
// bars: [{ label, value, ghost, color, tip: { title, rows } }]; ghost = plan (obrys za słupkiem)
export function barChart(el, { bars, height = 130, yText = String, label, onPick }) {
  el.classList.add("chart");
  mount(el, W => {
    const L = 34, R = 2, T = 8, B = 20, H = height, max = Math.max(0, ...bars.flatMap(b => [b.value || 0, b.ghost || 0]));
    if (!max) { el.innerHTML = `<p class="empty">Brak danych w tym okresie.</p>`; return; }
    const yt = ticks(0, max), hi = yt[yt.length - 1], sw = (W - L - R) / bars.length, bw = Math.min(34, sw - Math.max(2, sw * 0.28)), Y = v => T + (H - T - B) * (1 - v / hi), X = i => L + sw * (i + 0.5);
    const bar = (i, v, cls, fill) => { if (!(v > 0)) return ""; const y = Y(v), x = X(i) - bw / 2, h = H - B - y, r = Math.min(2, h, bw / 2); return `<path class="${cls}" ${fill ? `fill="${fill}"` : ""} d="M${x} ${H - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${H - B}Z"/>`; };
    const every = Math.ceil(bars.length / Math.floor((W - L) / 38));
    el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(label || "")}">${yt.map(v => `<line class="grid" x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 5}" y="${Y(v) + 3.5}" text-anchor="end">${esc(yText(v))}</text>`).join("")}
      ${bars.map((b, i) => bar(i, b.ghost, "ghost") + bar(i, b.value, "bar", b.color || "var(--acc)") + ((bars.length - 1 - i) % every ? "" : `<text x="${X(i)}" y="${H - 4}" text-anchor="middle"${b.strong ? ' class="strong"' : ""}>${esc(b.label)}</text>`)).join("")}</svg><div class="tip" hidden></div>`;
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
