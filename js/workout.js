// Wspólne elementy treningu: profil kroków, lista kroków, liczby planu i wykonania.
import { esc, md, fmt, hm, clock, pace } from "./util.js";
import { flatSteps, stepList, intensityColor, coachText, sportSettings, compliance } from "./model.js";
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
  secs: s.secs, pct: s.target?.eq ?? null, ramp: s.target?.ramp || null, color: intensityColor(s.target?.eq ?? NaN),
  title: s.dist ? dist(s.dist) : dur(s.secs), text: [targetText(s.target), Number.isFinite(s.target?.pct) && s.target.unit !== "%" ? `${Math.round(s.target.pct)}%` : ""].filter(Boolean).join(" · ") || s.text || "bez celu",
}));
export function drawSteps(el, ev, athlete, height) {
  const steps = stepsFor(ev, athlete);
  if (steps.length) stepChart(el, { steps, height, label: `Profil treningu ${ev.name || ""}` }); else el.remove();
}
function stepLi(s) {
  if (s.steps) return `<li class="rep"><b>${s.reps}×</b>${s.text ? ` ${esc(s.text)}` : ""}<ul>${s.steps.map(stepLi).join("")}</ul></li>`;
  const c = intensityColor(s.target?.eq ?? NaN);
  return `<li><i style="background:${c || "var(--low)"}"></i><b>${s.secs ? dur(s.secs) : s.dist ? dist(s.dist) : "do przycisku"}</b> ${esc(targetText(s.target))}${s.text ? ` <span class="muted">${esc(s.text)}</span>` : ""}</li>`;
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
export const tiles = list => `<div class="tiles">${list.map(([k, v, u]) => `<div class="tile"><span>${esc(k)}</span><b>${esc(v)}${u ? `<small>${esc(u)}</small>` : ""}</b></div>`).join("")}</div>`;
export function complianceChip(ev, act) {
  const c = compliance(ev, act);
  return c ? `<span class="chip ${c.key}">${Math.round(c.ratio * 100)}% planu, ${c.text}</span>` : "";
}
export const FEEL = { 1: "mocno", 2: "dobrze", 3: "normalnie", 4: "słabo", 5: "bardzo słabo" };
