// Sichtbare Texte der Ziele an einer Stelle (Textbuch Spiegel, „Tagebuch (2b)“). Rückfragen stehen in
// `../consequences.ts`, die Sätze zum Stand in `stand-text.ts`.

/** Reiter, Liste, Seite und Zeile auf Start */
export const GOAL_TEXTS = {
  tab: "Ziele",
  newGoal: "Neues Ziel",
  running: "Laufend",
  upcoming: "Kommend",
  past: "Vorbei",
  noFamily: "Ohne Disziplin",
  sinceOpen: (from: string) => `seit ${from}, offen`,
  open: "offen",
  emptyTitle: "Noch kein Ziel",
  emptyText:
    "Ein Ziel ist ein Satz in deinen Worten für eine Saison. Spiegel kann mitzählen, wie oft du eine Ringzahl erreichst.",
  unmeasured: "Ergebnisziel ohne Messung",
  processEntries: (n: number) =>
    `Prozessziel · ${n === 1 ? "1 Eintrag" : `${n} Einträge`} im Zeitraum`,
  stateRunning: "läuft",
  stateUpcoming: (from: string) => `beginnt am ${from}`,
  statePast: "vorbei",
  back: "Ziele",
  process: "Prozessziel",
  training: "Training",
  competition: "Wettkampf",
  stand: "Stand",
  /**
   * die Zeit bis zum Ende in der Einheit, die man sagen würde: unter zwei Wochen Tage, unter acht Wochen Wochen, sonst
   * Monate, je gerundet (61 Tage sind „noch 2 Monate“); `days` zählt heute mit, 1 ist der letzte Tag
   */
  timeLeft: (days: number) => {
    const say = (n: number, one: string, many: string) => `noch ${n} ${n === 1 ? one : many}`
    // „noch 1 Tag“ läse sich wie „noch morgen“
    if (days === 1) return "letzter Tag"
    if (days < 14) return say(days, "Tag", "Tage")
    if (days < 56) return say(Math.round(days / 7), "Woche", "Wochen")
    return say(Math.round(days / 30.4375), "Monat", "Monate")
  },
  startTitle: "Deine Ziele",
  startAll: "Alle Ziele",
  startAllMore: (n: number) => `Alle Ziele (${n} mehr)`,
  startAsk: "Hat es geklappt?",
  startAskText: (title: string, to: string) => `„${title}“ ist am ${to} zu Ende gegangen.`,
  setFamily: "Disziplin festlegen",
  setFamilyHint: "Ohne Disziplin misst Spiegel nichts und zeigt alle Einträge im Zeitraum.",
  setMeasure: "Messung festlegen",
  setMeasureHint:
    "Spiegel misst dieses Ziel noch nicht. Mit einer Ringzahl siehst du hier, wie oft du sie erreichst.",
  processHint:
    "Ein Prozessziel misst Spiegel nicht. Wie es läuft, zeigen deine Einträge und deine Antwort unten.",
  beforeStart: (from: string) => `Der Zeitraum beginnt am ${from}.`,
  noCard: "Noch keine Scheibe in diesem Zeitraum.",
  recent: "zuletzt",
  recentOf: (hits: number, counted: number) => `zuletzt ${hits} von ${counted}`,
  recentShots: (hits: number, counted: number) => `zuletzt ${hits} von ${counted} Schüssen`,
  best: (day: string) => `Bestes, ${day}`,
  mean: "Schnitt",
  toProgress: "Im Fortschritt ansehen ›",
  note: "Notiz",
  noteEmpty: "Woran merkst du, dass es klappt?",
  noteSaved: "Notiz gespeichert.",
  outcomeHint: "Das sagst du selbst, wann du willst. Spiegel urteilt nicht für dich.",
  entries: "Einträge im Zeitraum",
  allEntries: (n: number) => `Alle ${n} Einträge zeigen`,
  noEntries: "Noch kein Eintrag in diesem Zeitraum.",
  thisGoal: "Dieses Ziel",
  basicsResult: "Satz, Zeitraum und Messung",
  basicsProcess: "Satz und Zeitraum",
  change: "Ändern",
  remove: "Löschen",
  /** Name des Knopfs „Löschen“ für Screenreader */
  removeLabel: "Ziel löschen",
  removeState:
    "Danach liegt das Ziel 30 Tage im Papierkorb im Profil. Scheiben und Einträge bleiben.",
  deleted: "Ziel gelöscht",
  /** im Papierkorb unter dem Satz */
  trashKind: "Ziel",
} as const

/** das Formular „Neues Ziel“ und „Ziel ändern“ */
export const GOAL_FORM_TEXTS = {
  titleNew: "Neues Ziel",
  titleEdit: "Ziel ändern",
  sentence: "Was willst du erreichen?",
  sentencePlaceholder: "zum Beispiel: 355 regelmäßig schießen",
  kind: "Art",
  result: "Ergebnisziel",
  process: "Prozessziel",
  family: "Disziplin",
  period: "Zeitraum",
  free: "Frei",
  open: "Offen",
  since: "Seit",
  openHint: "Ohne Ende, für etwas, das du länger übst.",
  from: "Von",
  to: "Bis",
  range: (from: string, to: string) => `${from} bis ${to}`,
  measured: "Spiegel misst mit",
  measuredHint: "Aus heißt: nur der Satz, wie ein Prozessziel.",
  needsFamily: "Messen geht erst mit einer Disziplin.",
  measure: "Was zählt?",
  card: "Scheibe",
  series: "Serie",
  average: "Schnitt",
  shot: "Jeder Schuss",
  spread: "Streuung je Serie",
  threshold: "Ab wie vielen Ringen?",
  thresholdShot: "Ab welchem Wert je Schuss?",
  thresholdSpread: "Streuung höchstens",
  mm: "mm",
  perSeries: (shots: number) => `je Serie zu ${shots} Schuss`,
  spreadHint:
    "Wie eng deine Treffer um die Mitte ihrer Gruppe liegen, egal wo die Gruppe sitzt. Kleiner heißt enger. Es ist dieselbe Zahl wie die Streuung unter jeder Serie.",
  suggestFrom: (n: number, unit: "card" | "series" | "shot") =>
    `Vorschlag aus ${n} ${unit === "shot" ? (n === 1 ? "Schuss" : "Schüssen") : unit === "series" ? (n === 1 ? "Serie" : "Serien") : n === 1 ? "Scheibe" : "Scheiben"} der letzten 180 Tage`,
  usual: "üblich",
  quarter: "bestes Viertel",
  tenth: "bestes Zehntel",
  tooFew: "Für einen Vorschlag sind es noch zu wenige Scheiben.",
  inRings: "in ganzen Ringen",
  inTenths: "in Zehnteln",
  onShots: (shots: number) => `auf ${shots} Schuss`,
  change: "Ändern",
  scoring: "Wertung",
  rings: "Ganze Ringe",
  tenths: "Zehntel",
  shotsPerCard: "Schuss je Scheibe",
  shotsPerSeries: "Schuss je Serie",
  cards: "Welche Scheiben?",
  all: "Alle",
  training: "Training",
  competition: "Wettkampf",
  noCardYet: "Bisher keine Scheibe in diesem Zeitraum.",
  backEntry: "Eintrag",
  cancel: "Abbrechen",
  create: "Ziel anlegen",
  save: "Speichern",
  created: "Ziel angelegt.",
  createdNotPracticed:
    "Ziel angelegt. Es passt nicht zu diesem Abend, deshalb ist die Scheibe nicht darauf geübt.",
  saved: "Ziel gespeichert.",
} as const

/** Feldfehler und Fehler der Ziele */
export const GOAL_ERRORS = {
  title: "Bitte einen Satz.",
  titleLong: "Höchstens 200 Zeichen.",
  family: "Zum Messen bitte eine Disziplin wählen.",
  range: "Das Ende liegt vor dem Beginn.",
  ringsThreshold: "Bitte eine Ringzahl wie 355.",
  tenthsThreshold: "Bitte eine Ringzahl wie 365,5.",
  tooHigh: (shots: number) => `So viele Ringe gehen auf ${shots} Schuss nicht.`,
  shotThreshold: "Bitte einen Wert je Schuss wie 9 oder 9,5.",
  spreadThreshold: "Bitte eine Streuung in mm wie 10 oder 9,5.",
  shots: "Bitte eine Schusszahl von 1 bis 200.",
  missing: "Dieses Ziel gibt es nicht mehr.",
} as const

/** „geübt“ an einer Scheibe im Eintrag: Chip, Blatt, Kasten auf der Seite eines Ziels */
export const PRACTICE_TEXTS = {
  chip: (title: string) => `Geübt: ${title}`,
  none: "nichts geübt",
  sheetTitle: "Was hast du auf dieser Scheibe geübt?",
  nothing: "Nichts geübt",
  newGoal: "Neues Ziel",
  noGoal: "An diesem Abend läuft kein gemessenes Ziel in dieser Disziplin.",
  chipLabel: (card: string) => `Geübt auf ${card} ändern`,
  box: "Beim Üben",
  noneYet:
    "Noch an keiner Scheibe geübt. Im Eintrag tippst du an einer Scheibe auf „nichts geübt“ und wählst dieses Ziel.",
  noneCounting: "Noch keine geübte Scheibe, die für dieses Ziel zählt.",
} as const

export const PRACTICE_ERRORS = {
  goal: "Dieses Ziel passt nicht zu diesem Abend. Lade die Seite neu.",
} as const

/** der Verlauf auf der Seite eines Ziels */
export const GOAL_CHART_TEXTS = {
  oneEvening: "Der Verlauf beginnt mit dem zweiten Abend.",
  trend: "Die Linie zeigt den Schnitt der letzten fünf Abende, am Anfang der Abende bis dahin.",
} as const
