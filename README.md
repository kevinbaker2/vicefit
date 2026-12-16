# VICE//FIT — Kracht- & progressie-HUD (PWA)

Vanilla JS (ES-modules), geen build-stap, geen dependencies. Werkt offline via een service worker; data in `localStorage`.

## Lokaal draaien
```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```
Open http://localhost:8787. (Een `file://`-link werkt niet: ES-modules en service workers hebben http(s) nodig.)

## Op je telefoon zetten
Een PWA moet via **HTTPS** geserveerd worden. Zet de map op bijv. GitHub Pages, Netlify of Cloudflare Pages (gewoon de bestanden uploaden, geen build), open de URL op je telefoon en:
- **iPhone (Safari):** Deel → *Zet op beginscherm*
- **Android (Chrome):** ⋮ → *App installeren*

Bij een nieuwe versie: verhoog `CACHE_VERSION` in `sw.js`.

## Structuur
| Bestand | Rol |
|---|---|
| `js/config.js` | Oefeningen, fases, RPE-opties, pijngebieden, welke lift welke gewrichten belast |
| `js/store.js` | Data-laag + **adapter** (`localStorageAdapter`). API/database koppelen = nieuwe adapter met `load()`/`save()` |
| `js/calc.js` | Pure rekenfuncties: e1RM (Epley + RPE), volume, readiness, progressiesuggestie |
| `js/coach.js` | Gem-coach: lijst met regels → berichten met prioriteit. Regel toevoegen = functie toevoegen aan `RULES` |
| `js/summary.js` | Tekstsamenvatting voor je coach |
| `js/history.js` | Historisch log sep–dec 2026 (aannames staan bovenin). Wordt bij eerste start één keer samengevoegd |
| `js/game.js` | Gamification: XP, levels/rangen, Heat-streak, weekmissies, badges — volledig afgeleid uit sessies + check-ins (niets extra opgeslagen) |
| `js/views/*.js` | Schermen: `render(ctx)` + `onClick/onInput/onChange` |
| `js/app.js` | Router, HUD, event-delegatie, service-worker-registratie |
| `tools/make-icons.ps1` | Genereert de PNG-iconen opnieuw |

## Logica in het kort
- **Dumbbell bench:** gewicht wordt ingevoerd **per dumbbell**; totaal (2×) staat eronder. Volume en e1RM rekenen met het totaal. Barbell en DB hebben elk hun eigen historie en suggesties.
- **Suggestie** (op basis van hoogste RPE vorige sessie): pijn ≥5 op betrokken gewricht → −15%; readiness <45 → herhalen; RPE ≥9,5 → −5%; RPE ≤ drempel (F1: 8, F2: 7,5) → +gewicht (squat/DL +5 kg bij RPE ≤7 in F1); anders +1 rep. In Fase 2 bij RPE ≥8,5: behouden.
- **e1RM:** Epley met reps-in-reserve uit RPE (`kg × (1 + (reps + (10−RPE))/30)`), begrensd op 12 effectieve reps.
