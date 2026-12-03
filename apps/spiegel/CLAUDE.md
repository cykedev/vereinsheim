# Spiegel — Claude Scope-Notiz

App im Monorepo neben Ringwerk: Schussrohdaten der Meyton-Anlage (SSMDB2) über eine lokale Brücke, Zuordnung per
Sportpass-Opt-in und Meyton-QR ([`vault/spiegel/spiegel.md`](../../vault/spiegel/spiegel.md)). Datenbank, Zugriffe
und Messung: [ADR-031](../../vault/decisions/adr-031.md), [`spiegel-db-schema`](../../vault/spiegel/spiegel-db-schema.md);
Seiten und Navigation: [`spiegel-navigation`](../../vault/spiegel/spiegel-navigation.md). Spiegel ist deployt:
`migrate-spiegel` (192 MB) und `app-spiegel` (384 MB, Heap 192, Volume `uploads_spiegel` für Ausdrucke) in `compose.yml`, eine Subdomain mit höchstens 5 MiB
je Anfrage im `Caddyfile`, die Datenbank aus `db-init/` bzw. `scripts/db-ensure.sh`; Betrieb in
[`vault/operations/operations.md`](../../vault/operations/operations.md). Lokal prüft `tools/stack-e2e/run.sh` den
Stack Ende zu Ende.

## Befehle

| Befehl                                                                    | Zweck                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev --filter spiegel`                                               | Dev-Server auf :3002                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `pnpm --filter spiegel exec prisma migrate dev --name <x>`                | Schema ändern (braucht `.env` mit `DATABASE_URL`)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `pnpm --filter spiegel test`                                              | Tests, die Zugriffe gegen die Dev-Datenbank `spiegel`                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `pnpm --filter spiegel measure`                                           | Messung „sehr aktiv, 5 Jahre“ mit `EXPLAIN ANALYZE`, nicht im Gate                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `pnpm --filter spiegel seed:own`                                          | eigene Scheiben aus `tools/private/own-cards.json` (gitignored) in die Dev-Datenbank, ohne sie erfundene; dem Konto aus `SEED_ADMIN_EMAIL` (`--email`, `--demo`: dazu erfundene Scheiben ohne Brücke in jeder Detailtiefe, `demoEnteredSeeds`; `--erfunden`: erfundene statt eigener Scheiben, ihre Saison endet in der Woche vor dem Lauf)                                                                                                                                                    |
| `pnpm --filter spiegel projection-check dump\|compare <datei>`            | Projektionen der Brücke vor und nach einer neuen `PROJECTION_VERSION` vergleichen; Datei nach `reports/`                                                                                                                                                                                                                                                                                                                                                                                       |
| `pnpm --filter spiegel printout-check <ordner>`                           | Gegenprobe 1c-0: eigene Meyton-Ausdrucke (PDF) gegen die Rohdaten der Dev-Datenbank (`--email`, sonst `SEED_ADMIN_EMAIL`); Bericht nur mit Zahlen nach `reports/tis-1c0/`                                                                                                                                                                                                                                                                                                                      |
| `pnpm --filter spiegel printout-import <ordner>`                          | Ordner alter Meyton-Ausdrucke in Scheiben des Kontos einlesen (`--email`, sonst `SEED_ADMIN_EMAIL`; `--dry-run`), wie ein Upload, ohne Auftrag an die Brücke; Bericht nur mit Zahlen; Weg in Prod in [[meyton-printout]]                                                                                                                                                                                                                                                                       |
| `pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json>`      | Korpus der Ausdrucke: je Datei die Lesung (Prüfungen, weggelassene Teile); `--compare <alt.json>` zählt Übergänge, `--truth` gleicht mit den Scheiben der Brücke ab (Dev-Datenbank); nur Zahlen, Berichte nach `reports/printout-corpus/`                                                                                                                                                                                                                                                      |
| `pnpm --filter spiegel pruefen`                                           | Skriptprüfung der Bedienung in Chrome gegen :3002 (`--start`: eigener Build auf :3012, `--alle`, `--nur`)                                                                                                                                                                                                                                                                                                                                                                                      |
| `pnpm --filter spiegel readme-bilder`                                     | Bilder für die README aus dem gebauten Stand auf :3012 mit dem Demo-Konto nach `docs/screenshots/`, dazu `hero.webp` und `docs/social-preview.png` (`--nur <wort>`, [[github-auftritt]])                                                                                                                                                                                                                                                                                                       |
| `pnpm --filter spiegel ingest-load`                                       | Lastskript der Ingest-API: ein Abend mit belegten Ständen wie eine Brücke (`--start`, `--docker <name>`)                                                                                                                                                                                                                                                                                                                                                                                       |
| `pnpm --filter spiegel stack-probe`                                       | Grenzen hinter Caddy gegen einen laufenden Stack (`BASE_URL`, `DATABASE_URL`; aus `tools/stack-e2e/run.sh`)                                                                                                                                                                                                                                                                                                                                                                                    |
| `pnpm --filter spiegel bridge-e2e`                                        | die echte Brücke (Go) Ende zu Ende gegen den eigenen Build auf :3012 mit MariaDB, drei Fällen und Aufträgen per ID (`--keep`), mit `BASE_URL` gegen einen laufenden Spiegel                                                                                                                                                                                                                                                                                                                    |
| `pnpm --filter spiegel exec tsx tools/printout-sample.ts`                 | erfundener Meyton-Ausdruck (`--id`, Vorgabe `ff914420`; `--printed` mit Versatz) als PDF nach stdout, für den Stack-Test, die Skriptprüfung (`samplePrintout`) und zum Messen des Lesers (`--values`: stimmig mit Werten und Trefferbild; `--kind memory\|time`)                                                                                                                                                                                                                               |
| `pnpm --filter spiegel transfer --from <a> --to <b>`                      | Übernahme eines Kontos aus Treffsicher (nur Dev-DB, ADR-033 Stufe 3; in Prod `vereinsheim transfer`): `--dry-run`, `--files <Ordner unter tools/private/>`, `--family "<Name>=<Kennung>"`, `--discipline "<Name>=<Disziplin in Spiegel>"`; legt das Ziel an, wenn es fehlt; Hauptbuch `TransferRun`/`TransferItem` (nur `src/parts/transfer`) entscheidet geändert, gelöscht, nie platziert; Bericht mit Prüfbestand nach `reports/tis-3a/`, Exit-Codes 0 bis 5 ([[spiegel-account-transfer]]) |
| `pnpm --filter spiegel transfer:accounts dev`                             | Abgleich der Konten Treffsicher ↔ Spiegel vor der Übernahme (ADR-033): Bericht und Vorschlag der Zuordnung nach `reports/tis-v1/` (Personendaten, gitignored); `prod` führt nur der User aus                                                                                                                                                                                                                                                                                                   |
| `pnpm --filter spiegel build:transfer`                                    | Bündel `transfer.mjs` in `.next/standalone/apps/spiegel` (`tools/build-transfer.ts`; das Skript `build` macht es nach `next build` mit), für den Container `transfer-spiegel`                                                                                                                                                                                                                                                                                                                  |
| `tools/transfer-ops.ts`                                                   | Einstieg der Übernahme im Container (gebündelt als `transfer.mjs`): Konto auf stdin, `TRANSFER_DIR` mit `owners.txt`, `TRANSFER_FILES`, `DATABASE_URL`; gestartet nur über `vereinsheim transfer` ([[spiegel-account-transfer]] „Betrieb auf dem VPS“)                                                                                                                                                                                                                                         |
| `pnpm --filter spiegel exec tsx tools/transfer-mapping.ts plan\|status …` | Zuordnungsdatei für `vereinsheim transfer --mapping` prüfen (Zeilen, die laufen, als TSV) und `transfer status` aus Hashes auswerten; nur Zeilen und Hashes in der Ausgabe                                                                                                                                                                                                                                                                                                                     |

Die Dev-Datenbank legt `dev/db-init` beim ersten Start an, `scripts/bootstrap-dev.sh` zieht sie für bestehende Volumes
nach. Ohne `.env` nehmen Tests und Messung die Dev-Datenbank aus `.env.example` (`test/dev-database.ts`), NextAuth den
Beispiel-Secret (`src/lib/auth-secret.ts`, nur außerhalb von Produktion). Das erste Admin-Konto legt der Server beim Start
an (`src/instrumentation.ts`, aus `SEED_ADMIN_*`); danach `seed:own`. Für Prüfungen im Browser: `seed:own --demo`, dann
mit dem Demo-Konto aus `tools/demo-account.ts` anmelden; danach `seed:own` für das eigene Konto. Die Demo-Daten für
„Scheibe holen“ (offener Auftrag `7fff0a00`, Sperre `7fff0a03`) legt `seed:own --demo` an der Anlage aus `requestSiteId`
an, nicht an der „Dev-Anlage“: In der Prod-Kopie ist die erste Anlage die echte. Tests, die Stände über
`ingestBatch` einlesen, setzen `nowMs` nahe der ältesten Beobachtung; liegt sie mehr als 15 Minuten davor, endet der
Stand mit `past` (`MAX_OBSERVED_LAG_MS`, SF-79).

## Aufbau

- `src/app/login` ohne Rahmen; `src/app/(app)/*` mit Anmeldepflicht (`requireSession` im Layout, `proxy.ts` davor):
  Start `/`, Scheiben `/cards`, Scheibe `/cards/[id]`, Fortschritt `/progress`, Vergleichen `/compare` (Bereich
  Fortschritt, nicht in der Leiste), Profil, Papierkorb `/profile/trash`,
  Offen `/open`, „Scheibe holen“ `/scan` (Aktion in der Mitte der Navigation),
  Admin `/admin` (Übersicht), `/admin/users{/[id],/new}`, `/admin/disciplines{/[id]}`, `/admin/lists{/[id]}`,
  `/admin/site`; die Bereiche stehen einmal in `src/lib/admin/sections.ts` (Reiter `AdminTabs` auf jeder Admin-Seite,
  am Telefon oben in Profil). `src/app/share/[shareId]` ohne Anmeldung und ohne
  `AppShell` (`SharedShell`: Kopfzeile als Text, Blatt der Hilfe): eine geteilte Scheibe.
- Seiten sind Server-Komponenten: Sitzung, Daten (`src/lib/db/reads.ts`), Kontext (`pageContext`: Zone, „jetzt“,
  benannte Zeiträume). Die Hüllen in `src/components/*/…Screen.tsx` sind Client-Komponenten und
  bauen Routen und Rückrufe (Funktionen gehen nicht vom Server zum Client).
- `AppShell`: `AppFrame` mit `next/link`, Bereich aus der Adresse, letzte Adresse je Bereich, Blatt der Hilfe
  (`useHelp`). Darstellung über `ThemeProvider` aus `@vereinsheim/ui/design2/theme` (Skript vor dem Zeichnen, `localStorage` unter
  `spiegel-theme`).

## Regeln

- **Schichten** (`src/lib/db/`): `raw.ts` legt Rohdaten ab, `cards.ts` schreibt Scheiben, Revisionen und Projektion
  (dazu die gewählten Wertungen, auch `FamilyScoring`, und die gewählte Art),
  `reads.ts` liest für die Ansichten. Seiten und Server Actions rufen nur diese Funktionen, nie Prisma direkt auf Schüsse.
- **Übersichten lesen keine Schüsse** (ADR-031): Start, Liste und das Blättern nehmen `ownerCards` (Scheibe
  mit Projektion, Familie, Scheibenbild) und rechnen die Modelle aus `shot-ui` **auf dem Server**. `overviewCards`
  (`src/lib/overview.ts`) markiert dabei das Einschießen (`markWarmup` in der Zone der Seite, nur über sichtbare
  Scheiben); Start, Liste, Fortschritt und Vergleichen lesen es von dort, gespeichert wird es nie. An den Browser gehen
  nur das Modell und die Lagen der gezeigten Scheiben (`marksOfCards`, `src/lib/marks.ts`); die Hülle baut Routen, eine
  Scheibe öffnet ohne Wertung in der Adresse (in ihrer). Die Liste liest ihre Abfrage auf dem Server (`searchOf` in
  `src/lib/search.ts`), ein Filter schreibt die Adresse, und die Seite rechnet neu. Gemessen bei 1.564 Scheiben: Start
  70 ms und 5 KB statt 8 MB an den Browser ([[spiegel-db-schema]]). Nur die Seite einer Scheibe lädt Schüsse
  (`cardWithShots`, immer mit `ownerId`; die geteilte über `sharedCard`, nur mit ihrem Link).
- **Fortschritt** (`/progress`): Der Server rechnet `periodModel` über `progressPageData` (`src/lib/overview.ts`, wie
  Start und Liste) und gibt `lightPeriodModel` weiter, dazu „Dein Muster“ (`own`, `ownPattern` über die Scheiben des
  Zeitraums mit `patternVerdicts` und der üblichen Schusszahl der Familie aus `itemUsual`; Start ebenso über die letzten
  90 Tage mit `projectedUsual`, [[spiegel-langzeit]] „Dein Muster“). Die Analyse öffnet mit dem Reiter „Überblick“; ein
  Reiter-Anker (`#result`) holt sie ins Bild. Filter gehen über `router.push`; die Wahl (Verlauf, Liste, Rekord)
  bleibt im Browser und schreibt `pick` mit `replaceState`, die Lagen der Ablesung holt `cardMarksAction`
  (`src/lib/marks-actions.ts`) nach. Das Trefferbild (`show=target`) und die Reiter Präzision und Lage holt
  `periodPatternAction` (`src/lib/pattern-actions.ts`, über `usePeriodPattern`) erst bei Bedarf: Lagen der Projektion
  (`patternCardsOf`), gerechnet auf dem Server; an den Browser gehen bis 3.000 Schuss die Treffer mit Band (nur eigene
  Scheiben), ab 50 Schuss das Raster für die Umrisse (darüber nur noch das Raster), dazu Schwerpunkte und Urteile. Ob das Bild
  Dichte oder Umrisse zeigt, merkt sich das Gerät (`usePatternView`, `localStorage`). Gerechnet in der Wertung der Familie; ein `scoring` in
  der Adresse gilt nicht. Einen Vergleich bietet der Fortschritt nicht mehr an (`withCompare={false}`): „Genauer
  vergleichen“ hinter dem Satz führt auf die Seite Vergleichen, eine Adresse mit `compare=` leitet dorthin um.
- **Vergleichen** (`/compare`, [[spiegel-vergleichen]]): Der Server rechnet `comparePageData` (`src/lib/compare.ts`):
  Zeiträume und Wettkampf/Training aus den Projektionen der Familie und den Lagen (`patternCardsOf`, höchstens 5.000
  Scheiben), zwei Scheiben aus ihren Schüssen (`cardWithShots`, nur eigene, gleiche Familie). An den Browser gehen das
  Modell aus `shot-ui/compare` und die Scheiben der Familie fürs Blatt, nie Schüsse. Jede Wahl ist eine neue Adresse
  (`router.push`). Bei zwei Zeiträumen rechnet der Server dazu das Modell des Fortschritts (`period`: `periodModel` mit
  A als Zeitraum und B als `compareTo`, weitergegeben als `lightPeriodModel`); die Seite zeigt damit unter Bild und
  Tabelle den Verlauf wie im Fortschritt (über die Zeit seit dem Beginn beider Zeiträume, mit Wahl der Kennzahl als
  `metric` in der Adresse), mit Sprungleiste „Bild · Zahlen · Verlauf“ (`COMPARE_SECTIONS`). Kacheln stehen dort nicht:
  Jede Zahl steht einmal, in der Tabelle, deren Zeilen bei Gruppen aufklappen. Die Seite einer Scheibe bietet
  „Mit der Scheibe davor vergleichen“ (`CompareWithPrevious`).
- **Privat ist Standard** ([[spiegel-privacy]]): Jeder Lesezugriff filtert nach dem angemeldeten Schützen, auch für
  Admins. Admin verwaltet Konten und sieht keine fremden Schüsse. Einzige Ausnahme: eine Scheibe, die ihr Schütze per
  Link geteilt hat (`sharedCard`, siehe „Teilen per Link“).
- **Anmeldung wie Ringwerk:** `getAuthSession` prüft gegen die Datenbank (aktiv, `sessionVersion`, einmal je Anfrage
  über `cache`), Server Actions geben `ActionResult` zurück (nie werfen). Ablauf von `authorize`, Store und
  Admin-Auswertung der Sperren kommen aus `@vereinsheim/lib/auth/*`, gemeinsam mit Ringwerk. Neue
  Rolle, neuer Status oder neues Passwort beenden die Sitzungen eines Kontos (das JWT trägt die Rolle).
- **Kein Knopf ohne Folge** ([[conventions]] §10): Jede Aktion mit
  Folgen fragt über `DecisionDialog` (`@vereinsheim/ui/design2/decision-dialog`); die Texte nur aus `src/lib/admin/consequences.ts`
  (Tests halten den Wortlaut, ohne Pronomen für Personen), die Erklärungen hinter „?“ aus `src/lib/admin/help.ts`
  (`AdminHelp`). Ein Formular mit Folgen (Konto, Zeitzone) fängt `onSubmit` ab, fragt und sendet nach dem Bestätigen
  mit `requestSubmit`. Der Admin beginnt mit der Übersicht (`/admin`, `src/lib/admin/overview.ts`): Aufgaben nur für
  Entscheidungen eines Menschen, Meldungen der Brücke nur als Zustand. **Wortlaut nach dem Textbuch**
  ([[conventions]] §10 „So schreiben wir“): Sportpassnummer statt SportpassID,
  zurückweisen und wieder zulassen statt Meldung, verbinden und trennen; `OLD_WORDS` in `consequences.ts` ist die
  Leitplanke der Tests. Neue Texte erst ins Textbuch, dann in den Code.
- **Admin-Daten prüfen selbst:** jede Admin-Seite und jede Admin-Abfrage ruft `requireAdmin`; das Layout allein schützt
  die Daten einer Seite nicht (Next: bei Navigation im Client läuft es nicht erneut).
- **Passwort vom Admin:** `mustChangePassword` (beim Anlegen und Zurücksetzen). `requireSession` leitet jede Seite zur
  Passwortseite, bevor sie Daten lädt; nur die Passwortseite und das Layout der App rufen mit `passwordChange: true`
  (das Layout läuft auch für die Passwortseite und leitete sie sonst auf sich selbst um, Test).
- **Nach der Anmeldung** nur Pfade derselben Herkunft (`safeCallback`, aufgelöst wie im Browser). Abmelden mit `signOut({ redirect: false })` und eigener Navigation: Mit Umleitung
  baut `next-auth/react` die Adresse aus `NEXTAUTH_URL`, ohne sie `localhost:3000` (Ringwerk), am Handy über die
  Netzadresse ins Leere. `proxy.ts` lässt alles unter `_next/` frei (sonst fängt es die Verbindung des Dev-Servers ab).
- **Felder am Telefon mit 16 px** (`src/app/fields.css`): iOS Safari zoomt beim Fokus in ein Feld unter 16 px hinein
  und danach nicht zurück, die Seite wirkt dann zu breit. Eine Regel ohne Ebene setzt unter 768 px jedes `input`,
  `textarea` und `select` (außer Kästchen, Knöpfe, Dateien) auf 16 px, auch in den Paketen; ab 768 px gilt die Klasse
  des Felds. Kein `maximum-scale` im Viewport. Die Skriptprüfung prüft es auf jeder Seite, die sie am Telefon misst.
- **Formulare mit Server Action gesteuert** (`value` + `onChange`): React setzt ungesteuerte Felder nach dem Absenden
  zurück, ein Feldfehler löschte sonst die Eingaben.
- **Skript im `<head>` nur aus dem HTML** (`ThemeScript`): Es rendert nur auf dem Server und beim Hydrieren. Nach einem
  Hydrierungsfehler baut React die ganze Wurzel samt `<head>` im Client neu und warnte sonst „Encountered a script
  tag“. Taucht die Warnung wieder auf, ist sie eine Folgemeldung: den Hydrierungsfehler suchen.
- **instrumentation:** den Node-Teil nur im Zweig `NEXT_RUNTIME === "nodejs"` laden (`instrumentation-node.ts`); Next
  bündelt die Datei auch für Edge, und dort fehlt `fs` für `pg`.
- **Wertung je Scheibe und je Familie, keine des Geräts:**
  - Die Regel ist eine reine Funktion (`src/lib/scoring.ts`). Die **Scheibe**: gewählt (`Card.scoringChoice`), sonst
    die Wertung der Disziplin (Admin → Disziplinen, Vorgabe für Training und Wettkampf, `officialScoring`), sonst wie am
    Stand (`Card.standScoring`, die häufigste Anzeigeart der Schüsse wie am Ausdruck, `writeRevision` setzt sie bei jedem
    Stand), ohne alles Zehntel. Ein Training nur aus Probe hat keine Wertung der Disziplin, ein Wettkampf nur aus Probe
    schon (`officialOf` in `reads.ts`). Anders als die Projektion
    hat `standScoring` keine Version: Ändert sich die Regel, rechnet erst ein neuer Stand (Brücke, `seed:own`) nach. Die **Familie**: gespeichert
    (`FamilyScoring`), sonst die häufigste ihrer Scheiben, bei Gleichstand Zehntel.
  - Die Zugriffe liefern `OverviewCard.scoring` und `PageCard.scoring`, `familyScorings` die gespeicherten nach Kennung.
    `overview.ts` rechnet jede Familie in ihrer: in der Liste Ø und Abstand, auf Start jeden Block, den Fortschritt.
    Vorn in Liste und Start steht die Wertung der Scheibe.
  - Umschalten speichert über Server Actions (`src/lib/scoring-actions.ts`, nur eigene Scheiben bzw. Familien mit eigenen
    Scheiben, danach `revalidatePath`): auf der Seite einer Scheibe `setCardScoring`, in Liste und Fortschritt
    `setFamilyScoring`. Bedient überall als Wechsel-Chip in Worten (`ScoringChip` aus `shot-ui`): auf der Seite einer Scheibe
    oben rechts an der großen Zahl und auf Start am Abend kurz wie die Spalten der Liste („Ganze“, „Zehntel“), in Liste und
    Fortschritt nach dem Chip „Filter“ mit Bezug (Fehler unter den Filtern); jede Hülle führt ihre Wahl
    einmal über `useSavedChoice` (`src/components/shell/`), Kopf am Telefon und Box teilen sie: gezeigt sofort, ein Fehler (auch
    ein abgelehnter Aufruf, `saveChoice`) steht als Text im Platz `notice` statt im Error-Boundary. Auf Start trägt jeder
    Block seinen Chip (`ScoredEveningBlock` in `StartScreen`). Die Seite einer Scheibe öffnet in `route.scoring ?? card.scoring`; die Adresse trägt die Wertung
    nur, solange sie nicht die der Scheibe ist (`addressScoring`).
- **Art der Scheibe wie die Wertung:** `Card.kind` ist die Art
  der Quelle (jeder Stand schreibt sie: der Adapter aus `Status`, `seed:own` „training“), `Card.kindChoice` die Wahl des
  Schützen, die kein Stand anfasst. Es gilt `kindChoice ?? ranking.kind ?? kind` (`kindOfRow` in `reads.ts`, der einzige
  Weg zur Art), in Übersicht und Seite; ohne Wahl gilt bei einer Scheibe nur aus Probe die Quelle. `Ranking` ist die `Rangliste` der SSMDB2 je Anlage: Das
  Einlesen legt sie ohne Art an (`rankingFor`), der Admin ordnet sie zu (`setRankingKind`, Admin → Listen); die
  Zuordnung gilt beim Lesen, keine Scheibe wird umgeschrieben. In der Oberfläche heißt sie „Liste“
  (`OLD_WORDS` hält „Rangliste“ fern): Die Zugriffe liefern sie als `list` (`OverviewCard`, `PageCard`), die Seite einer
  Scheibe nennt sie im Kopf, Scheiben filtern nach ihr (`list=<id>`). Bei einer Scheibe nur aus Probe ohne Wahl zählt die
  Liste nicht. Umstellen auf der Seite jeder eigenen Scheibe, auch nur aus Probe (`KindChip`, Chip in Worten vor dem der
  Wertung oben rechts an der großen Zahl, Wettkampf golden getönt, `setCardKind` in `src/lib/card-kind-actions.ts`). Die Art ändert die Wertung nicht, außer bei einer
  Scheibe nur aus Probe ohne gewählte Wertung (im Wettkampf gilt dann die der Disziplin, SF-01); `ScoringChip` nennt die Wertung der Disziplin nur im Wettkampf „amtlich“. Ändert der Admin die
  Wertung der Disziplin, folgt die Seite (`seenScoring` in `CardScreen`). `Status` der SSMDB2 ist an der Vereinsanlage leer
  ([[meyton-ssmdb2]]). Sitzung und
  Kennung prüfen die Actions über `src/lib/action-guards.ts`.
- **Disziplin je Scheibe:** `Card.disciplineId` ist die Disziplin, mit der alles rechnet (Familie, Scheibenbild,
  Schusszahl, Admin). Hat der Schütze eine andere gewählt, steht die vom Stand in `Card.standDisciplineId`; null heißt
  keine Wahl. `writeRevision` lässt eine Wahl stehen, solange der Stand die Disziplin bringt, gegen die gewählt wurde,
  und rechnet die Merkmale mit `recomputeDisciplineCard` in derselben Transaktion nach; bringt er eine andere (auch die
  gewählte), gilt wieder seine. Gewählt wird nur über `chooseCardDiscipline` (`src/lib/card-discipline-actions.ts`,
  Regeln in `choiceWhere`): eingeordnete Disziplinen der Anlage mit Familie und demselben Scheibenbild wie die vom
  Stand, nicht ignoriert, dazu die vom Stand (zurück, solange sie nicht ignoriert ist). `disciplineOptions` (reads)
  liefert sie mit der Wertung, in der die Scheibe dann zählt. Bedient im Kasten „Diese Scheibe“ am Ende der Seite einer
  Scheibe (`CardActions` mit `CardDiscipline`, Blatt mit Knöpfen, Rückfrage `cardDiscipline`); die geteilte Seite verrät
  die Wahl nicht. Neue Blöcke derselben ScheibenID erben die Wahl nicht (wie Art und Wertung). Ein anderes Scheibenbild
  mit Neu-Wertung (SF-16) ist offen.
- **Darstellung der Scheibe gemerkt:** Ebenen, „übrige blass/aus“ und Ausschnitt (ganze
  Scheibe oder Gruppe) als Cookie
  `spiegel-target` (`src/lib/target-display*.ts`, Format aus `@vereinsheim/shot-ui/target/display`). Die Seite einer
  Scheibe liest ihn auf dem Server, damit das erste Bild stimmt; jede Änderung schreibt ihn neu, das Öffnen nie (nach
  Zurück bringt Next die alte Darstellung aus dem Cache; die Seite übernimmt dann die gemerkte). Auch der Ausschnitt
  bleibt beim Wechsel der Scheibe; ohne Schüsse zeigt „Gruppe“ die ganze Scheibe (`groupView`).
- **Zeitraum des Fortschritts gemerkt:** Cookie
  `spiegel-period` in der Form von `range` (`src/lib/period-memory*.ts`). Geschrieben nur, wenn der Zeitraum im Blatt
  „Filter“ übernommen wird (`setFilters` in `ProgressScreen`, auch `setChoice`, das heute niemand schickt); gelesen auf dem Server, wenn `/progress`
  keine eigene Abfrage hat außer `family` und `metric` (die Familie hängt die Navigation an, die Kennzahl der Weg von σ
  auf der Seite einer Scheibe, `sigmaRoute`). Ein benannter Zeitraum, den es nicht mehr gibt,
  gilt als keiner.
- **Projektion nur aus dem Fachkern.** `cardProjection` und `cardMarks` rechnen, die App speichert. Den Ringverlust
  rechnet `cardProjection` mit dem Scheibenbild der Disziplin: `saveProjection(tx, cardId, revisionId, shots, targetId,
sums?)`, jeder Aufrufer gibt `targetId` mit. Steigt eine
  Kennzahl-`version` oder `PROJECTION_VERSION`, holt `refreshProjections` die veralteten nach (auch die einer früheren
  Revision), je Scheibe unter der Sperre ihrer Zeile; beim Start des Servers `refreshStaleProjections` im Hintergrund.
- **Revisionen sind Korrekturen der Wertung** (SF-67, `shotChange`): Eine neue entsteht nur, wenn sich eine
  Wertungszeile ändert oder wegfällt; neue Schüsse ändern die aktuelle Revision. Merkmale der Scheibe (Zustand,
  vollständig, Merkmale) stehen in ihrer Zeile, die amtliche Wertung an der Disziplin (SF-74).
- **Jeder Block eine Scheibe** ([[adr-027]], Änderung vom 17. Oktober 2026): Löscht Meyton die Probe (erster
  Wertungsschuss SF-03, Neustart SF-72), beginnt der nächste Stand eine neue Scheibe derselben ScheibenID (`Card.block`,
  eindeutig mit Quelle, ScheibenID und Zyklus). Die Grenze ist eine reine Funktion (`startsNewBlock`, `blockEnds` in
  `src/lib/ingest/probe-blocks.ts`): Die bisherige Scheibe ist reine Probe, und der neue Stand teilt keinen Schuss
  (Fingerabdruck) mit ihr. Eine Scheibe mit Wertung teilt sich nie. `rereadOutdatedKeys` (`src/lib/ingest/reread.ts`)
  liest beim Start und stündlich jede ruhende ScheibenID neu, deren Stände eine ältere `adapterVersion` tragen, und legt
  fehlende Blöcke an (Besitzer, Warten und Papierkorb von der vorhandenen Scheibe).
- **Reihenfolge und Kennung:** `storeSnapshot` und `writeRevision` nehmen dasselbe Advisory-Lock (Quelle, ScheibenID).
  Ein Stand mit nicht größerer Folgenummer als `RawSnapshot.lastSequence` bzw. `Card.lastSequence` ändert nichts
  (SF-26), einer mehr als zehn Minuten in der Zukunft wird abgelehnt (`future`), eine Beobachtung mehr als 15 Minuten
  vor der Empfangszeit ebenso (`past`, `MAX_OBSERVED_LAG_MS`, SF-79: die Uhr der Brücke geht nach). Tests mit
  eingefrorenen Fällen geben deshalb `nowMs` = Beobachtung und schicken Fälle verschiedener Tage nicht in einem Stapel.
  Aus einem Heartbeat mit `sentAt` mehr als 60 s neben der Empfangszeit legt `recordHeartbeat` keine Uhrmessung an
  (`HEARTBEAT_CLOCK_MAX_MS`). Dieselbe ScheibenID Wochen später ohne gemeinsamen Schuss ist ein
  `CardIdentityConflictError`: der nächste Zyklus (`cycle`, SF-77). Die Kennung einer Scheibe ändert ein Stand nie,
  außer eine Scheibe aus dem PDF bekommt ihre Rohdaten.
- **Scheiben mit Angaben** ([[adr-033]], Nachtrag 27. Oktober 2026): Herkunft `raw`, `pdf`, `manual`, `treffsicher`.
  Scheiben ohne Brücke schreibt nur `writeEnteredCard` / `writeEnteredCardIn` (`src/lib/db/entered.ts`; Scan, Parser,
  Hand, Übernahme), geprüft über `checkDetails` und `detailsWriter` (`src/lib/entered/details.ts`: Rohdaten nie, vom
  Ausdruck nur der Ausdruck, eingetragene nur von Hand, aus Treffsicher von Hand, von der Übernahme oder vom Ausdruck,
  dann vom Ausdruck: so legt die Übernahme die Werte eines passenden Ausdrucks darüber). Die Angaben
  (Serien-Summen `SeriesSum`, Gesamtergebnis, Trefferlage) gehören zur Revision; `revisionSums` liest sie für
  Projektion und Nachrechnen, `revisionCounts` und `detailFlags` (`card-checks.ts`) rechnen die Merkmale (ohne Werte
  weder leer noch nur Probe, Scheiben der Brücke behalten alle Merkmale). Rohdaten an einer Scheibe vom Ausdruck sind eine neue
  Revision ohne „korrigiert“; eingetragene bekommen nie Rohdaten. Ort als Freitext (`Card.place`), Schlüssel der
  Übernahme `Card.importKey`. Die Ansichten lesen dafür (`reads.ts`): `provenanceOf` bildet die Herkunft an einer Stelle
  auf die Wörter der Ansichten ab (`raw` gemessen, `pdf` vom Ausdruck, `manual` und `treffsicher` eingetragen; ein `switch`
  ohne `default`), die Übersichten lesen `origin` und `projection.detail`, die Seite einer Scheibe dazu `place` und die
  Summen (`SUMS_SELECT`/`toCardSums` aus `cards.ts`, dieselben wie `revisionSums`), `patternCardsOf` die Trefferlage als
  Summe (`summaryCenter`). `CardScreen` wählt das Gerüst nach `detailLevel`. Die geteilte Seite zeigt die Herkunft, nie
  den Ort (`sharedCard`).
- **Von Hand eintragen** ([[spiegel-navigation]] „Von Hand eintragen“): Formular `/cards/new` und `/cards/[id]/edit`
  (`EnteredCardForm`), die Regeln rein in `src/lib/entered/form.ts` (`formToDetails`, `detailsToForm`, `problemText`),
  gespeichert nur über `saveEnteredCard` (`src/lib/entered/actions.ts`, Herkunft `manual`). Ohne Uhrzeit 12 Uhr und
  `Card.timeUnknown` (`timeKnown` in `reads.ts`). Der Ort entsteht im Formular nur beim Anlegen. Danach ändert man ihn
  bei jeder eigenen Scheibe ohne Brücke an einer Stelle, der Zeile „Ort“ im Kasten „Diese Scheibe“ (`CardPlace`,
  `setCardPlace`); `saveEnteredCard` lässt ihn beim Ändern stehen.
- **Belege** ([[adr-033]], Nachtrag 1f): bis zu `EVIDENCE_LIMIT` (10) Fotos oder PDFs an jeder eigenen, sichtbaren
  Scheibe, gleich welcher Herkunft (`CardEvidence`, eindeutig je Scheibe und Prüfsumme, Dateien unter
  `UPLOAD_DIR/evidence/`, alles in `src/lib/evidence/`). Name der Datei wie vom Browser (`evidenceFileName`), Fotos
  zeichnet der Browser als JPEG neu und behält den Stamm (`jpegNameOf`). Actions in `src/lib/evidence/actions.ts`: je
  Datei eine Anfrage (Schleife und Bericht im Browser: `attachAll`); die Grenze und „dieselbe Datei nur einmal“ gelten in
  der Transaktion unter `lockCard`; ein Beleg
  ist keine Angabe, also keine Revision. Entfernen löscht eine Zeile, die Datei räumt `removeOrphanEvidenceFiles` ab.
  Gelesen über `cardEvidenceList` (nur Besitzer, `VISIBLE_CARD`), Route `/api/evidence/<id>` mit dem Namen in
  `Content-Disposition`; nie auf der geteilten Seite. Ein Meyton-Ausdruck wird kein Beleg.
- **Schüsse herausnehmen** (SF-12, [[spiegel-navigation]] „Schüsse herausnehmen“): `Card.excludedShots` hält die
  Fingerabdrücke fremder Schüsse; `writeRevision` lässt sie bei jedem Stand und Neulesen weg und rückt Beginn und Ende
  nach (`withoutExcluded`, `shiftedSpan` in `cards.ts`). Gesetzt nur über `writeShotExclusion` (neue Revision, Grund
  `excluded`, unter der Sperre von `writeRevision`) und die Action `setExcludedShots`
  (`src/lib/excluded-shots/actions.ts`); herausgenommene kommen aus dem Rohstand (`excludedFromRaw` in `raw.ts`,
  SF-22), das Blatt liest `cardShotChoices` (nur Besitzer, nur `origin` `raw`), die Regeln rein in `rules.ts`, Texte in
  `texts.ts`, Rückfrage `cardShotsOut`. Zeile `CardShotsOut` im Kasten „Diese Scheibe“ nach „Disziplin“; die Metazeile
  nennt die Zahl (`cardMeta` mit `shotsOut`), die geteilte Seite nicht.
- **Familie mitgeführt:** `Card.familyId` kopiert die Familie der Disziplin für den Index; umhängen nur über
  `moveDisciplineFamily` (in der Transaktion des Aufrufers, mit den Scheiben) bzw. `setDisciplineFamily`.
- **Disziplinen einordnen** (Admin → Disziplinen, [[spiegel-target-library]]): Das Einlesen legt jede neue Disziplin
  selbst an (`disciplineFor` in `src/lib/db/disciplines.ts`, auch für `seed:own`): mit der Zuordnung einer eingeordneten
  Disziplin derselben Nummer (in Meyton umbenannt), sonst mit dem Vorschlag des Fachkerns, ignoriert bei Meytons Spielen
  und Trainingsscheiben (`suggestIgnore`). Eingeordnet erst mit `confirmedAt`. Felder: Scheibe (`targetId`, null = eigene
  Scheibe), Familie (auch eigene, Kennung aus dem Namen und fest, `familySlug`), Wertung
  (`officialScoring`, Vorgabe für Training und Wettkampf), Schusszahl (`plannedShots`: null aus der ID, 0 keine feste, `plannedShotsOf`), Serienlänge (`seriesShots`, `seriesShotsOf`), ohne Meyton-ID möglich (`meytonId` null; Anlegen im Admin mit „Neue Disziplin“, `createDiscipline`), Ignorieren
  (`ignoredAt`). Ändern sich Scheibe oder Schusszahl, steigt `Discipline.version`; `refreshStaleDisciplineCards` rechnet
  Scheiben mit anderer `Card.disciplineVersion` aus den Schüssen der aktuellen Revision nach (nach dem Speichern über
  `after()`, beim Start, stündlich). Gegenprobe und Merkmale der Disziplin rechnen Adapter und Nachrechnen mit denselben
  Funktionen (`src/lib/ingest/card-checks.ts`: `baseShotFlags`, `verifyShots`, `mappingFlags`); `verdaechtig` ist keine
  Korrektur (`sameScoring`). Ignorierte Disziplinen filtert `VISIBLE_CARD` (`SHOWN_DISCIPLINE`), `PENDING_CARD` nicht
  (die Bestätigung der ersten Scheibe gibt alle frei); „Offen“ und Papierkorb filtern zusätzlich. Was der Admin je Konto
  und in der Nutzung zählt, nimmt `COUNTED_CARD` ohne Bedingung an die Disziplin: Sonst verriete das Umschalten, wer eine
  Disziplin geschossen hat. Die Seite zeigt je Disziplin nur Zahlen der ganzen Anlage (letzte Scheibe als Monat, Anzeige
  am Stand und Schusszahl erst ab drei Schützen; der Server lässt sie darunter weg, `disciplines.ts`), nie je Konto.
  Scheibenbilder nur über `Object.hasOwn(TARGETS, …)` prüfen (`in` nimmt auch geerbte Schlüssel). Das Nachrechnen nimmt
  dieselbe Sperre wie `writeRevision` (Quelle, ScheibenID). Eigene Scheiben, deren Disziplin wartet, nennt Start
  (`waitingForDiscipline`).
- **Tests gegen die Dev-Datenbank:** je Datei eine eigene Anlage (`test/fixtures.ts`, `createTestSite`), am Ende
  gelöscht (Scheiben der Disziplinen, Kaskade über die Anlage, dazu Schütze und Familie); Dateien laufen nacheinander
  (`fileParallelism: false`). Testscheiben aus `test/generate.ts` (fester Seed, Werte aus der Lage über den Fachkern,
  Probe beim ersten Wertungsschuss gelöscht, `liveStates` für den offenen Durchgang), echte Snapshot-Folgen aus
  `@vereinsheim/ssmdb2-cases/frozen` (als Empfangszeit die Beobachtungszeit: die Fälle sind teils auf Tage nach heute
  datiert). `refreshProjections` in Tests nur mit `sourceId`.
- **Prisma 7 wie Ringwerk:** Client in `src/generated/prisma` (gitignored), `@prisma/adapter-pg`, keine URL im Schema.
  Nach einer Schemaänderung `prisma generate`, sonst meldet der Client unbekannte Felder.
- **Migrationen nur anhängen:** Spiegel ist deployt. Eine Schemaänderung bekommt eine neue Migration
  (`pnpm --filter spiegel exec prisma migrate dev --name <x>`); `…_init` und jede andere angewandte Migration bleiben
  unverändert. Die Dev-Datenbank setzt der User zurück (`pnpm --filter spiegel exec prisma migrate reset --force`);
  ein Agent setzt sie nicht zurück, Prisma und der Auto-Modus verlangen dafür den User.
- **Speicher** im Container messen, nicht auf dem Mac (macOS zählt anders; 765 MB auf dem Mac waren 227 MiB im
  Container): Standalone-Build in `node:26-alpine` mit `--memory=320m`, anmelden, Seiten abrufen, `docker stats`
  (Richtwerte: 57 MiB nach dem Start, 147 bis 152 MiB unter Last). Dafür einen eigenen
  `NEXTAUTH_SECRET` setzen: Produktion verweigert den Beispielwert aus `.env.example`. Mit dem echten Image und den
  Grenzen aus `compose.yml`: `tools/stack-e2e/run.sh --load <min>` (Richtwerte: Spitze 147 MiB, unter Last 108
  bis 112 MiB).
- **seed:own** nur gegen die lokale Dev-Datenbank `spiegel` (prüft die Adresse, `--force` für eine andere lokale).
- Ausgabe in Werkzeugen über `process.stdout.write`, nicht `console.log` (Lint). Werkzeuge und Quellen der App laufen
  unter tsx als CommonJS (`package.json` ohne `"type"`): kein `await` auf oberster Ebene, sondern `main().catch(…)`.
- **Skriptprüfung der App** (`tools/pruefen.ts` mit `@vereinsheim/pruefen`): Chrome headless über das DevTools-Protokoll mit dem `WebSocket` von Node,
  ohne Abhängigkeit; Klicks, Ziehen und Tasten sind echte Eingaben (`Input.dispatch*`), Fokus und `next/link` verhalten
  sich wie beim Menschen. Angemeldet mit dem Demo-Konto (vorher `seed:own --demo`). Geprüft wird ohne feste Zahlen
  (echte Daten): Sprungleiste, Kleben, Rücksprung mit Pille, „Alle Beobachtungen“, Blatt der Hilfe, Lineal mit Zeiger
  und Tastatur, Platz der Scheibe bei mehreren Fenstergrößen, kein seitliches Scrollen am Telefon und Felder ab 16 px (`minFieldPx`), Anker beim Laden,
  Blättern, Rückwege, Rekorde, Blatt „Filter“, Reiter in einer Zeile am Telefon, Fachbegriffe auf den ersten Ebenen, ein „?“ je Thema des Fortschritts,
  keine Skriptfehler; „Detailtiefen“ (Herkunft in Liste und Kopf, „–“ mit Grund, Filter nach Herkunft, Seiten aus Summen,
  Grundlage in Fortschritt, Trefferbild und Start, Vergleichen) mit den Demo-Scheiben aus `seed:own --demo`; `pickCard`
  nimmt nur gemessene Scheiben (`/cards?provenance=measured`); „Scheibe holen“ (Link auf einen Ausdruck eines eigenen
  Servers, Upload über `setFiles`, getippte ID, „Nicht mehr holen“, die Sperre `7fff0a03` aus `seed:own --demo`, am
  Ende alles endgültig gelöscht; „Belege“ an der Scheibe aus `pickCard`: zwei Dateien in einem Zug, Bericht, Rückfrage,
  am Ende wieder entfernt; `--start` gibt dem eigenen Server ein `UPLOAD_DIR` nur für den Lauf). Nicht im Gate (braucht Chrome, Server, Daten). Nach Änderungen an Bedienung oder Bausteinen:
  `pnpm build` (oder `pnpm check`), dann `pruefen --start`, damit die Prüfung den eigenen Stand sieht und nicht einen
  Dev-Server aus einem anderen Checkout. Neue Bedienung bekommt eine Prüfung dort. Eine Taste, die die Seite nicht nimmt,
  meldet `window.__keys` (Lauscher ganz außen; Alt+Pfeil wird dort abgefangen, sonst ginge der Browser zurück).
- **Ingest-API** ([[spiegel-ingest-pipeline]]): Route Handler unter
  `src/app/api/ingest/v1/` reichen nur an `src/lib/ingest/http.ts` durch (Handler nehmen `Request`, geben `Response`,
  testbar ohne Next). Dort erst die Grenzen (Token, Ratenbegrenzung, höchstens zwei Stapel, Bytegrenze, Vertrag), dann
  `ingestBatch` (`ingest.ts`: Epoche, Zustimmung, Sperren, verdeckt, Ablage, Adapter für jeden neuen Stand in Folge,
  geschrieben je Block der letzte; jeder Stand trägt danach `adapterVersion` und `block`). Kopplung, Token, Heartbeat und Zustand in `bridges.ts`, der Adapter in `meyton-ssmdb2.ts` (reine Funktion,
  Tests an allen Fällen von `ssmdb2-cases`).
  - **Nichts ohne Zustimmung speichern:** Was nicht zu einer aktiven SportpassID der Anlage passt (bestätigt, nicht
    abgelehnt) oder zu einem offenen Auftrag per ID mit passendem Abend (mit Ausdruck auch: begann höchstens fünf
    Minuten nach dem Druck und, hat die Scheibe Werte vom Ausdruck, beginnt Schuss für Schuss mit ihnen,
    `printedShotsFit`; sonst `printMismatch`), verwirft das Einlesen, bevor `storeSnapshot` läuft. Eine neue Regel dort braucht einen Test, der zeigt,
    dass nichts abgelegt wird.
  - **Logs nur mit Zahlen und festen Codes** (`Log` in `http.ts`), unerwartete Fehler nur mit ihrem Namen: Die Meldungen
    von Prisma enthalten Werte. Der Test in `http.test.ts` schickt einen Namen durch jede Fehlerart.
  - **Lebenszeichen** (`LIFESIGN` in `raw.ts`): ein Stand, der sich nur in `Scheiben.Zeitstempel` unterscheidet, wird
    am letzten vermerkt, ohne Zeile und ohne Adapter ([[adr-031]], Änderung vom 13. Oktober 2026).
  - **Zustände** schaltet der Heartbeat weiter (`advanceCardStates`), `complete` gilt erst endgültig. `writeRevision` hält
    `korrigiert` und `uhr-abweichung` dauerhaft; eine andere Anzeigeart ist keine Korrektur (`sameScoring`, SF-74).
  - **Admin → Anlage und Brücke** (`/admin/site`): Anlage, Brücken verbinden (Code nur in der Antwort der Action) und
    trennen, getrennte entfernen (`removeBridge`: nur getrennte, Rohdaten und Codes bleiben mit `bridgeId` null). Die Listen (`Ranking`)
    ordnet der Admin unter Admin → Listen zu (`/admin/lists`, Blatt je Liste wie bei Disziplinen, `src/lib/admin/rankings.ts`). Eine neue Epoche bestätigt niemand in der Oberfläche; die Übersicht
    zeigt nur einen Hinweis. Zustimmungen per Sportpass bestätigt oder lehnt der Admin am Konto ab
    (`/admin/users/[id]`, offene als Aufgabe in der Übersicht und als Link in „Konten“); eintragen kann nur der Schütze
    im Profil.
  - Tests gegen die Dev-Datenbank: `createTestSite` legt die Epoche bestätigt an; der Admin arbeitet auf der ersten
    Anlage (ADR-029: eine je Installation).
- **Was der Admin je Konto sieht:** Zahl der sichtbaren Scheiben, Tag
  der letzten, Wartende in „Offen“ und den Hinweis „noch keine Scheibe seit der Bestätigung“ (aktive Zustimmung älter als
  14 Tage ohne jede Scheibe, auch ohne gelöschte und zurückgewiesene), gezählt in `getUsers` über `groupBy`; in der Übersicht eine Zeile zur Nutzung. Nie
  Ergebnisse, Disziplinen oder Schüsse. Das sagt auch der Hinweistext (v2), dem der Schütze zustimmt.
- **Zustimmung per Sportpass** (`src/lib/consent/`): Zustände als reine
  Funktion `consentStatus` (wartet, aktiv, abgelehnt, zurück beim Admin; Ablehnung geht vor). Jeder Filter auf „aktiv“
  nimmt `ACTIVE_CONSENT` aus `status.ts` (`GET /state`, Einlesen), nie eine eigene Kopie. Der Hinweistext steht
  unveränderlich in `texts.ts` (`CONSENT_TEXTS`, Tests halten die Hashes von v1 und v2 fest; aktuell v2); ein neuer Wortlaut ist eine neue
  Version, die Zeile speichert `consentVersion`. Widerruf löscht die Zeile, die Scheiben bleiben. Entscheidungen
  des Admins tragen ihre Bedingung im `updateMany` selbst (zweimal → „Das hat gerade schon jemand entschieden. Lade die Seite neu.“). Das Formular schickt die
  Version des gezeigten Texts mit; die Grenze zählt und legt an unter der Sperre der Kontozeile. Eine Nummer je Konto:
  Für einen neuen Ausweis widerruft der Schütze die alte, die Scheiben bleiben. Konten, die schon mehrere Nummern haben,
  bleiben, wie sie sind.
- **Erste Scheibe:** Das Einlesen legt eine neue Scheibe als
  wartend an (`Card.ownerPending`), solange ihre Zustimmung kein `firstCardConfirmedAt` hat; spätere Stände ändern das
  nicht. **Jede Abfrage über eigene Scheiben für eine Ansicht nimmt `VISIBLE_CARD`** (`src/lib/db/visible.ts`), sonst
  steht eine wartende, also womöglich fremde Scheibe in Start, Liste oder Fortschritt; „Offen“ liest über `PENDING_CARD`
  (`pendingFirstCards`, `pendingCount` für die Zahl am Start-Symbol im Layout). „Ja, meine“ / „Nicht meine“ in
  `src/lib/first-card-actions.ts`, danach `revalidatePath("/", "layout")`. Entfernt wird nur über `purgeCards`
  (`src/lib/db/purge.ts`: Grabstein, Scheibe, ihre Stände nach dem **Beginn aus den Trefferzeiten**, nie nach der
  Beobachtung, verwaiste Zeilen), die Grundlage auch für Löschen und Papierkorb. Bleibt ein anderer Block derselben
  ScheibenID, gehen nur die Stände dieses Blocks; die Löschsperre entsteht, außer ein späterer Block bleibt. Sperren und Zyklen über
  `src/lib/db/blocks.ts` (`startHintMs`, `isKeyBlocked`, `maxCycleOfKey`); `storeSnapshot` prüft sie unter seiner
  Sperre (`startAtMs`). Beide Actions sperren zuerst die Zeile der Scheibe und gelten je Anlage und SportpassID.
- **Löschen mit Papierkorb:** `purgeCards(tx, ids, block)` hinterlässt einen Grabstein (`{ tombstone: reason }`, mit
  `userId` und `sportpassId` der Scheibe: wer gemeldet hat, unter welcher Nummer) oder die weiche Sperre des Besitzers
  (`{ lock: true }`, `DeleteLock`). Löschen setzt nur `deletedAt` (`src/lib/trash-actions.ts`: `deleteCard`,
  `restoreCard` bis 30 Tage, `purgeCardNow`, je unter `FOR UPDATE` der Zeile); nach 30 Tagen löscht `purgeExpiredTrash`
  (`src/lib/db/trash.ts`) beim Start und stündlich endgültig, je Scheibe unter der Sperre ihrer Zeile neu geprüft. Der
  Knopf steht im Kasten „Diese Scheibe“ am Ende der Seite einer Scheibe (`DeleteCard`), danach der Rückweg mit „Scheibe
  gelöscht · Rückgängig“ (`useUndo` aus `@vereinsheim/ui/design2/undo`, im Rahmen der App, überlebt die Navigation der
  Aktion). Eine alte Adresse einer gelöschten Scheibe führt in den Papierkorb (`ownCardState`). Der Papierkorb zeigt
  auch, was nicht von selbst wiederkommt (`blockedCards`: eigene Sperren und Meldungen „nicht meine“); die
  Admin-Übersicht zählt nur die Meldungen der Anlage, ohne Namen.
- **Scheibe holen** (`/scan`, `src/lib/fetch-card/`, [[spiegel-assignment]]): Kamera (`src/lib/scan/qr.ts`: natives
  `BarcodeDetector`, sonst `jsqr`), Link, PDF hochladen und getippte ID (`parseCardId`, acht Hex-Zeichen wie im Fuß, mit
  Tag) gehen alle über `fetchCard` (eine Transaktion unter der Sperre der Kontozeile):
  - Die eigene Scheibe des Abends (zuerst der Brücke über Quelle und ScheibenID, dann vom Ausdruck mit Auftrag dieser ID
    und dieses Tags, dann über `Printout.footerId`) öffnet sich; ein PDF hängt an (`attachPrintout`). Wartend → `/open`.
    Im Papierkorb: zurück, nach 30 Tagen `trashExpired`. Ungefüllt ohne offenen Auftrag: neuer Auftrag.
  - Fremde Scheibe der Brücke → `taken`; Grabstein oder Sperre eines anderen Kontos an diesem Abend → `blocked`.
  - Sonst ohne Wahl `choose` (nichts geschrieben, das Blatt „Neue Scheibe“ fragt, vorbelegt mit der Disziplin aus dem
    Kopf des Ausdrucks, wenn genau eine wählbare so heißt, `headerDisciplineId`; die Seite schickt dieselbe Quelle mit
    `{ disciplineId, kind }` noch einmal; der Ausdruck wird dabei zweimal gelesen, dieselbe Datei nach sha256). Mit Wahl:
    Disziplin eingeordnet (bestätigt, nicht ignoriert, Familie, Scheibenbild), ohne Ausdruck höchstens zehn ungefüllte
    offene Aufträge (`tooMany`, mit Ausdruck immer),
    eigene Sperren des Abends gelöscht, `writeEnteredCardIn` (Herkunft `pdf`, Beginn Druckzeit bzw. 12 Uhr, Art auch als
    `kindChoice`; mit den Werten und der Standnummer vom Ausdruck, wenn `detailsFromReading` sie gegen das Scheibenbild
    annimmt, sonst ohne und der Ausdruck `inconsistent`), Ausdruck an, Auftrag mit `cardId` (ein älterer offener ohne
    Scheibe bekommt sie). Öffnet oder holt es eine Scheibe vom Ausdruck ohne Brücke zurück, nimmt sie die Werte ihrer
    Ausdrucke an (`applyPrintoutValues`). Die eigene Scheibe des Abends sucht `ownCardOfEvening`, auch für den Import
    alter Ausdrucke (`fetch-card/import.ts`, ohne Auftrag).
  - **Scheibe aus Treffsicher** (`fetch-card/transferred.ts`, [[spiegel-account-transfer]] „Später geholter Ausdruck“):
    Ohne eigene Scheibe des Abends, nicht gesperrt, mit PDF und ohne eigene Löschsperre sucht `fetchCard` vor `choose`
    die übernommenen Scheiben des Abends (`transferredCardsFitting`, Regel `printoutFits`). Genau eine: `matched`,
    `adoptIntoTransferred` (Sperre, Ausdruck, Werte als Revision), mit Werten ein Auftrag. Mehrere: `choose` mit
    `several`, das Blatt sagt es (`SEVERAL_TRANSFERRED`). `importPrintoutIn` sucht ebenso (`matched`, `created` mit
    `several`); die Übernahme ruft es mit `matchTransferred: false`.
  - Actions in `fetch-card/actions.ts` (`fetchCardByLink`, `fetchCardByUpload`, `fetchCardById`, `stopCardFetch`), Texte
    in `fetch-card/texts.ts`, Dialoge `cardFetchStop`, `cardFetchDismiss`.
  - **Gefüllt** heißt: Die Scheibe des Auftrags hat eine Quelle (`UNFILLED` in `card-requests/queries.ts`). Heartbeat
    (`missing`, `held`, `mismatch`) und Einlesen schließen nur ungefüllte, `finishRequests` nur gefüllte, endgültige;
    Frist 30 Tage ab `windowAt`, dem ersten Zustand, der den Auftrag nennt; ohne läuft keiner ab (`expireRequests`:
    gefüllt `done`, sonst `expired`). Beim Einlesen füllt der passende Block die
    Scheibe vom Ausdruck (`fill` in `adaptKey`, `cardId` an `writeRevision`), [[spiegel-ingest-pipeline]].
  - „Nicht mehr holen“/„Entfernen“ (`dismissRequest`) setzen `withdrawn`, nie löschen; `purgeCards` zieht offene Aufträge
    der Scheibe zurück. Die Seite der Scheibe zeigt ID, PDF und Auftrag im Kasten „Diese Scheibe“ (`cardFetchInfo`,
    `CardPrintout`, `CardFetch`); eine Scheibe vom Ausdruck ohne offenen Auftrag trägt `waiting: false` („ohne Werte“,
    `withWaiting` in `reads.ts`). Ältere Aufträge ohne Scheibe stehen auf `/scan` (`legacyRequests`).
  - `bridgeState` nennt offene Aufträge aktiver Konten (`requests` mit Abend, dann alle Sperren): je Konto die gefüllten
    und zehn ungefüllte der jüngsten Abende (`requestWindow` in `openRequestsOf`), die übrigen warten. Kein Vertrag ändert
    sich.
- **Ausdrucke** (`src/lib/printouts/`, SP-1.7 b, [[meyton-printout]]): Bausteine ohne Oberfläche.
  - `fetchPrintout` holt per Link: nur http(s), keine Weiterleitungen, 1 MiB, 10 s, nur PDF, nach außen nur ein fester
    Grund. Keine Liste erlaubter Adressen ([[adr-028]], Restrisiko SF-47).
  - `readPrintoutIsolated` liest ID und Druckzeit in einem kurzlebigen Kindprozess (SF-48): 48 MB Heap, `--lite-mode`,
    Abbruch über 96 MiB RSS (Linux), harte Zeitgrenze erst nach „bereit“, einer zur Zeit, höchstens drei warten. Umgebung nur
    `NODE_ENV`. Danach in der restlichen Zeit die Werte (`printoutReading`, Protokoll mit zwei Zeilen: ID und Zeit gelten
    auch, wenn die Werte scheitern oder der Kindprozess dabei beendet wird; `protocol.ts` prüft beide mit zod und
    Grenzen). Unter Node < 26 startet er nicht (`nodeTooOld`, Log-Zeile, Grund `nodeVersion`). **Nie `@vereinsheim/meyton-pdf/printout` im Server importieren**, sonst liegt pdf.js im Prozess der App.
    In Produktion läuft das Bündel `printout-reader.mjs`, gebaut nach `next build` (`tools/build-reader.ts`) direkt in
    `.next/standalone/apps/spiegel`; in Dev und Tests die Quelle über `--import tsx`. Fehlt das Bündel in Produktion,
    meldet der Start es.
  - `storePrintout` prüft, liest und speichert die Datei nach sha256 unter `UPLOAD_DIR/printouts/` (in Produktion
    Pflicht), ohne Datenbank; nur mit ID und Druckzeit (ohne Zeitzone die Wanduhr der Anlage). Was kein Ausdruck ist,
    nennt es (`fileKind`, SF-83): `empty`, `image`, `notPdf`, `scanned` (PDF ohne Text und ohne ID), `noId`,
    `idConflict` (mehrere Ausdrucke); die Texte in `fetch-card/texts.ts` nennen je den Weg. Die Werte kommen als
    `PrintoutValuesRead` mit (Version des Lesers, Layout, Status, Lesung); `write: false` liest nur (Probelauf).
  - Werte vom Ausdruck ([[meyton-printout]] „Werte lesen“): `plausibility.ts` (rein: Scheibenbild aus den gezeichneten
    Ringen, auch wenn die Bilder wegfielen (`targetRingsPt`); `disciplineFit`: nur ein anderes Scheibenbild ist ein
    Widerspruch, die Schusszahl nicht; `DISCIPLINE_FACTS_SELECT`/`disciplineFacts` für die Aufrufer), `values.ts`
    (rein: `detailsFromReading` gestuft, mit Maßstab aus den Ringen, Lagen, Prüfung von Trefferlage, Trefferkreis,
    Streuwert und Teilern; passen nur die Lagen nicht, gelten die Werte ohne sie, `dropped`; `storedReading` liest
    gespeicherte Lesungen jeder Version; `readingOrder`, `withPositionsFirst`: bei gleichen Werten zuerst der Ausdruck
    mit Lagen), `apply.ts`
    (`applyPrintoutValues` unter der Sperre der Scheibe, Herkunft `pdf`, Standnummer), `reread.ts` (an Scheiben vom Ausdruck und aus Treffsicher ohne Brücke; neu lesen bei neuer
    `READER_VERSION`, beim Start und stündlich, höchstens 50, in Tests mit `siteId`: die Dev-Datenbank ist eine
    Prod-Kopie). `attachPrintout` schreibt die Spalten der Werte auch beim erneuten Anhängen (`writePrintoutValues`: nur eine
    stimmige Lesung überschreibt `ok`; nach einer Ablehnung rückt nur die Version vor, nach einem Lesefehler nicht). Eine Lesung, die nur nicht zur Disziplin passt, bleibt (`inconsistent` mit
    Lesung); `recomputeDisciplineCard` wendet sie nach einer anderen Disziplin neu an.
  - `attachPrintout(tx, file, cardId)` legt die Zeile in der Transaktion des Aufrufers an: Ein Ausdruck hängt immer an
    einer Scheibe. `printoutFile` liest die Datei nur für den Besitzer und nur wie die Seite der Scheibe (`VISIBLE_CARD`:
    nicht wartend, nicht im Papierkorb, nicht bei ignorierter Disziplin); die Route `/api/printouts/<id>`
    (`printouts/http.ts`) reicht nur durch (`inline`, `private, no-store`, `nosniff`).
  - Dateien löscht nur `removeOrphanFiles` (`removeOrphanPrintoutFiles`, `removeOrphanEvidenceFiles`, zusammen über
    `sweepUploadsSoon` in `src/lib/uploads.ts`: beim Start, stündlich nach dem Papierkorb, nach „Nicht meine“ und
    `purgeCardNow`): jede Datei ohne Zeile, älter als zehn Minuten; gibt es gar keine Scheibe, keine.
- **Ältere Scheiben nachladen:** Eine aktive Zustimmung ohne
  `historyLoadedAt` ist ein Auftrag mit `since` (`historyRequestedAt`, gesetzt beim Bestätigen und Aufheben; alte Zeilen:
  `confirmedAt`); `bridgeState` nennt sie in `history` und liefert dann alle Sperren, nicht nur die jüngsten 60 Tage.
  Der Heartbeat setzt `historyLoadedAt` nur für `historyDone` mit passendem `since` an aktiven, offenen Zustimmungen der
  Anlage mit aktivem Konto (sonst überschriebe ein altes „erledigt“ ein frisches Aufheben).
  „Offen“ zeigt je Nummer die **jüngste** wartende Scheibe (`pendingGroups`). Ein Admin hebt Meldungen „nicht meine“
  einer Zustimmung auf (`liftNotMine` in `src/lib/consent/actions.ts`, am Konto): Grabsteine der Nummer an der Anlage weg,
  `historyLoadedAt` und `firstCardConfirmedAt` null, die Scheiben kommen wartend wieder. Profil und Übersicht zeigen den
  Stand des Nachladens als Zustand.
- **Teilen per Link** ([[spiegel-navigation]] „Teilen per Link“): `Card.shareId` (UUID aus `randomUUID`, eindeutig) und
  `sharedAt`; `shareCard` (unter `lockCard`) und `stopSharingCard` (ein `updateMany`) in `src/lib/share-actions.ts`,
  ohne `revalidatePath`: Den Stand hält `CardScreen` (sofort aus dem Ergebnis, danach `router.refresh()`, ein anderer
  vom Server gilt) und gibt ihn über `CardActions` an `ShareCard` und `DeleteCard`. `deleteCard` beendet das Teilen. Die
  geteilte Seite liest nur über `sharedCard` (`PAGE_CARD_SELECT` mit `VISIBLE_CARD` und aktivem Konto, nie Angaben zum
  Besitzer) und rendert `CardScreen` mit `own={null}`: ohne Kontextleiste, Art, Wertung, den Kasten „Diese Scheibe“ und
  ohne Fortschreiben der Adresse. `proxy.ts` lässt `share/` frei (`src/proxy.test.ts`); die Kennung prüft `isShareId`,
  bevor eine Abfrage läuft. Skriptprüfung „Geteilte Scheibe“ in einem Fenster ohne Cookies
  (`newPage({ isolated: true })`).
- **Tagebuch** ([[spiegel-diary]], [[adr-033]]): ein eigener Teil in drei Zonen, die `src/parts/boundary.test.ts` im
  Gate prüft. Das Tagebuch (`src/diary/**`, `src/app/(app)/diary/**`) liest Scheiben nur über `src/lib/results-read.ts`
  und greift auf kein Modell des Ergebnisteils zu; der Ergebnisteil importiert das Tagebuch nie, nur `@/parts/*`
  (Zeilen `PartLine` an der Scheibe und auf Start, Kästen in Profil und Papierkorb, `diaryEnabled` für die Leiste,
  `diaryJobs` beim Start und stündlich, Export und Konto löschen); der Admin importiert keines von beiden. Die Tabellen
  `Diary*` haben keinen Fremdschlüssel auf Scheiben oder Familien, nur `User` kaskadiert. Je Konto abschaltbar
  (`DiarySettings.enabled`, aus heißt: keine Leiste, keine Stellen, `/diary` führt ins Profil). Werte 0 bis 100, gezeigt
  in fünf Stufen (`src/diary/scales.ts`). Scheiben vom selben Abend leitet `entryCards` (`src/diary/cards.ts`) beim
  Lesen ab; gespeichert wird nur Verknüpfen und Lösen (`DiaryEntryCard.link`). Ein Eintrag im Papierkorb hält keine
  Scheibe (`activeLinks`); seine Zeilen bleiben bis zu einer anderen Zuordnung, `restoreEntry` gibt nur freie zurück.
  „Eintrag anlegen“ an Scheibe und Start ist eine Server Action in `PartLine.run` (`PartLineAction`). Schreiben nur über `src/diary/entries.ts`
  (serialisierbar, Zeile des Eintrags `FOR UPDATE`), die Actions prüfen Sitzung und Schalter. Texte in
  `src/diary/texts.ts`, Folgen in `src/diary/consequences.ts`. Skriptprüfung im Abschnitt „Tagebuch“
  (`tools/pruefen-diary.ts`), die am Ende alle Einträge, Ziele und Abläufe des Demo-Kontos löscht und das Tagebuch
  ausschaltet. **Ziele** (`src/diary/goals/`): Spiegel misst (`measureGoal`, rein, über `resultGoalCards` und die Serien
  und Schusswerte der Projektion) in fünf Arten (Scheibe, Serie, Schnitt, Jeder Schuss, Streuung je Serie), auch offen
  ohne Ende; ob das Ziel erreicht ist, antwortet der Schütze („Hat es geklappt?“). Vorschläge für die Messlatte aus 180 Tagen
  (`suggest.ts`, über `previewGoalAction`). Die Seite eines Ziels rechnet beim Lesen aus Messung und Schussfolge der
  Projektion 10 (`GoalCard.sequence`): je Scheibe `reading.ts`, „Woran es hängt“ `detail.ts`, Urteile nur mit
  Mann-Whitney über Scheiben in `judgement.ts` („Kommst du näher?“, „Beim Üben“), Texte in `detail-text.ts`
  ([[spiegel-diary]] „Die Seite eines Ziels“). Auf Start der Kasten „Deine Ziele“ über `@/parts/start`
  ([[spiegel-diary]] „Ziele: messen, nicht urteilen“); seine Zeile zeigt auch die Liste der Ziele (Modell `goalRow` in
  `goals/row-text.ts`, Baustein `GoalRowBody` in `components/GoalRow.tsx`), oben dieselbe Frage (`askedGoal`).
  Übungen sind seit dem 2. Dezember 2026 Ziele: „geübt“ je Scheibe im Eintrag
  (`DiaryCardPractice`, Regel `practiceOf` in `practice.ts`, Chip und Blatt `PracticeChip`, geschrieben über
  `setCardPractice`), auf der Seite des Ziels der Kasten „Beim Üben“ ([[spiegel-diary]] „Geübt an der Scheibe“); die
  Adressen `/diary/exercises/…` leiten um, `DiaryExercise` ist Altbestand bis zum Löschen nach dem Release. **Abläufe** (`src/diary/routines/`) stehen
  im eigenen Reiter `/diary/routines` je Disziplin (`routineGroups`), ohne Disziplin unter „Ohne Disziplin“, bearbeitet
  als ein Text (`textToSteps`); „Fragen“ (`/diary/thread`, im Code der Faden) zeigt keine Abläufe. Client-Komponenten des
  Tagebuchs importieren aus `queries.ts`, `goals/queries.ts`, `goals/practice-read.ts` und `routines/queries.ts` nur Typen: Ein Wert daraus zieht
  die Datenbank ins Bündel des Browsers (`next build` scheitert mit `node:module`); geteilte Werte stehen in
  `src/diary/paths.ts` und `components/styles.ts`. **Auswertung** (`src/diary/analysis/`, `/diary/analysis`): Einflüsse
  gegen die Form (Abstand des Ø je Schuss zum Schnitt der fünf gezählten Scheiben vor dem Abend) und Selbstbild, alles
  beim Lesen gerechnet aus `resultFormCards`; es zählt jede Scheibe außer dem Einschießen (`warmup` aus
  `overviewCards`) und den Scheiben, die nicht zählen (`excluded`, `Card.excludedAt`), dieselbe Regel wie im
  Fortschritt, auch für Ziele über `resultGoalCards`; keine eigene Regel im Tagebuch. Die Reiter sind `TabBar` in der Client-Hülle `DiaryTabs` (wie `AdminTabs`:
  `renderLink` geht nicht von der Server-Komponente aus). Der zweite Reiter „Scheiben“ führt zur zuletzt besuchten
  Liste (`useCardsLink` aus `src/components/shell/cards-link.tsx`, gesetzt in `AppShell`); auf `/cards` setzt die Seite
  dieselbe Reiterzeile über die Nahtstelle `cardsDiaryTabs` (`src/parts/diary-tabs.tsx`) als `tabs` in `ListScreen`, nur
  mit Tagebuch; `ListHeader` setzt sie wie im Tagebuch unter den Titel, vor die Filter. Die Leiste markiert dann auf Liste und Scheibe „Tagebuch“ (`barAreaOf`). Die Übernahme aus Treffsicher schreibt über
  `src/parts/transfer/run.ts`.
- **Deine Daten** (Profil, `src/parts/account.ts`): `GET /api/account/export` gibt eine JSON-Datei als Strom
  (`resultsExport` in `src/lib/export/results.ts`, je 200 Scheiben eine Abfrage, und `diaryExport`), nur mit eigener
  Sitzung. `deleteOwnAccount` (`src/parts/account-actions.ts`) prüft das Passwort, lehnt das einzige aktive Admin-Konto
  ab (alle aktiven Admin-Zeilen `FOR UPDATE`) und löscht in einer Transaktion Zustimmungen, alle eigenen Scheiben über
  `purgeCards` und das Konto; Tests dazu in einer Transaktion, die zurückrollt (die Dev-Datenbank hat echte Admins).
- **Blättern hängt die Seite neu ein** (`key={card.id}`) und liest den Anker nur auf der eigenen Adresse (`useHash`): Next
  rendert die nächste Scheibe, solange die Adresse noch die der vorigen ist, und ihr `#position` war sonst der Reiter der
  nächsten.
