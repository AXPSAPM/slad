# Ślad

Prosta aplikacja (PWA) do pracy nad własnymi celami małymi krokami. Po polsku, bez konta i bez serwera. Dane zostają w telefonie, a aplikacja działa offline.

- **Skupienie**: okładki celów, czas 15, 30, 45 minut albo własny, Start. Losowanie celu, gdy trudno wybrać.
- **Sesja**: rysunek rośnie razem z czasem, pauza, myśl na później. Na koniec poprawka czasu i wskazówka na następny raz.
- **Seria**: jeden wolny dzień jej nie przerywa, dwa pod rząd już tak. Kalendarz z edycją sesji.
- **Cele**: półka z okładkami, kopia danych do pliku.

Instalacja na iPhonie: otwórz stronę w Safari, Udostępnij → „Do ekranu początkowego”. Każdy telefon ma własne cele i historię.

## Chcesz ją przerobić?

Nie ma bibliotek ani kompilacji. Otwórz folder dowolnym serwerem, np. `python3 -m http.server`, i zmieniaj pliki.

| Chcę zmienić | Gdzie |
| --- | --- |
| kolory okładek i czasy do wyboru | `COLORS` i `TIMES` na początku `app.js` |
| zasadę serii | `streak()` w `app.js` |
| wzory okładek | `LOOKS`, `shape()` i `drawing()` w `app.js` |
| teksty i układ ekranów | część 4 w `app.js` |
| wygląd | `styles.css` |

Czcionka: [Inter](https://github.com/rsms/inter), licencja OFL w `fonts/LICENSE`.
