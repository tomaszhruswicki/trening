// Widok wykonanego treningu: liczby, plan, przebieg, strefy, odcinki, ocena, komentarze.
import { S } from "./store.js";
import { esc, fmt, hm, clock, pace, dlong, dayName, timeTicks } from "./util.js";
import { kindOf, sportName, trace, rangeStats, zoneTimes, sportSettings, zoneColor, itemStatus } from "./model.js";
import { lineChart, zoneBars, chartView, zoomBar, brush, paceTicks } from "./charts.js";
import { planBody, actStats, tiles, complianceChip, planTable, sportIcon, drawSteps, coachBlock, FEEL } from "./workout.js";
import { getActivity, getIntervals, getStreams, getMessages, sendMessage, rateActivity, errText } from "./api.js";

let token = 0;
const drafts = {}, sending = new Set(); // sending: treningi z komentarzem w trakcie wysyłania
// Tekst dopisany w trakcie wysyłania zostaje w polu
export const leftover = (value, sent) => { const v = value.trim(); return v.startsWith(sent) ? v.slice(sent.length).trim() : v; };
export const forgetDrafts = () => Object.keys(drafts).forEach(k => delete drafts[k]);

const when = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleString("pl-PL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); };

export function renderActivity(el, id, { toast }) {
  const mine = ++token, a = S.cache.activities.find(x => x.id === id), alive = () => mine === token && el.isConnected && el.querySelector("#act");
  const back = `<div class="nav"><button class="btn icon" id="back" type="button" aria-label="Wróć">‹</button><h1>${a ? sportName(a.type, a.trainer) : "Trening"}<small>${a ? `${dayName(a.date)}, ${dlong(a.date)}` : ""}</small></h1><span class="btn icon off"></span></div>`;
  if (!a) { el.innerHTML = back + `<section class="card"><p>Nie ma tego treningu w pobranych danych.</p></section>`; bindBack(); return; }
  const run = kindOf(a.type) === "run", ev = a.paired_event_id ? S.cache.events.find(e => String(e.id) === String(a.paired_event_id)) : null, z = zoneTimes(a);
  el.innerHTML = `<div id="act" class="view">${back}
    <section class="card wo s-${itemStatus(ev ? { ev, act: a, state: "done" } : { act: a, state: "extra" })}"><div class="wh">${sportIcon(a.type)}<h2>${esc(a.name || "Trening")}</h2>${complianceChip(ev, a)}</div><div id="stats">${tiles(actStats(a, run))}</div></section>
    <section class="card" id="traceCard"><h2>Przebieg</h2><div id="trace"><p class="empty">Pobieranie…</p></div></section>
    ${z ? `<section class="card"><h2>Czas w strefach <small>${z.kind}</small></h2>${zoneBars(z.secs, clock)}</section>` : ""}
    <section class="card" id="lapsCard" hidden><h2>Odcinki<small>dotknij, żeby przybliżyć</small></h2><div id="laps"></div></section>
    ${ev ? `<section class="card"><h2>Plan i wykonanie</h2>${planTable(ev, a)}${planBody(ev, S.cache.athlete)}</section>` : ""}
    <section class="card"><h2>Twoja ocena</h2><div role="group" aria-label="Ciężkość RPE"><h3>Ciężkość (RPE 1-10)</h3><div class="seg rpe">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rpe="${i + 1}" aria-pressed="${a.icu_rpe === i + 1}">${i + 1}</button>`).join("")}</div></div>
      <div role="group" aria-label="Odczucie"><h3>Odczucie</h3><div class="seg feel">${[1, 2, 3, 4, 5].map(f => `<button type="button" data-feel="${f}" aria-pressed="${a.feel === f}">${FEEL[f]}</button>`).join("")}</div></div><p class="small muted">Zapisuje się w Intervals od razu po dotknięciu.</p></section>
    <section class="card"><h2>Komentarze</h2><div id="msgs"><p class="empty">Pobieranie…</p></div>
      <label class="sr" for="msg">Nowy komentarz</label><textarea id="msg" data-id="${esc(id)}" rows="2" placeholder="Dodaj komentarz do treningu">${esc(drafts[id] || "")}</textarea><div class="row"><button class="btn primary" id="send" type="button">Wyślij</button><span class="small muted">Widoczny dla osób, które widzą ten trening w Intervals.</span></div></section></div>`;
  bindBack();
  const q = s => el.querySelector(s); let view = null; // wspólny zakres czasu wykresów
  if (ev) el.querySelectorAll("[data-steps]").forEach(x => drawSteps(x, ev, S.cache.athlete, 56));

  function bindBack() { el.querySelector("#back").onclick = () => history.length > 1 ? history.back() : (location.hash = a ? `#/dzien/${a.date}` : "#/dzien"); }
  const fail = (sel, what) => e => { if (alive()) q(sel).innerHTML = `<p class="empty">${what}: ${esc(errText(e))}</p>`; };

  getActivity(id).then(d => {
    if (!alive() || !d) return;
    const more = [];
    if (d.max_heartrate > 0) more.push(["Tętno maks.", d.max_heartrate, "bpm"]);
    if (!run && d.icu_average_watts > 0) more.push(["Moc śr.", Math.round(d.icu_average_watts), "W"]);
    if (d.icu_intensity > 0) more.push(["IF", Math.round(d.icu_intensity), "%"]);
    if (d.average_cadence > 0) more.push(["Kadencja", Math.round(d.average_cadence * (run ? 2 : 1)), run ? "kr./min" : "obr./min"]);
    if (d.total_elevation_gain > 0) more.push(["Przewyższenie", Math.round(d.total_elevation_gain), "m"]);
    if (d.icu_variability_index > 0) more.push(["VI", fmt(d.icu_variability_index, 2), ""]);
    if (d.icu_efficiency_factor > 0) more.push(["EF", fmt(d.icu_efficiency_factor, 2), ""]);
    if (d.icu_joules > 0) more.push(["Praca", Math.round(d.icu_joules / 1000), "kJ"]);
    if (Number.isFinite(d.decoupling)) more.push(["Dryf", fmt(d.decoupling, 1), "%"]);
    if (d.calories > 0) more.push(["Energia", Math.round(d.calories), "kcal"]);
    q("#stats").innerHTML = tiles([...actStats(a, run), ...more]) + (d.description ? coachBlock(d.description, "Opis z zegarka lub aplikacji") : "");
  }).catch(() => {}); // podstawowe liczby są już na ekranie z listy

  getStreams(id).then(st => {
    if (!alive()) return;
    const box = q("#trace"), has = k => st[k]?.some(v => v > 0), end = st.time?.[st.time.length - 1];
    const ss = sportSettings(S.cache.athlete, a.type), int = v => String(Math.round(v)), zone = (thr, tops) => thr > 0 ? v => zoneColor(v / thr * 100, tops?.length ? tops : undefined) : null; // słupki w kolorach stref
    const defs = [
      has("watts") && { k: "watts", name: "Moc", unit: "W", color: "var(--acc)", y: int, min: 0, height: 190, fill: zone(ss?.ftp, ss?.power_zones), floor: 0 },
      run && has("velocity_smooth") && { k: "velocity_smooth", name: "Tempo", unit: "min/km", color: "var(--pace)", y: pace, height: 170, ticks: paceTicks, floor: 1.2, best: "najszybciej" }, // postoje nie rozciągają osi tempa
      has("heartrate") && { k: "heartrate", name: "Tętno", unit: "bpm", color: "var(--hr)", y: int, height: 160, area: true, floor: 1 },
      has("altitude") && { k: "altitude", name: "Wysokość", unit: "m", color: "var(--alt)", y: int, height: 96, area: true, floor: -Infinity }].filter(Boolean);
    if (!defs.length || !(end > 0)) { box.innerHTML = `<p class="empty">Brak przebiegu dla tego treningu.</p>`; return; }
    view = chartView({ max: Math.round(end), minSpan: 20 });
    box.innerHTML = `<div id="zb"></div><div id="br"></div>${defs.map(d => `<div data-t="${d.k}"></div>`).join("")}<p class="small muted">Rozsuń dwa palce albo dotknij dwa razy, żeby przybliżyć. Średnie dotyczą widocznego fragmentu.</p>`;
    const points = Math.min(400, Math.max(160, box.clientWidth)); let memo = null; // jedno przeliczenie na zmianę zakresu dla wszystkich wykresów
    const part = (x, y) => memo?.x === x && memo.y === y ? memo.t : (memo = { x, y, t: trace(st, points, x, y) }).t;
    zoomBar(q("#zb"), view, v => v.cur !== null ? clock(v.cur) : v.full ? `Całość, ${clock(v.b)}` : `${clock(v.a)} – ${clock(v.b)} (${clock(v.b - v.a)})`);
    const main = trace(st, 240); brush(q("#br"), main[defs[0].k], defs[0].color, view);
    defs.forEach((d, j) => lineChart(q(`[data-t="${d.k}"]`), {
      name: d.name, unit: d.unit, height: d.height, min: d.min, ticks: d.ticks, yText: d.y, label: `${d.name} w czasie treningu`,
      data: (x, y) => { const t = part(x, y), n = t.t.length, last = t.t[n - 1]; return { n, title: i => clock(t.t[i]), xTicks: j === defs.length - 1 || !j ? timeTicks(x, last).map(m => ({ i: (m.s - x) / ((last - x) || 1) * (n - 1), text: m.text })) : [],
        series: [{ name: d.name, color: d.color, fill: d.fill, area: d.area || (d.k === "watts" && !d.fill), width: 1.75, values: t[d.k].map(v => v >= d.floor ? v : null) }] }; },
      readout: (i, p) => {
        if (i !== null) { const v = p.series[0].values[i]; return `<span><b>${Number.isFinite(v) ? d.y(v) : "–"}</b></span>${d.k === "watts" && ss?.ftp > 0 && Number.isFinite(v) ? `<em>${Math.round(v / ss.ftp * 100)}% FTP</em>` : ""}`; }
        const s = rangeStats(st, d.k, view.a, view.b, d.floor); return s ? `<span>śr. <b>${d.y(s.avg)}</b></span><span>${d.best || "maks."} <b>${d.y(s.max)}</b></span>` : "";
      },
    }, view));
  }).catch(fail("#trace", "Nie udało się pobrać przebiegu"));

  getIntervals(id).then(l => {
    if (!alive()) return;
    const work = l.filter(x => x.type === "WORK"), list = work.length ? work : l;
    if (list.length < 2) return;
    const pw = list.some(x => x.average_watts > 0) && !run, sp = run && list.some(x => x.average_speed > 0), set = sportSettings(S.cache.athlete, a.type), ftp = set?.ftp;
    q("#lapsCard").hidden = false;
    q("#laps").innerHTML = `<div class="scroll"><table><thead><tr><th>#</th><th>Czas</th>${pw ? `<th>Moc</th>${ftp ? "<th>% FTP</th>" : ""}` : ""}${sp ? "<th>Tempo</th>" : ""}<th>Tętno</th></tr></thead><tbody>${list.slice(0, 60).map((x, i) => `<tr data-lap="${i}"><td>${i + 1}</td><td>${clock(x.moving_time || x.elapsed_time || 0)}</td>${pw ? `<td>${x.average_watts > 0 ? Math.round(x.average_watts) + " W" : "–"}</td>${ftp ? `<td>${x.average_watts > 0 ? `<i class="dotz" style="background:${zoneColor(x.average_watts / ftp * 100, set.power_zones?.length ? set.power_zones : undefined)}"></i>${Math.round(x.average_watts / ftp * 100)}%` : "–"}</td>` : ""}` : ""}${sp ? `<td>${pace(x.average_speed)}</td>` : ""}<td>${x.average_heartrate > 0 ? Math.round(x.average_heartrate) : "–"}</td></tr>`).join("")}</tbody></table></div>`;
    // Dotknięcie odcinka przybliża go na wykresach
    el.querySelectorAll("[data-lap]").forEach(r => r.onclick = () => {
      const x = list[+r.dataset.lap], len = x.elapsed_time || x.moving_time; if (!view || !Number.isFinite(x.start_time) || !(len > 0)) return;
      view.set(x.start_time - len * 0.15, x.start_time + len * 1.15); el.querySelectorAll("[data-lap]").forEach(n => n.classList.toggle("on", n === r));
      const { a, b } = view; view.sub(r.closest("table"), () => { if (view.a !== a || view.b !== b) r.classList.remove("on"); }); // inny zakres = odcinek przestaje być zaznaczony
      q("#traceCard").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }).catch(() => {}); // karta odcinków zostaje ukryta

  const showMsgs = l => { q("#msgs").innerHTML = l.length ? l.map(m => `<div class="msg"><div><b>${esc(m.name || "Intervals")}</b> <span class="muted small">${esc(when(m.created))}</span></div><p>${esc(m.content)}</p></div>`).join("") : `<p class="empty">Brak komentarzy.</p>`; };
  const loadMsgs = () => getMessages(id).then(l => { if (alive()) showMsgs(l); }).catch(fail("#msgs", "Nie udało się pobrać komentarzy"));
  loadMsgs();
  q("#msg").oninput = e => { drafts[id] = e.target.value; };
  q("#send").onclick = async e => {
    const b = e.currentTarget, text = q("#msg").value.trim(); if (!text || sending.has(id)) return;
    b.disabled = true; sending.add(id);
    try { 
      await sendMessage(id, text);
      const rest = leftover(drafts[id] || "", text); if (rest) drafts[id] = rest; else delete drafts[id];
      const box = document.querySelector("#msg"); if (box?.dataset.id === id) box.value = rest; // także po wyjściu i powrocie
      if (alive()) await loadMsgs();
      toast("Komentarz wysłany."); }
    catch (err) { toast(errText(err), true); }
    sending.delete(id); b.disabled = false;
  };
  const rate = (attr, field) => el.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = async () => {
    const all = [...b.parentNode.children], v = +b.dataset[attr]; const now = S.cache.activities.find(x => x.id === id) || a; if (all[0].disabled || now[field] === v) return;
    const mark = x => all.forEach(n => n.setAttribute("aria-pressed", +n.dataset[attr] === x)), old = now[field];
    all.forEach(n => { n.disabled = true; }); mark(v);
    try { await rateActivity(id, { [field]: v }); toast("Ocena zapisana."); } catch (err) { mark(old); toast(errText(err), true); }
    all.forEach(n => { n.disabled = false; });
  });
  rate("rpe", "icu_rpe"); rate("feel", "feel");
}
