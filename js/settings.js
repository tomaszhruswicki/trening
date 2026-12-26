// Logowanie kluczem API i Ustawienia.
import { S, setKey, wipe, persist } from "./store.js";
import { esc } from "./util.js";
import { getAthlete, slimAthlete, errText } from "./api.js";

export const VERSION = "0.1.0";
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const SECURITY = `<ul class="plain"><li>Klucz i dane zostają w pamięci tej przeglądarki. Aplikacja nie ma serwera, konta ani analityki.</li><li>Łączy się wyłącznie z intervals.icu.</li><li>Klucz daje pełny dostęp do Twojego konta Intervals. Nie wklejaj go na cudzym urządzeniu. Nowy klucz w Intervals unieważnia stary.</li></ul>`;

export function renderLogin(el, { start }) {
  el.innerHTML = `<div class="login"><h1 class="logo">movementcare</h1><p>Twój plan, treningi i forma z Intervals.icu w jednym miejscu.</p>
    ${isIOS() && !standalone() ? `<p class="banner">Najpierw dodaj aplikację do ekranu początkowego (Udostępnij, potem Do ekranu początkowego) i wklej klucz dopiero tam. Ikona ma osobną pamięć niż Safari.</p>` : ""}
    <form class="card" id="lf"><label>Klucz API Intervals.icu<input id="key" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="wklej klucz"></label>
      <p class="small err" id="lerr" role="alert"></p><button class="btn primary wide" type="submit">Połącz</button>
      <details><summary>Skąd wziąć klucz</summary><ol class="plain"><li>Otwórz <a href="https://intervals.icu/settings" target="_blank" rel="noopener noreferrer">intervals.icu/settings</a>.</li><li>Na dole strony znajdź „Developer Settings”.</li><li>Utwórz lub pokaż klucz API i skopiuj go.</li></ol></details></form>
    <section class="card"><h2>Bezpieczeństwo</h2>${SECURITY}</section><button class="btn wide" id="demo" type="button">Zobacz na przykładowych danych</button></div>`;
  const f = el.querySelector("#lf"), out = el.querySelector("#lerr"), b = f.querySelector("button");
  f.onsubmit = async e => {
    e.preventDefault(); const key = el.querySelector("#key").value.trim(); if (!key || b.disabled) return;
    out.textContent = ""; b.disabled = true; b.textContent = "Sprawdzanie…";
    try {
      if (!/^[\x21-\x7e]+$/.test(key)) throw Object.assign(new Error("auth"), { code: "auth" });
      const a = await getAthlete(key); // klucz zapisujemy dopiero, gdy działa
      wipe(); if (!setKey(key)) throw Object.assign(new Error("storage"), { code: "storage" });
      S.cache.athlete = slimAthlete(a); persist(); start();
    } catch (x) { out.textContent = x.code === "auth" ? "Intervals odrzucił ten klucz. Skopiuj go jeszcze raz w całości." : x.code === "storage" ? "Przeglądarka blokuje zapis danych strony. Wyłącz tryb prywatny albo blokadę plików cookie i spróbuj ponownie." : errText(x); b.disabled = false; b.textContent = "Połącz"; }
  };
  el.querySelector("#demo").onclick = () => { wipe(); S.demo = true; persist(); start(); };
}

export function applyTheme() { const t = S.settings.theme; t === "auto" ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = t; }
export function renderSettings(el, { rerender, logout }) {
  const a = S.cache.athlete, at = S.cache.fetchedAt ? new Date(S.cache.fetchedAt).toLocaleString("pl-PL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "jeszcze nie pobrano";
  el.innerHTML = `<div class="nav"><h1>Ustawienia</h1></div>
    <section class="card"><h2>Konto</h2><p>${S.demo ? "Przykładowe dane, bez połączenia z Intervals." : `Połączono z Intervals${a?.name ? `: ${esc(a.name)}` : ""}.`}</p><p class="small muted">Ostatnie pobranie: ${at}</p>
      <button class="btn danger" id="out" type="button">${S.demo ? "Zakończ pokaz" : "Wyloguj i usuń dane z urządzenia"}</button></section>
    <section class="card"><h2>Wygląd</h2><div class="seg">${[["auto", "jak telefon"], ["light", "jasny"], ["dark", "ciemny"]].map(([k, t]) => `<button type="button" data-th="${k}" aria-pressed="${S.settings.theme === k}">${t}</button>`).join("")}</div></section>
    <section class="card"><h2>Bezpieczeństwo</h2>${SECURITY}</section>
    <section class="card"><h2>Jak liczona jest gotowość</h2><p class="small">HRV 30%, ankieta 25%, tętno spoczynkowe 20%, sen 15%, forma 10%. Każda składowa porównana z Twoją normą z 60 dni, brakujące są pomijane. Fitness, zmęczenie, obciążenie i eFTP pochodzą z Intervals. To wsparcie decyzji treningowych, nie porada medyczna.</p></section>
    <p class="small muted center">movementcare trening ${VERSION}</p>`;
  el.querySelectorAll("[data-th]").forEach(b => b.onclick = () => { S.settings.theme = b.dataset.th; persist(); applyTheme(); rerender(); });
  el.querySelector("#out").onclick = () => { if (S.demo || confirm("Usunąć klucz i pobrane dane z tego urządzenia? Dane w Intervals zostają.")) logout(); };
}
