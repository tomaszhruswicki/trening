// Widok Dzień: gotowość, treningi (plan i wykonanie), wellness, ankieta, notatki.
import { S } from "./store.js";
import { esc, md, fmt, sgn, hm, todayISO, addDays, daysBetween, mondayOf, DOW, dayName, dlong, dnum, parseD, num } from "./util.js";
import { readiness, SURVEY_KEYS, surveyAvg } from "./readiness.js";
import { dayView, sportName, kindOf, itemStatus, formZone, zoneTimes } from "./model.js";
import { planBody, actStats, extraStats, tiles, complianceChip, planTable, sportIcon, drawSteps, FEEL } from "./workout.js";
import { zoneStripe } from "./charts.js";
import { saveWellness, errText, HISTORY } from "./api.js";

export const SURVEY = {
  fatigue: ["Zmęczenie", ["małe", "zwykłe", "duże", "skrajne"]],
  soreness: ["Bolesność", ["mała", "zwykła", "duża", "skrajna"]],
  stress: ["Stres", ["mały", "zwykły", "duży", "skrajny"]],
  mood: ["Nastrój", ["świetny", "dobry", "w normie", "zły"]],
  motivation: ["Motywacja", ["bardzo duża", "duża", "zwykła", "mała"]],
  sleepQuality: ["Sen", ["świetny", "dobry", "średni", "słaby"]],
};
const drafts = {}; // niezapisana ankieta przeżywa odświeżenie danych: { data: { pole: wartość } }
let editing = null, saving = false;

function strip(date, today) {
  const mon = mondayOf(date), prev = addDays(date, -7), next = addDays(date, 7);
  const okP = daysBetween(prev, today) <= HISTORY.activities, okN = daysBetween(today, next) <= HISTORY.ahead;
  return `<div class="head"><div class="nav"><a class="btn icon${okP ? "" : " off"}" ${okP ? `href="#/dzien/${prev}"` : ""} aria-label="Poprzedni tydzień">‹</a>
    <h1>${dayName(date, today)}<small>${dlong(date)}</small></h1>
    <a class="btn icon${okN ? "" : " off"}" ${okN ? `href="#/dzien/${next}"` : ""} aria-label="Następny tydzień">›</a></div>
    <div class="strip">${Array.from({ length: 7 }, (_, i) => {
      const d = addDays(mon, i), it = dayView(S.cache, d, today).items;
      const marks = it.slice(0, 3).map(x => `<i class="s-${itemStatus(x)}"></i>`).join("");
      return `<a href="#/dzien/${d}" class="${d === date ? "on" : ""}${d === today ? " today" : ""}" ${d === date ? 'aria-current="date"' : ""}><span>${DOW[parseD(d).getDay()]}</span><b>${parseD(d).getDate()}</b><em>${marks}</em></a>`;
    }).join("")}</div></div>`;
}

const val = c => c.unit === "h" ? `${hm(c.value * 3600)} h` : c.unit === "/4" ? fmt(c.value, 1) : c.unit === "%" ? `${sgn(c.value)}%` : `${Math.round(c.value)} ${c.unit}`;
const base = c => c.base === null ? "" : c.unit === "h" ? `norma ${hm(c.base * 3600)}` : c.unit === "/4" ? `norma ${fmt(c.base, 1)}` : `norma ${Math.round(c.base)}`;
const SPAN = { hrv: "średnia 7 dni", rhr: "średnia 7 dni", sleep: "średnia 3 nocy", load: "z Intervals", survey: "1 = najlepiej" };
function readyCard(date, today) {
  const r = readiness(S.cache.wellness, date), w = S.cache.wellness.find(x => x.date === date) || {}, ok = r.score !== null, form = w.ctl > 0 ? w.ctl - w.atl : NaN;
  const tile = (k, v, sub, cls = "") => `<div class="tile ${cls}"><span>${k}</span><b>${v}</b><em>${sub || "&nbsp;"}</em></div>`;
  const kpi = `<div class="tiles kpi">${tile("Fitness", w.ctl > 0 ? fmt(w.ctl) : "–", "42 dni", "fit")}${tile("Zmęczenie", w.atl > 0 ? fmt(w.atl) : "–", "7 dni", "fat")}${tile("Forma", Number.isFinite(form) ? sgn(form) : "–", formZone(form)?.name)}</div>`;
  if (!ok) return `<section class="card"><h2>Gotowość</h2><p class="muted small">Za mało danych. Potrzebne HRV, tętno spoczynkowe lub sen z co najmniej 14 dni albo wypełniona ankieta.</p>${kpi}</section>`;
  const few = r.weight < 0.5 ? `<p class="small muted">Wynik tylko z części danych, mniej pewny.</p>` : "";
  return `<section class="card"><div class="hero ${r.level.key}"><b>${Math.round(r.score)}</b><div><h2>${r.level.word}</h2><p class="muted small">${date === today ? r.level.text : `Stan z ${dnum(date)}.`}</p></div></div>
    <div class="scale" role="img" aria-label="Gotowość ${Math.round(r.score)} na 100"><i style="left:${Math.max(2, Math.min(98, r.score)).toFixed(0)}%"></i></div>${few}${kpi}
    <details><summary>Z czego wynika gotowość</summary><div class="comps">${r.components.map(c => {
      const k = c.score >= 65 ? "good" : c.score >= 40 ? "warn" : "bad";
      return `<div class="comp${c.skipped ? " off" : ""}"><span>${c.label}<small>${c.skipped ? "pominięta: słabe HRV, tętno lub ankieta" : SPAN[c.key] + (c.key === "hrv" ? `, ${date === today ? "dziś" : "tego dnia"} ${c.today ? Math.round(c.today) : "bez pomiaru"}` : "")}</small></span><span class="r"><b>${val(c)}</b><small>${base(c)}</small></span><span class="bar ${k}" title="${Math.round(c.score)}/100"><i style="width:${Math.max(3, c.score).toFixed(0)}%"></i></span></div>`;
    }).join("")}</div><p class="small muted">Porównanie z Twoją normą z 60 dni (75 punktów = norma). To wskazówka, nie diagnoza.</p></details></section>`;
}

function itemCard(i) {
  const { ev, act, state, from } = i, x = act && state !== "elsewhere" ? act : ev, race = /^RACE/.test(ev?.category || ""), run = kindOf(x.type) === "run", st = itemStatus(i);
  const head = (label, chip = "") => `<div class="wh">${sportIcon(x.type)}<div><h2>${esc(x.name || ev?.name || "Trening")}</h2><p>${race ? "Start · " : ""}${sportName(x.type, x.indoor || x.trainer)} · ${label}</p></div>${chip}</div>`;
  if (state === "planned" || state === "missed" || state === "elsewhere") {
    const lab = state === "planned" ? "zaplanowany" : state === "missed" ? "niewykonany" : `wykonany ${dnum(act.date)}`;
    const plan = [ev.moving_time > 0 && ["Czas", hm(ev.moving_time), "h"], ev.distance > 0 && ["Dystans", fmt(ev.distance / 1000, 1), "km"], ev.icu_training_load > 0 && ["Obciążenie", Math.round(ev.icu_training_load), ""], ev.icu_intensity > 0 && ["IF", Math.round(ev.icu_intensity), "%"]].filter(Boolean);
    return `<section class="card wo s-${st}">${head(lab, state === "missed" ? `<span class="chip miss">0%</span>` : "")}${plan.length ? tiles(plan) : ""}${planBody(ev, S.cache.athlete)}</section>`;
  }
  if (act.blocked) return `<section class="card wo s-${st}">${head("wykonany")}<p class="small muted">Strava nie pozwala pokazać szczegółów w innych aplikacjach. Podłącz zegarek lub licznik bezpośrednio do Intervals.</p>${ev ? planBody(ev, S.cache.athlete) : ""}</section>`;
  const rate = act.icu_rpe || act.feel ? [act.icu_rpe && `RPE ${act.icu_rpe}`, act.feel && `odczucie: ${FEEL[act.feel]}`].filter(Boolean).join(", ") : "Oceń trening", z = zoneTimes(act), extra = extraStats(act, run);
  return `<a class="card tap wo s-${st}" href="#/trening/${encodeURIComponent(act.id)}">${head(ev ? "wykonany" : from ? `z planu ${dnum(from)}` : "poza planem", complianceChip(ev, act))}
    ${ev ? planTable(ev, act) + (extra.length ? tiles(extra) : "") : tiles(actStats(act, run))}${ev?.workout_doc?.steps?.length ? `<div class="profile" data-steps="${esc(ev.id)}"></div>` : ""}${z ? zoneStripe(z.secs) : ""}
    <div class="between small"><span class="${act.icu_rpe || act.feel ? "muted" : "link"}">${rate}</span><span class="link">Analiza ›</span></div></a>`;
}

const FIELDS = [["hrv", "HRV", "ms", w => w.hrv, v => fmt(v)], ["restingHR", "Tętno spocz.", "bpm", w => w.restingHR, v => fmt(v)], ["sleepSecs", "Sen", "h", w => w.sleepSecs, hm], ["weight", "Waga", "kg", w => w.weight, v => fmt(v, 1)], ["steps", "Kroki", "", w => w.steps, v => String(Math.round(v)).replace(/(\d)(\d{3})$/, "$1 $2")]];
function wellnessCard(w, date) {
  const prev = f => { for (let i = S.cache.wellness.length - 1; i >= 0; i--) { const x = S.cache.wellness[i]; if (x.date < date && x.date >= addDays(date, -7) && f(x) > 0) return f(x); } return null; };
  const list = FIELDS.filter(([, , , f]) => f(w) > 0);
  const diff = ([k, , , f]) => { const p = prev(f), v = f(w); if (!p || k === "steps") return ""; const d = v - p; return k === "sleepSecs" ? `${d < 0 ? "−" : "+"}${hm(Math.abs(d))}` : sgn(d, k === "weight" ? 1 : 0); };
  return `<section class="card"><h2>Wellness</h2>${list.length ? `<div class="tiles">${list.map(x => `<div class="tile"><span>${x[1]}</span><b>${x[4](x[3](w))}${x[2] ? `<small>${x[2]}</small>` : ""}</b><em>${diff(x) ? `zmiana ${diff(x)}` : "&nbsp;"}</em></div>`).join("")}</div>` : `<p class="small muted">Brak pomiarów z tego dnia w Intervals.</p>`}</section>`;
}
function surveyCard(w, date) {
  const d = drafts[date] || {}, answered = surveyAvg(w) !== null, open = editing === date || (!answered && date === todayISO()) || Object.keys(d).length;
  if (!open) return `<section class="card"><div class="between"><h2>Ankieta</h2><button class="btn" data-survey="edit" type="button">${answered ? "Zmień" : "Wypełnij"}</button></div>
    ${answered ? `<dl class="answers">${SURVEY_KEYS.filter(k => w[k] > 0).map(k => `<div><dt>${SURVEY[k][0]}</dt><dd class="q${w[k]}">${SURVEY[k][1][w[k] - 1] || w[k]}</dd></div>`).join("")}</dl>` : `<p class="small muted">Nie wypełniono.</p>`}${w.comments ? `<p class="coach pre">${esc(w.comments)}</p>` : ""}</section>`;
  return `<section class="card" id="survey"><h2>Ankieta</h2>${SURVEY_KEYS.map(k => `<div class="q" role="group" aria-label="${SURVEY[k][0]}"><span>${SURVEY[k][0]}</span><div class="seg">${SURVEY[k][1].map((t, i) => `<button type="button" data-q="${k}" data-v="${i + 1}" aria-pressed="${(d[k] ?? w[k]) === i + 1}">${t}</button>`).join("")}</div></div>`).join("")}
    <label>Waga (kg)<input id="svWeight" inputmode="decimal" autocomplete="off" value="${esc(d.weight ?? (w.weight ? fmt(w.weight, 1) : ""))}"></label>
    <label>Komentarz do dnia<textarea id="svComment" rows="2" placeholder="Samopoczucie, ból, choroba, podróż">${esc(d.comments ?? w.comments ?? "")}</textarea></label>
    <div class="row"><button class="btn primary" data-survey="save" type="button"${saving ? " disabled" : ""}>${saving ? "Zapisywanie…" : "Zapisz w Intervals"}</button>${answered || editing === date ? `<button class="btn" data-survey="cancel" type="button">Anuluj</button>` : ""}</div></section>`;
}
// Usuwa ze szkicu to, co wysłano; zostaje to, co dopisano w trakcie wysyłania
export const dropSent = (d, sent) => Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== sent[k]));
// Zmienione pola ankiety albo { error }
export function surveyChanges(d, w) {
  const out = {};
  SURVEY_KEYS.forEach(k => { if (d[k] && d[k] !== w[k]) out[k] = d[k]; });
  if (d.comments !== undefined && d.comments.trim() !== (w.comments || "").trim()) out.comments = d.comments.trim();
  if (d.weight !== undefined && String(d.weight).trim() && d.weight !== (w.weight ? fmt(w.weight, 1) : "")) {
    const v = num(d.weight); if (!(v >= 30 && v <= 200)) return { error: "Sprawdź wagę: zakres 30-200 kg." };
    out.weight = v;
  }
  return out;
}

export function renderDay(el, date, { toast, rerender }) {
  const today = todayISO(), v = dayView(S.cache, date, today), w = S.cache.wellness.find(x => x.date === date) || {}, past = date <= today;
  el.innerHTML = strip(date, today)
    + v.states.map(s => `<p class="banner">${s}</p>`).join("")
    + (past ? readyCard(date, today) : "")
    + (v.items.length ? v.items.map(itemCard).join("") : `<section class="card"><h2>${past && date !== today ? "Bez treningu" : "Dzień bez treningu w planie"}</h2><p class="small muted">Zmiany w kalendarzu Intervals pojawią się tu po odświeżeniu.</p></section>`)
    + (past ? wellnessCard(w, date) + surveyCard(w, date) : "")
    + v.notes.map(n => `<section class="card"><details><summary>${esc(n.name || "Notatka")}</summary><div class="coach">${md(n.description)}</div></details></section>`).join("");
  el.querySelectorAll("[data-steps]").forEach(x => drawSteps(x, S.cache.events.find(e => String(e.id) === x.dataset.steps), S.cache.athlete, 56));

  const draft = () => drafts[date] = drafts[date] || {};
  el.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { draft()[b.dataset.q] = +b.dataset.v; b.parentNode.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); });
  const wi = el.querySelector("#svWeight"), ci = el.querySelector("#svComment");
  if (wi) wi.oninput = () => { draft().weight = wi.value; };
  if (ci) ci.oninput = () => { draft().comments = ci.value; };
  el.querySelectorAll("[data-survey]").forEach(b => b.onclick = async () => {
    const a = b.dataset.survey;
    if (a === "edit") { editing = date; return rerender(); }
    if (a === "cancel") { editing = null; delete drafts[date]; return rerender(); }
    if (saving) return;
    const sent = { ...drafts[date] }, ch = surveyChanges(sent, S.cache.wellness.find(x => x.date === date) || {}); // bieżący wpis, nie z chwili rysowania
    if (ch.error) return toast(ch.error, true);
    if (!Object.keys(ch).length) return toast("Nic nie zmieniono.");
    const ep = S.epoch; saving = true; b.disabled = true; b.textContent = "Zapisywanie…";
    try { 
      await saveWellness(date, ch);
      const rest = dropSent(drafts[date] || {}, sent), more = Object.keys(rest).length > 0;
      if (more) drafts[date] = rest; else { delete drafts[date]; editing = null; }
      toast(more ? "Ankieta zapisana. Późniejsze zmiany czekają na zapis." : S.demo ? "Pokaz: ankieta zapisana tylko tutaj." : "Ankieta zapisana w Intervals.");
    }
    catch (e) { toast(errText(e), true); }
    saving = false;
    if (S.epoch !== ep) return; // w trakcie wylogowano: nie ruszamy ekranu logowania
    if (drafts[date] && (document.activeElement === wi || document.activeElement === ci)) { b.disabled = false; b.textContent = "Zapisz w Intervals"; return; } // pisze dalej
    rerender();
  });
}
export const forgetDrafts = () => { Object.keys(drafts).forEach(k => delete drafts[k]); editing = null; };
