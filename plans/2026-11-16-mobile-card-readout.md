# Ablesung am Telefon wie am Desktop (Fortschritt)

Branch: `feat/mobile-card-readout`

## Context

Im Fortschritt steht am Desktop rechts die Ablesung der gewählten Scheibe (`CardReadout`): kleine Scheibe, Wert,
Abstand zum Schnitt und ein umrandeter Knopf „Scheibe öffnen“. Am Telefon steht stattdessen unter dem Verlauf nur
eine Textzeile (`CardLine`), „Scheibe öffnen“ ist ein Link am Ende. Den sieht niemand, egal ob die Scheibe über einen
Rekord („zeigen“), die Liste oder einen Tipp in den Verlauf gewählt wurde. Der Sprung von einem Rekord landet dazu am
Anfang des Abschnitts Verlauf, über den Schaltern; die Ablesung darunter lag unter der Pille „Zurück zu ‚Analyse‘“.

Entschieden mit dem User am 16. November 2026 nach einem Prototyp auf echten Dev-Daten (375 und 360 px):

- Am Telefon steht unter dem Diagramm dieselbe Ablesung in kompakter Form: Titel „Neueste/Gewählte Scheibe“ mit dem
  Knopf „Scheibe öffnen“ rechts daneben, darunter in voller Breite „Datum · Art · Schusszahl“, dann die kleine Scheibe
  (64 px) mit Wert und Einheit, Kennzahl und Abstand zum Schnitt mit „?“. Ohne Formband-Zeile (das Band steht direkt
  darüber im Diagramm). Fest gleich hoch für jede Scheibe (Wert- und Abstandszeile mit fester Höhe).
- `CardLine` entfällt; eine Ablesung, ein Knopfstil.
- Der Sprung von einem Rekord landet am Telefon am Diagramm (`#history-chart`, unter der Sprungleiste), am Desktop wie
  bisher am Abschnitt Verlauf.
- Desktop bleibt unverändert.

Der Prototyp liegt (noch nicht committet) im Arbeitsbaum auf diesem Branch: `CardReadout` mit `compact`,
`ProgressScreen` mit der kompakten Ablesung und dem Sprungziel.

## Approach

`CardReadout` bekommt die Prop `compact` (Prototyp). `ProgressScreen` setzt `<CardReadout compact className="… md:hidden">`
dort ein, wo `CardLine` stand, und umschließt den `ChartSlot` des Verlaufs mit `<div id="history-chart"
className={JUMP_BAR.scrollMargin}>`. `chooseFromRecord` springt am Telefon (`matchMedia("(max-width: 767px)")`) dorthin.
Danach `CardLine` mit ihren Tests entfernen, Markup-Tests für die kompakte Form, die Skriptprüfung auf die sichtbare
Ablesung umstellen und um Pille, Knopf und gleiche Höhe ergänzen, Doku nachziehen.

## Files

- `packages/shot-ui/src/period/CardReadout.tsx` — `compact` (Prototyp), `CardLine` entfernen
- `packages/shot-ui/src/period/CardReadout.test.tsx` — Tests der kompakten Form statt „Ablesezeile auf dem Telefon“
- `packages/shot-ui/src/period/light.test.tsx`, `packages/shot-ui/src/period/words.test.tsx` — `CardLine` durch
  `CardReadout` mit `compact` ersetzen
- `apps/spiegel/src/components/progress/ProgressScreen.tsx` — Prototyp; Selektor in `chooseFromRecord` ohne
  `[data-card-line]`
- `apps/spiegel/tools/pruefen.ts` — `progress()`: sichtbare Ablesung, Pille, Knopf, gleiche Höhe
- `packages/shot-ui/CLAUDE.md`, `vault/spiegel/spiegel-langzeit.md` — Doku

## Required Docs

- `packages/shot-ui/CLAUDE.md` (Regeln, Markup-Tests, „Was beim Wählen wechselt, behält seine Höhe“)
- `apps/spiegel/CLAUDE.md` (Abschnitt „Skriptprüfung der App“, „Fortschritt“)
- `vault/conventions.md` §3, §9 („Was beim Wählen wechselt, behält seine Höhe“, „Ein Feld fester Breite …“)
- `vault/spiegel/spiegel-langzeit.md` (Abschnitt Verlauf, „Antippen“)

## Tasks

### T1 — Prototyp sauber committen

1. In `ProgressScreen.tsx`, `chooseFromRecord`: den Selektor
   `"[data-card-readout], [data-card-line]"` auf `"[data-card-readout]"` kürzen.
2. `CardReadout.tsx`: Die kompakte Form hat genau diese Reihenfolge: Kopf (`h3` + `{open}`), `<p>` mit
   `formatShortDay · cardKindText · N Schuss`, dann das Raster `grid-cols-[64px_minmax(0,1fr)]` mit `{mini}` und der
   Spalte aus Wertzeile (`h-7`), Kennzahl, Abstandszeile (`h-6`) bzw. Platzhalter (`span … h-6`). `mini` und `open`
   sind gemeinsame Konstanten beider Formen.
3. Commit (explizite Pfade): `feat(spiegel): compact card readout under the progress chart on the phone`.

### T2 — Markup-Tests der kompakten Form (`CardReadout.test.tsx`)

`describe("Ablesezeile auf dem Telefon", …)` ersetzen durch `describe("Kompakte Ablesung auf dem Telefon", …)` mit
`render({ compact: true, … })` (Helfer `render` gibt es schon):

- „Gewählte Scheibe“ bzw. mit `chosen: false` „Neueste Scheibe“; `toMatch(/<a href="\/cards\/[^"]+"[^>]*>Scheibe öffnen<\/a>/)`;
  die Zeile `"28.09. · Wettkampf · 3 Schuss"`; `"+0,12 zum Schnitt davor"`; eine `<svg viewBox=` (kleine Scheibe);
  `not.toContain("Formband")`.
- Erste Scheibe: `render({ compact: true, delta: undefined })` enthält `"erste Scheibe, kein Schnitt davor"`.
- „?“ nur mit `onHelp`, nur mit Abstand und nur beim Ø je Schuss (wie der bisherige Test der Zeile, mit
  `metricByKey("group.sigma")!` ohne „?“).
- Gleich hoch: Für `{}`, `{ value: null }`, `{ delta: undefined }`, `{ point: null }`, `{ marks: null }` dieselbe Zahl
  von Elementen mit fester Zeilenhöhe: `(html.match(/class="[^"]*\bh-6\b/g) ?? []).length` gleich und
  `(html.match(/class="[^"]*\bh-7\b/g) ?? []).length` gleich; ohne Wert enthält das HTML
  `data-readout-placeholder="true"`.
- Gegenprobe: in `CardReadout.tsx` testweise `h-6` am Platzhalter entfernen (Backup mit `cp`, nicht `git checkout`),
  der Test „gleich hoch“ muss rot werden; zurückkopieren.

Commit: `test(shot-ui): compact card readout`.

### T3 — `CardLine` entfernen

1. `CardReadout.tsx`: `export function CardLine` samt Doc-Kommentar löschen; `formatShortDay` bleibt (kompakte Form).
2. `light.test.tsx`: den `h(CardLine, …)`-Block durch `h(CardReadout, { compact: true, card: reading.card,
   marks: marksOf(RAW).get(reading.card.id)!, target: LG_10M, value, point: reading.point, delta, metric: model.metric,
   timeZone: TZ, chosen: reading.chosen, renderLink: … })` ersetzen; Import ohne `CardLine`.
3. `words.test.tsx`: den `h(CardLine, …)`-Block durch `h(CardReadout, { compact: true, card: reading.card, marks: [],
   target: null, value, point: reading.point, delta: model.deltas.get(reading.card.id), metric: model.metric,
   timeZone: TZ, chosen: false, renderLink: link })` ersetzen; Import ohne `CardLine`. Die Erwartungen des Tests
   („Einheit öffnen“ statt „Scheibe öffnen“) müssen weiter greifen.
4. `pnpm --filter @vereinsheim/shot-ui test` grün.

Commit: `refactor(shot-ui): drop CardLine, the compact readout replaces it`.

### T4 — Skriptprüfung (`apps/spiegel/tools/pruefen.ts`, `progress()`)

1. In der Schleife `[390, 844, "[data-card-line]"]` durch `[390, 844, "[data-card-readout]"]` ersetzen und überall in
   `progress()`, wo `$("[data-card-readout]")` bzw. `$(${JSON.stringify(shown)})` steht, die sichtbare nehmen:
   `$$("[data-card-readout]").find(visible)` (am Telefon steht die Ablesung zweimal im DOM, rechts ausgeblendet).
2. Die Prüfung nach dem Klick auf den Rekord um die Pille erweitern: im Objekt `where` zusätzlich
   `pill: (() => { const p = $$("button, a").find((e) => visible(e) && txt(e).startsWith("Zurück zu")); return p ? p.getBoundingClientRect().top : null })()`
   und die Bedingung um `(where.pill === null || where.bottom <= where.pill + 1)` ergänzen; Name der Prüfung:
   `` `${width} px: „zeigen“ an einem Rekord wählt die Scheibe, ihre Ablesung steht ganz im Bild, über der Pille` ``.
3. Neue Prüfung nur bei 390 px, nach dem Klick: In der sichtbaren Ablesung gibt es den Link „Scheibe öffnen“ mit
   `href` auf `/cards/<record>` (`link("Scheibe öffnen", readout)?.getAttribute("href")` enthält die Kennung).
4. Neue Prüfung bei 390 px: die ersten sechs Zeilen der Liste nacheinander wählen (`#card-list tbody tr`, Klick mit
   `settle: 400`) und die Höhe der sichtbaren Ablesung messen; `new Set(heights.map(Math.round)).size === 1`. Name:
   `"390 px: die Ablesung unter dem Verlauf ist für jede Scheibe gleich hoch"`, Detail die Höhen.
5. `pnpm build` (oder `pnpm check`), dann `pnpm --filter spiegel pruefen --start --nur fortschritt` (`--nur` sucht
   den Text im Namen des Abschnitts, hier „Fortschritt“); vorher `seed:own --demo` nach
   [[demo-seed-restore-same-command]] in **einem** Befehl mit Rückkehr zum eigenen Konto, Port :3012 frei.

Commit: `test(spiegel): script checks for the compact readout on the phone`.

### T5 — Doku

1. `packages/shot-ui/CLAUDE.md`: Zeile `@vereinsheim/shot-ui/period/CardReadout`: „`CardLine` fürs Telefon“ ersetzen
   durch „`compact` fürs Telefon unter dem Verlauf (Titel mit Knopf, Datum · Art · Schusszahl, kleine Scheibe mit Wert
   und Abstand, fest gleich hoch)“; in „Rahmen und Links“ `CardLine` aus der Aufzählung streichen; in „Seite eines
   Zeitraums aus `PeriodPage`“ „(`CardReadout`, auf dem Telefon `CardLine`)“ ersetzen durch „(`CardReadout`, auf dem
   Telefon kompakt unter dem Verlauf)“.
2. `vault/spiegel/spiegel-langzeit.md`, Abschnitt „Antippen“: „(auf dem Telefon als Zeile unter dem Verlauf)“
   ersetzen durch „(auf dem Telefon kompakt unter dem Verlauf, mit demselben Knopf; ein Rekord springt dort ans
   Diagramm)“. Kein Prettier auf Vault-Notes.
3. `node .claude/vault-lint.mjs` (bzw. `/sync-graph`) grün.

Commit: `docs(spiegel): compact readout on the phone`.

## Test steps

- `pnpm --filter @vereinsheim/shot-ui test` nach T2 und T3.
- `pnpm check` (alle fünf Gates) vor jedem Commit; Dev-Server dabei aus (unter Last fiel `store.test.ts` einmal durch
  Zeitüberschreitung).
- Skriptprüfung wie in T4.5.

## Verification

- Im Browser (Dev-Server, eigenes Konto nach Restore) bei 375 und 360 px: Fortschritt zeigt unter dem Verlauf die
  kompakte Ablesung; ein Rekord in „Was der Zeitraum zeigt“ springt ans Diagramm, Ablesung samt Knopf über der Pille;
  „Scheibe öffnen“ öffnet die Scheibe; zehn Zeilen der Liste nacheinander gewählt, gleiche Höhe; kein seitliches
  Scrollen (`scrollWidth === innerWidth === visualViewport.width`).
- Bei 1280 px: nur die Ablesung rechts sichtbar, die kompakte ausgeblendet; Sprung von einem Rekord wie bisher.
- Screenshots beider Breiten in den Bericht von `/validate`.
- Keine neue Brücke nötig (nur Oberfläche).
