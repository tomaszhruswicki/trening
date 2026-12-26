// Start, adresy widoków (#/dzien, #/trening/ID, #/tydzien, #/forma, #/ustawienia) i odświeżanie danych.
import { S, load, getKey, wipe } from "./store.js";
import { $, todayISO, isDate } from "./util.js";
import { fetchAll, errText } from "./api.js";
import { renderDay, forgetDrafts as f1 } from "./today.js";
import { renderActivity, forgetDrafts as f2 } from "./activity.js";
import { renderWeek } from "./week.js";
import { renderForm, clearMemo } from "./form.js";
import { renderLogin, renderSettings, applyTheme } from "./settings.js";

const main = $("main"), logged = () => S.demo || !!getKey();
let busy = false, shown = "", dayAt = todayISO(), tt = 0, pending = false;

function toast(text, bad) { const t = $("toast"); t.textContent = text; t.className = bad ? "on bad" : "on"; clearTimeout(tt); tt = setTimeout(() => { t.className = ""; }, bad ? 6000 : 2500); }
function status(text) { $("sync").textContent = text ?? (S.cache.fetchedAt ? `${S.demo ? "przykładowe dane" : "dane z " + new Date(S.cache.fetchedAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}` : ""); }

function render(keep) {
  const [, v = "", arg = ""] = location.hash.split("/"), on = logged(), ctx = { toast, rerender: () => render(true), logout, start };
  document.body.classList.toggle("out", !on);
  let id = ""; try { id = decodeURIComponent(arg); } catch (e) { /* uszkodzony adres */ }
  const y = keep ? scrollY : 0; shown = v;
  if (!on) renderLogin(main, ctx);
  else if (v === "ustawienia") renderSettings(main, ctx);
  else if (!S.cache.fetchedAt) main.innerHTML = `<p class="empty load">${busy ? "Pobieranie danych z Intervals…" : "Brak danych. Dotknij strzałki u góry, żeby pobrać."}</p>`;
  else if (v === "tydzien") renderWeek(main, isDate(id) ? id : todayISO());
  else if (v === "forma") renderForm(main);
  else if (v === "trening") renderActivity(main, id, ctx);
  else renderDay(main, isDate(id) ? id : todayISO(), ctx);
  const tab = v === "tydzien" || v === "forma" || v === "ustawienia" ? v : "dzien";
  if (!keep) { main.classList.remove("in"); void main.offsetWidth; main.classList.add("in"); }
  document.querySelectorAll("#tabs a").forEach(a => a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  scrollTo(0, y);
}
// Odświeżenie danych nie przerywa pisania i nie przeładowuje otwartego treningu
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
function afterSync() { if (shown === "trening" && main.querySelector("#act")) return; if (typing()) { pending = true; return; } pending = false; render(true); }
document.addEventListener("focusout", () => setTimeout(() => { if (pending && !typing()) afterSync(); }, 300));

async function sync(full) {
  if (busy || !logged()) return;
  busy = true; $("refresh").disabled = true; status("pobieranie…"); if (!S.cache.fetchedAt) render();
  const ep = S.epoch; let bad = null;
  try { await fetchAll({ full }); } catch (e) { bad = errText(e); }
  busy = false; $("refresh").disabled = false; status();
  if (S.epoch !== ep) { if (logged()) sync(true); return; } // w trakcie zmieniono konto: wynik i błąd dotyczą starego
  if (bad) toast(S.cache.fetchedAt ? `${bad} Pokazuję ostatnie pobrane dane.` : bad, true);
  if (logged()) afterSync();
}
function start() { applyTheme(); clearMemo(); if (location.hash !== "#/dzien") history.replaceState(null, "", "#/dzien"); render(); sync(true); }
function logout() { wipe(); f1(); f2(); clearMemo(); status(""); history.replaceState(null, "", "#/"); render(); }

function wake() { // powrót do aplikacji: nowy dzień albo dane starsze niż 2 min
  if (document.hidden) return;
  if (dayAt !== todayISO()) { dayAt = todayISO(); if (logged()) location.hash === "#/dzien" ? render() : (location.hash = "#/dzien"); }
  if (Date.now() - S.cache.fetchedAt > 120e3) sync();
}
load(); applyTheme(); status(); render(); sync();
addEventListener("hashchange", () => render());
// Wylogowanie albo zmiana konta w innej karcie: start od nowa, bez danych poprzedniego konta w pamięci
addEventListener("storage", e => { if (e.key === null || e.key === "trening.key") location.reload(); });
addEventListener("online", () => sync());
document.addEventListener("visibilitychange", wake);
setInterval(() => { if (!document.hidden && Date.now() - S.cache.fetchedAt > 300e3) sync(); }, 60e3);
$("refresh").onclick = () => sync(true);
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
