import test from "node:test"; import assert from "node:assert/strict";
import { clampView, chartView, edgeRange, paceTicks } from "../js/charts.js"; import { extraStats } from "../js/workout.js"; import * as M from "../js/model.js"; import * as U from "../js/util.js";

const ath = { sportSettings: [{ types: ["Ride"], ftp: 250, lthr: 160, max_hr: 180, power_zones: [55, 75, 90, 105, 120, 150, 999], hr_zones: [130, 144, 150, 160] }, { types: ["Run"], threshold_pace: 4, pace_zones: [77, 88, 95, 100, 103, 111, 999] }] };
const ride = ath.sportSettings[0], run = ath.sportSettings[1];

test("daty: poniedziałek, zmiana czasu, walidacja", () => {
  assert.equal(U.mondayOf("2026-12-27"), "2026-12-21"); assert.equal(U.mondayOf("2026-12-21"), "2026-12-21");
  assert.equal(U.addDays("2026-03-28", 2), "2026-03-30"); assert.equal(U.addDays("2026-10-24", 2), "2026-10-26");
  assert.equal(U.isDate("2026-02-30"), false); assert.equal(U.isDate("2026-02-28"), true);
  assert.equal(U.hm(5400), "1:30"); assert.equal(U.clock(3725), "1:02:05"); assert.equal(U.pace(4), "4:10"); assert.equal(U.sgn(-0.2), "0"); assert.equal(U.sgn(-3), "−3");
});
test("dzień: parowanie tylko z Intervals, stany treningów", () => {
  const ev = (id, date, x = {}) => ({ id, date, category: "WORKOUT", start_date_local: date + "T00:00:00", end_date_local: U.addDays(date, 1) + "T00:00:00", ...x });
  const act = (id, date, p) => ({ id, date, start_date_local: date + "T10:00:00", paired_event_id: p });
  const c = { events: [ev(1, "2026-12-20"), ev(2, "2026-12-20"), ev(3, "2026-12-20"), ev(4, "2026-12-26"), ev(5, "2026-12-19", { category: "SICK", end_date_local: "2026-12-21T00:00:00" })], activities: [act("a", "2026-12-20", 1), act("b", "2026-12-21", 2), act("c", "2026-12-20")] };
  const v = M.dayView(c, "2026-12-20", "2026-12-26");
  assert.deepEqual(v.items.map(i => i.state), ["done", "elsewhere", "missed", "extra"]); assert.deepEqual(v.states, ["Choroba"]);
  assert.deepEqual(M.dayView(c, "2026-12-21", "2026-12-26").states, []); // koniec choroby wyłącznie
  assert.deepEqual(M.dayView(c, "2026-12-21", "2026-12-26").items.map(i => i.state), ["extra"]);
  assert.equal(M.dayView(c, "2026-12-26", "2026-12-26").items[0].state, "planned");
});
test("realizacja: obciążenie, bez niego czas", () => {
  assert.equal(M.compliance({ icu_training_load: 100 }, { icu_training_load: 80 }).key, "good");
  assert.equal(M.compliance({ icu_training_load: 100 }, { icu_training_load: 60 }).key, "warn");
  assert.equal(M.compliance({ moving_time: 3600 }, { moving_time: 9000 }).key, "bad");
  assert.equal(M.compliance({}, { moving_time: 1 }), null);
});
test("kroki: jednostki, powtórzenia, rampa, dystans", () => {
  const f = M.flatSteps({ steps: [{ duration: 600, ramp: true, power: { start: 50, end: 70, units: "%ftp" } }, { reps: 3, steps: [{ duration: 60, power: { value: 300, units: "w" } }, { duration: 60, power: { value: 2, units: "power_zone" } }] }, { duration: 60 }] }, ride);
  assert.equal(f.length, 8); assert.deepEqual(f[0].target.ramp, [50, 70]); assert.equal(f[1].target.pct, 120); assert.equal(f[1].target.hi, 300);
  assert.deepEqual([f[2].target.pct, f[2].target.lo, f[2].target.hi], [65, 137.5, 187.5]); assert.equal(f[7].target, null);
  assert.equal(M.stepTarget({ hr: { value: 90, units: "%lthr" } }, ride).hi, 144); assert.equal(M.stepTarget({ hr: { value: 80, units: "%max_hr" } }, ride).hi, 144);
  const k = M.flatSteps({ steps: [{ distance: 1000, pace: { value: 100, units: "%pace" } }] }, run); assert.equal(k[0].secs, 250); assert.equal(k[0].target.hi, 4);
  assert.deepEqual(M.stepTarget({ power: { value: 150, units: "w" } }, {}), { pct: null, eq: null, lo: 150, hi: 150, unit: "W" });
  assert.equal(M.flatSteps(undefined, null).length, 0);
});
test("opis trenera bez linii kroków", () => {
  const e = { description: "Spokojnie na początku.\n\nMain 3x\n- 12m 98%\n- 5m 55%\n\nJedz od startu.", workout_doc: { steps: [{ duration: 1 }] } };
  assert.equal(M.coachText(e), "Spokojnie na początku.\n\nJedz od startu."); assert.equal(M.coachText({ description: "- przysiad 4x6" }), "- przysiad 4x6");
});
test("strefy: rower moc bez SS, bieg tempo, rezerwowo tętno", () => {
  assert.deepEqual(M.zoneTimes({ type: "Ride", icu_zone_times: [{ id: "Z1", secs: 10 }, { id: "Z2", secs: 5 }, { id: "SS", secs: 9 }] }), { kind: "moc", secs: [10, 5] });
  assert.equal(M.zoneTimes({ type: "Run", pace_zone_times: [1, 2], icu_hr_zone_times: [3] }).kind, "tempo"); assert.equal(M.zoneTimes({ type: "Ride", icu_zone_times: [], icu_hr_zone_times: [3] }).kind, "tętno"); assert.equal(M.zoneTimes({ type: "Ride" }), null);
});
test("przebieg: średnie w przedziałach, krótka luka łączona, długa zostaje", () => {
  const t = M.trace({ time: [0, 1, 2, 3, 10, 100], watts: [100, 100, 200, 200, 200, 300], heartrate: [0, 0, 0, 0, 0, 0] }, 100);
  assert.equal(t.watts[0], 100); assert.equal(t.watts[6], 200); assert.equal(t.watts[50], null); assert.equal(t.watts[100], 300); assert.equal(t.heartrate, undefined); assert.equal(M.trace({}), null);
});
test("cel w strefie tętna i tempa: kolor i wysokość jak ta sama strefa mocy", () => {
  const h = M.stepTarget({ hr: { value: 2, units: "hr_zone" } }, ride); assert.deepEqual([h.lo, h.hi], [130, 144]); assert.ok(h.eq > 55 && h.eq <= 75, String(h.eq));
  const p = M.stepTarget({ pace: { value: 82, units: "%pace" } }, run); assert.equal(p.pct, 82); assert.ok(p.eq > 55 && p.eq <= 75);
  assert.equal(M.stepTarget({ power: { value: 82, units: "%ftp" } }, ride).eq, 82); assert.equal(M.powerEquiv(300, run.pace_zones), 150);
});
test("opis Markdown: formatowanie działa, HTML i złe linki nie", () => {
  assert.equal(U.md("## A\n**b** [x](https://movementcare.pl/tipy)\n- c"), '<p><strong class="mh">A</strong><b>b</b> <a href="https://movementcare.pl/tipy" target="_blank" rel="noopener noreferrer">x</a><br>• c</p>');
  const z = U.md('<img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](https://a"onclick=1)'); assert.doesNotMatch(z, /<img|<a [^>]*javascript|href="[^"]*"onclick/);
});

test("trening z planu z innego dnia nie jest poza planem", () => {
  const c = { activities: [{ id: "1", date: "2026-01-02", start_date_local: "2026-01-02T10:00:00", paired_event_id: 5 }], events: [{ id: 5, date: "2026-01-01", start_date_local: "2026-01-01T00:00:00", category: "WORKOUT", type: "Ride" }] };
  assert.equal(M.dayView(c, "2026-01-02", "2026-01-03").items[0].from, "2026-01-01");
});
test("strefy: numer i kolor, własne granice, wartości skrajne", () => {
  assert.equal(M.zoneIndex(55), 0); assert.equal(M.zoneIndex(70), 1); assert.equal(M.zoneIndex(300), 6); assert.equal(M.zoneIndex(100, [60, 90, 999]), 2);
  assert.equal(M.zoneColor(70), M.ZCOL[1]); assert.equal(M.zoneColor(NaN), null);
});
test("strefy formy: granice i brak danych", () => {
  assert.deepEqual([-31, -30, -10, 4.9, 5, 20, 60].map(f => M.formZone(f).key), ["risk", "opt", "grey", "grey", "fresh", "trans", "trans"]); assert.equal(M.formZone(NaN), null);
});
test("kolor realizacji pozycji kalendarza", () => {
  const ev = { icu_training_load: 100 }, act = l => ({ icu_training_load: l });
  assert.deepEqual([{ ev, state: "planned" }, { ev, state: "missed" }, { ev, act: act(100), state: "done" }, { ev, act: act(60), state: "done" }, { ev, act: act(20), state: "done" }, { act: act(5), state: "extra" }, { act: act(5), state: "extra", from: "2026-01-01" }].map(M.itemStatus), ["plan", "miss", "good", "warn", "bad", "extra", "good"]);
});
test("trening z planu z innego dnia: ten sam kolor w obu dniach", () => {
  const c = { activities: [{ id: "1", date: "2026-01-02", start_date_local: "2026-01-02T10:00:00", paired_event_id: 5, icu_training_load: 20 }], events: [{ id: 5, date: "2026-01-01", start_date_local: "2026-01-01T00:00:00", category: "WORKOUT", type: "Ride", icu_training_load: 100 }] };
  assert.deepEqual(["2026-01-01", "2026-01-02"].map(d => M.itemStatus(M.dayView(c, d, "2026-01-03").items[0])), ["bad", "bad"]);
});
test("liczby poza tabelą planu nie giną przy brakujących polach", () => {
  const k = (a, run) => extraStats(a, run).map(x => x[0]);
  assert.deepEqual(k({ moving_time: 3000, icu_training_load: 30, average_heartrate: 110 }), ["Tętno śr."]);
  assert.deepEqual(k({ moving_time: 3000, icu_training_load: 30, icu_weighted_avg_watts: 200, average_heartrate: 140 }), ["Moc NP", "Tętno śr."]);
  assert.deepEqual(k({ moving_time: 3000, distance: 9000, average_speed: 3 }, true), ["Tempo"]);
});
test("zakres wykresu: granice, najmniejszy fragment, przesuwanie bez zmiany szerokości", () => {
  assert.deepEqual(clampView(-50, 50, 0, 1000, 20), [0, 100]); assert.deepEqual(clampView(950, 1050, 0, 1000, 20), [900, 1000]);
  assert.deepEqual(clampView(500, 502, 0, 1000, 20), [491, 511]); assert.deepEqual(clampView(-500, 5000, 0, 1000, 20), [0, 1000]);
  globalThis.requestAnimationFrame = () => 1;
  const v = chartView({ max: 1000, minSpan: 20 }); assert.equal(v.full, true); v.zoom(0.5, 800); assert.deepEqual([v.a, v.b], [400, 900]); assert.equal(v.full, false);
  v.pan(300); assert.deepEqual([v.a, v.b], [500, 1000]); v.zoom(4); assert.equal(v.full, true); v.at(5000); assert.equal(v.cur, 1000); v.set(0, 100); assert.equal(v.cur, null);
});
test("przybliżony przebieg ma większą dokładność, średnia liczona z surowych danych", () => {
  const time = Array.from({ length: 3601 }, (_, i) => i), st = { time, watts: time.map(i => i >= 600 && i < 660 ? 300 : 100) };
  assert.equal(M.trace(st, 60).t.length, 61); const z = M.trace(st, 60, 600, 660); assert.equal(z.t[0], 600); assert.equal(z.t.length, 61); assert.equal(z.watts[0], 300); assert.equal(z.watts[60], 100);
  assert.deepEqual(M.rangeStats(st, "watts", 600, 659), { avg: 300, max: 300 }); assert.equal(M.rangeStats(st, "watts", 9000, 9100), null);
  assert.equal(M.rangeStats({ time: [0, 1, 2], heartrate: [0, 100, 120] }, "heartrate", 0, 2, 1).avg, 110);
});
test("podziałki: czas, dni i okrągłe tempo", () => {
  assert.deepEqual(U.timeTicks(0, 3600).map(x => x.text), ["0′", "15′", "30′", "45′", "1:00"]); assert.deepEqual(U.timeTicks(610, 640).map(x => x.s), [610, 620, 630, 640]);
  const d = Array.from({ length: 200 }, (_, i) => U.addDays("2025-11-20", i)); assert.deepEqual(U.dayTicks(d, 0, 100).map(x => x.text), ["gru", "2026", "lut"]); assert.equal(U.dayTicks(d, 0, 14).at(-1).i, 14);
  assert.deepEqual(paceTicks(1000 / 350, 1000 / 290).map(v => Math.round(1000 / v)), [360, 330, 300, 270]);
});
test("uchwyt paska: drugi koniec stoi, także za krawędzią osi i przy najmniejszym zakresie", () => {
  const v = chartView({ max: 3600, a: 1200, b: 2400, minSpan: 20 });
  for (const x of [600, -120, -264, -600]) { v.edge("a", x, 2400); assert.equal(v.b, 2400); } assert.equal(v.a, 0);
  for (const x of [2390, 2500, 3000]) { v.edge("a", x, 2400); assert.deepEqual([v.a, v.b], [2380, 2400]); }
  v.set(1200, 2400); for (const x of [3000, 3720, 4000]) { v.edge("b", x, 1200); assert.equal(v.a, 1200); } assert.equal(v.b, 3600);
  v.edge("b", 100, 1200); assert.deepEqual([v.a, v.b], [1200, 1220]); assert.deepEqual(edgeRange("a", 100.5, 2400, 0, 3600, 20), [101, 2400]);
});
test("gładzik: małe ruchy sumują się w widoku dni", () => {
  const v = chartView({ max: 450, a: 409, b: 450, minSpan: 7 }); for (let i = 0; i < 100; i++) v.scroll(-3 / 330 * 41); assert.deepEqual([v.a, v.b], [372, 413]);
  const z = chartView({ max: 450, a: 429, b: 450, minSpan: 7 }); for (let i = 0; i < 50; i++) z.pinch(-1.5 * 0.012, 440); assert.ok(z.b - z.a < 15);
  for (let i = 0; i < 200; i++) z.pinch(-0.02, 440); const s = z.b - z.a; for (let i = 0; i < 10; i++) z.pinch(0.03, 440); assert.ok(z.b - z.a > s); // po dojściu do granicy oddalanie działa od razu
});
