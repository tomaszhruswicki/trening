// Widok Tydzień: plan i wykonanie, obciążenie dni, strefy, lista dni.
import { S } from "./store.js";
import { esc, fmt, hm, todayISO, addDays, daysBetween, mondayOf, dnum, dlong, DOW, DOWL, parseD } from "./util.js";
import { weekView, compliance, sportName } from "./model.js";
import { barChart, zoneBars } from "./charts.js";
import { HISTORY } from "./api.js";

const pc = (a, b) => b > 0 ? Math.min(100, a / b * 100) : 0;
export function renderWeek(el, date) {
  const today = todayISO(), mon = mondayOf(date), w = weekView(S.cache, mon, today), prev = addDays(mon, -7), next = addDays(mon, 7);
  const okP = daysBetween(prev, today) <= HISTORY.activities, okN = daysBetween(today, next) <= HISTORY.ahead, cur = mon === mondayOf(today);
  const line = (k, a, b, t) => `<div class="prog"><span>${k}</span><b>${a}${b ? `<small>z ${b}</small>` : ""}</b><i><u style="width:${t}%"></u></i></div>`;
  el.innerHTML = `<div class="nav"><a class="btn icon${okP ? "" : " off"}" ${okP ? `href="#/tydzien/${prev}"` : ""} aria-label="Poprzedni tydzień">‹</a><h1>${cur ? "Ten tydzień" : "Tydzień"}<small>${dnum(mon)} – ${dnum(addDays(mon, 6))}</small></h1><a class="btn icon${okN ? "" : " off"}" ${okN ? `href="#/tydzien/${next}"` : ""} aria-label="Następny tydzień">›</a></div>
    <section class="card"><h2>Wykonanie</h2>${line("Czas", `${hm(w.done.secs)} h`, w.plan.secs ? `${hm(w.plan.secs)} h` : "", pc(w.done.secs, w.plan.secs))}${line("Obciążenie", fmt(w.done.load), w.plan.load ? fmt(w.plan.load) : "", pc(w.done.load, w.plan.load))}${line("Treningi z planu", w.plan.nDone, w.plan.n || "", pc(w.plan.nDone, w.plan.n))}</section>
    <section class="card"><h2>Obciążenie dni</h2><div id="wk"></div><div class="legend"><span><i style="background:var(--violet)"></i>wykonanie</span><span><i class="gh"></i>plan</span></div></section>
    <section class="card list">${w.days.map(d => `<a href="#/dzien/${d.date}" class="${d.date === today ? "today" : ""}"><span class="dw"><b>${DOW[parseD(d.date).getDay()]}</b>${dnum(d.date)}</span><span class="its">${d.items.length ? d.items.map(i => {
      const x = i.ev || i.act, c = i.state === "done" ? compliance(i.ev, i.act)?.key || "good" : i.state === "elsewhere" || i.state === "extra" ? "good" : i.state === "missed" ? "none" : "plan";
      const secs = i.state === "done" || i.state === "extra" ? i.act.moving_time : i.ev.moving_time;
      return `<span class="it"><i class="st ${c}" title="${{ good: "wykonany", warn: "częściowo zgodny z planem", bad: "odbiega od planu", none: "niewykonany", plan: "zaplanowany" }[c]}"></i><span>${esc(x.name || sportName(x.type))}</span><em>${secs > 0 ? hm(secs) : ""}</em></span>`;
    }).join("") : `<span class="muted">wolne</span>`}${d.states.map(s => `<span class="chip warn">${s}</span>`).join("")}</span></a>`).join("")}</section>
    ${w.zones ? `<section class="card"><h2>Czas w strefach</h2>${zoneBars(w.zones.secs, hm)}<p class="small muted">Rower według mocy, bieg według tempa, pozostałe według tętna.</p></section>` : ""}
    ${w.done.n ? `<section class="card"><h2>Dyscypliny</h2>${sports(w.done)}</section>` : ""}`;
  barChart(el.querySelector("#wk"), { label: "Obciążenie treningowe w dniach tygodnia, plan i wykonanie", yText: v => fmt(v), onPick: i => { location.hash = `#/dzien/${w.days[i].date}`; },
    bars: w.days.map(d => ({ label: DOW[parseD(d.date).getDay()], strong: d.date === today, value: d.done, ghost: d.plan, tip: { title: `${DOWL[parseD(d.date).getDay()]}, ${dlong(d.date)}`, rows: [{ name: "wykonanie", color: "var(--violet)", text: fmt(d.done) }, { name: "plan", text: fmt(d.plan) }] } })) });
}
export const sports = t => `<div class="scroll"><table><thead><tr><th>Sport</th><th>Liczba</th><th>Czas</th><th>Dystans</th><th>Obciążenie</th></tr></thead><tbody>${Object.entries(t.sports).sort((a, b) => b[1].secs - a[1].secs).map(([k, s]) => `<tr><td>${esc(k)}</td><td>${s.n}</td><td>${hm(s.secs)}</td><td>${s.dist > 0 ? `${fmt(s.dist / 1000)} km` : "–"}</td><td>${fmt(s.load)}</td></tr>`).join("")}</tbody></table></div>`;
