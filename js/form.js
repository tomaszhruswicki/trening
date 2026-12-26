// Widok Forma: fitness, gotowość, HRV, tętno, sen, waga, eFTP, tygodnie, sumy.
import { S, persist } from "./store.js";
import { fmt, sgn, hm, todayISO, addDays, dnum, dlong } from "./util.js";
import { readiness, hrvStatus } from "./readiness.js";
import { rolling, weeklySeries, totals, sportSettings, FORM, formZone } from "./model.js";
import { lineChart, barChart } from "./charts.js";
import { tiles } from "./workout.js";
import { sports } from "./week.js";
import { HISTORY } from "./api.js";

const RANGES = [[42, "6 tyg."], [90, "3 mies."], [180, "6 mies."], [365, "rok"]];
let memo = { src: null, m: new Map() }; // wyniki dnia dla tej samej tablicy wellness
const ready = d => { if (memo.src !== S.cache.wellness) memo = { src: S.cache.wellness, m: new Map() }; if (!memo.m.has(d)) memo.m.set(d, { r: readiness(S.cache.wellness, d).score, h: hrvStatus(S.cache.wellness, d) }); return memo.m.get(d); };
export const clearMemo = () => { memo = { src: null, m: new Map() }; };

export function renderForm(el, { rerender }) {
  const today = todayISO(), n = S.settings.range, from = addDays(today, -(n - 1)), W = S.cache.wellness, by = new Map(W.map(w => [w.date, w]));
  const days = Array.from({ length: n }, (_, i) => addDays(from, i)), at = f => days.map(d => { const w = by.get(d), v = w ? f(w) : null; return Number.isFinite(v) ? v : null; });
  const xTicks = [0, 1, 2, 3].map(k => { const i = Math.round(k * (n - 1) / 3); return { i, text: k === 3 ? "dziś" : dnum(days[i]) }; }), title = i => dlong(days[i]), common = { n, xTicks, title };
  const last = f => { for (let i = W.length - 1; i >= 0; i--) if (f(W[i]) > 0) return W[i]; return null; }, lw = last(w => w.ctl), ftp = sportSettings(S.cache.athlete, "Ride")?.ftp, le = last(w => w.eftp?.Ride), kg = last(w => w.weight)?.weight || S.cache.athlete?.weight;
  const before = lw && by.get(addDays(lw.date, -28)), acts = S.cache.activities.filter(a => a.date > addDays(today, -28) && a.date <= today), t28 = totals(acts), hrv = at(w => w.hrv > 0 ? w.hrv : null);
  const card = (id, h, sub = "", legend = "") => `<section class="card"><h2>${h}${sub ? `<small>${sub}</small>` : ""}</h2><div id="${id}"></div>${legend}</section>`;
  const leg = l => `<div class="legend">${l.map(([c, t]) => `<span><i style="${c}"></i>${t}</span>`).join("")}</div>`;
  const avg7 = leg([["background:var(--fit)", "średnia 7 dni"], ["background:var(--fit);opacity:.5;border-radius:50%;width:5px;height:5px", "pomiar dnia"]]);
  el.innerHTML = `<div class="nav"><h1>Forma</h1></div>
    <section class="card">${tiles([...(lw ? [["Fitness", fmt(lw.ctl), "", before?.ctl > 0 ? `${sgn(lw.ctl - before.ctl)} w 4 tyg.` : ""], ["Zmęczenie", fmt(lw.atl), "", "7 dni"], ["Forma", sgn(lw.ctl - lw.atl), "", formZone(lw.ctl - lw.atl)?.name || ""]] : []), ...(ftp ? [["FTP", ftp, "W", kg ? `${fmt(ftp / kg, 1)} W/kg` : ""]] : []), ...(le ? [["eFTP", le.eftp.Ride, "W", kg ? `${fmt(le.eftp.Ride / kg, 1)} W/kg` : ""]] : []), ...(kg ? [["Waga", fmt(kg, 1), "kg"]] : [])])}</section>
    <div class="seg" role="group" aria-label="Okres">${RANGES.map(([v, t]) => `<button type="button" data-r="${v}" aria-pressed="${v === n}">${t}</button>`).join("")}</div>
    ${card("cFit", "Fitness i zmęczenie", "", leg([["background:var(--fit)", "fitness"], ["background:var(--fat)", "zmęczenie"]]))}
    ${card("cForm", "Forma", "fitness minus zmęczenie", `<div class="legend">${FORM.map(z => `<span><i class="sq" style="background:${z.color}"></i>${z.name}</span>`).join("")}</div>`)}
    ${card("cReady", "Gotowość", "0-100, norma 75")}
    ${card("cHrv", "HRV", "ms", avg7.replace("</div>", `<span><i class="bandkey"></i>norma</span></div>`))}
    ${card("cRhr", "Tętno spoczynkowe", "bpm", avg7)}
    ${card("cSleep", "Sen", "godziny", avg7)}
    ${card("cKg", "Waga", "kg", avg7)}
    ${le ? card("cFtp", "eFTP", "W, szacunek Intervals") : ""}
    <section class="card"><h2>Tygodnie<small>godziny treningu</small></h2><div id="cWeeks"></div></section>
    <section class="card"><h2>Ostatnie 28 dni</h2><p class="meta">${t28.n} treningów · ${hm(t28.secs)} h · obciążenie ${fmt(t28.load)}</p>${t28.n ? sports(t28) : ""}</section>
    <section class="card"><details><summary>Tabela z 14 dni</summary><div class="scroll"><table><thead><tr><th>Dzień</th><th>Got.</th><th>HRV</th><th>Tętno</th><th>Sen</th><th>Waga</th><th>Fitness</th><th>Forma</th></tr></thead><tbody>${Array.from({ length: 14 }, (_, i) => { const d = addDays(today, -i), w = by.get(d) || {}, r = ready(d).r, c = (v, f) => v > 0 ? f(v) : "–"; return `<tr><td>${dnum(d)}</td><td>${r === null ? "–" : Math.round(r)}</td><td>${c(w.hrv, fmt)}</td><td>${c(w.restingHR, fmt)}</td><td>${c(w.sleepSecs, hm)}</td><td>${c(w.weight, v => fmt(v, 1))}</td><td>${c(w.ctl, fmt)}</td><td>${w.ctl > 0 ? sgn(w.ctl - w.atl) : "–"}</td></tr>`; }).join("")}</tbody></table></div></details></section>`;
  el.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { S.settings.range = +b.dataset.r; persist(); rerender(); });
  const q = id => el.querySelector("#" + id), int = v => fmt(v);
  lineChart(q("cFit"), { ...common, label: "Fitness i zmęczenie", yText: int, series: [{ name: "fitness", color: "var(--fit)", area: true, values: at(w => w.ctl) }, { name: "zmęczenie", color: "var(--fat)", values: at(w => w.atl), width: 1.5 }] });
  lineChart(q("cForm"), { ...common, height: 130, label: "Forma", yText: v => sgn(v), zones: FORM, series: [{ name: "forma", color: "var(--ink)", text: v => `${sgn(v)}, ${formZone(v).name}`, values: at(w => w.ctl > 0 ? w.ctl - w.atl : null) }] });
  lineChart(q("cReady"), { ...common, height: 120, min: 0, max: 100, label: "Gotowość", yText: int, series: [{ name: "gotowość", color: "var(--fit)", values: days.map(d => ready(d).r) }] });
  const roll = (id, f, yText, text, name, extra = {}) => { const s = rolling(W, f, from, today); lineChart(q(id), { ...common, height: 130, label: name, yText, series: [{ name: "pomiar", color: "var(--fit)", dots: true, values: s.map(x => x.value), text }, { name: "średnia", color: "var(--fit)", values: s.map(x => x.avg), text }], ...extra }); };
  const h = days.map(d => ready(d).h);
  lineChart(q("cHrv"), { ...common, label: "HRV", yText: int, band: { lo: h.map(x => x ? x.lo : null), hi: h.map(x => x ? x.hi : null) }, series: [{ name: "pomiar", color: "var(--fit)", dots: true, values: hrv }, { name: "średnia", color: "var(--fit)", values: h.map(x => x ? x.mean7 : null) }] });
  roll("cRhr", w => w.restingHR, int, v => fmt(v), "Tętno spoczynkowe");
  roll("cSleep", w => w.sleepSecs / 3600, v => fmt(v, v % 1 ? 1 : 0), v => `${hm(v * 3600)} h`, "Sen");
  roll("cKg", w => w.weight, v => fmt(v, 1), v => `${fmt(v, 1)} kg`, "Waga");
  if (le) lineChart(q("cFtp"), { ...common, height: 120, label: "eFTP", yText: int, series: [{ name: "eFTP", color: "var(--pace)", values: at(w => w.eftp?.Ride) }] });
  barChart(q("cWeeks"), { label: "Godziny treningu w tygodniach", yText: v => fmt(v, v % 1 ? 1 : 0), bars: weeklySeries(S.cache.activities, today, Math.floor(HISTORY.activities / 7) - 1).map(w => ({ label: dnum(w.from), value: w.secs / 3600, tip: { title: `od ${dlong(w.from)}`, rows: [{ name: "czas", text: `${hm(w.secs)} h` }, { name: "obciążenie", text: fmt(w.load) }, { name: "treningi", text: String(w.n) }] } })) });
}
