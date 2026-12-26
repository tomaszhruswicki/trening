// Wspólne elementy treningu: profil kroków, lista kroków, liczby planu i wykonania.
import { esc, md, fmt, hm, clock, pace } from "./util.js";
import { flatSteps, stepList, zoneColor, coachText, sportSettings, compliance, kindOf } from "./model.js";
import { stepChart } from "./charts.js";

const dur = s => s < 60 ? `${s} s` : s >= 3600 ? `${hm(s)} h` : s % 60 ? `${clock(s)} min` : `${s / 60} min`;
const dist = m => m >= 1000 ? `${fmt(m / 1000, m % 1000 ? 1 : 0)} km` : `${Math.round(m)} m`;
export function targetText(t) {
  if (!t) return "";
  const r = (a, b, f, u) => f(a) === f(b) ? `${f(a)} ${u}` : `${f(a)}–${f(b)} ${u}`, i = x => String(Math.round(x));
  if (t.unit === "ms") return r(t.hi, t.lo, pace, "/km").replace(/^(.+)–(.+) /, "$1–$2 ");
  return t.unit === "%" ? `${i(t.lo)}${i(t.lo) === i(t.hi) ? "" : "–" + i(t.hi)}%` : r(t.lo, t.hi, i, t.unit);
}
export const stepsFor = (ev, athlete) => flatSteps(ev?.workout_doc, sportSettings(athlete, ev?.type)).map(s => ({
  secs: s.secs, pct: s.target?.eq ?? null, ramp: s.target?.ramp || null, color: zoneColor(s.target?.eq ?? NaN),
  title: s.dist ? dist(s.dist) : dur(s.secs), text: [targetText(s.target), Number.isFinite(s.target?.pct) && s.target.unit !== "%" ? `${Math.round(s.target.pct)}%` : ""].filter(Boolean).join(" · ") || s.text || "bez celu",
}));
export function drawSteps(el, ev, athlete, height) {
  const steps = stepsFor(ev, athlete);
  if (steps.length) stepChart(el, { steps, height, label: `Profil treningu ${ev.name || ""}` }); else el.remove();
}
function stepLi(s) {
  if (s.steps) return `<li class="rep"><b>${s.reps}×</b>${s.text ? ` ${esc(s.text)}` : ""}<ul>${s.steps.map(stepLi).join("")}</ul></li>`;
  const c = zoneColor(s.target?.eq ?? NaN);
  return `<li><i style="background:${c || "var(--none)"}"></i><b>${s.secs ? dur(s.secs) : s.dist ? dist(s.dist) : "do przycisku"}</b> ${esc(targetText(s.target))}${s.text ? ` <span class="muted">${esc(s.text)}</span>` : ""}</li>`;
}
// Krótki opis od razu, długi (np. siłownia) zwinięty
export const coachBlock = (t, label) => !t ? "" : t.length > 320 ? `<details><summary>${label}</summary><div class="coach">${md(t)}</div></details>` : `<div class="coach">${md(t)}</div>`;
export function planBody(ev, athlete, open = false) {
  const list = stepList(ev.workout_doc, sportSettings(athlete, ev.type)), text = coachText(ev);
  return `${list.length ? `<div class="profile" data-steps="${esc(ev.id)}"></div>` : ""}${coachBlock(text, list.length ? "Opis" : "Opis treningu")}
    ${list.length ? `<details${open ? " open" : ""}><summary>Kroki treningu</summary><ul class="steps">${list.map(stepLi).join("")}</ul></details>` : ""}`;
}
export const planMeta = ev => [ev.moving_time > 0 && `${hm(ev.moving_time)} h`, ev.distance > 0 && dist(ev.distance), ev.icu_training_load > 0 && `obciążenie ${Math.round(ev.icu_training_load)}`, ev.icu_intensity > 0 && `IF ${Math.round(ev.icu_intensity)}%`].filter(Boolean);

export function actStats(a, run) {
  const s = [["Czas", hm(a.moving_time), "h"]];
  if (a.distance > 0) s.push(["Dystans", fmt(a.distance / 1000, 1), "km"]);
  if (a.icu_training_load > 0) s.push(["Obciążenie", Math.round(a.icu_training_load), ""]);
  if (run && a.average_speed > 0) s.push(["Tempo", pace(a.average_speed), "/km"]);
  if (!run && a.icu_weighted_avg_watts > 0) s.push(["Moc NP", Math.round(a.icu_weighted_avg_watts), "W"]);
  if (a.average_heartrate > 0) s.push(["Tętno śr.", Math.round(a.average_heartrate), "bpm"]);
  return s;
}
// Liczby, których nie ma w tabeli plan / wykonanie (po nazwie: brakujące pola przesuwają kolejność)
export const extraStats = (a, run) => actStats(a, run).filter(([k]) => !["Czas", "Dystans", "Obciążenie"].includes(k));
export const tiles = list => `<div class="tiles">${list.map(([k, v, u, sub]) => `<div class="tile"><span>${esc(k)}</span><b>${esc(v)}${u ? `<small>${esc(u)}</small>` : ""}</b>${sub ? `<em>${esc(sub)}</em>` : ""}</div>`).join("")}</div>`;
const ICON = {
  ride: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3.5 7.5L15 9M7.5 7H10M15 9l-.7-3H17"/>',
  run: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M6 10l3-2.5 4 .5-2 5 3.5 2.5L14 21M11 13l-2 4H5M13 8l2 3h3.5"/>',
  strength: '<path d="M7 7v10M17 7v10M4 9.5v5M20 9.5v5M7 12h10"/>',
  swim: '<path d="M3 17c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M4 12.5 10 9l3 4M8 6l5 .5"/><circle cx="17" cy="10.5" r="1.8"/>',
  other: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
};
export const sportIcon = t => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[kindOf(t)]}</svg>`;
// Plan obok wykonania
export function planTable(ev, act) {
  const row = (k, p, a, f) => p > 0 || a > 0 ? `<tr><td>${k}</td><td>${p > 0 ? f(p) : "–"}</td><td>${a > 0 ? f(a) : "–"}</td><td>${p > 0 && a > 0 ? Math.round(a / p * 100) + "%" : "–"}</td></tr>` : "", int = v => String(Math.round(v));
  return `<table class="pvd"><thead><tr><th></th><th>Plan</th><th>Wykonanie</th><th>%</th></tr></thead><tbody>${row("Czas", ev.moving_time, act.moving_time, v => `${hm(v)} h`)}${row("Dystans", ev.distance, act.distance, v => `${fmt(v / 1000, 1)} km`)}${row("Obciążenie", ev.icu_training_load, act.icu_training_load, int)}${row("IF", ev.icu_intensity, act.icu_intensity, v => `${int(v)}%`)}</tbody></table>`;
}
export function complianceChip(ev, act) {
  const c = compliance(ev, act);
  return c ? `<span class="chip ${c.key}" title="${c.text}">${Math.round(c.ratio * 100)}% planu</span>` : "";
}
export const FEEL = { 1: "mocno", 2: "dobrze", 3: "normalnie", 4: "słabo", 5: "bardzo słabo" };
