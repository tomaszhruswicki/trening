// Stan i pamięć urządzenia. Klucz API osobno od danych. Nic nie wychodzi poza intervals.icu.
const LS = "trening.v1", LSK = "trening.key";
const empty = () => ({ athlete: null, events: [], activities: [], wellness: [], fetchedAt: 0, fullAt: 0 });

// key = klucz konta, którego dane ta karta ma w pamięci; epoch rośnie przy każdej zmianie konta
export const S = { cache: empty(), settings: { theme: "auto", range: 90 }, demo: false, key: "", epoch: 0 };

const ls = f => { try { return f(localStorage); } catch (e) { return null; } };
export const getKey = () => ls(l => l.getItem(LSK)) || "";
// false, gdy przeglądarka odmówiła zapisu
export const setKey = k => { const ok = ls(l => { l.setItem(LSK, k); return l.getItem(LSK) === k; }) === true; if (ok) S.key = k; return ok; };
// false, gdy w innej karcie wylogowano albo zmieniono konto: tej pamięci nie wolno już zapisać ani mieszać z nowym kontem
export const sameAccount = () => getKey() === S.key;

export function load() {
  S.key = getKey();
  const x = ls(l => JSON.parse(l.getItem(LS) || "null"));
  if (!x) return;
  S.settings = { ...S.settings, ...(x.settings || {}) };
  S.demo = !!x.demo;
  if (x.cache) S.cache = { ...empty(), ...x.cache };
}
// false, gdy przeglądarka odmówiła zapisu (brak miejsca, tryb prywatny): dane zostają wtedy tylko w pamięci karty
export const persist = () => sameAccount() && ls(l => { l.setItem(LS, JSON.stringify({ settings: S.settings, cache: S.cache, demo: S.demo })); return true; }) === true;

// Wylogowanie i zmiana konta: znika klucz i wszystkie dane treningowe, zostaje tylko wybór motywu
export function wipe() {
  ls(l => { l.removeItem(LS); l.removeItem(LSK); });
  if (S.settings.theme !== "auto") ls(l => l.setItem(LS, JSON.stringify({ settings: { theme: S.settings.theme } })));
  S.cache = empty(); S.demo = false; S.key = ""; S.epoch++;
}
