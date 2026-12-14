---
id: spiegel-langzeit
type: concept
title: "Spiegel über viele Scheiben — Langzeit-Konzept"
aliases: [spiegel-zeitraum, langzeit-konzept, fortschritt-konzept]
keywords: [analyse über den zeitraum, dein muster, woran arbeiten, ringverlust über den zeitraum, überblick, erkenntnisse, trefferbild als hauptbild, langzeit, zeitraum, saison, fortschritt, verlauf, formband, gleitender schnitt, rekorde, kalender, vergleich, zeitraum gegen zeitraum, besser werden, form, langzeit-trefferbild, dichte, umrisse, heatmap, filter, disziplin-familie, training, wettkampf, benannter zeitraum, auswahl, navigation, drill-down, ablesung, scheiben-liste, erkenntnisse, mindestzahl, nicht nachweisbar, grundlage, herkunft, trefferlage als summe, versatz, ohne lage je schuss]
part_of: ["[[spiegel]]"]
governed_by: ["[[adr-030]]"]
relates_to: ["[[spiegel-vergleichen]]", "[[spiegel-ui-design]]", "[[spiegel-roadmap]]", "[[spiegel-statistics]]", "[[spiegel-metrics]]", "[[spiegel-mobile]]", "[[spiegel-data-model]]", "[[statistics-visualization]]"]
---

**TL;DR** Die Seite eines Zeitraums (Bereich Fortschritt) ist für den Schützen selbst gebaut wie die Seite einer
Scheibe, nur über viele: Statt der Scheibe steht der Verlauf fest im Bild, statt des Schusses wird eine Scheibe
abgelesen, statt der Schusstabelle gibt es die Liste der Scheiben, darunter Zahlen und Analyse. Die Scheiben ergeben
sich aus Zeitraum und Filter; Zeiträume sind rollend, frei oder vom Schützen benannt. Vergleiche ziehen auf eine eigene
Seite ([[spiegel-vergleichen]]); bis dahin ist der Vergleich mit einem zweiten Zeitraum eingebaut und urteilt nur mit
Test. Die Analyse über den Zeitraum zeigt im Überblick nur Belegtes, das Trefferbild ist ein zweites Hauptbild neben
dem Verlauf (Konzept vom 21. Oktober 2026). Gebaut sind Fachkern (`shot-core/analysis/period.ts`, `records.ts`,
`pattern.ts`) und Seite (`shot-ui/period/*`, `PeriodPage`, in der App `/progress`) samt Trefferbild und den Reitern
Überblick („Dein Muster“), Ergebnis, Präzision und Lage; offen sind die Erkenntnisse im Überblick, der Reiter Zeit
und das Anlegen benannter Zeiträume. Treffsicher zeigt seine Statistik mit denselben Bausteinen
([[statistics-visualization]]).

## Grundentscheidungen

1. **Für den Schützen selbst.** Nicht für einen Trainer mit mehreren Schützen (SP-3.2) und nicht als Saison-Rückblick für den Verein.
2. **Zeitraum und Filter** bestimmen die Scheiben, nicht eine Auswahl von Hand und keine gepflegten Sammlungen. Die Menge wächst mit jedem Abend von selbst.
3. **Wie die Seite einer Scheibe.** Dasselbe Gerüst, dieselben Bausteine und Regeln, auch auf dem Telefon ([[spiegel-mobile]], [[spiegel-ui-design]]).
4. **Saison = eigene, benannte Zeiträume** des Schützen („Saison 26/27“, „Vorbereitung Landesmeisterschaft“), dazu rollende Vorgaben und ein freier Zeitraum. Keine Saison vom Verein, kein Kalenderjahr als Grenze.
5. **Vergleich auf einer eigenen Seite:** Bis zum 21. Oktober 2026 war der Vergleich eingebaut („Vergleichen mit …“
   im Blatt „Filter“, jede Zahl mit beiden Werten). Er zieht auf die Seite „Vergleichen“ ([[spiegel-vergleichen]]), der
   Fortschritt behält nur den stillen Bezug im Satz. Ein Urteil gibt es weiter nur mit Test.

## Fragen des Schützen

| Frage | Antwort auf der Seite | Katalog ([[spiegel-statistics]]) |
|---|---|---|
| Werde ich besser? | Verlauf je Scheibe mit gleitendem Schnitt und Formband, Vergleich mit dem Zeitraum davor | T1, T2, T3, C3 |
| Wie war die Saison? | Kopf mit Scheiben, Schüssen, Ø je Schuss, Bestwert; Rekorde | T6, R1–R8, R10, R11 |
| Bin ich gerade in Form? | die letzten Scheiben gegen den eigenen Schnitt, Boden und Decke | C4, T5 |
| Wo verliere ich Ringe? | Langzeit-Trefferbild, Lage über Zeit, Ausreißerrichtung, Schussposition in der Serie | L7, L9, L10, I7 |
| Was hat die neue Munition gebracht? | Vergleich nach Merkmal (nach SP-2.3) | C5, C6 |
| Wann schieße ich gut? | Tageszeit, Pause, Tempo gegen Wert | K1–K5, Z6, Z7 |

Die beiden letzten und „Wo verliere ich Ringe?“ brauchen, was noch offen ist (unten).

## Prinzipien

1. **Eine Familie, eine Wertung.** Die Disziplin-Familie ist Pflichtfilter, nie gemischt; Freihand und Auflage
   bleiben getrennt (SF-65). Ganze Ringe und Zehntel schalten wie überall um, Rekorde und Verläufe laufen je
   Wertung ([[spiegel-metrics]]).
2. **Je Schuss statt Summe.** Ergebnisse laufen als Ø je Schuss. Streumaße, die an der Schusszahl hängen, gelten
   nur bei gleichem n, sonst σ̂ (SF-60, SF-07).
3. **Jede Scheibe ist ein Punkt.** Der Verlauf zeigt Scheiben, nicht Schüsse. Über lange Zeiträume fasst er sie
   je Monat zusammen (Median, Boden und Decke, T5).
4. **Ehrlich vergleichen.** Ein Unterschied bekommt nur ein Urteil („besser“, „schwächer“), wenn ein Test ihn zeigt;
   sonst „kein klarer Unterschied“. Mindestzahlen gelten für Scheiben, nicht nur für Schüsse: Viele Schüsse aus
   wenigen Abenden sind keine breite Grundlage.
5. **Vom Zeitraum zur Scheibe und zurück.** Jeder Punkt führt zu seiner Scheibe, „zurück“ bringt in den
   Zeitraum mit Filter und gewählter Scheibe (Adresse wie auf der Scheibe).
6. **Dieselben Bausteine.** Ein Gerüst wie `CardPage` (`PeriodPage`), Sprungleiste, Lineal, Hilfe als Blatt,
   Design 2 ([[adr-030]]).

## Die Seite eines Zeitraums

Der Bereich **Fortschritt** der App-Navigation ([[spiegel-ui-design]], „Navigation“) ist die Seite eines Zeitraums.
Vergleiche stehen auf der eigenen Seite „Vergleichen“ unter Fortschritt ([[spiegel-vergleichen]]); bis sie gebaut ist,
bleibt der eingebaute Vergleich.

| Seite einer Scheibe | Seite eines Zeitraums |
|---|---|
| Kopf: Disziplin, Datum, Beobachtungen | Kopf: Zeitraum, Familie, Satz |
| Ergebnis-Box: Ergebnis, Schüsse, Zehner … | Ergebnis-Box: Ø je Schuss, Scheiben, Wertungsschüsse, beste Scheibe, mit Vergleich das Urteil |
| Scheibe, fest im Bild | **Verlauf**, fest im Bild |
| Serien unter der Scheibe | Umfang je Woche oder Kalender unter dem Verlauf (T6, T7) |
| Ablesung des Schusses | Ablesung der Scheibe: Datum, Wert, kleine Scheibe, „Scheibe öffnen“ |
| Schusstabelle | Liste der Scheiben, neueste oben, mit Abstand zum Schnitt |
| Kacheln im Überblick der Analyse | Zahlen über den Zeitraum, mit Vergleichswert |
| Analyse in fünf Reitern | Analyse in drei Reitern: Ergebnis (Rekorde), Präzision, Lage; Überblick und Zeit offen |

### Einstieg

- **Fortschritt** in der Navigation öffnet den zuletzt übernommenen Zeitraum (gemerkt je Gerät,
  [[spiegel-navigation]]); ohne ihn die letzten 90 Tage der zuletzt geschossenen Familie.
- **Von Start:** „Form der letzten 90 Tage“ führt in den Fortschritt mit Vergleich, „Dein Muster“ mit „Im
  Fortschritt ansehen“ in die letzten 90 Tage mit dem Trefferbild als Hauptbild (`show=target`). „Noch N weitere
  Rekorde im Fortschritt“ öffnet den Reiter „Ergebnis“ (`#result`).
- **Aus der Scheiben-Liste:** „Im Fortschritt zeigen“ im Blatt „Filter“ nimmt Familie, Art und Zeitraum mit;
  umgekehrt „Alle in Scheiben zeigen“.
- **Aus einer Scheibe:** Der Rückweg einer aus dem Fortschritt geöffneten Scheibe führt in ihren Zeitraum, ihr Punkt
  ist gewählt. Ein Weg „Im Verlauf zeigen“ von jeder Scheibe gehört zur Auswahl ([[spiegel-navigation]]) und ist
  offen.

### Kopf

- **Eine Zeile Bedienung:** Familie (Pflicht) als Segment, dahinter ein Chip mit dem Zeitraum und dem, was abweicht
  („Letzte 90 Tage · Training · mit Zeitraum davor“), danach der Wechsel-Chip der Wertung der Familie
  ([[spiegel-navigation]], „Wertung je Scheibe und je Familie“).
- **Blatt „Filter“** hinter dem Chip, auf dem Telefon von unten; die Wahl gilt mit „Übernehmen“:
  - rollende Vorgaben: letzte 30 Tage, letzte 90 Tage, letzte 6 Monate (182 Tage, das Mittelmaß zwischen 90 Tagen
    und einem Jahr), letzte 12 Monate, alles
  - die benannten Zeiträume des Schützen
  - frei von … bis
  - „Vergleichen mit“: ohne, der gleich lange Zeitraum davor, ein benannter Zeitraum (später ein Merkmal); Scheiben,
    die in beiden Zeiträumen liegen, zählen nur im gewählten
  - Art (alle, Training, Wettkampf), „Einschießen mitzählen“ (Vorgabe aus, darunter leise der Hinweis)
  - „Als Zeitraum speichern“ fehlt noch.
- **Ergebnis-Box** wie `CardResult`: Ø je Schuss über alle Wertungsschüsse groß ([[adr-034]]), darunter Scheiben und
  Wertungsschüsse, die beste Scheibe unter der häufigsten Schusszahl (eine kurze Scheibe hätte es sonst leichter).
  Bei einem Vergleich steht dazu der Unterschied mit Urteil, etwa „+0,08 gegen Zeitraum davor · kein klarer
  Unterschied“.
- **Ein Satz** beantwortet „Werde ich besser?“: ohne gewählten Vergleich still gegen den Zeitraum davor, bei
  „Alles“ die letzten 90 Tage gegen die 90 davor; Verlauf und Ergebnis-Box zeigen einen Vergleich nur, wenn er
  gewählt ist.
- **Wertung:** Der Fortschritt rechnet in der Wertung der Familie; umgestellt wird sie über den Chip, automatisch
  gespeichert.
- **Zeile „Dein Muster“** unter dem Satz: die Antwort in einem kurzen Satz ohne Zahl („Die Ringe hängen an der
  Streuung.“, unter zehn Scheiben „Noch zu wenige Scheiben.“) und „Ansehen“, das den Reiter „Überblick“ öffnet und die
  Analyse ins Bild holt. Die Zeile ist in beiden Zuständen gleich hoch (unter 768 px zwei Zeilen frei).

### Sprungleiste

„Verlauf · Scheiben · Zahlen · Analyse“, vier Felder in derselben Leiste wie auf der Scheibe.

### Verlauf (oben, fest im Bild ab 768 px)

- **Kennzahl über einen Umschalter:** Ø je Schuss (Vorgabe), Streuung (σ), Zehner, Tempo; nur Kennzahlen, die nicht
  an der Schusszahl hängen.
- **Darstellung:** Punkte je Scheibe, der gleitende Schnitt als Linie, das Formband als Fläche (T1, T2). Ab 60
  Scheiben „je Monat“ mit Median und Boden bis Decke, bis der Schütze selbst wählt; Boden ist das schwächere Ende (bei
  σ das P90), beim Tempo nur die Spanne.
- **Antippen** wählt eine Scheibe über das Lineal ([[spiegel-mobile]]): Die Ablesung rechts (auf dem Telefon kompakt
  unter dem Verlauf, mit demselben Knopf; ein Rekord springt dort ans Diagramm) zeigt Datum, Wert, eine kleine Scheibe
  und „Scheibe öffnen“. Verlauf, Liste und Ablesung teilen die Wahl. Entschieden am 16. November 2026: Als Textzeile
  sah am Telefon niemand den Link „Scheibe öffnen“.
- **Mit Vergleich** (nur noch auf der Seite Vergleichen): Beide Zeiträume liegen übereinander auf der Zeit seit ihrem
  Beginn, jeder in seiner Farbe. Unter der Achse stehen die Monate beider ([[spiegel-vergleichen]]).
- **Umfang darunter**, umschaltbar „Wochen | Kalender“ (die Wahl steht nicht in der Adresse):
  - Wochen: Säulen je Woche, beschriftet mit dem Montag.
  - Kalender (T7): je Woche eine Spalte Montag bis Sonntag, getönt in vier Stufen nach den Schüssen des Abends
    (relativ zum stärksten Tag), ein Abend mit Wettkampf mit goldenem Rand. Ein Trainingstag ist ein Link an seinen
    Abend in der Liste (Anker, markiert); sein Name nennt Tag, Scheiben und Schüsse. Er zeigt so viele ganze Wochen,
    wie nebeneinander passen, und blättert mit „‹ früher“ und „später ›“; Tage außerhalb des Zeitraums stehen blass
    ([[spiegel-navigation]]).

### Liste und Ablesung

- **Abstand zum Schnitt:** zu den bis zu fünf Scheiben davor, ohne die Scheibe selbst, auch über den Anfang des
  Zeitraums hinweg. Das ist der eine Bezug für eine Scheibe; sein „?“ steht an der Ablesung („Abstand zum Schnitt
  davor“).
- Die Liste zeigt zehn Scheiben und „Alle zeigen“.

### Zahlen und Analyse

- **Zahlen:** sechs Kacheln über den Zeitraum (über alle Schüsse, das Tempo als Mittel je Scheibe; nur Kennzahlen, die nicht an der Schusszahl
  hängen). Mit Vergleich stehen in jeder Kachel der Wert dort, Δ und das Urteil in Alltagsworten: „deutlich besser“,
  „schwächer“, „kein klarer Unterschied“; die Kacheln heißen „Streuung“ und „Tempo“.
- **Analyse heute: „Rekorde“** über alle Scheiben der Familie (Reihenfolge und Bedeutung entschieden am
  29. November 2026):
  - Vier Gruppen nach dem, was ein Rekord sagt, je mit einem Satz: Ergebnis („Wie hoch du kommst.“: R1, R2, R8),
    Präzision („Wie eng die Gruppe wird.“: R4, R3), Zehner („Wie oft du die Mitte triffst.“: R6, R5, R7) und Konstanz
    („Wie gleichmäßig du schießt, nicht wie hoch.“: Folge ohne Schuss unter 9, R10, R11).
  - Oben stehen die Rekorde der **üblichen Schusszahl** und die ohne Schusszahl (bester Teiler, engste Serie zu zehn,
    die Folgen, beste Form). Der Kopf der Karte nennt sie („Scheiben zu 40 Schuss“), die Zeilen heißen kurz („Beste
    Scheibe: 394 Ringe“). Eine Serie behält ihre Länge („Beste Serie zu 10 Schuss“).
  - Üblich ist die häufigste Schusszahl der Scheiben, die für Rekorde zählen, in den 365 Tagen vor heute, bei Gleichstand
    die größere; ohne Scheibe in diesem Jahr über alle. Für Rekorde je Serie gilt ebenso die übliche Serienlänge. Weder
    der Filter „Art“ noch „Einschießen mitzählen“ ändert sie, Einschießen zählt nie mit (`usualShots` im Fachkern, eine
    Zahl für Fortschritt und Start).
  - Rekorde anderer Schusszahlen liegen zugeklappt unter „Andere Schusszahlen (20 Schuss: 6 Rekorde)“ mit voller
    Bezeichnung; offen, wenn darin ein neuer liegt. Jeder Rekord steht einmal.
  - „neu“ (ein Punkt in Gold, das Wort daneben) trägt ein Rekord aus dem gewählten Zeitraum, der einen früheren
    ablöst: Vor dem Zeitraum gab es schon einen Rekord derselben Art und Schusszahl (`replacedRecordKeys`, dieselbe
    Regel wie auf Start, seit 1. Dezember 2026). Der erste Rekord einer Schusszahl und die erste beste Form sind keine
    neuen. Bei „Alles“ steht die Marke nie. Ohne neuen Rekord steht „Im Zeitraum kein neuer Rekord.“.
  - Die ganze Zeile eines Rekords ist der Knopf, mit Linien dazwischen wie in der Liste der Scheiben.
  - Die Rekorde der gewählten Scheibe sind markiert und sagen „gezeigt“. Liegt die Scheibe außerhalb des Zeitraums,
    steht „außerhalb“ ohne Knopf.
- **Einschießen** (entschieden am 29. Oktober 2026, SF-05): Eine Scheibe nur aus Probe, die vor einer Wertung ihres
  Abends (vor 4 Uhr der Vortag) in derselben Familie beginnt, ist Einschießen (`warmupIds` im Fachkern). Es zählt in
  Fortschritt, Vergleichen und Start (Schnitte, Form, Formband, Rekorde) nur mit „Einschießen mitzählen“ (Vorgabe aus,
  `includeWarmup`, Adresse `warmup=1`). Jede andere Scheibe nur aus Probe zählt immer wie ein Training, auch Probe nach
  der letzten Wertung des Abends. Als Wertung zählt dafür eine Scheibe mit Wertungsschuss oder ein Ausdruck, der noch
  auf die Anlage wartet; ein leerer Stand macht kein Einschießen, eine Scheibe ohne bekannte Uhrzeit (12 Uhr als
  Platzhalter) ist weder Einschießen noch Wertung. Die Regel gilt beim Lesen: `overviewCards` markiert über `markWarmup` (`shot-ui`) mit
  den sichtbaren Scheiben; eine gelöschte Wertung macht kein Einschießen. Der Kopf nennt es („14 Scheiben, 2
  Einschießen nicht gezählt“, dahinter „?“ zur Hilfe „Einschießen“), Umfang, Wochen und Kalender zählen alle Scheiben.
  Eine Scheibe, die der Schütze aus den Zahlen genommen hat, fehlt im Fortschritt ganz, auch in Umfang und Kalender
  ([[spiegel-navigation]] „Zählt nicht“).
  Im Verlauf steht Einschießen mit Schalter hohl wie jede Scheibe nur aus Probe.
- **Analyse über den Zeitraum** (SP-2.7, Konzept vom 21. Oktober 2026, mit dem User abgestimmt): siehe den
  folgenden Abschnitt.

### Analyse über den Zeitraum: Fragen statt Kennzahlen

Ziel ist ein Profi-Werkzeug, das nicht dazugebaut wirkt: Der Katalog hinter der Seite ist groß, die Seite bleibt kurz.
Drei Grundsätze:

1. **Der Überblick zeigt nur, was belegt ist.** Höchstens drei Erkenntnisse als Satz, jede mit Test und Mindestzahl,
   geordnet nach den Ringen, die sie kosten („Rechts tief kostet die meisten Ringe“, „Nach Pausen schwächer“). Jeder
   Satz führt in seinen Reiter, eine Erkenntnis über zwei Gruppen (Wettkampf gegen Training) auf die Seite
   „Vergleichen“ ([[spiegel-vergleichen]]). Was nichts zeigt, steht leise in einer Zeile („Kein klarer Unterschied:
   Tageszeit, Platz in der Serie, erster Schuss“). Weil der Überblick viele Fragen auf einmal prüft, korrigiert er für
   Mehrfachtests (Holm), belegt per Simulation wie B19.
2. **Die Reiter sind das Werkzeug**, mit wenigen Karten je Reiter und derselben Ordnung wie auf der Scheibe:

| Reiter | Inhalt | Katalog |
|---|---|---|
| Überblick | „Dein Muster“ (gebaut, unten); später höchstens drei belegte Erkenntnisse, darunter, was ohne klaren Unterschied blieb | E9, L4, L9, L10 |
| Ergebnis | Rekorde, Verteilung der Serien und Ringanteile über die Zeit, Abstandskurve | R1–R8, R10, R11, V3–V5 |
| Präzision | Form über mehrere Scheiben als Ellipse (gepoolt, rund oder länglich) | L9 |
| Lage | Lage über Zeit (Schwerpunkt je Scheibe als zwei Zeitreihen), Ausreißerrichtung | L10, L7 |
| Zeit | Platz in der Serie, Reaktion nach schwachem Schuss, erster Wertungsschuss, Tempo gegen Wert, Tageszeit, Pause, Trendsteigung | I7–I9, Z6, Z7, K2, K4, T4 |

3. **Das Trefferbild ist Hauptbild, keine Karte:** Wo auf der Scheibe die Scheibe steht, steht hier der Verlauf; ein
   Umschalter „Verlauf | Trefferbild“ zeigt an derselben Stelle das Langzeit-Trefferbild (L9, unten). Ablesung, Liste
   und Zahlen bleiben, wie sie sind.

Was nicht hierher gehört: Wettkampf gegen Training (W1–W4) und jeder andere Vergleich stehen auf der Seite
„Vergleichen“; Munitionslos und Ausrüstung (K1) brauchen Angaben (SP-2.3); Befinden (K6) und Selbstbild liegen im
Tagebuch ([[adr-033]]), das denselben Fachkern nutzt.

**Angaben und Grundlage ([[adr-033]]):** Jede Auswertung nennt die Angabe, die sie braucht (Lage je Schuss, Zeit,
Serien), und zählt jede Scheibe, so weit ihre Angaben reichen. Die Grundlage steht dabei („über 31 von 38 Scheiben, 7
ohne Lage“). Eine Trefferlage nur als Summe (Ausdruck, Handeingabe) zählt im Schwerpunkt je Scheibe (L10), nie im
Dichtebild (L9) und nie in der Ausreißerrichtung (L7).

**Gebaut wird in drei Plänen:** 1. Trefferbild und Lage (L9, L10, L7, Reiter Ergebnis, Präzision, Lage); 2. die Seite
„Vergleichen“ samt Umzug des Vergleichs aus dem Fortschritt (C2, C3, W1); 3. Überblick und die Reiter Zeit und
Ergebnis (I7–I9, Z6, Z7, K2, K4, T4, V3–V5, W2–W4 als Zeilen im Vergleich).

### Dein Muster (gebaut)

Konzept „Woran arbeiten“ vom 29. November 2026, mit dem User abgestimmt. Start und Fortschritt sagen, woran die Ringe
hängen, in höchstens drei Sätzen in fester Folge (`ownPattern` in `shot-ui/period/ownPattern.ts`, Karte
`OwnPatternCard`, Erklärung `dein-muster` in `shot-help`):

1. **Ringverlust:** „Die Ringe hängen an der Streuung. Auf 40 Schuss fehlen dir im Schnitt 51 Ringe, etwa 48 durch die
   Streuung, 3 durch die Lage.“ Die Summe über alle Schüsse der Scheiben mit Ringverlust (`pooledRingLoss`), gerechnet
   auf die übliche Schusszahl der Familie (`itemUsual`/`projectedUsual`, dieselbe wie bei den Rekorden). Den Lage-Anteil
   nennt der Satz nur bei belegtem Versatz und wenn er gerundet über null liegt (`shownRingLoss`, wie die Kachel einer
   Scheibe); sonst „Sie gehen auf die Streuung, ein Versatz ist nicht belegt.“ bzw. bei belegtem Versatz, der keine Ringe kostet, „Sie gehen fast alle auf die Streuung.“ (kein „die Lage kostet nichts“ vor dem Satz zur Lage)
   „An der Lage“ heißt es nur, wenn der Lage-Anteil größer ist als die Streuung. Der Lage-Anteil je Scheibe misst gegen
   ihre eigene Mitte; das sagt die Erklärung. Ohne übliche Schusszahl (keine Scheibe, die für Rekorde zählt) kein Satz.
2. **Lage:** „Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.“ nur bei `positionOverTime().verdict === "offset"`.
3. **Form:** „Die Gruppe ist länglich, eher waagrecht.“ nur bei „länglich“ (`periodShape`).

Lage und Form urteilen wie das Trefferbild (`patternVerdicts`, dieselben Scheiben wie `patternIds`), keine eigenen
Tests. Trägt kein Urteil einen Satz: „Kein klares Muster.“ Darunter die Grundlage („Über 12 Scheiben mit Lage je Schuss,
zusammen 480 Schuss.“). Gezählt werden Scheiben mit Ringverlust (jeder Schuss mit Lage, Scheibenbild der Disziplin),
ohne „zählt nicht“, Einschießen nur mit dem Schalter. **Ab zehn** solchen Scheiben im Zeitraum, darunter dieselbe Karte
mit einem Satz: „Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum sind es N.“ Keine Hinweise
zum Visier, keine Fachbegriffe (`JARGON` der Skriptprüfung prüft Karte und Kopfzeile).

- **Start:** die Karte nach den Abenden in ihrer Spalte, für die Familie der Form und fest die letzten 90 Tage, in der
  Wertung der Familie.
- **Fortschritt:** die Zeile im Kopf und der erste Reiter „Überblick“ der Analyse (Vorgabe-Reiter). Die Belege führen
  in die Reiter Lage und Präzision.
- **Rechnen:** auf dem Server (`startPageData`, `progressPageData`), die Sätze gehen fertig an den Browser; unter der
  Mindestzahl liest der Server keine Lagen. Der Ringverlust je Scheibe steht in der Projektion (`CardProjection.ringLoss`,
  [[spiegel-db-schema]]). Gemessen bei 1.564 Scheiben (`pnpm --filter spiegel measure`): Start 111 → 129 ms, Fortschritt
  „Alles“ 129 → 169 ms auf dem Server.

### Langzeit-Trefferbild (gebaut)

- **Umschalter** „Verlauf | Trefferbild“ als erste Zeile der Karte des Hauptbilds (`PeriodChartBar`, `show=target` in
  der Adresse, die Sprungleiste heißt dann „Trefferbild“); beim Trefferbild steht dort nur noch sein „?“. Beim
  Verlauf steht rechts in derselben Zeile seine Darstellung („je Scheibe | je Monat“) mit dem „?“, darunter die
  Kennzahl: zwei Zeilen Bedienung statt drei. Erst unter 26rem Breite der Karte (Telefon) rutscht die Darstellung in
  eine dritte Zeile.
- **Eine Sicht, wo die Schüsse lagen.** Eine zweite Sicht „Form“ (jede Scheibe auf ihre Mitte geschoben) gab es bis
  zum 21. Oktober 2026; sie sah der Lage zu ähnlich, um verstanden zu werden. Die Form steht jetzt als Ellipse im
  Reiter Präzision.
- **Auf derselben Scheibe wie die Seite einer Scheibe:** Beide zeichnen das Scheibenbild über einen Baustein
  (`TargetBoard`: Papier, Spiegel, Ringe, Ringzahlen auf vier Achsen, gestrichelte Innenzehn bei der Luftpistole).
- **Drei Stile nach der Zahl der Schüsse** (`PatternStyle`):
  - unter 50 Schuss jeder Treffer in Kalibergröße und Ringfarbe (`rings`), eine Dichte sagt dann nichts;
  - bis 3.000 Schuss jeder Treffer in Kalibergröße, gefärbt nach der Dichte an seiner Stelle (`shots`): sechs Bänder,
    deren Grenzen 99 von 100, neun Zehntel, drei Viertel, die Hälfte, ein Viertel und ein Zehntel der Schüsse
    umschließen (`HEAT_SHARES`), in fünf Farben von ganz selten (hellviolett, `heat-0`) bis oft (gelb, `heat-4`); das
    zweite und dritte Band teilen sich eine, damit benachbarte Stufen auch bei Farbschwäche zu trennen sind; die dichten
    zuletzt
    gezeichnet, Deckkraft 0,85, Ringe und Ringzahlen darüber, damit man sieht, was wo ist; der Ausschnitt reicht bis
    zum weitesten Schuss, höchstens 1,6-mal so weit wie 99 % der Schüsse, wer dann draußen liegt, wird unter dem Bild
    gezählt („1 Schuss liegt außerhalb des Bilds.“);
  - über 3.000 Schuss (`PATTERN_SHOTS_MAX`, Menge an den Browser) nur die Umrisse (`outlines`), ohne Knopf,
    Ausschnitt 99 % der Schüsse × 1,35. Dieselben Schwellen gelten beim Vergleichen. Bis zum 22. Oktober 2026 stand
    hier die Dichte als sechs Bänder in den Farben der Treffer. Mit den Umrissen fielen sie weg: Sie waren nur eine
    Notlösung, weil der Server keine Tausende Treffer schickt, und die eigenen Daten erreichen 3.000 Schuss in Jahren
    nicht (Luftpistole „Alles“ 985 Schuss).
- **Warum Treffer in Dichtefarbe:** Der User verglich am 21. Oktober 2026 Heatmap, Treffer in Ringfarbe und Treffer in
  Dichtefarbe an den eigenen Daten. Treffer in Ringfarbe wiederholen nur die Ringe (die Farbe hängt am Abstand zur
  Mitte), bei vielen Schüssen versinkt die Dichte; die reine Heatmap zeigt keine Treffer. Treffer in Dichtefarbe zeigen
  jeden Schuss, die seltenen und den Kern. Verworfen davor: hellblaue Flächen, eine zurückgenommene dunkle Scheibe,
  eigene Ringe mit Saum, einzelne seltene Treffer über einer Heatmap.
- Die Legende sagt in Worten, was die Farbe heißt: ab 50 Schuss „Jeder Punkt ist ein Schuss. Die Farbe sagt, wie oft
  dort getroffen wurde.“ mit fünf Kästchen „selten … oft“, darunter „Jeder Punkt ist ein Schuss, in der Farbe seines
  Rings.“ mit den vier Ringfarben ([[conventions]] §4 „Farbe nie allein“).
- **Dichte oder Umrisse:** Von 50 bis 3.000 Schuss schaltet ein runder Knopf oben links im Bild (`CornerButton`, Kreis in einem
  gestrichelten) statt der Dichte die Umrisse wie beim Vergleichen ([[spiegel-vergleichen]]): durchgezogen und leicht
  getönt die Fläche mit der Hälfte der Schüsse, gestrichelt die mit 9 von 10, in der Farbe der Seite A
  (`compare-a`), der geviertelte Kreis bleibt. Gezeichnet von einem Baustein für beide Seiten (`DensityOutlines`), die
  Legende ist dieselbe („Durchgezogen: die Hälfte der Schüsse. Gestrichelt: 9 von 10.“). Unter 50 Schuss gibt es kein
  Raster und keinen Knopf, darüber nur die Umrisse. Die Wahl ist, wie gezeichnet wird, nicht was man sieht: Sie steht nicht in der Adresse,
  sondern im Gerät (`localStorage` unter `spiegel-pattern-view`, `usePatternView` in Spiegel; der Baustein ist gesteuert), Vorgabe ist die Dichte. Der User wollte am
  22. Oktober 2026 beides haben: die Dichte zeigt jeden Treffer, die Umrisse lesen sich wie der Vergleich.
- **Der geviertelte Kreis** ist die Mitte aller Schüsse ([[adr-034]]). Den Bereich, in dem sie sicher liegt, rechnet
  der Fachkern mit (`region`); im Trefferbild ginge er bei vielen Schüssen unter dem Kreis und den Treffern unter.
- **Ein Satz unter dem Bild** gibt die Antwort: zuerst die Lage („versetzt: rechts tief“ oder ohne gesicherten Versatz
  „Deine Mitte liegt 2,9 mm hoch. Ob das so bleibt, ist mit 7 Scheiben noch nicht sicher.“, nie „passt“ neben einem
  Kreis, der daneben liegt; Test je Richtung über Schüsse und Abende), dann die Form („länglich, eher waagrecht“ oder „keine klare Richtung“, Test über die
  gepoolte Form); ohne Urteil über die Form kein zweiter Satz.
- **Rechnen auf dem Server:** aus den gespeicherten Lagen der Projektion (`marks`, 10 µm), erst wenn das Bild oder die
  Reiter Präzision und Lage es brauchen (`periodPatternAction`); an den Browser gehen bis 3.000 Schuss die Treffer mit
  ihrem Band, ab 50 Schuss das Raster von 64 × 64 (für die Umrisse), dazu der Schwerpunkt je Scheibe. Gemessen: „Alles“ mit 1.564 Scheiben (nur Raster) 56 ms und 156 KB, 90 Tage (76 Scheiben, Treffer in Dichtefarbe und Raster) 8 ms und 51 KB
  ([[spiegel-db-schema]]). Die Dichte glättet 1,3-mal so stark wie nach Silverman, die Ränder sind weiche Kurven.
- **Reiter Präzision:** die Form über mehrere Scheiben als Ellipse (doppelte Halbachsen der gepoolten Streuung) mit
  ihrer langen Seite und gestrichelt dem Kreis einer runden Gruppe gleicher Streuung, ohne Maßstab; daneben Form, Länge
  zu Breite und σ.
- **Reiter Lage:** Lage über Zeit als zwei Zeitreihen wie der Verlauf (links/rechts, tief/hoch), jede Scheibe ein Punkt,
  die Linie der Schnitt der letzten fünf, gestrichelt die Mitte; der Maßstab folgt neun von zehn Abständen, weiter
  draußen steht ein Ring am Rand. Das Lineal wählt die Scheibe für die Ablesung, ohne zu springen. Ein Pfad der
  Schwerpunkte auf dem Scheibenbild wurde bei vielen Scheiben zum Knäuel.
- **Urteile** mit Simulation ([[spiegel-statistics]], B23–B25): Form länglich ab p < 0,05 und 1,15 : 1, ab 100 Schuss
  aus 5 Scheiben; Lage über die Schwerpunkte ab 5 Scheiben; Ausreißerrichtung ab 30 Ausreißern.

### Vergleich (eingebaut, zieht um)

Bis die Seite „Vergleichen“ steht ([[spiegel-vergleichen]]), gilt im Fortschritt:


- **Einheit des Tests ist die Scheibe:** Je Seite gehen die Werte der Scheiben in den Test, nicht alle Schüsse
  zusammen (Mann-Whitney auf den Scheibenwerten, C3). Unter fünf Scheiben je Seite steht „zu wenige Scheiben“ statt
  eines Urteils.
- **Bedeutsamkeit** (T3): „deutlich“ steht nur neben einem Urteil, wenn der Unterschied mindestens 0,3 der
  gepoolten Streuung der Scheiben ausmacht.
- **Scheibe gegen Scheibe** (C2, offen, SP-2.2) wird derselbe Mechanismus: Ein Zeitraum kann eine einzelne Scheibe
  sein. Auf dem Langzeit-Trefferbild liegen dann zwei Gruppen in zwei Farben.

### Zeiträume des Schützen

- **Ein benannter Zeitraum** hat Name, Beginn, ein Ende (offen heißt „läuft noch“) und optional eine Familie.
  Er ist persönlich und wird nicht geteilt.
- **Im Datenmodell** ist er eine eigene Entität am Konto (`NamedPeriod` mit Name, Beginn und Ende, ohne Familie;
  [[spiegel-data-model]]). Gewählt und verglichen wird er im Blatt „Filter“, seine Kennung steht in der Adresse.
- **Anlegen** über „Als Zeitraum speichern“ im Blatt, ändern und löschen in einer Liste unter Fortschritt: offen.

### Telefon

Wie auf der Scheibe:

- Kopf, Sprungleiste mit vier Feldern, Verlauf in voller Breite, darunter die Ablesung als Zeile.
- Die Liste der Scheiben zeigt zehn und „Alle zeigen“, danach folgen Zahlen und Analyse.
- Das Blatt „Filter“ öffnet sich von unten.
- Gemessen am 9. Oktober 2026 bei 390 × 844: 3,97 Bildschirme.

### Grundlage der Zahlen

Nicht jede Scheibe bringt alles mit ([[adr-033]]): Scheiben aus Serien-Summen oder nur mit Gesamtergebnis zählen im
Ergebnis und im Ø je Schuss, nicht bei Streuung, Tempo und Urteilen über die Lage. Zählen nicht alle Scheiben, steht
unter der Zahl die Grundlage, sonst nichts: „über 12 von 20 Scheiben · 6 ohne Lage je Schuss“ (`periodBasis`,
`basisLine`; unter dem Ergebnis, in jeder Kachel, auf Start unter dem Abend, mit „?“ zu „Grundlage und Herkunft“). Dieselbe
Regel gilt für gemessene Scheiben (etwa zu wenige Schüsse mit Lage für die Streuung). Eine Scheibe ohne Wert der Kennzahl
des Verlaufs trägt ihren Grund in Liste und Ablesung, ein Rekord nennt die Herkunft leise („· eingetragen“). Ohne
Grundlage an den Einträgen (Treffsicher) zeigt die Seite nichts davon.

**Versatz mit Trefferlage als Summe:** Im Trefferbild zählt eine Scheibe ohne Lage je Schuss mit ihrer Trefferlage als
Summe in der Mitte aller Schüsse, gewichtet mit ihrer Schusszahl (`pooledCenter`). Der Satz unter dem Bild sagt, wie viele
das sind („4 Scheiben zählen darin nur mit ihrer Mitte“). Form, Lage über Zeit und Ausreißer bleiben bei Lagen je Schuss.

### Rechnen

- **Werte je Scheibe:** Die Seite liest die vorberechneten Kennzahlwerte je Scheibe (Projektion im
  [[spiegel-data-model]]) und rechnet nicht alle Schüsse im Browser neu.
- **Langzeit-Trefferbild:** Es braucht Schüsse, bei langen Zeiträumen Tausende. Der Server soll dafür ein
  Dichteraster liefern.
- **Ausreißer:** Der schrittweise Test braucht O(n³/10) und ist nur je Scheibe gedacht. Über Zeiträume zählen
  die Ausreißer je Scheibe.

### Auch in Treffsicher

Treffsichers Statistik ist dieselbe Seite über Einheiten statt Scheiben ([[statistics-visualization]], [[adr-032]]).
Eingabe ist `PeriodItem`; was Spiegel anders braucht als Treffsicher, sind Parameter mit Spiegels Vorgabe, Spiegel
ändert sich dadurch nicht:

- **Wörter:** `PeriodWordsProvider` (`period/PeriodWords`) mit `PeriodWords` (`period/words`: Einzahl, Mehrzahl, Satz
  ohne Rekord); die reinen Texte (`verdictText`, `periodSentence`, `recordRows`, `weekText`, `deltaText`) nehmen sie als
  letzten Parameter. Vorgabe `CARD_WORDS` („Scheibe“). „Einheit“ ist wie „Scheibe“ weiblich, die Sätze bleiben gleich.
- **Hilfe:** `HelpTextsProvider` (`help/HelpTexts`) gibt Titel und Kurzsatz einer Erklärung; `AnalysisCard` nimmt
  sie als `texts`. Vorgabe `shot-help`.
- **Kennzahlen:** `periodModel({ tileKeys })` für die Kacheln (die erste trägt den Vergleich), `PeriodChartBar.metrics`
  für den Verlauf. Treffsicher: Ø je Schuss, Zehner, Lage (`group.mpiDistance` aus der Trefferlage des Ausdrucks,
  in der Adresse `metric=location`).
- **Blatt „Filter“:** `warmupSwitch={false}` blendet „Einschießen mitzählen“ aus; Treffsicher kennt kein Einschießen.
- **Ablesung:** `CardReadout` mit `target: null` zeichnet keine kleine Scheibe.

## Vorgaben

- **Beim ersten Öffnen** die letzten 90 Tage: Sie zeigen Form und Trend, ohne alte Abende zu mischen.
- **Kennzahl des Verlaufs** ist Ø je Schuss: verständlich und von der Schusszahl unabhängig.
- **Ein Vergleich urteilt** ab fünf Scheiben je Seite; eine Simulation bestätigt die Zahl (B19 in
  [[spiegel-statistics]]: Fehlalarm höchstens etwa 5 %, eine Verengung von 1,5 auf 1,3 mm erkennt der Vergleich bei 5
  gegen 5 Scheiben in gut der Hälfte, bei 10 gegen 10 in gut neun von zehn Fällen). „Deutlich“ zeigt die Oberfläche
  nur neben einem Urteil: Ohne Veränderung trifft die Bedeutsamkeit bei 5 gegen 5 Scheiben in etwa sechs von zehn
  Fällen zu.

## Offen

| Inhalt | Roadmap |
|---|---|
| Erkenntnisse im Überblick neben „Dein Muster“, Reiter Zeit und Ergebnis; Trendsteigung (T4) | SP-2.7, Plan 3 |
| Benannte Zeiträume anlegen, ändern und löschen; Vergleich nach Merkmal nach SP-2.3 | SP-2.2, SP-2.3 |
