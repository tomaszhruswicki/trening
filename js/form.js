// Widok Forma: fitness, gotowość, HRV, tętno, sen, waga, eFTP, tygodnie, sumy.
import { S, persist } from "./store.js";
import { fmt, sgn, hm, todayISO, addDays, daysBetween, dnum, dlong, dayTicks } from "./util.js";
import { readiness, hrvStatus } from "./readiness.js";
import { rolling, weeklySeries, totals, sportSettings, FORM, formZone } from "./model.js";
import { lineChart, barChart, chartView, zoomBar, brush } from "./charts.js";
import { tiles } from "./workout.js";
import { sports } from "./week.js";
import { HISTORY } from "./api.js";

const RANGES = [[42, "6 tyg."], [90, "3 mies."], [180, "6 mies."], [365, "rok"]];
let memo = { src: null, m: new Map() }; // wyniki dnia dla tej samej tablicy wellness
const ready = d => { if (memo.src !== S.cache.wellness) memo = { src: S.cache.wellness, m: new Map() }; if (!memo.m.has(d)) memo.m.set(d, { r: readiness(S.cache.wellness, d).score, h: hrvStatus(S.cache.wellness, d) }); return memo.m.get(d); };
let kept = null; // przybliżenie przeżywa odświeżenie danych: { end, a, b } jako dni od końca
export const clearMemo = () => { memo = { src: null, m: new Map() }; kept = null; };

export function renderForm(el) {
  const today = todayISO(), W = S.cache.wellness, by = new Map(W.map(w => [w.date, w]));
  const first = W.length ? W[0].date : today, N = Math.min(HISTORY.wellness, Math.max(42, daysBetween(first, today))) + 1, from = addDays(today, 1 - N), days = Array.from({ length: N }, (_, i) => addDays(from, i));
  const at = f => days.map(d => { const w = by.get(d), v = w ? f(w) : null; return Number.isFinite(v) ? v : null; });
  const last = f => { for (let i = W.length - 1; i >= 0; i--) if (f(W[i]) > 0) return W[i]; return null; }, lw = last(w => w.ctl), ftp = sportSettings(S.cache.athlete, "Ride")?.ftp, le = last(w => w.eftp?.Ride), kg = last(w => w.weight)?.weight || S.cache.athlete?.weight;
  const before = lw && by.get(addDays(lw.date, -28)), acts = S.cache.activities.filter(a => a.date > addDays(today, -28) && a.date <= today), t28 = totals(acts);
  const start = Math.max(0, N - S.settings.range), view = chartView({ max: N - 1, a: kept ? Math.max(0, N - 1 - kept.a) : start, b: kept ? N - 1 - kept.b : N - 1, minSpan: 7 });
  const card = (id, extra = "") => `<section class="card"><div id="${id}"></div>${extra}</section>`;
  el.innerHTML = `<div class="nav"><h1>Forma</h1></div>
    <section class="card">${tiles([...(lw ? [["Fitness", fmt(lw.ctl), "", before?.ctl > 0 ? `${sgn(lw.ctl - before.ctl)} w 4 tyg.` : ""], ["Zmęczenie", fmt(lw.atl), "", "7 dni"], ["Forma", sgn(lw.ctl - lw.atl), "", formZone(lw.ctl - lw.atl)?.name || ""]] : []), ...(ftp ? [["FTP", ftp, "W", kg ? `${fmt(ftp / kg, 1)} W/kg` : ""]] : []), ...(le ? [["eFTP", le.eftp.Ride, "W", kg ? `${fmt(le.eftp.Ride / kg, 1)} W/kg` : ""]] : []), ...(kg ? [["Waga", fmt(kg, 1), "kg"]] : [])])}</section>
    <section class="card stick"><div class="seg" role="group" aria-label="Okres">${RANGES.map(([v, t]) => `<button type="button" data-r="${v}">${t}</button>`).join("")}</div><div id="zb"></div><div id="br"></div></section>
    ${card("cFit")}${card("cForm", `<div class="legend">${FORM.map(z => `<span><i class="sq" style="background:${z.color}"></i>${z.name}</span>`).join("")}</div>`)}
    ${card("cReady")}${card("cHrv")}${card("cRhr")}${card("cSleep")}${card("cKg")}${le ? card("cFtp") : ""}
    <section class="card"><h2>Tygodnie<small>godziny treningu</small></h2><div id="cWeeks"></div></section>
    <section class="card"><h2>Ostatnie 28 dni</h2><p class="meta">${t28.n} treningów · ${hm(t28.secs)} h · obciążenie ${fmt(t28.load)}</p>${t28.n ? sports(t28) : ""}</section>
    <section class="card"><details><summary>Tabela z 14 dni</summary><div class="scroll"><table><thead><tr><th>Dzień</th><th>Got.</th><th>HRV</th><th>Tętno</th><th>Sen</th><th>Waga</th><th>Fitness</th><th>Forma</th></tr></thead><tbody>${Array.from({ length: 14 }, (_, i) => { const d = addDays(today, -i), w = by.get(d) || {}, r = ready(d).r, c = (v, f) => v > 0 ? f(v) : "–"; return `<tr><td>${dnum(d)}</td><td>${r === null ? "–" : Math.round(r)}</td><td>${c(w.hrv, fmt)}</td><td>${c(w.restingHR, fmt)}</td><td>${c(w.sleepSecs, hm)}</td><td>${c(w.weight, v => fmt(v, 1))}</td><td>${c(w.ctl, fmt)}</td><td>${w.ctl > 0 ? sgn(w.ctl - w.atl) : "–"}</td></tr>`; }).join("")}</tbody></table></div></details></section>`;
  const q = id => el.querySelector("#" + id), int = v => fmt(v);
  el.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { S.settings.range = +b.dataset.r; persist(); view.set(N - +b.dataset.r, N - 1); });
  const mark = () => { kept = { a: N - 1 - view.a, b: N - 1 - view.b }; el.querySelectorAll("[data-r]").forEach(b => b.setAttribute("aria-pressed", view.b === N - 1 && view.b - view.a === Math.min(N, +b.dataset.r) - 1)); };
  view.sub(el.querySelector(".seg"), mark); mark();
  const long = d => `${dlong(d)}${d.slice(0, 4) === today.slice(0, 4) ? "" : " " + d.slice(0, 4)}`;
  zoomBar(q("zb"), view, v => v.cur !== null ? long(days[Math.round(v.cur)]) : `${dnum(days[v.a])} – ${v.b === N - 1 ? "dziś" : dnum(days[v.b])}`);
  const ctl = at(w => w.ctl), atl = at(w => w.atl); brush(q("br"), ctl, "var(--fit)", view);
  // Seria: values = tablica z całego okresu albo funkcja dnia liczona tylko dla widocznego zakresu
  const chart = (id, o, series, band) => lineChart(q(id), { ...o, data: (a, b) => {
    const part = v => typeof v === "function" ? days.slice(a, b + 1).map(v) : v.slice(a, b + 1);
    return { n: b - a + 1, series: series.map(s => ({ ...s, values: part(s.values) })), band: band && { lo: part(band.lo), hi: part(band.hi) }, xTicks: dayTicks(days, a, b).map(t => ({ i: t.i - a, text: t.text })), title: i => i + a === N - 1 ? "dziś" : long(days[a + i]) };
  } }, view);
  chart("cFit", { name: "Fitness i zmęczenie", height: 200, yText: int }, [{ name: "fitness", color: "var(--fit)", area: true, values: ctl }, { name: "zmęczenie", color: "var(--fat)", width: 1.75, values: atl }]);
  chart("cForm", { name: "Forma", height: 180, yText: v => sgn(v), zones: FORM }, [{ name: "forma", color: "var(--ink)", text: v => `${sgn(v)} ${formZone(v).name}`, values: at(w => w.ctl > 0 ? w.ctl - w.atl : null) }]);
  chart("cReady", { name: "Gotowość", unit: "norma 75", height: 160, min: 0, max: 100, yText: int }, [{ name: "gotowość", color: "var(--good)", area: true, values: d => ready(d).r }]);
  chart("cHrv", { name: "HRV", unit: "ms, pasmo = norma", height: 180, yText: int }, [{ name: "dzień", color: "var(--fit)", dots: true, values: at(w => w.hrv > 0 ? w.hrv : null) }, { name: "7 dni", color: "var(--fit)", values: d => ready(d).h?.mean7 ?? null }], { lo: d => ready(d).h?.lo ?? null, hi: d => ready(d).h?.hi ?? null });
  const roll = (id, name, unit, f, yText, color, text = yText) => { const s = rolling(W, f, from, today); chart(id, { name, unit, height: 160, yText }, [{ name: "dzień", color, dots: true, text, values: s.map(x => x.value) }, { name: "7 dni", color, text, values: s.map(x => x.avg) }]); };
  roll("cRhr", "Tętno spoczynkowe", "bpm", w => w.restingHR, int, "var(--hr)");
  roll("cSleep", "Sen", "h", w => w.sleepSecs / 3600, v => fmt(v, v % 1 ? 1 : 0), "var(--fat)", v => hm(v * 3600));
  roll("cKg", "Waga", "kg", w => w.weight, v => fmt(v, 1), "var(--pace)");
  if (le) chart("cFtp", { name: "eFTP", unit: "W, szacunek Intervals", height: 150, yText: int }, [{ name: "eFTP", color: "var(--acc)", area: true, values: at(w => w.eftp?.Ride) }]);
  barChart(q("cWeeks"), { label: "Godziny treningu w tygodniach", height: 150, yText: v => fmt(v, v % 1 ? 1 : 0), bars: weeklySeries(S.cache.activities, today, Math.floor(HISTORY.activities / 7) - 1).map(w => ({ label: dnum(w.from), value: w.secs / 3600, tip: { title: `od ${dlong(w.from)}`, rows: [{ name: "czas", text: `${hm(w.secs)} h` }, { name: "obciążenie", text: fmt(w.load) }, { name: "treningi", text: String(w.n) }] } })) });
}
