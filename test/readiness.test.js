import test from "node:test"; import assert from "node:assert/strict";
import { readiness, hrvStatus, anchorScore, CFG } from "../js/readiness.js"; import { addDays } from "../js/util.js";
import { surveyChanges } from "../js/today.js"; import { rolling } from "../js/model.js";
const T = "2026-12-26", series = f => Array.from({ length: 80 }, (_, i) => ({ date: addDays(T, i - 79), ...f(79 - i) }));

test("wszystko w normie = 75 (forma -10% daje 70)", () => {
  const r = readiness(series(() => ({ hrv: 70, restingHR: 45, sleepSecs: 27000, ctl: 50, atl: 55, fatigue: 2 })), T);
  assert.equal(Math.round(r.score * 10) / 10, 74.5); assert.equal(r.level.key, "good"); assert.equal(r.components.length, 5);
});
test("wagi sumują się do 1, progi rosną", () => { assert.ok(Math.abs(Object.values(CFG.weights).reduce((a, b) => a + b) - 1) < 1e-9); assert.equal(anchorScore(-2.5, CFG.scoring.hrvPct), 63.5); assert.equal(anchorScore(99, CFG.scoring.rhrBpm), 5); });
test("słabe HRV i tętno: forma pominięta, wynik najwyżej 39", () => {
  const r = readiness(series(d => ({ hrv: d < 7 ? 55 : 70, restingHR: d < 7 ? 55 : 45, sleepSecs: 27000, ctl: 50, atl: 30 })), T);
  assert.ok(r.components.find(c => c.key === "load").skipped); assert.ok(r.score <= 39); assert.equal(r.level.key, "bad");
});
test("za mało danych: brak wyniku, brak wyjątku", () => { assert.equal(readiness([], T).score, null); assert.equal(hrvStatus(series(() => ({ hrv: 60 })).slice(-10), T), null); });
test("ankieta starsza niż wczoraj nie wchodzi", () => { assert.equal(readiness([{ date: addDays(T, -2), fatigue: 2 }], T).score, null); assert.equal(readiness([{ date: addDays(T, -1), fatigue: 2 }], T).score, 75); });
test("ankieta: tylko zmienione pola, kontrola wagi", () => {
  const w = { fatigue: 2, weight: 72.4, comments: "ok" };
  assert.deepEqual(surveyChanges({ fatigue: 2, mood: 1, weight: "72,4", comments: "ok " }, w), { mood: 1 });
  assert.deepEqual(surveyChanges({ weight: "71,9", comments: "" }, w), { weight: 71.9, comments: "" });
  assert.ok(surveyChanges({ weight: "7,2" }, w).error); assert.deepEqual(surveyChanges({ weight: "" }, w), {});
});
test("średnia 7 dni od 3 pomiarów", () => { const r = rolling([{ date: "2026-12-01", v: 1 }, { date: "2026-12-02", v: 2 }, { date: "2026-12-03", v: 3 }], w => w.v, "2026-12-02", "2026-12-04"); assert.deepEqual(r.map(x => x.avg), [null, 2, 2]); });
