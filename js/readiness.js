// Gotowość: ta sama metoda i progi co w movementcare360 (js/profile/logic.js, CONFIG.profile). Zmiany tylko równolegle w obu.
// Składowe 0-100, norma zawodnika = 75, wynik = średnia ważona dostępnych. Heurystyka, nie pomiar.
import { addDays, daysBetween } from "./util.js";

export const CFG = {
  baselineDays: 60, recentDays: 7, sleepRecentDays: 3, minBaseline: 14,
  hrv: { bandSd: 0.5, weightToday: 0.3 },
  weights: { hrv: 0.30, rhr: 0.20, sleep: 0.15, load: 0.10, survey: 0.25 },
  load: { optimal: -10, at: 70, upPerPct: 0.5, high: -30, atHigh: 50, downPerPct: 2, minCtl: 20 },
  organism: { keys: ["hrv", "rhr", "survey"], minLow: 2, lowBelow: 50, capBelow: 40, cap: 39 },
  survey: { maxAgeDays: 1, center: 2, minBaseline: 14 },
  scoring: {
    hrvPct: [[-20, 5], [-12, 25], [-5, 52], [0, 75], [5, 92], [10, 100]],
    rhrBpm: [[-4, 100], [-2, 88], [0, 75], [2, 60], [4, 45], [8, 22], [12, 5]],
    sleepH: [[-2.5, 5], [-1.5, 25], [-1, 42], [-0.5, 62], [0, 75], [0.5, 80], [1, 62], [1.5, 35], [2.5, 5]],
    surveyPts: [[-0.5, 95], [0, 75], [0.5, 55], [1, 32], [2, 0]],
  },
  levels: [
    { min: 65, key: "good", word: "Gotowość dobra", text: "Możesz robić mocny trening zgodnie z planem." },
    { min: 40, key: "warn", word: "Gotowość umiarkowana", text: "Trening według planu, z kontrolą odczuć." },
    { min: 0, key: "bad", word: "Gotowość niska", text: "Rozważ lżejszy dzień." },
  ],
};
export const levelOf = score => score === null ? null : CFG.levels.find(l => score >= l.min);

const clamp = v => Math.max(0, Math.min(100, v));
export function meanSd(xs) {
  const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
  return { mean, sd: xs.length > 1 ? Math.sqrt(xs.reduce((s, v) => s + (v - mean) ** 2, 0) / (xs.length - 1)) : 0 };
}
export function anchorScore(x, a) {
  if (!Number.isFinite(x)) return null;
  if (x <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) if (x <= a[i][0]) return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * (x - a[i - 1][0]) / (a[i][0] - a[i - 1][0]);
  return a[a.length - 1][1];
}
const between = (w, from, to, f) => w.filter(x => x.date >= from && x.date <= to && f(x) > 0).map(f);

// Bieżąca średnia z n dni wobec normy z 60 dni przed nimi
function compare(wellness, f, today, recentDays) {
  const rf = addDays(today, -(recentDays - 1));
  const recent = between(wellness, rf, today, f), base = between(wellness, addDays(rf, -CFG.baselineDays), addDays(rf, -1), f);
  if (!recent.length || base.length < CFG.minBaseline) return null;
  return { value: meanSd(recent).mean, base: meanSd(base).mean };
}

// HRV na logarytmie rMSSD: norma i pasmo ± 0,5 SD, średnia 7 dni, pomiar z dziś
export function hrvStatus(wellness, today) {
  const rf = addDays(today, -(CFG.recentDays - 1)), f = x => x.hrv;
  const recent = between(wellness, rf, today, f).map(Math.log), base = between(wellness, addDays(rf, -CFG.baselineDays), addDays(rf, -1), f).map(Math.log);
  if (!recent.length || base.length < CFG.minBaseline) return null;
  const b = meanSd(base), m7 = meanSd(recent).mean, own = wellness.find(x => x.date === today && x.hrv > 0);
  const t = own ? Math.log(own.hrv) : null, pct = v => (Math.exp(v - b.mean) - 1) * 100, h = CFG.hrv.bandSd * b.sd;
  return { base: Math.exp(b.mean), lo: Math.exp(b.mean - h), hi: Math.exp(b.mean + h), mean7: Math.exp(m7), pct7: pct(m7), today: own ? own.hrv : null, pctToday: t === null ? null : pct(t) };
}

export const SURVEY_KEYS = ["fatigue", "soreness", "stress", "mood", "motivation", "sleepQuality"];
export function surveyAvg(w) {
  const v = SURVEY_KEYS.map(k => w[k]).filter(x => x > 0);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}
function surveyNorm(wellness, date) {
  const v = wellness.filter(w => w.date >= addDays(date, -CFG.baselineDays) && w.date < date).map(surveyAvg).filter(x => x !== null).sort((a, b) => a - b);
  if (v.length < CFG.survey.minBaseline) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
function formScore(form) {
  const L = CFG.load;
  if (form >= L.optimal) return clamp(L.at + L.upPerPct * (form - L.optimal));
  if (form >= L.high) return L.at + (L.at - L.atHigh) * (form - L.optimal) / (L.optimal - L.high);
  return clamp(L.atHigh - L.downPerPct * (L.high - form));
}

// wellness: rosnąco po dacie. Zwraca { score, level, components: [{ key, label, score, value, base, skipped }] }
export function readiness(wellness, today) {
  const S = CFG.scoring, comps = [];
  const hs = hrvStatus(wellness, today);
  if (hs) {
    const s7 = anchorScore(hs.pct7, S.hrvPct), wT = CFG.hrv.weightToday;
    comps.push({ key: "hrv", label: "HRV", unit: "ms", value: hs.mean7, base: hs.base, today: hs.today, score: hs.pctToday === null ? s7 : s7 * (1 - wT) + anchorScore(hs.pctToday, S.hrvPct) * wT });
  }
  const rhr = compare(wellness, x => x.restingHR, today, CFG.recentDays);
  if (rhr) comps.push({ key: "rhr", label: "Tętno spoczynkowe", unit: "bpm", ...rhr, score: anchorScore(rhr.value - rhr.base, S.rhrBpm) });
  const sleep = compare(wellness, x => x.sleepSecs / 3600, today, CFG.sleepRecentDays);
  if (sleep) comps.push({ key: "sleep", label: "Sen", unit: "h", ...sleep, score: anchorScore(sleep.value - sleep.base, S.sleepH) });
  const sv = [...wellness].reverse().find(w => w.date <= today && daysBetween(w.date, today) <= CFG.survey.maxAgeDays && surveyAvg(w) !== null);
  if (sv) {
    const value = surveyAvg(sv), n = surveyNorm(wellness, sv.date), base = n === null ? CFG.survey.center : n;
    comps.push({ key: "survey", label: "Ankieta", unit: "/4", value, base, date: sv.date, score: anchorScore(value - base, S.surveyPts) });
  }
  const last = [...wellness].reverse().find(w => w.date <= today && w.ctl > 0 && Number.isFinite(w.atl));
  if (last && last.ctl >= CFG.load.minCtl) {
    const form = (last.ctl - last.atl) / last.ctl * 100;
    comps.push({ key: "load", label: "Forma (obciążenie)", unit: "%", value: form, base: null, score: formScore(form) });
  }
  // Słaby organizm (2 z 3: HRV, tętno, ankieta) wyłącza formę z wyniku, a przy wyraźnie słabych ogranicza wynik do 39
  const O = CFG.organism, org = comps.filter(c => O.keys.includes(c.key));
  const loadOff = org.filter(c => c.score < O.lowBelow).length >= O.minLow, capped = org.filter(c => c.score < O.capBelow).length >= O.minLow;
  comps.forEach(c => { if (loadOff && c.key === "load") c.skipped = true; });
  const used = comps.filter(c => !c.skipped), sum = used.reduce((s, c) => s + CFG.weights[c.key], 0);
  let score = sum > 0 ? used.reduce((s, c) => s + c.score * CFG.weights[c.key], 0) / sum : null;
  if (capped && score !== null) score = Math.min(score, O.cap);
  return { score, level: levelOf(score), components: comps, weight: sum };
}
