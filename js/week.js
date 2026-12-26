// Widok Tydzień: plan i wykonanie, obciążenie dni, strefy, lista dni.
import { S } from "./store.js";
import { esc, fmt, sgn, hm, todayISO, addDays, daysBetween, mondayOf, dnum, dlong, DOW, DOWL, parseD } from "./util.js";
import { weekView, itemStatus, sportName, formZone, zoneTimes } from "./model.js";
import { barChart, zoneBars, zoneStripe } from "./charts.js";
import { sportIcon, drawSteps } from "./workout.js";
import { HISTORY } from "./api.js";

const LABEL = { good: "zgodnie z planem", warn: "częściowo zgodny z planem", bad: "odbiega od planu", miss: "niewykonany", plan: "zaplanowany", extra: "poza planem" };
const pc = (a, b) => b > 0 ? Math.min(100, a / b * 100) : 0;
function eventCard(i, date) {
  const done = i.state === "done" || i.state === "extra", x = done ? i.act : i.ev, st = itemStatus(i), z = done && !i.act.blocked ? zoneTimes(i.act) : null;
  const meta = [x.moving_time > 0 && hm(x.moving_time), x.icu_training_load > 0 && `obc. ${Math.round(x.icu_training_load)}`].filter(Boolean).join(" · ");
  const mini = z ? zoneStripe(z.secs) : !done && i.ev.workout_doc?.steps?.length ? `<div data-steps="${esc(i.ev.id)}"></div>` : "";
  return `<a class="ev s-${st}" title="${LABEL[st]}" href="${done && !i.act.blocked ? `#/trening/${encodeURIComponent(i.act.id)}` : `#/dzien/${date}`}">${sportIcon(x.type)}<b>${esc(x.name || i.ev?.name || sportName(x.type))}</b><em>${meta}</em><span class="sr">${LABEL[st]}</span>${mini ? `<div class="mini">${mini}</div>` : ""}</a>`;
}
export function renderWeek(el, date) {
  const today = todayISO(), mon = mondayOf(date), w = weekView(S.cache, mon, today), prev = addDays(mon, -7), next = addDays(mon, 7), sun = addDays(mon, 6);
  const okP = daysBetween(prev, today) <= HISTORY.activities, okN = daysBetween(today, next) <= HISTORY.ahead, cur = mon === mondayOf(today);
  const sum = (k, a, b, t) => `<div class="tile"><span>${k}</span><b>${a}</b><em>${b ? `z ${b}` : "bez planu"}</em><u><i style="width:${t}%"></i></u></div>`;
  const last = S.cache.wellness.filter(x => x.date >= mon && x.date <= sun && x.ctl > 0).at(-1), form = last ? last.ctl - last.atl : NaN;
  el.innerHTML = `<div class="nav"><a class="btn icon${okP ? "" : " off"}" ${okP ? `href="#/tydzien/${prev}"` : ""} aria-label="Poprzedni tydzień">‹</a><h1>${cur ? "Ten tydzień" : "Tydzień"}<small>${dnum(mon)} – ${dnum(sun)}</small></h1><a class="btn icon${okN ? "" : " off"}" ${okN ? `href="#/tydzien/${next}"` : ""} aria-label="Następny tydzień">›</a></div>
    <section class="card"><div class="tiles">${sum("Czas", hm(w.done.secs), w.plan.secs ? hm(w.plan.secs) : "", pc(w.done.secs, w.plan.secs))}${sum("Obciążenie", fmt(w.done.load), w.plan.load ? fmt(w.plan.load) : "", pc(w.done.load, w.plan.load))}${sum("Z planu", w.plan.nDone, w.plan.n || "", pc(w.plan.nDone, w.plan.n))}</div>
      <p class="small muted">${[w.done.dist > 0 && `${fmt(w.done.dist / 1000)} km`, last && `fitness ${fmt(last.ctl)}`, last && `zmęczenie ${fmt(last.atl)}`, last && `forma ${sgn(form)} (${formZone(form)?.name || "brak danych"})`].filter(Boolean).join(" · ")}</p></section>
    <section class="card cal">${w.days.map(d => `<div class="day${d.date === today ? " now" : ""}"><a class="dw" href="#/dzien/${d.date}" aria-label="${dlong(d.date)}">${DOW[parseD(d.date).getDay()]}<b>${parseD(d.date).getDate()}</b></a><div class="evs">${d.states.map(s => `<span class="chip warn">${s}</span>`).join("")}${d.items.length ? d.items.map(i => eventCard(i, d.date)).join("") : `<span class="rest">wolne</span>`}</div></div>`).join("")}</section>
    <section class="card"><h2>Obciążenie dni</h2><div id="wk"></div><div class="legend"><span><i class="sq" style="background:var(--acc);opacity:1"></i>wykonanie</span><span><i class="sq" style="background:var(--soft);border:1px solid var(--none);opacity:1"></i>plan</span></div></section>
    ${w.zones ? `<section class="card"><h2>Czas w strefach</h2>${zoneBars(w.zones.secs, hm)}<p class="small muted">Rower według mocy, bieg według tempa, pozostałe według tętna.</p></section>` : ""}
    ${w.done.n ? `<section class="card"><h2>Dyscypliny</h2>${sports(w.done)}</section>` : ""}`;
  el.querySelectorAll("[data-steps]").forEach(x => drawSteps(x, S.cache.events.find(e => String(e.id) === x.dataset.steps), S.cache.athlete, 22));
  barChart(el.querySelector("#wk"), { label: "Obciążenie treningowe w dniach tygodnia, plan i wykonanie", height: 120, yText: v => fmt(v), onPick: i => { location.hash = `#/dzien/${w.days[i].date}`; },
    bars: w.days.map(d => ({ label: DOW[parseD(d.date).getDay()], strong: d.date === today, value: d.done, ghost: d.plan, tip: { title: `${DOWL[parseD(d.date).getDay()]}, ${dlong(d.date)}`, rows: [{ name: "wykonanie", color: "var(--acc)", text: fmt(d.done) }, { name: "plan", text: fmt(d.plan) }] } })) });
}
export const sports = t => `<div class="scroll"><table><thead><tr><th>Sport</th><th>Liczba</th><th>Czas</th><th>Dystans</th><th>Obciążenie</th></tr></thead><tbody>${Object.entries(t.sports).sort((a, b) => b[1].secs - a[1].secs).map(([k, s]) => `<tr><td>${esc(k)}</td><td>${s.n}</td><td>${hm(s.secs)}</td><td>${s.dist > 0 ? `${fmt(s.dist / 1000)} km` : "–"}</td><td>${fmt(s.load)}</td></tr>`).join("")}</tbody></table></div>`;
