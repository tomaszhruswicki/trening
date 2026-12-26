# Projekt: trening

## Cel

Minimalistyczna aplikacja (PWA) do podglądu planu, wykonanych treningów, wellness, gotowości i formy z Intervals.icu. Uproszczone Podsumowanie z movementcare360 na telefon. Adres: https://tomaszhruswicki.github.io/trening/, docelowo https://trening.movementcare.pl.

Użytkownik: Tomasz. Później zawodnicy movementcare i tryb trenera (zastąpienie mobilnego Intervals), warunki w `docs/roadmapa.md`.

## Zasady

- Bez serwera, bazy i kont. Klucz API i dane zostają w przeglądarce, aplikacja łączy się wyłącznie z `intervals.icu`.
- Repozytorium przewidziane jako publiczne (GitHub Pages): żadnych kluczy, ID zawodników, danych zdrowotnych ani prawdziwych danych testowych. Testy i pokaz na danych fikcyjnych z `js/demo.js`.
- Żadnych zewnętrznych skryptów, bibliotek ani analityki. CSP w `index.html` przepuszcza tylko `self` i `intervals.icu`. Sieć tylko w `js/api.js`.
- Każdy tekst z Intervals przechodzi przez `esc` albo `md`.
- Zapis do Intervals tylko po działaniu użytkownika (ankieta, ocena, komentarz), tylko zmienione pola, bez automatycznego ponawiania.
- Gotowość: ta sama metoda co w movementcare360 (`js/profile/logic.js`, `CONFIG.profile`). Zmiana progów zawsze w obu miejscach.
- Fitness, zmęczenie, obciążenie i eFTP bierzemy z Intervals, nie liczymy ich sami.
- Wygląd neutralny, bez identyfikacji movementcare: układ jak TrainingPeaks, wykresy i strefy jak Intervals.icu (`docs/decyzje.md`).
- Prosto: nowa funkcja musi pomagać w codziennym podglądzie. Analiza szczegółowa zostaje w movementcare360.
- Po zmianie `npm test`. Nowy plik w `js/` dopisz do `SHELL` w `sw.js` (pilnuje tego test).

## Pliki

- `js/app.js`: start, adresy widoków, odświeżanie. `js/store.js`: pamięć urządzenia. `js/api.js`: Intervals.
- `js/readiness.js`, `js/model.js`: obliczenia bez DOM. `js/charts.js`: wykresy SVG.
- `js/today.js`, `js/activity.js`, `js/week.js`, `js/form.js`, `js/settings.js`: widoki. `js/workout.js`: wspólne elementy treningu.
- `sw.js`, `manifest.webmanifest`, `icons/`: PWA. `tools/`: podgląd, ikony, wydanie.

## Praca i wydanie

- Podgląd: `npm start`, potem http://localhost:8766. Bez klucza: „Zobacz na przykładowych danych”.
- Wydanie: `tools/release.sh "opis"` (testy, kontrola sekretów, wersja w `sw.js`, commit, push). Push publikuje, gdy działa GitHub Pages.
- Pierwsze wdrożenie: `docs/wdrozenie.md`.

## Stan (26.12.2026)

- Wersja 0.3.0: Dzień, Trening, Tydzień, Forma, Ustawienia, pokaz, praca bez sieci.
- Sprawdzone na danych fikcyjnych w Chrome; format odpowiedzi API porównany z prawdziwym kontem. Niesprawdzone: logowanie prawdziwym kluczem i zapis z aplikacji, iPhone.
- Wdrożone na GitHub Pages, domena movementcare.pl później.
