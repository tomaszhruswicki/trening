# Pierwsze wdrożenie

Tak samo jak fueling: GitHub Pages z domeną movementcare.pl.

1. Repozytorium `tomaszhruswicki/trening` (publiczne) i push gałęzi `main`.
2. GitHub, Settings > Pages: gałąź `main`, katalog główny. Aplikacja działa pod `https://tomaszhruswicki.github.io/trening/`.
3. dPanel dhosting, DNS domeny movementcare.pl: rekord CNAME `trening` na `tomaszhruswicki.github.io`. Bez niego subdomena trafia przez wpis ogólny na serwer WordPressa.
4. Dopiero gdy DNS działa: w Settings > Pages wpisz domenę `trening.movementcare.pl` (GitHub doda plik `CNAME`; wcześniej przekierowałby na WordPressa). Po wystawieniu certyfikatu zaznacz „Enforce HTTPS”. Bez HTTPS nie wklejaj klucza.
5. iPhone: otwórz adres w Safari, Udostępnij > Do ekranu początkowego, wklej klucz w aplikacji z ikony. Po zmianie adresu na własną domenę najpierw wyloguj się pod starym adresem (inaczej klucz tam zostanie), potem dodaj ikonę i wklej klucz ponownie.

Dopóki działa adres `github.io`, pamięć przeglądarki jest wspólna dla wszystkich stron `tomaszhruswicki.github.io`. Nie publikuj tam innych stron bez własnej domeny (stan 26.12.2026: jest tylko fueling, z własną domeną).

Wariant na dhosting: te same pliki w katalogu subdomeny, wgrywane przez SFTP. Daje nagłówek `frame-ancestors`, wymaga trzymania danych dostępowych i ręcznego cofania zmian.
