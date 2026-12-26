// Obliczenia bez DOM i bez stanu: dzień (plan i wykonanie), kroki treningu, strefy, tygodnie, przebieg.
import { addDays, mondayOf } from "./util.js";

export const kindOf = t => /Ride|Cycling/.test(t || "") ? "ride" : /Run/.test(t || "") ? "run" : /WeightTraining|Workout|Crossfit|Yoga|Pilates/.test(t || "") ? "strength" : /Swim/.test(t || "") ? "swim" : "other";
export function sportName(t, indoor) {
  const k = kindOf(t);
  if (k === "ride") return indoor || /Virtual/.test(t) ? "Trenażer" : "Rower";
  if (k === "run") return "Bieg";
  if (k === "strength") return /Yoga|Pilates/.test(t) ? "Mobilność" : "Siła";
  if (k === "swim") return "Pływanie";
  if (/Walk|Hike/.test(t || "")) return "Marsz";
  if (/Ski/.test(t || "")) return "Narty";
  return "Inne";
}
export const isSession = e => e.category === "WORKOUT" || /^RACE/.test(e.category || "");
const STATE = { SICK: "Choroba", INJURED: "Kontuzja", HOLIDAY: "Urlop" };

export function sportSettings(athlete, type) {
  const all = athlete?.sportSettings || [], k = kindOf(type);
  return all.find(s => (s.types || []).includes(type)) || (k === "ride" || k === "run" ? all.find(s => (s.types || []).includes(k === "run" ? "Run" : "Ride")) : null) || null;
}

// ---------- Dzień ----------
// Pary plan-wykonanie tylko po parowaniu Intervals. items: [{ ev, act, state: done | elsewhere | missed | planned | extra }]
export function dayView(cache, date, today) {
  const byEv = new Map(cache.activities.filter(a => a.paired_event_id).map(a => [String(a.paired_event_id), a]));
  const evs = cache.events.filter(e => e.date === date && isSession(e)).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
  const items = evs.map(ev => {
    const act = byEv.get(String(ev.id)) || null;
    return { ev, act, state: act ? (act.date === date ? "done" : "elsewhere") : date < today ? "missed" : "planned" };
  });
  const used = new Set(items.filter(i => i.state === "done").map(i => i.act.id));
  cache.activities.filter(a => a.date === date && !used.has(a.id)).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))
    .forEach(act => {
      const p = act.paired_event_id && cache.events.find(e => String(e.id) === String(act.paired_event_id));
      items.push({ ev: null, act, state: "extra", ...(p ? { from: p.date, plan: p } : {}) }); // from: wykonany plan z innego dnia
    });
  const covers = e => e.date <= date && date < ((e.end_date_local || "").slice(0, 10) || addDays(e.date, 1)) || e.date === date;
  return {
    items,
    notes: cache.events.filter(e => e.category === "NOTE" && covers(e)),
    states: cache.events.filter(e => STATE[e.category] && covers(e)).map(e => STATE[e.category]),
  };
}
// Realizacja: obciążenie do obciążenia, bez niego czas do czasu. Progi jak w movementcare360.
export function compliance(ev, act) {
  if (!ev || !act) return null;
  const r = ev.icu_training_load > 0 && act.icu_training_load > 0 ? act.icu_training_load / ev.icu_training_load : ev.moving_time > 0 && act.moving_time > 0 ? act.moving_time / ev.moving_time : null;
  if (r === null) return null;
  const key = r >= 0.8 && r <= 1.2 ? "good" : r >= 0.5 && r <= 1.5 ? "warn" : "bad";
  return { ratio: r, key, text: key === "good" ? "zgodnie z planem" : r < 1 ? "mniej niż w planie" : "więcej niż w planie" };
}

// ---------- Kroki treningu ----------
export const ZONE_TOPS = [55, 75, 90, 105, 120, 150]; // granice stref mocy w % FTP
const range = v => { const x = v.filter(Number.isFinite); return x.length ? { lo: Math.min(...x), hi: Math.max(...x) } : null; };
const mid = r => (r.lo + r.hi) / 2;
// Tętno i tempo na skalę mocy (przez granice stref), żeby Z2 miała ten sam kolor i wysokość w każdym sporcie
export function powerEquiv(p, tops) {
  const a = [0, ...tops.filter(x => x < 999)].slice(0, 7), b = [0, ...ZONE_TOPS];
  for (let i = 1; i < a.length; i++) if (p <= a[i]) return b[i - 1] + (b[i] - b[i - 1]) * (p - a[i - 1]) / ((a[i] - a[i - 1]) || 1);
  return b[a.length - 1];
}
// Cel kroku: eq = wysokość i kolor słupka na skali mocy, pct = % progu, lo-hi w jednostce unit do opisu. Bez celu albo progu: null.
export function stepTarget(st, ss) {
  const s = ss || {}, vals = t => [t.value, t.start, t.end].filter(Number.isFinite);
  const zone = (tops, ids) => range(ids.flatMap(i => { const n = Math.max(1, Math.min(tops.length, Math.round(i))), lo = n > 1 ? tops[n - 2] : null, hi = tops[n - 1]; return [lo ?? hi * 0.8, hi >= 999 ? lo : hi]; }));
  const make = (p, base, unit, tops) => p && { pct: mid(p), eq: unit === "W" || !tops?.length ? mid(p) : powerEquiv(mid(p), tops), ramp: null, lo: base ? p.lo * base / 100 : p.lo, hi: base ? p.hi * base / 100 : p.hi, unit: base ? unit : "%" };
  const conv = (t, base, unit, pctUnit, absUnit, zoneUnit, tops) => {
    if (!t) return null;
    const u = String(t.units || "").toLowerCase(), v = vals(t);
    if (!v.length) return null;
    let p = null;
    if (pctUnit.includes(u)) p = range(v);
    else if (u === absUnit && base > 0) p = range(v.map(x => x / base * 100));
    else if (u === absUnit) return { pct: null, eq: null, lo: Math.min(...v), hi: Math.max(...v), unit };
    else if (u === zoneUnit && tops?.length) p = zone(tops, v);
    const o = make(p, base, unit, tops);
    if (o && Number.isFinite(t.start) && Number.isFinite(t.end) && st.ramp) o.ramp = [t.start, t.end].map(x => u === zoneUnit ? null : u === absUnit ? x / base * 100 : x).map(x => x === null || unit === "W" || !tops?.length ? x : powerEquiv(x, tops));
    if (o?.ramp?.includes(null)) o.ramp = null;
    return o;
  };
  const lt = s.lthr;
  const hrPct = lt > 0 && s.hr_zones ? s.hr_zones.map(z => z / lt * 100) : null;
  const hrT = st.hr && /max_hr|^%hr$/i.test(st.hr.units || "") && s.max_hr > 0 && lt > 0
    ? { ...st.hr, units: "%lthr", ...Object.fromEntries(["value", "start", "end"].filter(k => Number.isFinite(st.hr[k])).map(k => [k, st.hr[k] * s.max_hr / lt])) } : st.hr;
  const pw = conv(st.power, s.ftp, "W", ["%ftp"], "w", "power_zone", s.power_zones);
  if (pw) return pw;
  const pc = conv(st.pace, s.threshold_pace, "ms", ["%pace"], "m/s", "pace_zone", s.pace_zones);
  if (pc) return pc;
  return conv(hrT, lt, "bpm", ["%lthr"], "bpm", "hr_zone", hrPct);
}
// Płaska lista odcinków do wykresu: [{ secs, target, text }]. Krok na dystans liczony z tempa progowego i celu.
export function flatSteps(doc, ss, max = 300) {
  const out = [];
  const walk = steps => {
    for (const st of steps || []) {
      if (out.length >= max) return;
      if (Array.isArray(st.steps)) { for (let r = 0; r < Math.max(1, st.reps || 1); r++) walk(st.steps); continue; }
      const target = stepTarget(st, ss);
      const secs = st.duration > 0 ? st.duration : st.distance > 0 && ss?.threshold_pace > 0 ? st.distance / (ss.threshold_pace * (target?.unit === "ms" && target.pct ? target.pct / 100 : 0.8)) : 0;
      if (secs > 0) out.push({ secs, target, text: st.text || "", dist: st.duration > 0 ? null : st.distance });
    }
  };
  walk(doc?.steps);
  return out;
}
// Zwinięta lista do czytania: { reps, steps: [krok] } albo krok { secs, dist, target, text }
export const stepList = (doc, ss) => (doc?.steps || []).map(st => Array.isArray(st.steps)
  ? { reps: Math.max(1, st.reps || 1), text: st.text || "", steps: stepList(st, ss) }
  : { secs: st.duration || 0, dist: st.distance || 0, text: st.text || "", target: stepTarget(st, ss) });

// Opis trenera bez linii kroków, gdy kroki pokazuje wykres
export function coachText(ev) {
  const d = String(ev.description || "").trim();
  if (!ev.workout_doc?.steps?.length) return d;
  return d.split("\n").filter(l => !/^\s*-\s/.test(l) && !/^\s*(.{0,40}\s)?\d+\s?x\s*$/i.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------- Strefy ----------
// Kolory stref jak w Intervals.icu
export const ZCOL = ["#009E80", "#009E00", "#FFCB0E", "#FF7F0E", "#DD0447", "#6633CC", "#504861"];
// % progu -> numer strefy od 0; tops = górne granice stref w %
export const zoneIndex = (p, tops = ZONE_TOPS) => { const t = tops.filter(x => x < 999), i = t.findIndex(x => p <= x); return Math.min(6, i < 0 ? t.length : i); };
export const zoneColor = (p, tops) => Number.isFinite(p) ? ZCOL[zoneIndex(p, tops)] : null;
// Strefy formy (fitness minus zmęczenie) jak na wykresie Intervals.icu
export const FORM = [
  { key: "risk", lo: -Infinity, hi: -30, name: "wysokie ryzyko", color: "#DD0447" }, { key: "opt", lo: -30, hi: -10, name: "optymalna", color: "#009E00" },
  { key: "grey", lo: -10, hi: 5, name: "neutralna", color: "#8A96A3" }, { key: "fresh", lo: 5, hi: 20, name: "świeżość", color: "#2F7FD0" }, { key: "trans", lo: 20, hi: Infinity, name: "przejściowa", color: "#FFCB0E" }];
export const formZone = f => Number.isFinite(f) ? FORM.find(z => f < z.hi) || FORM[4] : null;
// Kolor realizacji pozycji kalendarza: good | warn | bad | miss | plan | extra
export function itemStatus({ ev, act, state, from, plan }) {
  if (state === "planned") return "plan";
  if (state === "missed") return "miss";
  if (state === "extra") return from ? compliance(plan, act)?.key || "good" : "extra";
  return compliance(ev, act)?.key || "good";
}
// Czas w strefach aktywności: rower z mocy, bieg z tempa, bez nich z tętna -> { kind, secs: [..] } albo null
export function zoneTimes(a) {
  const sum = z => z && z.some(x => x > 0) ? z : null;
  const p = sum((a.icu_zone_times || []).filter(z => /^Z\d+$/.test(z.id)).map(z => z.secs || 0)), h = sum(a.icu_hr_zone_times || []), v = sum(a.pace_zone_times || []);
  const k = kindOf(a.type);
  if (k === "ride" && p) return { kind: "moc", secs: p };
  if (k === "run" && v) return { kind: "tempo", secs: v };
  return h ? { kind: "tętno", secs: h } : null;
}
export function sumZones(list) {
  const out = Array(7).fill(0); let n = 0;
  list.forEach(a => { const z = zoneTimes(a); if (z) { n++; z.secs.forEach((s, i) => { out[Math.min(6, i)] += s; }); } });
  return n ? { secs: out, n } : null;
}

// ---------- Sumy i tygodnie ----------
export function totals(acts) {
  const t = { n: acts.length, secs: 0, load: 0, dist: 0, elev: 0, sports: {} };
  acts.forEach(a => {
    t.secs += a.moving_time || 0; t.load += a.icu_training_load || 0; t.dist += a.distance || 0; t.elev += a.total_elevation_gain || 0;
    const k = sportName(a.type), s = t.sports[k] = t.sports[k] || { n: 0, secs: 0, load: 0, dist: 0 };
    s.n++; s.secs += a.moving_time || 0; s.load += a.icu_training_load || 0; s.dist += a.distance || 0;
  });
  return t;
}
export function weekView(cache, monday, today) {
  const days = Array.from({ length: 7 }, (_, i) => { const date = addDays(monday, i); return { date, ...dayView(cache, date, today) }; });
  days.forEach(d => {
    d.plan = d.items.reduce((s, i) => s + (i.ev?.icu_training_load || 0), 0);
    d.done = d.items.reduce((s, i) => s + (i.state === "done" || i.state === "extra" ? i.act.icu_training_load || 0 : 0), 0);
  });
  const evs = days.flatMap(d => d.items.filter(i => i.ev)), acts = days.flatMap(d => d.items.filter(i => i.state === "done" || i.state === "extra").map(i => i.act));
  return { days, acts, done: totals(acts), zones: sumZones(acts), plan: { n: evs.length, nDone: evs.filter(i => i.act).length, secs: evs.reduce((s, i) => s + (i.ev.moving_time || 0), 0), load: evs.reduce((s, i) => s + (i.ev.icu_training_load || 0), 0) } };
}
export function weeklySeries(acts, today, n) {
  const last = mondayOf(today);
  return Array.from({ length: n }, (_, i) => { const from = addDays(last, -7 * (n - 1 - i)), to = addDays(from, 6), t = totals(acts.filter(a => a.date >= from && a.date <= to)); return { from, secs: t.secs, load: t.load, n: t.n }; });
}

// ---------- Serie i przebieg ----------
// Wartość dnia i średnia z n dni kończących się tego dnia (min. 3 pomiary)
export function rolling(wellness, f, from, to, n = 7) {
  const m = new Map(wellness.filter(w => f(w) > 0).map(w => [w.date, f(w)])), out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const v = []; for (let k = 0; k < n; k++) { const x = m.get(addDays(d, -k)); if (x !== undefined) v.push(x); }
    out.push({ date: d, value: m.get(d) ?? null, avg: v.length >= Math.min(3, n) ? v.reduce((s, x) => s + x, 0) / v.length : null });
  }
  return out;
}
const from = (t, x) => { let a = 0, b = t.length; while (a < b) { const m = (a + b) >> 1; t[m] < x ? a = m + 1 : b = m; } return a; }; // pierwszy punkt o czasie >= x
// Strumienie z zakresu a-b sekund uśrednione do max punktów po czasie; przerwa w nagraniu dłuższa niż 30 s przerywa linię
export function trace(st, max = 320, a = 0, b = st?.time?.[st.time.length - 1]) {
  const time = st?.time; if (!time?.length) return null;
  const w = Math.max(1, (b - a) / max), n = Math.floor((b - a) / w + 1e-6) + 1, i0 = from(time, a), i1 = from(time, b + 1e-6), out = { t: Array.from({ length: n }, (_, i) => a + i * w) };
  for (const k of ["watts", "heartrate", "velocity_smooth", "altitude"]) {
    const d = st[k]; if (!d?.some(v => v > 0)) continue;
    const s = new Float64Array(n), c = new Uint32Array(n);
    for (let i = i0; i < i1; i++) { const v = d[i]; if (Number.isFinite(v) && (k !== "heartrate" || v > 0)) { const x = Math.min(n - 1, Math.floor((time[i] - a) / w + 1e-6)); s[x] += v; c[x]++; } }
    const raw = Array.from(s, (v, i) => c[i] ? v / c[i] : null);
    // pojedyncze puste przedziały (rzadki zapis zegarka) łączymy, dłuższe zostają przerwą
    let last = -1; raw.forEach((v, i) => { if (v === null) return; if (last >= 0 && i - last > 1 && (i - last) * w <= 30) for (let j = last + 1; j < i; j++) raw[j] = raw[last] + (v - raw[last]) * (j - last) / (i - last); last = i; });
    out[k] = raw;
  }
  return out;
}
// Średnia i maksimum z zakresu a-b sekund; min = najmniejsza liczona wartość (tętno bez zer, tempo bez postojów)
export function rangeStats(st, k, a, b, min = -Infinity) {
  let s = 0, n = 0, top = -Infinity;
  for (let i = from(st.time, a), e = from(st.time, b + 1e-6); i < e; i++) { const v = st[k][i]; if (Number.isFinite(v) && v >= min) { s += v; n++; if (v > top) top = v; } }
  return n ? { avg: s / n, max: top } : null;
}
