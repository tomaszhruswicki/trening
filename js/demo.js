// Przykładowe dane (fikcyjny zawodnik) w formacie API Intervals: pokaz bez klucza i testy. Nic nie wychodzi do sieci.
import { todayISO, addDays, parseD } from "./util.js";

const rnd = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const FTP = 270;
const S = (min, p, extra) => ({ duration: min * 60, power: Array.isArray(p) ? { start: p[0], end: p[1], units: "%ftp" } : { value: p, units: "%ftp" }, ...(Array.isArray(p) ? { ramp: true } : {}), ...extra });
const WK = {
  1: null,
  2: { name: "Progi 3 x 12 min", type: "Ride", load: 88, IF: 86, steps: [S(15, [50, 72]), { reps: 3, steps: [S(12, 98), S(5, 55)] }, S(14, 60)], text: "Równa moc od początku, kadencja 85-95. Trzecie powtórzenie tylko przy dobrych odczuciach." },
  3: { name: "Siła ogólna", type: "WeightTraining", load: 35, secs: 3300, text: "Przysiad 4 x 6\nMartwy ciąg rumuński 3 x 8\nWykroki 3 x 10\nDeska bokiem 3 x 40 s" },
  4: { name: "VO2max 5 x 4 min", type: "Ride", load: 92, IF: 88, steps: [S(18, [50, 75]), { reps: 5, steps: [S(4, 114), S(4, 50)] }, S(16, 58)], text: "Pierwsze dwa powtórzenia zachowawczo." },
  5: { name: "Bieg spokojny", type: "Run", load: 42, secs: 2700, steps: [{ duration: 2700, pace: { value: 76, units: "%pace" } }], text: "Tempo konwersacyjne." },
  6: { name: "Długa jazda tlenowa", type: "Ride", load: 168, IF: 70, steps: [S(20, [50, 66]), S(150, 70), { reps: 3, steps: [S(8, 88), S(4, 60)] }, S(14, 55)], text: "Jedzenie od pierwszej godziny, 70-80 g/h." },
  0: { name: "Regeneracja", type: "VirtualRide", load: 28, IF: 56, steps: [S(50, 56)], text: "" },
};
const dur = s => s.reduce((t, x) => t + (x.steps ? x.reps * dur(x.steps) : x.duration), 0);
const flat = s => s.flatMap(x => x.steps ? Array.from({ length: x.reps }, () => flat(x.steps)).flat() : [x]);
const zones = w => { const z = Array(7).fill(0); flat(w.steps).forEach(s => { const p = (s.power || s.pace), v = p.value ?? (p.start + p.end) / 2; z[[55, 75, 90, 105, 120, 150, 999].findIndex(t => v <= t)] += s.duration; }); return z; };

let db = null;
function build() {
  const t = todayISO(), r = rnd(77), events = [], activities = [], wellness = [];
  let ctl = 62, atl = 66;
  for (let i = -450; i <= 28; i++) {
    const d = addDays(t, i), dow = parseD(d).getDay(), w = WK[dow], id = 10000 + i, wk = Math.floor((i + 450) / 7) % 4, f = [0.94, 1.02, 1.1, 0.68][wk];
    const secs = w ? w.secs || dur(w.steps) : 0, skip = i < 0 && r() < 0.07, done = w && i < 0 && !skip;
    if (w && i > -121) events.push({ id, category: "WORKOUT", start_date_local: d + "T00:00:00", end_date_local: addDays(d, 1) + "T00:00:00", name: w.name, type: w.type, description: w.text, moving_time: secs, icu_training_load: w.load, icu_intensity: w.IF, workout_doc: w.steps ? { steps: w.steps } : undefined });
    let load = 0;
    if (done) {
      const k = 0.86 + r() * 0.24; load = Math.round(w.load * k * (i > -121 ? 1 : f));
      if (i > -121) activities.push({ id: "i9" + id, start_date_local: d + (dow % 6 ? "T17:10:00" : "T09:05:00"), type: w.type, name: w.name, paired_event_id: id, moving_time: Math.round(secs * (0.93 + r() * 0.1)), elapsed_time: secs + 200, icu_training_load: load, icu_intensity: w.IF ? w.IF * (0.97 + r() * 0.05) : null,
        icu_average_watts: w.IF && w.type !== "Run" ? Math.round(FTP * w.IF / 100 * 0.92) : null, icu_weighted_avg_watts: w.IF && w.type !== "Run" ? Math.round(FTP * w.IF / 100) : null, average_heartrate: Math.round(118 + (w.IF || 50) * 0.33 + r() * 6), distance: w.type === "Run" ? 8200 : w.type === "WeightTraining" ? 0 : Math.round(secs * 8.6), average_speed: w.type === "Run" ? 3.04 : 8.6, total_elevation_gain: /^Ride/.test(w.type) ? Math.round(secs / 11) : 0,
        calories: Math.round(secs / 3600 * 620), icu_rpe: i < -1 ? Math.min(10, Math.round(w.load / 22) + 2) : null, feel: i < -1 ? 1 + Math.floor(r() * 3) : null, ...(w.steps && w.type !== "Run" ? { icu_zone_times: [...zones(w).map((s, n) => ({ id: "Z" + (n + 1), secs: s })), { id: "SS", secs: 300 }] } : {}), ...(w.type === "Run" ? { pace_zone_times: [400, 2100, 200, 0, 0, 0, 0] } : {}), icu_hr_zone_times: [900, secs * 0.5, secs * 0.2, 300, 120, 0, 0] });
    }
    if (i <= 0) {
      ctl += (load - ctl) / 42; atl += (load - atl) / 7;
      const tired = (atl - ctl) / ctl, sv = x => Math.max(1, Math.min(4, Math.round(x + tired * 1.5 + (r() - 0.5) * 1.3)));
      wellness.push({ id: d, ctl, atl, hrv: Math.round(74 * (1 - tired * 0.16) + (r() - 0.5) * 11), restingHR: Math.round(46 + tired * 6 + (r() - 0.5) * 3), sleepSecs: Math.round((7.4 + (r() - 0.5) * 1.8) * 3600), weight: Math.round((72.4 + Math.sin(i / 60) * 0.9 + (r() - 0.5) * 0.7) * 10) / 10, steps: Math.round(5200 + r() * 6000),
        sportInfo: [{ type: "Ride", eftp: 262 + (i + 450) / 40 + Math.sin(i / 20) * 3 }], ...(i < 0 ? { fatigue: sv(2), soreness: sv(1.9), stress: sv(1.8), mood: sv(1.9), motivation: sv(1.9), sleepQuality: sv(2) } : {}) });
    }
  }
  events.push({ id: 5, category: "NOTE", start_date_local: mondayNote(t) + "T00:00:00", name: "Założenia tygodnia", description: "Dwie mocne jednostki: wtorek i czwartek. Przy słabym śnie przesuń czwartek na piątek." });
  return { events, activities, wellness, messages: {} };
}
const mondayNote = t => addDays(t, -((parseD(t).getDay() + 6) % 7));

function streams(a) {
  const w = Object.values(WK).find(x => x && x.name === a.name), r = rnd(5), n = a.moving_time, s = { time: [], heartrate: [] };
  const segs = w.steps ? flat(w.steps) : [{ duration: n, power: { value: 40 } }], run = w.type === "Run", ride = /Ride/.test(w.type);
  if (ride) { s.watts = []; s.altitude = []; } if (run) s.velocity_smooth = [];
  let hr = 95, k = 0, at = 0;
  for (let i = 0; i < n; i++) {
    while (k < segs.length - 1 && i >= at + segs[k].duration) { at += segs[k].duration; k++; }
    const p = segs[k].power || segs[k].pace, x = p.value ?? p.start + (p.end - p.start) * (i - at) / segs[k].duration;
    hr += (88 + x * 0.82 + i / n * 6 - hr) / 55;
    s.time.push(i); s.heartrate.push(Math.round(hr + (r() - 0.5) * 2));
    if (ride) { s.watts.push(Math.max(0, Math.round(FTP * x / 100 + (r() - 0.5) * 46))); s.altitude.push(210 + Math.sin(i / 900) * 60 + Math.sin(i / 260) * 14); }
    if (run) s.velocity_smooth.push(3.04 + (r() - 0.5) * 0.3 + Math.sin(i / 300) * 0.12);
  }
  return Object.entries(s).map(([type, data]) => ({ type, data }));
}
function laps(a) {
  const w = Object.values(WK).find(x => x && x.name === a.name); if (!w.steps || w.type === "Run") return [];
  let t = 0;
  return flat(w.steps).map((s, i) => { const v = s.power.value ?? (s.power.start + s.power.end) / 2, o = { id: i, type: v >= 85 ? "WORK" : "RECOVERY", start_time: t, moving_time: s.duration, average_watts: Math.round(FTP * v / 100), average_heartrate: Math.round(90 + v * 0.75) }; t += s.duration; return o; });
}

export function demoApi(path, { method, body }) {
  db = db || build();
  const [p, q] = path.split("?"), qs = new URLSearchParams(q || ""), inR = d => d >= (qs.get("oldest") || "") && d <= (qs.get("newest") || "9999");
  const m = p.match(/^\/activity\/([^/]+)(?:\/(.+))?$/);
  if (m) {
    const a = db.activities.find(x => x.id === m[1]);
    if (!m[2]) return method === "PUT" ? Object.assign(a, body) : { ...a, decoupling: 3.1, icu_efficiency_factor: 1.62, average_cadence: 87, max_heartrate: a.average_heartrate + 24 };
    if (m[2] === "intervals") return { icu_intervals: laps(a) };
    if (m[2] === "messages") {
      const l = db.messages[m[1]] = db.messages[m[1]] || [{ id: 1, name: "Trener", created: a.start_date_local.slice(0, 10) + "T20:15:00Z", content: "Dobra robota, równe powtórzenia." }];
      if (method === "POST") l.push({ id: l.length + 1, name: "Przykładowy Zawodnik", created: new Date().toISOString(), content: body.content });
      return l;
    }
    return streams(a);
  }
  if (p.includes("/wellness/")) { const d = p.slice(-10), w = db.wellness.find(x => x.id === d); return w ? Object.assign(w, body) : (db.wellness.push(body), body); }
  if (p.includes("/wellness")) return db.wellness.filter(w => inR(w.id));
  if (p.includes("/activities")) return db.activities.filter(a => inR(a.start_date_local.slice(0, 10)));
  if (p.includes("/events")) return db.events.filter(e => inR(e.start_date_local.slice(0, 10)));
  return { id: "demo", firstname: "Przykład", icu_weight: 72.4, sportSettings: [
    { types: ["Ride", "VirtualRide"], ftp: FTP, lthr: 168, max_hr: 186, power_zones: [55, 75, 90, 105, 120, 150, 999], hr_zones: [136, 149, 156, 167, 171, 176, 186] },
    { types: ["Run"], lthr: 172, max_hr: 188, threshold_pace: 4.0, pace_zones: [77.5, 87.7, 94.3, 100, 103.4, 111.5, 999], hr_zones: [146, 153, 162, 171, 176, 181, 188] }] };
}
