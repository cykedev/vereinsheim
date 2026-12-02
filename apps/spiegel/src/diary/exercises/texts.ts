// Sichtbare Texte der Übungen an einer Stelle (Textbuch Spiegel, „Tagebuch: Übungen“). Rückfragen stehen in
// `../consequences.ts`.

import { formatValue } from "@vereinsheim/shot-ui/format"

import type { GoalScoring } from "../goals/measure"

/** eine Schwelle wie im Formular: ganze Ringe ohne Stelle, Zehntel mit Komma */
export const thresholdText = (value: number, scoring: GoalScoring) =>
  scoring === "rings" ? String(Math.round(value)) : value.toFixed(1).replace(".", ",")

/** eine Streuung in mm mit einer Stelle: „6,0“ (gerundet wie `formatValue`, kaufmännisch auf zwölf gültigen Stellen) */
export const millimeterText = (value: number) => formatValue(value, 1)

/** Abschnitt im Reiter „Ziele“, Seite einer Übung, Wahl im Eintrag */
export const EXERCISE_TEXTS = {
  section: "Übungen",
  newExercise: "Neue Übung",
  emptyTitle: "Noch keine Übung",
  emptyText:
    "Eine Übung ist eine Messlatte für einen Abend. Du wählst sie im Eintrag, Spiegel misst die Scheiben des Eintrags dagegen.",
  above: "Bleib drüber",
  series: "Serien-Ziel",
  target: "Soll-Schnitt",
  group: "Enge Gruppe",
  /** die Regel als Zeile: „jeder Schuss ≥ 9“, „jede Serie ≥ 92 (10 Schuss)“ */
  /** die Regel als Zeile; `shots` sind die Schüsse je Serie bzw. der Scheibe */
  rule: (kind: "above" | "series" | "target" | "group", threshold: string, shots: number | null) =>
    kind === "above"
      ? `jeder Schuss ≥ ${threshold}`
      : kind === "series"
        ? `jede Serie ≥ ${threshold} (${shots ?? 10} Schuss)`
        : kind === "target"
          ? `Scheibe ≥ ${threshold} (${shots ?? 40} Schuss)`
          : `Streuung je Serie ≤ ${threshold} mm (${shots ?? 10} Schuss)`,
  evenings: (n: number) => (n === 1 ? "1 Abend" : `${n} Abende`),
  lastEvening: (percent: string, day: string) => `zuletzt ${percent} am ${day}`,
  noEvening: "Noch an keinem Abend geübt",
  back: "Ziele",
  question: "Gelingt sie öfter?",
  practiced: "Geübt",
  shotsCount: (n: number) => `${n} Schuss`,
  seriesCount: (n: number) => (n === 1 ? "1 Serie" : `${n} Serien`),
  cardsCount: (n: number) => (n === 1 ? "1 Scheibe" : `${n} Scheiben`),
  reached: "Erreicht",
  outOfReachMean: "Außer Reichweite im Schnitt",
  fromShot: (shot: number) => `ab Schuss ${shot}`,
  spreadMean: "Streuung je Serie im Schnitt",
  millimeters: (mm: string) => `${mm} mm`,
  longestRun: "Längste Folge",
  runOn: (length: number, shots: number, day: string) => `${length} auf ${shots} Schuss (${day})`,
  eveningsTitle: "Abende",
  noEvenings:
    "Noch kein Abend mit dieser Übung. Wähle sie im Eintrag eines Abends, dann misst Spiegel die Scheiben.",
  thisExercise: "Diese Übung",
  basics: "Name, Messlatte und Disziplin",
  change: "Ändern",
  remove: "Löschen",
  /** Name des Knopfs „Löschen“ für Screenreader */
  removeLabel: "Übung löschen",
  removeState:
    "Danach liegt die Übung 30 Tage im Papierkorb im Profil. Einträge und Scheiben bleiben.",
  deleted: "Übung gelöscht",
  /** im Papierkorb unter dem Namen */
  trashKind: "Übung",
  /** im Eintrag */
  entryTitle: "Übung",
  none: "Keine Übung",
  entryNoCards: "Spiegel misst, sobald Scheiben im Eintrag sind.",
  entryOnlyUncounted: "Im Eintrag stehen nur Einschießen und Scheiben, die nicht zählen.",
  entryNoneOfFamily: "Für diese Disziplin gibt es noch keine Übung.",
  entryAll: "Alle Abende dieser Übung ›",
  /** „drüber, 92 von 120 Schuss“, „geschafft, 9 von 12 Serien“ */
  share: (kind: "above" | "series" | "group", count: number, n: number) =>
    kind === "above"
      ? `drüber, ${count} von ${n} Schuss`
      : kind === "series"
        ? `geschafft, ${count} von ${n} Serien`
        : `der Serien darunter, ${count} von ${n}`,
  /** Soll-Schnitt: groß „1 von 3“, daneben dies */
  cardsReached: "Scheiben erreicht",
  /** Soll-Schnitt: Abstand im Schnitt („im Schnitt 4 Ringe darunter“) */
  gap: (rings: string, below: boolean) => `im Schnitt ${rings} ${below ? "darunter" : "darüber"}`,
  gapExact: "im Schnitt genau erreicht",
  /** Soll-Schnitt je Scheibe: „364 · erreicht“, „364 · außer Reichweite ab Schuss 33“ */
  targetLine: (total: string, reached: boolean, outOfReach: number | null) =>
    reached
      ? `${total} · erreicht`
      : outOfReach === null
        ? total
        : `${total} · außer Reichweite ab Schuss ${outOfReach}`,
  /** Enge Gruppe je Scheibe: „3 von 4 · Scheibe 5,6 mm“ */
  groupLine: (count: number, n: number, spread: string | null) =>
    spread === null ? `${count} von ${n}` : `${count} von ${n} · Scheibe ${spread} mm`,
  between: (low: string, high: string) => `sicher zwischen ${low} und ${high}`,
  /** eine Zeile je Scheibe: „31 von 40 · längste Folge 11“ */
  cardLine: (count: number, n: number, run: number | null) =>
    run === null ? `${count} von ${n}` : `${count} von ${n} · längste Folge ${run}`,
  card: (n: number) => `Scheibe ${n}`,
  /** Gründe neben „–“ */
  noShots: "ohne Einzelschüsse",
  otherShots: "andere Schusszahl",
  noPosition: "ohne Lage je Schuss",
  noTotal: "ohne Ergebnis",
  /** Gründe neben „–“ für einen ganzen Abend auf der Seite der Übung */
  eveningNoCards: "ohne Scheiben",
  eveningOnlyUncounted: "nur Einschießen und Scheiben, die nicht zählen",
  /** „98 von 120“ */
  countOf: (count: number, n: number) => `${count} von ${n}`,
  /** der Verlauf einer Übung */
  chartLabel: (kind: "above" | "series" | "target" | "group") =>
    kind === "above"
      ? "Anteil der Schüsse über der Messlatte je Abend"
      : kind === "series"
        ? "Anteil der Serien über der Messlatte je Abend"
        : kind === "target"
          ? "Anteil der Scheiben, die das Ergebnis erreichen, je Abend"
          : "Anteil der Serien unter der Grenze der Streuung je Abend",
  chartColumns: ["Tag", "Anteil", "sicher zwischen"] as const,
  chartRange: (low: string, high: string) => `${low} bis ${high}`,
  noSeries: (shots: number) => `keine Serie mit ${shots} Schuss`,
  saved: "Übung gewählt.",
  cleared: "Übung entfernt.",
} as const

/** Urteil eines Abends gegen bis zu vier Abende davor */
export const EVENING_VERDICT_TEXTS = {
  above: "Über den Abenden davor.",
  below: "Unter den Abenden davor.",
  same: "Kein klarer Unterschied zu den Abenden davor.",
  few: "Noch zu wenige Abende davor für einen Vergleich.",
} as const

/** Antwort auf „Gelingt sie öfter?“: die letzten drei Abende gegen alle davor */
export const EXERCISE_VERDICT_TEXTS = {
  better: (recent: string, earlier: string) =>
    `Ja, die letzten drei Abende ${recent}, die Abende davor ${earlier}.`,
  worse: (recent: string, earlier: string) =>
    `Nein, die letzten drei Abende ${recent}, die Abende davor ${earlier}.`,
  same: (recent: string, earlier: string) =>
    `Kein klarer Unterschied: die letzten drei Abende ${recent}, die Abende davor ${earlier}.`,
  few: (evenings: number) => `Noch zu wenige Abende für ein Urteil (${evenings} von 5).`,
} as const

/** das Formular „Neue Übung“ und „Übung ändern“ */
export const EXERCISE_FORM_TEXTS = {
  titleNew: "Neue Übung",
  titleEdit: "Übung ändern",
  kind: "Was übst du?",
  aboveHint: "Jeder Schuss erreicht mindestens die Messlatte. In Zehnteln geht auch 9,5.",
  targetHint:
    "Die Scheibe erreicht mindestens das Ergebnis. Danach siehst du, ab welchem Schuss es nicht mehr zu schaffen war.",
  groupHint:
    "Jede Serie bleibt unter der Streuung. Das ist dieselbe Zahl wie „Streuung“ auf der Seite einer Scheibe.",
  seriesHint: "Jede Serie erreicht mindestens die Messlatte.",
  threshold: "Messlatte",
  thresholdAbove: "Ab welchem Wert je Schuss?",
  thresholdSeries: "Ab wie vielen Ringen je Serie?",
  thresholdTarget: "Welches Ergebnis auf der Scheibe?",
  thresholdGroup: "Streuung höchstens (mm)",
  cardShots: "Schüsse der Scheibe",
  scoring: "Wertung",
  rings: "Ganze",
  tenths: "Zehntel",
  seriesShots: "Schüsse je Serie",
  family: "Disziplin",
  name: "Name",
  namePlaceholder: "zum Beispiel: Neuner halten",
  note: "Notiz",
  notePlaceholder: "Worauf achtest du dabei?",
  counts:
    "Spiegel misst nur Abende, an denen du die Übung im Eintrag wählst. Einschießen und Scheiben, die nicht zählen, bleiben draußen.",
  cancel: "Abbrechen",
  create: "Übung anlegen",
  save: "Speichern",
  created: "Übung angelegt.",
  createdChosen: "Übung angelegt und im Eintrag gewählt.",
  backEntry: "Eintrag",
  savedForm: "Übung gespeichert.",
} as const

/** Feldfehler und Fehler der Übungen */
export const EXERCISE_ERRORS = {
  name: "Bitte einen Namen.",
  nameLong: "Höchstens 200 Zeichen.",
  family: "Bitte eine Disziplin wählen.",
  ringsAbove: "Bitte einen Ring von 1 bis 10.",
  tenthsAbove: "Bitte einen Wert wie 9,5 (bis 10,9).",
  ringsSeries: "Bitte eine Ringzahl wie 92.",
  tenthsSeries: "Bitte eine Ringzahl wie 93,5.",
  tooHigh: (shots: number) => `So viele Ringe gehen mit ${shots} Schuss nicht.`,
  seriesShots: "Bitte 1 bis 20 Schüsse.",
  groupSeriesShots: "Bitte 3 bis 20 Schüsse. Die Streuung rechnet Spiegel erst ab 3 Schuss.",
  ringsTarget: "Bitte ein Ergebnis wie 370.",
  tenthsTarget: "Bitte ein Ergebnis wie 380,5.",
  tooHighCard: (shots: number) => `So viele Ringe gehen mit ${shots} Schuss nicht.`,
  cardShots: "Bitte 1 bis 200 Schüsse.",
  spread: "Bitte eine Streuung wie 6 oder 5,5 (0,1 bis 50 mm).",
  noteLong: "Höchstens 2000 Zeichen.",
  missing: "Diese Übung gibt es nicht mehr.",
  wrongFamily: "Diese Übung passt nicht zur Disziplin des Eintrags.",
} as const
