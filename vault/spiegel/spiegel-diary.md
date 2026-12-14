---
id: spiegel-diary
type: subsystem
title: "Spiegel — Tagebuch: Einträge, Fragen, Auswertung und Stellen"
aliases: [tagebuch, diary, treffsicher-2-0, trainingstagebuch-in-spiegel]
keywords: [übung, übungen, geübt, beim üben, nichts geübt, geübt je scheibe, offenes ziel, offen, seit, streuung je serie, jeder schuss, soll-schnitt, enge gruppe, vorschläge, vorschlag für die messlatte, bestes viertel, bleib drüber, serien-ziel, messlatte, w7, auswertung, einflüsse, selbstbild, form, abstand zur form, merkst du, erwartet und geschossen, vorher und nachher, übernahme aus treffsicher, treffsicher:, nur probe, einschießen, warmup, saisonziel, ziele, ziel, messung, scheibe ab, serie ab, schnitt ab, saison, hat es geklappt, schuss-ablauf, abläufe, ablauf, ohne disziplin, disziplin festlegen, tagebuch, eintrag, einträge, vorhaben, notiz, befinden, prognose, feedback, ausführung je serie, stufen, fünf stufen, 0 bis 100, faden, fragen, lernfrage, wie schaffe ich es, ich habe gelernt, hat es geklappt, was hat gestört, vorschlag, neuer eintrag, ohne scheibe, trockentraining, mentaltraining, dazugekommen, lösen, dazunehmen, vom selben abend, papierkorb, abschaltbar, hinweis, nur du siehst, zonen, grenze, nahtstellen, parts, results-read, partline, export, konto löschen, deine daten, stufe 2, 2a, treffsicher, zählt nicht, nicht mitzählen, seite eines ziels, woran es hängt, kommst du näher, die letzten scheiben, ab schuss, nicht mehr zu schaffen, hinter dem tempo, tempo, längste folge, urteil, w5, w8, i10, schussfolge]
part_of: ["[[spiegel]]"]
governed_by: ["[[adr-033]]", "[[adr-030]]", "[[adr-029]]"]
relates_to: ["[[spiegel-navigation]]", "[[spiegel-privacy]]", "[[spiegel-data-model]]", "[[spiegel-db-schema]]", "[[spiegel-roadmap]]", "[[spiegel-account-transfer]]", "[[spiegel-langzeit]]"]
---

**TL;DR** Das Tagebuch ist der zweite Teil von Spiegel ([[adr-033]]) und Treffsicher 2.0: was in Treffsicher genutzt
wurde, wird besser, was kaum genutzt wurde, wird einfacher oder fällt weg. Ein Eintrag gehört zu einem Abend und einer
Disziplin, mit Vorhaben, Notiz, Vorher, Nachher und den eigenen Fragen über die Zeit (Reiter „Fragen“). Das Tagebuch ist je Konto
abschaltbar, liest Scheiben nur über eine schmale Schnittstelle und erscheint im Ergebnisteil nur an festen Stellen.
Gebaut in Teil 2a (28. Oktober 2026) mit Export und Konto löschen über beide Teile; in 2b Ziele, die Spiegel misst,
ohne zu urteilen, und Schuss-Abläufe in einem eigenen Reiter; in 2c die Auswertung (Einflüsse gegen die Form,
Selbstbild). Konten aus Treffsicher kommen über die Übernahme dazu (Stufe 3a, [[spiegel-account-transfer]]). Seit dem
2. Dezember 2026 sind Übungen Ziele: fünf Messarten, offener Zeitraum, „geübt“ je Scheibe im Eintrag.

# Spiegel — Tagebuch

## Treffsicher 2.0

Grundlage sind die Zählungen in der Prod-Kopie von Treffsicher (265 Einheiten in sechs Konten), nur als Zahlen:

- Die Absicht ist das meistgenutzte Textfeld (51). Sie wird zum **Vorhaben**, der ersten Zeile und dem Titel in der
  Liste.
- Beobachtung, Erkenntnis und Lernfrage werden zusammen genutzt (24, vier Konten) und bauen über Monate aufeinander
  auf. Daraus werden die **Notiz** (immer sichtbar), zwei Satzanfänge unter Nachher („Ich habe gelernt, dass …“, „Wie
  schaffe ich es, …?“) und der Reiter **Fragen** (im Code der Faden, `thread`).
- Befinden (39) füllen fast nur zwei Konten, Prognose (14) und Feedback (21) fast nur bei Wettkämpfen, Ausführung je
  Serie bei 180 von 1037 Serien. Sie bleiben als **Abschnitte**, die leer nur eine Zeile mit „+“ sind.
- Jedes übrige Textfeld kam höchstens 18-mal vor. Es geht in der Notiz auf (Übernahme in Stufe 3).
- Ziele (10 in 4 Konten, 8 Ergebnisziele, 7 mit einer Ringzahl im Titel, keines geändert) werden **gemessen**: Spiegel
  zählt, was die alten Titel nur sagten. Einheiten an Ziele anhaken fällt weg.
- Abläufe (4 in 2 Konten, nie geändert) sind Lesetext: Sie stehen im Reiter **Abläufe** unter ihrer Disziplin und
  werden als ein Textfeld bearbeitet. „Fragen“ bleibt eine Zeitleiste.
- Anhänge (69 an 56 Einheiten, jede mit Ergebnissen) bekommt das Tagebuch nicht: Sie werden Ausdruck oder Beleg der
  Scheibe (Teil 1f, Stufe 3).

## Zahlen und Stufen

Befinden, Prognose, Feedback und Ausführung je Serie liegen auf **0 bis 100** (`DiaryScale`, `DiarySeriesExecution`).
Die Oberfläche zeigt immer fünf Stufen aus Bereichen (0–19 → 1, 20–39 → 2, 40–59 → 3, 60–79 → 4, 80–100 → 5). Ein
Tipp speichert die Mitte der Stufe (10, 30, 50, 70, 90), ein Tipp auf die gezeigte Stufe nimmt den Wert weg, dieselbe
Stufe behält einen genauen Wert. Übernommene Werte bleiben genau. Welche Aspekte zu einem Abschnitt gehören, steht fest
in `SCALE_ASPECTS` (`src/diary/scales.ts`, Test je Abschnitt).

## Drei Zonen im Code

| Zone         | Ordner                                        | darf importieren                                                                                                                                                                             |
| ------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tagebuch     | `src/diary/**`, `src/app/(app)/diary/**`      | Pakete, aus dem Ergebnisteil nur `results-read`, `auth-helpers`, `action-guards`, `db`, `types`, `page-context`, den generierten Client, `components/shell/` und `components/card/ActionRow` |
| Nahtstellen  | `src/parts/**`, `src/instrumentation-node.ts` | beide Teile                                                                                                                                                                                  |
| Ergebnisteil | alles übrige, dazu `packages/shot-*`          | nie das Tagebuch, nur `@/parts/*` als Stelle                                                                                                                                                 |

- Das Gate ist ein Test in `pnpm check` (`src/parts/boundary.test.ts`): Importe nach der Tabelle, kein Zugriff des
  Tagebuchs auf ein Modell des Ergebnisteils über Prisma, kein Import von Nahtstellen oder Tagebuch im Admin.
- `src/lib/results-read.ts` ist die schmale Schnittstelle: Scheiben eines Kontos mit Abend, Familie, Art, Herkunft,
  Ergebnis und Schusszahl (`resultCards`), Serien (`resultCardSeries`), Lagen (`resultMarks`) und Familien.
- Die Tabellen des Tagebuchs haben keinen Fremdschlüssel auf den Ergebnisteil (`cardId`, `familyId` sind Werte). Nur
  `User` trägt Relationen, damit Konto löschen kaskadiert ([[spiegel-db-schema]]).
- **Stellen:** Der Ergebnisteil bekommt aus `src/parts/` allgemeine Zeilen (`PartLine`: Titel, Zustand, Ziel, Aktion)
  oder fertige Kästen und weiß nicht, woher sie kommen. Ist das Tagebuch aus, kommt nichts.

## Seiten

Alle in einer Spalte (`PAGE_SINGLE`), Bereich „Tagebuch“ mit `BookOpen` ([[spiegel-navigation]]).

- **`/diary`:** Kopf mit „Neuer Eintrag“ und den Reitern (unten), Einträge neueste oben nach Monat. Eine Karte
  ist ganz der Link; Titel ist das Vorhaben, sonst die Disziplin. Beim ersten Öffnen steht darüber der Hinweis „Nur du
  siehst dein Tagebuch“ bis „Verstanden“.
- **`/diary/thread` (Fragen):** je Disziplin die Einträge mit Frage als Zeitstrahl, neueste oben, die Disziplin mit der
  jüngsten Frage vorgewählt. Je Punkt steht erst „Ich habe gelernt, dass …“ und darunter fett die Frage, die daraus
  folgt (dieselbe Reihenfolge wie unter Nachher im Eintrag).
- **`/diary/new`:** oben „Heute“ (Tag vorbelegt und änderbar, Art, Disziplin, ein Knopf „Anlegen“), der Weg für
  Vorhaben und Prognose vor dem Training; die Scheiben des Tages kommen von selbst dazu. Darunter „Abende ohne Eintrag“
  als Karten, die ganz anlegen: jeder Abend, egal wie alt (kein Zeitfenster, dieselbe Regel wie an der Scheibe), neueste
  zuerst, die ersten fünf, die übrigen hinter „Ältere Abende zeigen“ nach Monat. `?card=<id>` hebt den Abend dieser
  Scheibe hervor (liegt er weiter hinten, ist alles offen) oder leitet in ihren Eintrag.
- **`/diary/[id]`:** Rückweg, Tag, „Disziplin · Art“, die Scheiben wie in der Scheibenliste (kleine Scheibe, Uhrzeit,
  Ringe, die Zeile führt zur Scheibe) mit leisem „Scheiben ändern“, darunter Vorhaben und Notiz in einem Kasten, Vorher
  (die letzte Frage derselben Disziplin mit „Als Vorhaben nehmen“, nur solange das Vorhaben leer ist; Befinden,
  Prognose mit erwartetem Ergebnis), Nachher
  („Hat es geklappt?“ mit Vorhaben oder gespeicherter Antwort, die Satzanfänge, „Was hat gestört?“, Feedback mit der
  Prognose gestrichelt, Ausführung je Serie als Block je Scheibe mit eingerückten Serien), am Ende „Dieser Eintrag“
  (Tag, Art und Disziplin nur ohne Scheiben änderbar, Löschen).
- **Liste:** bis zu fünf kleine Scheiben je Eintrag, darüber „+N“.
- **Feste Regel der Abschnitte:** leer eine Zeile mit „+“, gefüllt offen mit „{Abschnitt} leeren“ (Rückfrage). Die Seite hängt
  nicht davon ab, was jemand bisher genutzt hat (Konsistenz als Grundsatz, [[adr-035]]).
- Texte sind gesteuerte Felder mit „Speichern“ und „Verwerfen“; wer mit Ungespeichertem geht, wird gefragt.

- **Reiter** „Einträge · Scheiben · Fragen · Ziele · Abläufe · Auswertung“ (`DiaryHeader`), am Telefon in einer Zeile, die in sich
  wischt, wenn sie breiter ist als die Seite; der Knopf oben folgt dem Reiter („Neuer Eintrag“, „Neues Ziel“, „Neuer
  Ablauf“, in der Auswertung „Neuer Eintrag“).
- **`/diary/goals` (Ziele):** vierter Reiter, Knopf „Neues Ziel“, am Desktop auch eigener Untereintrag „Ziele“ unter
  „Tagebuch“ in der Seitenleiste ([[spiegel-navigation]]). Oben dieselbe Frage „Hat es geklappt?“ wie auf Start
  (`askedGoal` in `queries.ts`; das gefragte Ziel fehlt dann unter Vorbei), dann die Gruppen Laufend, Kommend, Vorbei.
  Jede Karte zeigt dieselbe Zeile wie der Kasten auf Start (Modell `goalRow` in `row-text.ts`, Baustein `GoalRowBody`
  in `components/GoalRow.tsx`; am 3. Dezember 2026 mit dem User entschieden): Titel, rechts Disziplin und Zeit, darunter
  der Stand. Laufende mit Restzeit („noch 9 Tage“, am letzten „letzter Tag“, ab 14 Tagen in Wochen, ab 56 in
  Monaten, `timeLeft`) oder „offen“, „zuletzt n von 10“ und zehn Punkten; kommende mit „beginnt am …“; vorbei mit
  Zeitraum und dem Stand am Ende, ohne Punkte. Rechts die Antwort, ohne Antwort bei vergangenen „vorbei“. Keine Kurve:
  Die steht auf der Seite des Ziels.
- **`/diary/goals/[id]`:** für jedes Ziel dieselbe Folge: Stand, mit Messung „Woran es hängt“, „Beim Üben“ und „Die
  letzten Scheiben“, dann Notiz, „Hat es geklappt?“, Einträge im Zeitraum, „Dieses Ziel“ (Ändern, Löschen). „Stand“
  zeigt mit Messung die große Zahl, die letzten zehn, das Beste, den Schnitt, den Verlauf mit der Linie des Ziels
  (Treffer in Gold), darunter „Kommst du näher?“, die Grundlage (nur wenn etwas nicht zählt) und „Im Fortschritt
  ansehen“ (freier Zeitraum, Disziplin, Art). Die Kästen der Auswertung beschreibt „Die Seite eines Ziels“ unten. Ohne Disziplin „Disziplin festlegen“, ein Ergebnisziel ohne Messung
  „Messung festlegen“, ein Prozessziel nur einen Satz. Die Einträge im Zeitraum sind die der Disziplin (ohne Disziplin
  alle), die ersten fünf, dann „Alle n Einträge zeigen“.
- **`/diary/goals/new`, `/diary/goals/[id]/edit` (`GoalForm`):** Satz, Ergebnis- oder Prozessziel, Disziplin (abwählbar),
  Zeitraum (laufende oder nächste Saison vom 1. September bis 31. August, frei, oder offen: nur „Seit“, ohne Ende),
  beim Ergebnisziel „Spiegel misst mit“ eine der fünf Messarten (Scheibe, Serie, Schnitt, Jeder Schuss, Streuung je
  Serie) mit der Messlatte, Wertung und Schusszahl als eine Zeile mit „Ändern“ (vorbelegt aus `resultGoalDefaults`;
  bei der Streuung ohne Wertung, bei „Jeder Schuss“ ohne Schusszahl), welche Scheiben. Unter der Messlatte drei
  Vorschläge aus den letzten 180 Tagen („üblich“, „bestes Viertel“, „bestes Zehntel“; ein Tipp übernimmt den Wert),
  darunter die Vorschau (`previewGoalAction`, 300 ms nach der letzten Änderung). Klebende Leiste, Wächter beim
  Verlassen. Aus dem Blatt einer Scheibe im Eintrag (`?entry=…&card=…`) mit der Disziplin des Eintrags; „Offen“ beginnt
  dann am Abend des Eintrags, und nach dem Anlegen geht es zurück in den Eintrag.
- **`/diary/routines` (Abläufe):** fünfter Reiter, Knopf „Neuer Ablauf“; je Disziplin eine Gruppe nach Name,
  „Ohne Disziplin“ zuletzt (auch eine Disziplin, die es für das Konto nicht mehr gibt, `routineGroups`); je Karte Name
  und Zahl der Schritte. Die Rückwege von einem Ablauf führen hierher (`ROUTINES_PATH` in `src/diary/paths.ts`). Der
  Reiter „Fragen“ zeigt keine Abläufe. In der Oberfläche heißt der Faden „Fragen“; Adresse und Namen im Code bleiben
  `thread`.
- **`/diary/routines/[id]`:** Leseseite mit nummerierten Schritten in weichen Kreisen, „Dieser Ablauf“ (Bearbeiten,
  Disziplin ändern oder festlegen an Ort und Stelle, Löschen). **`/diary/routines/new`, `…/[id]/edit`:** Name, bei neu die
  Disziplin, die Schritte als ein Textfeld (Absatz = Schritt, erste Zeile = Titel, `textToSteps`/`stepsToText`), der
  Hinweis zählt die Schritte.

## Ziele: messen, nicht urteilen

- Modell `DiaryGoal`: Satz, Notiz, Art (`result`, `process`), `familyId` (null ohne Disziplin), Zeitraum (`from`, `to`,
  Tage; `to` null heißt offen, gemessen bis heute), die Messung ganz oder gar nicht (`measure`, `threshold`, `scoring`,
  `shots`, bei „Jeder Schuss“ ohne `shots`; dazu `cards`), Antwort, Papierkorb. Seit dem 2. Dezember 2026 ein Modell
  für Saisonziele und Übungen ([[adr-033]] Nachtrag): fünf Messarten, offener Zeitraum, „geübt“ je Scheibe.
- **Messarten:** `card` (Scheiben mit der Schusszahl ab der Messlatte), `average` (Schnitt dieser Scheiben), `series`
  (Serien mit der Schusszahl ab der Messlatte), `shot` (jeder Wertungsschuss ab einem Wert, über `shotValues` der
  Projektion 9; der Verlauf zeigt je Scheibe den Anteil), `spread` (Streuung σ je Serie mit der Schusszahl höchstens so
  viele mm, über `sigmaMm` je Serie der Projektion 9, wie gezeigt auf zwei Stellen gerundet; die beste ist die engste).
  Liste, Start und Seite messen über die Projektion, nie über Schüsse ([[adr-031]]). Die große Zahl von „Jeder Schuss“
  im Stand zählt Schüsse; was sich lesen lässt (die längste Folge mit Tag, je Scheibe der Anteil), steht in „Woran es
  hängt“ und „Die letzten Scheiben“.
- Die Messung ist rein (`measureGoal` in `src/diary/goals/measure.ts`): Eine Scheibe zählt im Zeitraum (Abend) und in
  der Art, kein Einschießen (`warmup`, dieselbe Regel wie im Fortschritt); bei Scheibe und Schnitt mit genau der Schusszahl und einem Wert in der Wertung, bei Serie
  jede Serie mit der Schusszahl. Was nicht zählt, nennt die Grundlage (ohne Ergebnis, andere Schusszahl, ohne Serien;
  `series` null vor Projektion 7 gilt als ohne Serien). Ein Wert in Zehnteln wird vor dem Vergleich auf eine Stelle
  gerundet. Spiegel urteilt nicht, die Zahlen stehen neben „Hat es geklappt?“.
- Gelesen über `resultGoalCards` und `resultGoalDefaults` (`src/lib/results-read.ts`), Serien aus der Projektion.
- **Ziele auf Start** (Kasten „Deine Ziele“, `data-start-goals`, am 2. Dezember 2026 mit dem User entschieden): nach
  den Abenden, vor „Dein Muster“ (Platz `goals` in `StartPage`), über die Nahtstelle `@/parts/start` (`startParts`,
  ohne Tagebuch kein Kasten). Oben „Hat es geklappt?“ für das zuletzt geendete Ziel ohne Antwort, höchstens 30 Tage
  her (`ASK_DAYS`; ältere, auch aus Treffsicher übernommene, fragen nicht ewig); der Link springt zu `#goal-outcome`
  auf der Seite des Ziels. Danach höchstens drei laufende in der Folge der Liste (`START_GOALS`), je als Link: Titel,
  Disziplin und Restzeit, der Stand wie in der Liste, „zuletzt 5 von 10“ und zehn Punkte für die letzten zehn
  gezählten Scheiben oder Serien (erreicht in der Farbe der App, sonst leise), erst ab mehr als zehn gezählten; beim
  Schnitt der Abstand („es fehlen 3,8 bis 350“), bei „Jeder Schuss“ ohne Punkte. „Alle Ziele (n mehr)“ führt in die
  Liste. Ohne Frage und ohne laufendes Ziel fehlt der Kasten. Keine Prozentzahl: Ein Ziel wie „jede Scheibe ab 355“
  hat kein „voll“, beim Schnitt sagt „98,9 % von 350“ nichts, und ob es erreicht ist, sagt der Schütze. Die Zeile
  teilen Start und Liste (`goalRow`, `GoalRowBody`), Auswahl `startGoalBox` (`queries.ts`). Die Zeile zum Ziel je Block gibt es nicht mehr: Ein Ziel steht
  auf Start an einer Stelle.

## Geübt an der Scheibe

Seit dem 2. Dezember 2026 (SP-2.8, [[adr-033]] Nachtrag). Was früher eine Übung war, ist ein Ziel; ob eine Scheibe
dafür geübt war, sagt der Schütze im Eintrag an der Scheibe. „Geübt“ ist nur eine Markierung: Jedes Ziel misst weiter
alle Scheiben seiner Disziplin im Zeitraum, „Beim Üben“ dieselbe Messung über die geübten.

- **Im Eintrag:** neben jeder Scheibe ein Chip („nichts geübt“ oder „Geübt: <Ziel>“, abgeschnitten statt umgebrochen),
  der ein Blatt öffnet: die gemessenen Ziele der Disziplin, deren Zeitraum den Abend umfasst (`practiceGoalWhere`),
  „Nichts geübt“ und „Neues Ziel“. Ein neues Ziel aus dem Blatt gilt danach für diese Scheibe; passt es nicht zum
  Abend (andere Disziplin, Zeitraum ohne den Abend), sagt der Toast es. Gespeichert über
  `setCardPractice` (`src/diary/entries.ts`, unter der Sperre des Eintrags, prüft Abend, Disziplin und Ziel).
- **Regel** (`practiceOf`, rein, `src/diary/goals/practice.ts`): die eigene Wahl der Scheibe, sonst die der vorigen,
  die kein Einschießen ist, sonst die Vorgabe des Abends (`DiaryEntry.practiceGoalId`). So reicht eine Wahl an die
  folgenden Scheiben weiter, bis „Nichts geübt“ oder ein anderes Ziel kommt. Einschießen ohne eigene Wahl ist nichts
  geübt und reicht nichts weiter. Ein Ziel, das nicht mehr gilt (Papierkorb, andere Disziplin, ohne Messung), ist
  nichts geübt und reicht so weiter.
- **Daten:** `DiaryCardPractice` (je Scheibe höchstens ein Ziel, `goalId` null für „bewusst nichts“), ohne
  Fremdschlüssel auf die Scheibe wie `DiaryEntryCard`; gilt nur, solange die Scheibe zu diesem Eintrag gehört. Wird
  das Ziel endgültig gelöscht, bleibt die Zeile als „nichts geübt“ (`SET NULL`), wie im Papierkorb. Lösen
  einer Scheibe löscht ihre Zeile, eine andere Disziplin oder Art am Eintrag löscht alle Zeilen und die Vorgabe.
  Gelesen über `entryPractice` (`practice-read.ts`) und `practicedCardIds` (`goals/queries.ts`).
- **Seite des Ziels:** der Kasten „Beim Üben“ nach „Woran es hängt“: geübt gegen sonst mit Urteil (W7, „Die Seite
  eines Ziels“ unten); in „Die letzten Scheiben“ trägt jede geübte Scheibe die Marke „geübt“.
- **Aus den Übungen:** Die Migration `exercises_to_goals` hat jede Übung in ein offenes Ziel mit derselben Kennung
  übernommen (Bleib drüber → Jeder Schuss, Serien-Ziel → Serie, Soll-Schnitt → Scheibe, Enge Gruppe → Streuung je
  Serie; Beginn der frühere von Anlage und erstem Abend, Papierkorb mit derselben Löschzeit). Die Übung eines Eintrags
  ist seine Vorgabe des Abends. Die alten Adressen `/diary/exercises/…` leiten auf die Ziele um. Tabelle
  `DiaryExercise` und Spalte `DiaryEntry.exerciseId` bleiben bis zum Löschen des Altbestands
  ([[spiegel-roadmap]], offene Punkte); bis dahin stehen sie im Export.

## Die Seite eines Ziels

Seit dem 2. Dezember 2026 (Stufe 3 aus „Ziele und Üben“, SP-2.8). Die Seite sagt je Art, woran das Ziel hängt, und
urteilt nur mit Test. Alles wird beim Lesen gerechnet (`goalView` in `src/diary/goals/queries.ts`), aus der Messung
und der Schussfolge der Projektion 10 (`GoalCard.sequence`, [[spiegel-db-schema]]), nie aus Schüssen ([[adr-031]]).
Die Regeln sind rein: `reading.ts` (je Scheibe), `detail.ts` („Woran es hängt“), `judgement.ts` (Urteile), die Texte in
`detail-text.ts`, die Kästen `GoalDetail`, `GoalPractice`, `GoalCards` (beide Tabellen über `GoalCardTable`) und die
Zeile `CloserLine` in `GoalScreen`.

- **Stand mit Verlauf** (`GoalChart`): ein Punkt je gezählter Scheibe oder Serie, geschafft in Gold, sonst leise. Die
  Linie beginnt am ersten Abend und zeigt je Abend den Schnitt der letzten fünf Abende, am Anfang über die Abende bis
  dahin (`trendByEvening`, gezählt je Punkt). Zahlen nur, wo sie helfen: rechts an der Achse der höchste und der
  tiefste Wert als Maßstab und die Zahl der Ziellinie, am letzten Abend der Wert der Linie (die Zahl der Ziellinie
  weicht auf die andere Seite aus; ein Wert des Maßstabs, der sie berührt, entfällt). Liegt alles in 45 Tagen, stehen
  an der Achse Tage statt Monate. Ein Verlauf braucht zwei Abende, davor „Der Verlauf beginnt mit dem zweiten Abend.“
  Die Kachel „zuletzt“ entfällt, wenn sie alles Gezählte umfasst (sie wiederholte die große Zahl).
- **Woran es hängt** (`data-goal-detail`, Hilfe `goalDetail` bei jeder Art): eine Sprache für alle Arten. Oben eine
  große Zahl, die sagt, wie viel meist fehlt (Median; eine halbe ganze Zahl als „2 bis 3 Ringe“). Gezählt wird, was
  danebenging, nicht was geschafft ist: Der Kasten fragt, woran es hängt (am 2. Dezember 2026 mit dem User
  entschieden; „Wie oft jede Serie 87 schafft“ und „153 von 180“ über alle Schüsse ergaben „intuitiv keinen Sinn“).
  Danach der Satz zur Serie: klar öfter daneben (W5) „Serie 3 bleibt klar öfter unter 87 als die übrigen.“, sonst die
  Serie, die als einzige am häufigsten danebenliegt (`leaderOf`, nach Anteil), mit dem Grund, warum das noch kein
  Urteil ist: „Am häufigsten liegt Serie 1 über 11 mm. Bei 5 Scheiben kann das noch Zufall sein.“ Sonst „Noch fällt
  keine Serie klar heraus.“ So widerspricht „S1 5“ neben „keine Serie fällt heraus“ nicht mehr. Erst ab fünf gezählten
  Scheiben (`MIN_CARDS`), sonst „Ab fünf Scheiben steht hier, woran es hängt. Bisher 1.“ Keine Durchschnitte über
  verfehlte Scheiben und keine Balken: Die Scheiben selbst sagen mehr (was fehlte, welche Serie). Je Art:
  - Scheibe: „5 Ringe fehlen meist, wenn eine Scheibe unter 340 bleibt“, „9 von 64 Scheiben unter 340. Für 340 braucht
    jede Serie 85.“ (Soll = Ziel × Serienschüsse ÷ Schüsse, bei gleich langen Serien). Darunter die verfehlten Scheiben
    als Tabelle (`missedTable`, `data-goal-detail-missed`): Tag, Ergebnis als Pille, „fehlt“ („−13“), je Serie eine
    Pille gegen das Soll in ihrer Spalte; fünf sichtbar, dann „Alle n Scheiben“. Die Fußzeile „unter 85“ zählt je
    Spalte die leisen Pillen (zählen die Serien verschieden oft, je Zelle „5/7“). Die Tabelle steht ab einer verfehlten
    Scheibe. Scheiben aus Summen stehen ohne Serien, ohne Soll gibt es keine Fußzeile.
  - Serie, Jeder Schuss, Streuung je Serie: statt einer Tabelle eine Zeile (`data-goal-detail-counts`), Gegenstand
    vorn, dann die Zahl der Scheiben: „Serien unter 87 in 23 Scheiben: S1 14 · S2 13 · S3 19 · S4 15.“ (für
    Screenreader „Serie 1“; zählen die Positionen verschieden oft, ohne Scheibenzahl und je Serie „3 von 6“). Ging
    nichts daneben, fehlen Zeile und Satz. Die Serien der einzelnen Scheiben stehen in „Die letzten Scheiben“.
  - Serie: „2 Ringe fehlen meist, wenn eine Serie unter 87 bleibt“.
  - Jeder Schuss: „4 Schüsse liegen auf einer Scheibe meist unter 8“, „Am längsten ohne Schuss unter 8: 27 Schüsse in
    Folge am Fr 06.11.“ (I10), „Schüsse unter 8 in 18 Scheiben: S1 27 · S2 26 · S3 30 · S4 25.“ aus der Folge der
    Schüsse (die Scheiben zählt `cards`); ohne Reihenfolge ein Satz statt Folge und Zeile.
  - Streuung je Serie: „11,42 mm streut eine Serie bei dir meist“, „Für das Ziel muss sie um 0,42 mm kleiner
    werden.“, „Serien über 11 mm in 5 Scheiben: …“.
  - Schnitt: mit Ende, was die übrigen Scheiben im Schnitt bringen müssen (ihre Zahl geschätzt aus dem eigenen Tempo
    seit Beginn); liegt das über dem Höchstwert der Schusszahl, „So viel bringt keine Scheibe.“; nach dem Ende „Der
    Zeitraum ist vorbei.“; offen, „Jede Scheibe über 346 hebt den Schnitt.“ Keine Zahlen je Serie.
  - Eine Serie heißt „klar öfter“ nur, wenn sie klar heraussticht (W5, [[spiegel-statistics]]): die Position, die am
    häufigsten verfehlt, gegen alle übrigen, p < 0,05 ÷ Zahl der Positionen, je Seite mindestens fünf Werte, nur über
    Scheiben mit dem häufigsten Serienmuster. Bei Scheibe, Serie und Streuung zählt jede Serie (`compareShares`), bei
    „Jeder Schuss“ der Anteil je Scheibe und Serie (Mann-Whitney, Ränge und Mittel in derselben Richtung).
- **Kommst du näher?** (`data-goal-closer`, im Stand unter dem Verlauf, W8): ab fünf Abenden die letzten drei gegen alle
  davor, sonst „Ab fünf Abenden steht hier, ob du näher kommst. Bisher 3 Abende.“
- **Beim Üben** (`data-goal-practice`, W7): zwei Kacheln „beim Üben“ und „sonst“ („x von n“ mit Anteil, ohne Treffer auf
  beiden Seiten der Schnitt), das Urteil („Beim Üben klar besser.“, „… klar schlechter.“, „Kein klarer Unterschied.“,
  „Noch kein Urteil.“ mit Grund) und welche geübten Scheiben im Zeitraum nicht zählen, nach Grund („zählt nicht“
  markiert, Einschießen, passt nicht zur Messung). Ohne geübte Scheibe ein Satz, wie man eine zuordnet; sind geübte da,
  zählt aber keine, „Noch keine geübte Scheibe, die für dieses Ziel zählt.“ Hilfe `goalJudgement`.
- **Die letzten Scheiben** (`data-goal-cards`): dieselbe Tabelle wie die verfehlten (`GoalCardTable`, eine Zeile je
  Scheibe, eine Spalte je Serie mit Kopf „S1“ …, damit eine schwache Serie als leise Spalte auffällt), neueste zuerst,
  fünf sichtbar, dann „Alle n Scheiben“. Werte als Pillen, Gold mit ✓ heißt geschafft (Schrift im Token `warning`, `gold`
  ist für Text zu schwach): bei Scheibe das Ergebnis als Pille, dann jede Serie gegen ihr Soll; bei Serie und Streuung
  das Ergebnis ohne Pille, dann die Serien (eine Streuung, die auf eine Stelle wie die Messlatte aussähe, mit zwei
  Stellen); bei „Jeder Schuss“ „36 von 40“, dann je Serie die geschafften Schüsse (Gold nur bei allen), bei Serien
  verschiedener Länge als „7/8“ (`uniformSeriesShots`: nur so passt die Tabelle mit vier Serien in 360 px); beim
  Schnitt das Ergebnis als Pille gegen die Messlatte und „hebt“, „hält“ oder „senkt den Schnitt“. Darunter, wogegen
  die Pillen stehen, mit „Gold mit ✓ heißt geschafft.“ (`readingLegend`, bei „Jeder Schuss“ „je Serie von 10“). Geübte
  Scheiben tragen „geübt“ unter dem Tag. Mehr Serien als in die Breite passen, wischen in der Tabelle, nie die Seite.
- **Einheit der Tests ist die Scheibe**, auch bei Serien und Schüssen: Serien einer Scheibe hängen zusammen, ein Test
  über sie wäre zu schnell „klar“. Wert einer Scheibe: Ergebnis, Mittel ihrer Serien, Median ihrer σ, Anteil
  (`cardValue`). „Klar“ nur, wenn Ränge und Mittel dieselbe Richtung zeigen ([[spiegel-statistics]] W7, W8). Zeigt die
  Seite neben dem Urteil einen Anteil, muss auch er in diese Richtung zeigen, sonst „Kein klarer Unterschied.“
  (`shownVerdict`).

## Auswertung: Einflüsse und Selbstbild

Gebaut in 2c (29. Oktober 2026, Nachtrag zu [[adr-033]]). Sechster Reiter **„Auswertung“** (`/diary/analysis`), je
Disziplin (Chips der Disziplinen mit Einträgen, `?family=`) und Zeitraum („Alles“ oder eine Saison vom 1. September bis
31. August, `?season=2025` ist das Startjahr). Der Zeitraum wählt die Einträge, nie die Form. Alles wird beim Lesen
gerechnet (`src/diary/analysis/`), ohne Schema. Die Scheiben einer Familie liest `resultFormCards` aus
`results-read.ts`: Ø je Schuss der Projektion mit Schusszahl und Streuung der Schusswerte, die Serien je Schuss.

- **Welche Scheiben zählen:** alle außer dem Einschießen, dieselbe Regel wie in den Übersichten ([[spiegel-langzeit]]):
  Eine Scheibe nur aus Probe vor einer Wertung ihres Abends in derselben Familie zählt nicht, jede andere Scheibe nur
  aus Probe zählt wie ein Training, auch Probe nach der letzten Wertung des Abends. `resultFormCards` liefert sie mit
  `warmup` aus `overviewCards` (Abend in der Anzeige-Zone); das Tagebuch hat keine eigene Regel. Gilt für Form, Wert
  eines Eintrags und Ausführung, ebenso für die Ziele (`resultGoalCards`) und das Vorschau-Werkzeug. Eine Scheibe,
  die der Schütze aus den Zahlen genommen hat (`excluded` an `FormCard` und `GoalCard`, [[spiegel-navigation]] „Zählt
  nicht“), zählt ebenso nicht, auch nicht in den Vorgaben der Ziele (`resultGoalDefaults`); der Eintrag zu ihr bleibt.
- **Form und Abstand** (`form.ts`): Die Form vor einem Abend ist der Schnitt über die Schüsse der fünf letzten gezählten
  Scheiben derselben Familie vor diesem Abend (`DELTA_WINDOW`, `pooledValue`), auch vor dem Zeitraum und aus anderen
  Einträgen; Scheiben desselben Abends zählen nie. Der Wert eines Eintrags ist der Ø je Schuss über seine gezählten
  Scheiben, die Streuung zusammengesetzt aus Streuung und Mittel je Scheibe. Der Abstand ist Wert minus Form; bei einer
  Scheibe je Abend rechnet er wie der Abstand in der Liste (`deltasBefore`, Gegenprobe im Test).
- **Einflüsse** (`influences.ts`, `split.ts`): Schlaf, Energie, Stress, Motivation, Werte 0 bis 100 wie gespeichert.
  Je Merkmal teilt `splitAtMedian` die Einträge über und unter dem Median (auf dem Median zur kleineren Gruppe, bei gleich
  großen zu keiner, wie Treffsicher). `compareValues(niedrig, hoch, DISTANCE)` urteilt wie zwei Zeiträume
  ([[adr-034]], ab 5 je Seite, „deutlich“ aus T3); `DISTANCE` ist der Ø je Schuss ohne Wertung, damit das Mittel nicht auf
  das Raster der Zehntel fällt. Einträge ohne gezählte Scheibe mit Wert oder ohne fünf Scheiben davor zählen nicht und
  stehen in der Grundlage. Hat ein Eintrag eine Scheibe aus Summen ohne Streuung der Schusswerte, urteilt der Rangtest
  über die Einträge statt über die Schüsse. Die Zeile eines Merkmals ist ein Link auf **`/diary/analysis/[factor]`**: Punktwolke (Stufe
  gegen Abstand, jeder Punkt ein Link in den Eintrag) und die Einträge, neueste oben.
- **Selbstbild** (`execution.ts`, `self-image.ts`): „Merkst du, wann eine Serie gut ist?“ teilt je Scheibe ihre
  bewerteten Serien am Median ihrer Bewertungen und zieht von jeder Serie den Ø je Schuss der bewerteten Serien derselben
  Scheibe ab. Tagesform und Fortschritt fallen so heraus; ohne Streuung je Serie urteilt der Rangtest über die Serien.
  Eine Scheibe mit gleich bewerteten Serien zählt nicht. „Erwartet und geschossen“ nimmt die Regel der Seite eines
  Eintrags (`shotResult`: genau eine Scheibe mit Wertung, Probe-Scheiben daneben zählen nicht; ohne Wertung genau eine
  Probe-Scheibe), wie die Zeile der Liste („2 Scheiben · 374,3 Ringe“). Die Regel filtert bewusst nach `probeOnly`, nicht
  nach `warmup` wie die Einflüsse: Auch eine Probe nach der Wertung ist nicht das Geschossene. Eine Scheibe, die nicht
  zählt (`ResultCard.excluded`), gibt auch hier kein Ergebnis; der Eintrag zählt dann zu den fehlenden. „Vorher und nachher“
  zeigt je Bereich das Mittel von Prognose und Feedback über die Einträge mit beidem. Beide ohne Urteil.
- **Seite:** Die Abschnitte stehen immer da, ohne Daten mit Leersatz; Hilfe hinter „?“ aus `ANALYSIS_HELP`
  (`DiaryHelp`, Blatt `HelpSheet`), Texte in `src/diary/analysis/texts.ts`. Die Form bleibt eine feste Zahl im Test:
  Sie wackelt selbst, Urteile sind dadurch etwas zu sicher (offen, Fachkern mit Simulation).

## Übernahme aus Treffsicher

Einträge, Ziele und Abläufe eines Kontos aus Treffsicher schreibt die Übernahme (`pnpm --filter spiegel transfer`,
[[spiegel-account-transfer]]) mit Schlüssel `treffsicher:<Kennung>`: je Einheit mit Inhalt fürs Tagebuch ein Eintrag
(`needsEntry`, `entryFromSession`; eine Einheit nur mit Werten wird nur Scheibe),
feste Verknüpfungen zu den Scheiben „aus Treffsicher“ oder den passenden vorhandenen, die Ausführung je Serie auf die
eine Scheibe des Eintrags. Die Bausteine dafür stehen in `src/diary/transfer/` (`treffsicher-entry.ts`,
`treffsicher-goal.ts`, `write.ts`); ein weiterer Lauf ersetzt nur, was noch so dasteht, wie das Hauptbuch der Übernahme es verzeichnet.
Damit das gilt, setzt jede Änderung an Werten und Ausführung in der App `updatedAt` des Eintrags (`touch` in
`src/diary/entries.ts`).

## Scheiben vom selben Abend

Abgeleitet beim Lesen, nie beim Laden geschrieben (`entryCards` in `src/diary/cards.ts`, reine Funktion), nach dem
Schusstag der Scheibe, nicht nach ihrem Eingang. Gibt es an einem Tag genau einen Eintrag einer Disziplin, der nicht im
Papierkorb liegt, gehört jede Scheibe dieses Abends und dieser Disziplin ohne Zeile in `DiaryEntryCard` dazu. Eine
Zeile `linked` hält eine Scheibe fest (Anlegen aus einem Abend, Anhaken), `released` hält sie aus jedem Eintrag heraus
(Abhaken), bis sie von Hand dazukommt. Bei mehreren Einträgen der Disziplin am Tag wird jede Scheibe ohne Zeile nur
angeboten. Eine gelöschte Scheibe steht als „Scheibe gelöscht“. Das Einlesen bleibt frei vom Tagebuch.

- **Scheiben ändern:** ein Blatt mit allen Scheiben dieses Tages und dieser Disziplin zum An- und Abhaken; eine, die in
  einem anderen Eintrag steckt, mit dessen Titel und ohne Haken. Wer bewertete Serien abhakt, wird erst gefragt („Scheibe aus dem Eintrag nehmen?“). In der Oberfläche heißt Lösen
  „herausnehmen“, Verknüpfen „anhaken“.
- **Papierkorb:** Ein Eintrag im Papierkorb hält keine Scheibe fest (`activeLinks`), auch keine von Hand verknüpfte.
  Seine Zeilen bleiben gespeichert, bis eine andere Zuordnung sie ersetzt (Primärschlüssel `cardId`). Beim
  Wiederherstellen (`restoreEntry`) bekommt, was ein anderer Eintrag des Abends inzwischen von selbst trägt, eine feste
  Zeile dort; zurück kommen nur die Scheiben, die in keinem anderen Eintrag stecken.

## Stellen im Ergebnisteil

- Seite einer Scheibe, Kasten „Diese Scheibe“, ganz oben die Zeile „Tagebuch“ (`cardLines`, Ort aus `cardPlace`): im
  Eintrag „Im Eintrag vom Fr 13.03.“ mit „Eintrag öffnen“; nur angeboten „Noch in keinem Eintrag. Im Eintrag vom …
  unter „Scheiben ändern“ anhaken.“ mit „Eintrag öffnen“; sonst „Noch in keinem Eintrag.“ mit „Eintrag anlegen“, das den Eintrag direkt
  anlegt und öffnet (`PartLine.run`, eine Server Action; `PartLineAction` zeigt dann einen Knopf). Die geteilte Seite
  zeigt keine.
- Start, je Block neben „Abend in Scheiben ›“: „Tagebuch · Eintrag öffnen ›“ oder „… anlegen ›“ (`startLines`, anlegen
  ebenso direkt). Nach den Abenden der Kasten „Deine Ziele“ (`startParts` in `src/parts/start.tsx`, ein fertiger
  Knoten für den Platz `goals`; siehe „Ziele: messen, nicht urteilen“).
- Profil: Kasten „Tagebuch“ mit Ein- und Ausschalten. Papierkorb: „Einträge im Tagebuch“.
- Liste der Scheiben: Ist das Tagebuch an, steht über ihr die Reiterzeile des Tagebuchs mit „Scheiben“ gewählt
  (`src/parts/diary-tabs.tsx`, `cardsDiaryTabs`; die Seite reicht sie als `tabs` an `ListScreen`, `ListHeader` setzt sie
  wie im Tagebuch unter den Titel und vor die Filter). Der Reiter führt zur
  zuletzt besuchten Liste, die `AppShell` über `useCardsLink` (`src/components/shell/cards-link.tsx`) bereitstellt.

## Abschaltbar, Papierkorb, Datenschutz

- `DiarySettings.enabled`, für neue Konten aus. Aus heißt: kein Bereich, keine Stellen, `/diary` führt ins Profil. Die
  Einträge bleiben.
- Ziele und Abläufe liegen gelöscht ebenso 30 Tage im Papierkorb (Abschnitt „Im Tagebuch“), `purgeExpiredDiaryTrash`
  löscht alle drei.
- Löschen legt einen Eintrag 30 Tage in den Papierkorb („Eintrag gelöscht · Rückgängig“), danach löscht `diaryJobs`
  ihn beim Start und stündlich endgültig. Im Papierkorb steht er nirgends sonst, auch nicht unter „Fragen“, und
  seine Scheiben sind frei (oben „Papierkorb“).
- Nur der Schütze sieht sein Tagebuch, auch kein Admin ([[spiegel-privacy]]).

## Deine Daten

Kasten „Deine Daten“ im Profil, über beide Teile (`src/parts/account.ts`):

- **Herunterladen:** `GET /api/account/export`, eine JSON-Datei als Strom (je 200 Scheiben eine Abfrage) mit `account`,
  `results` (alle eigenen Scheiben samt Papierkorb mit aktueller Revision, Summen und Schüssen, Angaben zu Ausdrucken
  und Belegen ohne Dateien, Zustimmungen, Zeiträume, Wertungen) und `diary` (Einstellung, alle Einträge mit allen
  Werten). Nur mit eigener Sitzung, `private, no-store`.
- **Konto löschen:** mit dem Passwort (`deleteOwnAccount`). Das einzige aktive Admin-Konto bekommt einen Hinweis statt
  einer Rückfrage. In einer Transaktion: Zustimmungen weg, alle eigenen Scheiben über `purgeCards`, dann die
  Kontozeile; die Kaskade nimmt Tagebuch, Zeiträume, Wertungen, Aufträge und Sperren mit. Meldungen „nicht meine“
  bleiben ohne Konto. Danach räumt `sweepUploadsSoon` die Dateien auf.

## Was folgt

Mehrere Belege je Scheibe in 1f, die Übernahme von Einträgen, Zielen und Abläufen aus
Treffsicher in Stufe 3 (`importKey`, [[spiegel-account-transfer]]).

Für die Ziele: Stufe 2 und 3 aus „Ziele und Üben“ gehen zusammen live, danach wird der Altbestand der Übungen
(`DiaryExercise`, `DiaryEntry.exerciseId`) gelöscht ([[spiegel-roadmap]], offene Punkte). Entschieden bleibt: Eine
Scheibe nimmt man aus der Messung eines Abends heraus, indem man sie aus dem Eintrag löst, dazu „nichts geübt“ je
Scheibe; ein eigenes Anhaken gibt es nicht. Geübte Scheiben, die nicht zählen, tragen im Eintrag den Chip, „Beim Üben“
nennt sie nach Grund.
