# Decyzje

Najnowsze na górze.

## 26.12.2026: wykresy i lżejszy wygląd (0.3.0)

- **Wspólny zakres i kursor** dla wszystkich wykresów widoku (`chartView` w `js/charts.js`). Przebieg liczony od nowa dla widocznego fragmentu, więc przybliżenie pokazuje więcej szczegółów, a średnia i maksimum pochodzą z surowych danych fragmentu.
- **Gesty:** dwa palce = zakres, jeden palec = przesuwanie po przybliżeniu albo odczyt, przytrzymanie = odczyt, dwa dotknięcia = przybliżenie. Pionowe przewijanie strony działa także z wykresu.
- **Wygląd:** bez ramek i siatek tabelkowych, duże zaokrąglone liczby, miękkie karty.

## 26.12.2026: wygląd (0.2.0)

- **Neutralny wygląd zamiast identyfikacji movementcare** (decyzja Tomasza): przejrzystość TrainingPeaks i analityka Intervals.icu. Nazwa w aplikacji: „Trening”.
- **Z TrainingPeaks:** tydzień jako kalendarz z kartami, kolor lewej krawędzi = realizacja (zielony 80-120%, żółty 50-150%, pomarańczowy poza tym, czerwony niewykonany, szary plan, niebieski poza planem), tabela plan / wykonanie / %.
- **Z Intervals.icu:** kolory stref Z1-Z7, moc wypełniona kolorami stref, forma na tle stref (granice -30, -10, 5, 20), gęste siatki liczb.
- **Kroki planu w kolorze strefy**, nie w skali intensywności całego treningu: Z2 jest zielona wszędzie tak samo.

## 26.12.2026: MVP

- **Osobny projekt, nie część movementcare360 ani fuelingu.** movementcare360 jest lokalne i trzyma dane wielu zawodników; tu ma być lekki podgląd na telefon. Osobna subdomena = osobna pamięć przeglądarki, więc klucz wkleja się osobno niż w fuelingu.
- **Pierwsza publikacja pod `tomaszhruswicki.github.io/trening`**, zanim powstanie wpis DNS. Osobna pamięć przeglądarki obowiązuje dopiero na własnej subdomenie; do tego czasu pod adresem `github.io` nie może działać inna strona.
- **Architektura fuelingu:** moduły ES bez budowania, klucz w `localStorage`, brak serwera. movementcare nie przechowuje danych zdrowotnych zawodników.
- **Hosting GitHub Pages pod domeną movementcare.pl** zamiast serwera WordPressa: osobno od sklepu, wdrożenie bez haseł, łatwe cofnięcie.
- **Zmiany bezpieczeństwa względem fuelingu:** klucz zapisywany dopiero po sprawdzeniu, wylogowanie usuwa klucz i wszystkie dane, `default-src 'none'`, zapisy bez ponawiania.
- **Ograniczenie:** klucz API daje pełny dostęp do konta Intervals i leży w pamięci przeglądarki. Do własnego użytku wystarczy; dla zawodników lepsze jest logowanie OAuth Intervals (roadmapa).
- **Gotowość 1:1 z movementcare360.** Porównanie na 1200 losowych dniach: różnica 0. Wagi i progi są widoczne w kodzie strony, tak jak w każdej aplikacji bez serwera.
- **Parowanie planu z wykonaniem tylko z Intervals** (`paired_event_id`), jak w fuelingu.
- **Kolor kroków z tętna i tempa przez strefy**, inaczej bieg w Z2 tętna byłby czerwony.
- **Pobieranie:** pełny zakres co 12 h i na żądanie (wellness 450 dni, treningi i plan 120 dni), poza tym ostatnie 14 dni.
