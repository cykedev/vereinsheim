// Texte zu „Scheibe holen“: was nach dem Holen als Meldung kommt und warum es nicht ging. Rein, eine Quelle für Actions
// und Seite; die Schreibregeln hält `texts.test.ts`.

import type { FetchFailure } from "../printouts/fetch"
import type { StoreRejection } from "../printouts/store"

/** warum Spiegel eine Scheibe nicht holt, über das Laden und Lesen des Ausdrucks hinaus */
export type FetchRefusal =
  | "taken"
  | "blocked"
  | "tooMany"
  | "notAllowed"
  | "trashExpired"
  | "noSite"
  | "noSession"
  | "failed"

export type FetchProblem = FetchFailure | StoreRejection | FetchRefusal

const ERROR_TEXT: Readonly<Record<FetchProblem, string>> = {
  badUrl: "Das ist kein Link auf einen Ausdruck.",
  redirect:
    "Der Ausdruck ließ sich nicht laden. Ist der Link älter als eine Woche, hat Meyton ihn gelöscht.",
  httpStatus:
    "Der Ausdruck ließ sich nicht laden. Ist der Link älter als eine Woche, hat Meyton ihn gelöscht.",
  unreachable:
    "Der Ausdruck ließ sich nicht laden. Ist der Link älter als eine Woche, hat Meyton ihn gelöscht.",
  timeout: "Der Ausdruck kam nicht rechtzeitig. Versuche es noch einmal.",
  tooLarge: "Die Datei ist größer als 1 MB. Ein Ausdruck hat rund 40 KB.",
  empty:
    "Die Datei ist leer. Liegt sie in iCloud, öffne sie einmal in der App Dateien und wähle sie dann noch einmal.",
  image:
    "Das ist ein Foto, kein PDF. Tippe die ID unten vom Ausdruck ein. Oder trage die Scheibe von Hand ein und hänge das Foto als Beleg an.",
  notPdf: "Das ist kein PDF. Wähle das PDF vom Ausdruck, etwa über den Link aus dem QR-Code.",
  scanned:
    "Das PDF ist ein Scan ohne Text. Darin findet Spiegel keine ID. Tippe die ID unten vom Ausdruck ein.",
  unreadable: "Spiegel kann dieses PDF nicht lesen.",
  noId: "In diesem PDF steht keine ID. Ohne sie findet Spiegel die Scheibe nicht. Tippe die ID ein oder trage die Scheibe von Hand ein.",
  idConflict: "In der Datei stehen mehrere Ausdrucke. Lade jeden Ausdruck einzeln hoch.",
  noTime: "Im PDF fehlt die Druckzeit.",
  busy: "Spiegel liest gerade andere Ausdrucke. Versuche es gleich noch einmal.",
  nodeVersion: "Dieser Server kann keine Ausdrucke lesen. Er braucht eine neuere Version von Node.",
  taken: "Diese Scheibe gehört schon zu einem anderen Konto.",
  blocked: "Diese Scheibe lässt sich nicht holen.",
  tooMany:
    "Es warten schon zehn oder mehr Scheiben auf die Anlage. Mit dem Ausdruck geht es trotzdem. Ohne Ausdruck geht es erst, wenn die Anlage einige geliefert hat.",
  notAllowed: "Diese Disziplin steht nicht zur Wahl. Lade die Seite neu.",
  trashExpired: "Die 30 Tage sind um. Die Scheibe lässt sich nicht mehr wiederherstellen.",
  noSite: "Spiegel ist noch mit keiner Anlage verbunden.",
  noSession: "Das geht gerade nicht. Lade die Seite neu.",
  failed: "Die Scheibe ließ sich nicht holen.",
}

/** warum es nicht ging, in einem Satz unter dem Weg */
export const fetchErrorText = (problem: FetchProblem): string => ERROR_TEXT[problem]

/** was nach dem Holen geschah, für die Seite */
export type FetchOutcome =
  /**
   * neu: erst Disziplin und Art wählen; `relifts`: Der Schütze hatte die Scheibe gelöscht; `disciplineId`: die Disziplin
   * aus dem Kopf des Ausdrucks, wenn genau eine wählbare so heißt
   */
  | {
      kind: "choose"
      hex: string
      day: string
      relifts: boolean
      disciplineId: number | null
      /** der Ausdruck ist stimmig gelesen: Die Scheibe entsteht mit seinen Werten, wenn sie zur Disziplin passen */
      values: boolean
      /** mehrere Scheiben aus Treffsicher dieses Abends passen zum Ausdruck: Spiegel legt eine neue an */
      several: boolean
    }
  /** der Ausdruck hängt an der einen passenden Scheibe aus Treffsicher; `values`: Seine Werte gelten jetzt */
  | { kind: "matched"; cardId: string; day: string; values: boolean }
  /** `values`: mit den Werten vom Ausdruck */
  | { kind: "created"; cardId: string; values: boolean }
  /** die eigene Scheibe; `attached`: mit einem Ausdruck */
  | { kind: "opened"; cardId: string; attached: boolean }
  | { kind: "restored"; cardId: string }
  | { kind: "pending" }

/** die Meldung nach dem Holen; beim Fragen keine. `dayText`: der Tag wie in der Zeile des Blatts („Di 27.10.2026“) */
export function fetchToast(outcome: FetchOutcome, dayText: (day: string) => string): string | null {
  switch (outcome.kind) {
    case "choose":
      return null
    case "matched":
      return outcome.values
        ? `Ausdruck an die Scheibe aus Treffsicher vom ${dayText(outcome.day)} gehängt. Seine Werte gelten jetzt.`
        : "Ausdruck an die Scheibe gehängt."
    case "created":
      return outcome.values
        ? "Scheibe mit den Werten vom Ausdruck angelegt."
        : "Scheibe angelegt. Spiegel holt die Werte von der Anlage."
    case "opened":
      return outcome.attached
        ? "Ausdruck an die Scheibe gehängt."
        : "Die Scheibe liegt schon in Spiegel."
    case "restored":
      return "Scheibe aus dem Papierkorb geholt."
    case "pending":
      return "Die Scheibe wartet in „Offen“."
  }
}

/** der Satz oben im Blatt „Neue Scheibe“; `withValues`: Der Ausdruck ist stimmig gelesen */
export function newCardIntro(withValues: boolean): string {
  return withValues
    ? "Diese Scheibe liegt noch nicht in Spiegel. Spiegel legt sie mit den Werten vom Ausdruck an. Liefert die Anlage die Scheibe, kommen ihre Messwerte und die Zeiten der Schüsse dazu, und ihre Disziplin gilt. Wähle Disziplin und Art."
    : "Diese Scheibe liegt noch nicht in Spiegel. Spiegel legt sie an und holt die Werte von der Anlage. Wähle Disziplin und Art. Liefert die Anlage die Scheibe, gilt ihre Disziplin."
}

/** der Satz unter dem Satz oben im Blatt „Neue Scheibe“, wenn mehrere Scheiben aus Treffsicher zum Ausdruck passen */
export const SEVERAL_TRANSFERRED =
  "Mehrere Scheiben aus Treffsicher von diesem Abend passen zu diesem Ausdruck. Spiegel legt eine neue Scheibe an. Die übrigen bleiben, wie sie sind."

/** der Satz oben im Blatt „Neue Scheibe“ auf dem Weg von Hand */
export const HAND_INTRO = "Wähle Disziplin und Art. Danach trägst du die Werte ein."

/** alle Fehlertexte, für die Tests der Schreibregeln */
export const ALL_ERROR_TEXTS: readonly string[] = Object.values(ERROR_TEXT)
