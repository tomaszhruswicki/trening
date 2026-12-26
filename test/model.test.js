import test from "node:test"; import assert from "node:assert/strict";
import { extraStats } from "../js/workout.js"; import * as M from "../js/model.js"; import * as U from "../js/util.js";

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
