import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { mergeWindow, slimWellness, slimEvent, slimActivity, slimAthlete, api } from "../js/api.js"; import { S, setKey, persist, wipe, load } from "../js/store.js"; import { fetchAll, saveWellness, rateActivity } from "../js/api.js"; import { dropSent } from "../js/today.js"; import { leftover } from "../js/activity.js"; import { todayISO } from "../js/util.js";
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), js = fs.readdirSync(new URL("../js", import.meta.url));

test("service worker zna wszystkie pliki", () => { const sw = read("sw.js"); for (const f of js) assert.ok(sw.includes(`"js/${f}"`), f); for (const [, f] of sw.match(/SHELL = (\[.*\])/)[1].matchAll(/"([^"]+)"/g)) if (f !== "./") assert.ok(fs.existsSync(new URL("../" + f, import.meta.url)), f); });
test("bezpieczeństwo: tylko intervals.icu, bez skryptów w HTML i bez eval", () => {
  const html = read("index.html"); assert.match(html, /default-src 'none'; script-src 'self';/); assert.match(html, /connect-src https:\/\/intervals\.icu;/); assert.doesNotMatch(html, /\son[a-z]+=|<script(?![^>]*src=)/);
  for (const f of js) { const s = read("js/" + f); for (const [, h] of s.matchAll(/https?:\/\/([^/"'`\s]+)/g)) assert.equal(h, "intervals.icu", f); assert.doesNotMatch(s, /\beval\(|new Function|document\.write/); if (f !== "api.js") assert.doesNotMatch(s, /\bfetch\(/, f); }
});
test("klucz tylko w nagłówku; zapis nie jest ponawiany", async () => {
  const calls = []; globalThis.fetch = async (u, o) => { calls.push([u, o]); throw new TypeError("x"); };
  await assert.rejects(api("/athlete/0/wellness/2026-01-01", { method: "PUT", body: { mood: 1 }, key: "tajne" }), { code: "network-write" });
  assert.equal(calls.length, 1); assert.ok(!calls[0][0].includes("tajne")); assert.equal(calls[0][1].credentials, "omit"); assert.equal(atob(calls[0][1].headers.Authorization.slice(6)), "API_KEY:tajne");
  globalThis.fetch = async () => new Response("", { status: 401 }); await assert.rejects(api("/athlete/0", { key: "k" }), { code: "auth" });
});
test("scalanie zakresu usuwa skasowane w Intervals", () => assert.deepEqual(mergeWindow([{ date: "2026-01-01" }, { date: "2026-01-05", x: 1 }], [{ date: "2026-01-06" }], "2026-01-04").map(x => x.date), ["2026-01-01", "2026-01-06"]));
test("zapisujemy tylko potrzebne pola", () => {
  assert.deepEqual(slimWellness({ id: "2026-01-01", hrv: 60, mood: null, bloodGlucose: 5, menstrualPhase: "X", sportInfo: [{ type: "Ride", eftp: 251.6 }] }), { id: "2026-01-01", hrv: 60, date: "2026-01-01", eftp: { Ride: 252 } });
  const a = slimAthlete({ id: "x", firstname: "A", email: "a", icu_api_key: "s", icu_weight: 70 }); assert.deepEqual(Object.keys(a), ["id", "name", "weight", "sportSettings"]);
  assert.equal(slimActivity({ id: 5, start_date_local: "2026-01-01T10:00:00", _note: "STRAVA" }).blocked, true); assert.equal(slimEvent({ id: 1, start_date_local: "2026-01-01T00:00:00", workout_doc: { steps: [], zoneTimes: [] } }).workout_doc.zoneTimes, undefined);
});
test("pokaz działa bez sieci", async () => {
  S.demo = true; globalThis.fetch = () => assert.fail("sieć w pokazie");
  const acts = await api("/athlete/0/activities?oldest=2020-01-01&newest=2099-01-01"); assert.ok(acts.length > 50);
  const s = await api(`/activity/${acts[0].id}/streams.json?types=time`); assert.equal(s[0].data.length, acts[0].moving_time); S.demo = false;
});

// Pamięć przeglądarki i serwer na potrzeby testów
const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const reply = x => new Response(JSON.stringify(x)), T = todayISO();
const server = (over = {}) => async (u, o) => o.method === "PUT" ? reply({}) : u.includes("/wellness") ? (await over.gate, reply([{ id: T, hrv: over.hrv || 60 }])) : u.includes("/activities") ? reply([{ id: 7, start_date_local: `${T}T10:00:00`, feel: 2 }]) : u.includes("/events") ? reply([]) : reply({ id: "x", firstname: "A" });
const login = k => { globalThis.localStorage = globalThis.localStorage || memory(); wipe(); assert.equal(setKey(k), true); };

test("zapis w trakcie synchronizacji nie znika, tablica wellness jest nowa", async () => {
  login("A"); globalThis.fetch = server(); await fetchAll({ full: true });
  let open; globalThis.fetch = server({ gate: new Promise(r => { open = r; }) });
  const sync = fetchAll(), before = S.cache.wellness; await saveWellness(T, { mood: 1 }); assert.notEqual(S.cache.wellness, before); await rateActivity(7, { feel: 4 }); open(); assert.equal(await sync, true);
  assert.equal(S.cache.wellness.at(-1).mood, 1); assert.equal(S.cache.wellness.at(-1).hrv, 60); assert.equal(S.cache.activities[0].feel, 4);
  assert.equal(JSON.parse(localStorage.getItem("trening.v1")).cache.wellness.at(-1).mood, 1);
});
test("zmiana konta w innej karcie: dane się nie mieszają i nie wracają po wylogowaniu", async () => {
  login("A"); globalThis.fetch = server(); await fetchAll({ full: true });
  let open; globalThis.fetch = server({ gate: new Promise(r => { open = r; }) }); const sync = fetchAll();
  localStorage.removeItem("trening.v1"); localStorage.setItem("trening.key", "B"); open();
  assert.equal(await sync, false); assert.equal(persist(), false); assert.equal(localStorage.getItem("trening.v1"), null);
  globalThis.fetch = () => assert.fail("zapytanie na cudze konto"); await assert.rejects(saveWellness(T, { mood: 1 }), { code: "account" });
});
test("wylogowanie zostawia tylko motyw", () => { login("A"); S.settings.theme = "dark"; persist(); wipe(); assert.equal(localStorage.getItem("trening.key"), null); assert.deepEqual(JSON.parse(localStorage.getItem("trening.v1")), { settings: { theme: "dark" } }); S.settings.theme = "auto"; load(); assert.equal(S.settings.theme, "dark"); S.settings.theme = "auto"; });
test("odmowa zapisu klucza jest zgłaszana", () => { const l = globalThis.localStorage; globalThis.localStorage = { getItem: () => null, removeItem() {}, setItem() { throw new Error("quota"); } }; assert.equal(setKey("A"), false); globalThis.localStorage = l; });
test("tekst dopisany w trakcie wysyłania zostaje", () => {
  assert.deepEqual(dropSent({ mood: 1, comments: "a b" }, { mood: 1, comments: "a" }), { comments: "a b" }); assert.deepEqual(dropSent({ mood: 1 }, { mood: 1 }), {});
  assert.equal(leftover("Ciężko. Bolało kolano", "Ciężko."), "Bolało kolano"); assert.equal(leftover(" Ciężko. ", "Ciężko."), "");
});
