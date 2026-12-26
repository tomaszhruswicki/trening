// API Intervals.icu: jedyne miejsce, z którego aplikacja łączy się z siecią. Klucz tylko w nagłówku, nigdy w adresie.
import { S, sameAccount, persist } from "./store.js";
import { todayISO, addDays } from "./util.js";

const ROOT = "https://intervals.icu/api/v1";
// "0" = właściciel klucza. Tryb trenera (roadmapa) poda tu ID zawodnika i osobną pamięć na zawodnika.
export const ATH = "/athlete/0";
const wait = ms => new Promise(r => setTimeout(r, ms));
const err = (code, status) => Object.assign(new Error(code), { code, status });

export async function api(path, { method = "GET", body, key } = {}) {
  if (S.demo) return (await import("./demo.js")).demoApi(path, { method, body });
  if (!key) { if (!sameAccount()) throw err("account"); key = S.key; }
  if (!key) throw err("nokey");
  for (let i = 0; ; i++) {
    let r = null;
    try {
      r = await fetch(ROOT + path, {
        method, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { Authorization: "Basic " + btoa("API_KEY:" + key), ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { /* brak sieci albo 429 bez nagłówków CORS */ }
    // Ponawiamy tylko odczyt: zapis mógł dojść mimo zerwanego połączenia
    if ((!r || r.status === 429 || r.status >= 500) && method === "GET" && i < 2 && navigator.onLine !== false) { await wait([1200, 3500][i]); continue; }
    if (!r) throw err(method === "GET" ? "network" : "network-write");
    if (r.status === 401 || r.status === 403) throw err("auth", r.status);
    if (!r.ok) throw err(r.status === 429 ? "limit" : "http", r.status);
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
}
export const errText = e => ({
  auth: "Intervals odrzucił klucz API. Sprawdź go w Ustawieniach.",
  nokey: "Brak klucza API.",
  account: "Konto zmieniono w innej karcie. Otwórz aplikację ponownie.",
  network: "Brak połączenia z Intervals.",
  "network-write": "Brak odpowiedzi Intervals. Zapis mógł dojść: odśwież, zanim ponowisz.",
  limit: "Intervals: za dużo zapytań. Spróbuj za chwilę.",
})[e.code] || `Błąd Intervals (${e.status || e.message}).`;

// ---------- Tylko potrzebne pola (mniej danych w pamięci telefonu) ----------
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== null && o[k] !== undefined).map(k => [k, o[k]]));
export const WELL = ["id", "ctl", "atl", "rampRate", "hrv", "restingHR", "sleepSecs", "sleepScore", "weight", "steps", "fatigue", "soreness", "stress", "mood", "motivation", "sleepQuality", "comments"];
export const ACT = ["id", "start_date_local", "type", "name", "moving_time", "elapsed_time", "distance", "total_elevation_gain", "icu_training_load", "icu_intensity", "icu_average_watts", "icu_weighted_avg_watts", "average_heartrate", "average_speed", "calories", "trainer", "paired_event_id", "icu_rpe", "feel", "icu_zone_times", "icu_hr_zone_times", "pace_zone_times", "source"];
const EV = ["id", "category", "start_date_local", "end_date_local", "name", "description", "type", "indoor", "moving_time", "distance", "icu_training_load", "icu_intensity", "workout_doc"];

export const slimWellness = w => {
  const o = { ...pick(w, WELL), date: w.id };
  for (const s of w.sportInfo || []) if (s.eftp > 0 && (s.type === "Ride" || s.type === "Run")) (o.eftp = o.eftp || {})[s.type] = Math.round(s.eftp);
  return o;
};
export const slimActivity = a => ({ ...pick(a, ACT), id: String(a.id), date: (a.start_date_local || "").slice(0, 10), ...(a._note || (a.source === "STRAVA" && !a.moving_time) ? { blocked: true } : {}) });
export const slimEvent = e => ({ ...pick(e, EV), date: (e.start_date_local || "").slice(0, 10), ...(e.workout_doc ? { workout_doc: pick(e.workout_doc, ["steps", "description"]) } : {}) });
export const slimAthlete = a => ({
  id: a.id, name: a.firstname || a.name || "", weight: a.icu_weight || a.weight || null,
  sportSettings: (a.sportSettings || []).map(s => pick(s, ["types", "ftp", "indoor_ftp", "lthr", "max_hr", "threshold_pace", "power_zones", "hr_zones", "pace_zones"])),
});

// Świeże dane zastępują w pamięci cały swój zakres dat (usunięte w Intervals znikają też tutaj)
export const mergeWindow = (old, fresh, from) => [...old.filter(x => x.date < from), ...fresh].sort((a, b) => a.date.localeCompare(b.date));

export const HISTORY = { wellness: 450, activities: 120, events: 120, ahead: 28 };
const FULL_EVERY = 12 * 3600e3, RECENT = 14;

// Zapisy z ostatnich minut: synchronizacja rozpoczęta przed zapisem przynosi starsze dane, więc nakładamy je ponownie
let writes = [];
export function applyWrite(c, { kind, id, fields }) {
  const has = c[kind].some(x => x.id === id);
  if (has) c[kind] = c[kind].map(x => x.id === id ? { ...x, ...fields } : x);
  else if (kind === "wellness") c.wellness = mergeWindow(c.wellness, [{ id, date: id, ...fields }], "9999");
}
async function write(kind, id, path, body, fields) {
  const ep = S.epoch;
  await api(path, { method: "PUT", body });
  if (S.epoch !== ep) return;
  const w = { kind, id, fields, ep, at: Date.now() };
  writes = [...writes.filter(x => w.at - x.at < 600e3), w];
  applyWrite(S.cache, w); persist();
}

export const getAthlete = key => api(ATH, { key });

// Pełny zakres co 12 h albo na żądanie, poza tym ostatnie 14 dni. full: true = przycisk Odśwież.
export async function fetchAll({ full = false } = {}) {
  const started = Date.now(), ep = S.epoch, t = todayISO(), c = S.cache, all = full || !c.fetchedAt || Date.now() - c.fullAt > FULL_EVERY;
  const from = k => addDays(t, -(all ? HISTORY[k] : RECENT)), f = { w: from("wellness"), a: from("activities"), e: from("events") };
  const [ath, w, a, e] = await Promise.all([
    all || !c.athlete ? getAthlete() : null,
    api(`${ATH}/wellness.json?oldest=${f.w}&newest=${t}&fields=${[...WELL, "sportInfo"].join(",")}`),
    api(`${ATH}/activities?oldest=${f.a}&newest=${t}&fields=${[...ACT, "_note"].join(",")}`),
    api(`${ATH}/events.json?oldest=${f.e}&newest=${addDays(t, HISTORY.ahead)}`),
  ]);
  if (S.epoch !== ep || !sameAccount()) return false; // w trakcie pobierania wylogowano albo zmieniono konto (także w innej karcie)
  S.cache = {
    athlete: ath ? slimAthlete(ath) : c.athlete,
    wellness: mergeWindow(c.wellness, (w || []).map(slimWellness), f.w),
    activities: mergeWindow(c.activities, (a || []).map(slimActivity), f.a),
    events: mergeWindow(c.events, (e || []).filter(x => !x.hide_from_athlete).map(slimEvent), f.e),
    fetchedAt: Date.now(), fullAt: all ? Date.now() : c.fullAt,
  };
  writes.filter(w => w.at >= started && w.ep === ep).forEach(w => applyWrite(S.cache, w));
  persist();
  return true;
}

// ---------- Szczegóły treningu (nie zapisujemy ich w pamięci urządzenia) ----------
const A = id => `/activity/${encodeURIComponent(id)}`;
export const getActivity = id => api(A(id));
export const getIntervals = id => api(`${A(id)}/intervals`).then(r => r?.icu_intervals || []);
export const getStreams = id => api(`${A(id)}/streams.json?types=time,watts,heartrate,velocity_smooth,altitude`).then(l => Object.fromEntries((l || []).map(s => [s.type, s.data])));
export const getMessages = id => api(`${A(id)}/messages`).then(l => (l || []).filter(m => !m.deleted && String(m.content || "").trim()).sort((x, y) => String(x.created).localeCompare(String(y.created))));
export const sendMessage = (id, content) => api(`${A(id)}/messages`, { method: "POST", body: { content } });

export const rateActivity = (id, fields) => write("activities", String(id), A(id), fields, fields);
// Wysyłamy tylko zmienione pola, żeby nie nadpisać tego, co w tym czasie dosłał zegarek
export const saveWellness = (date, fields) => write("wellness", date, `${ATH}/wellness/${date}`, { id: date, ...fields }, fields);
