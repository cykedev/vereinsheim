// Schüsse herausnehmen (SF-12): die Texte der Zeile „Schüsse“, des Blatts und der Meldungen an einer Stelle. Die
// Rückfrage steht in `consequences.ts` (`cardShotsOut`). Rein, auch im Browser.

/** „1 Schuss“, „2 Schüsse“ */
export const schuesse = (n: number) => (n === 1 ? "1 Schuss" : `${n} Schüsse`)

/**
 * Wann die Schüsse fielen, als Teil eines Satzes: „von 20:58 Uhr“ oder „von 20:12 bis 20:58 Uhr“. `times` sind
 * Uhrzeiten wie „20:58“ in Abgabefolge; fehlt eine, steht keine Zeit (null).
 */
export function timeSpan(times: readonly (string | null)[]): string | null {
  if (times.length === 0 || times.some((t) => t === null)) return null
  const first = times[0] as string
  const last = times[times.length - 1] as string
  return first === last ? `von ${first} Uhr` : `von ${first} bis ${last} Uhr`
}

export const SHOTS_TEXTS = {
  title: "Schüsse",
  take: "Herausnehmen",
  takeLabel: "Schüsse herausnehmen",
  change: "Ändern",
  changeLabel: "Herausgenommene Schüsse ändern",
  sheetTitle: "Schüsse herausnehmen",
  sheetIntro:
    "Hat jemand anderes auf deine Scheibe geschossen? Wähle die Schüsse, die nicht von dir sind.",
  next: "Weiter",
  noneLeft:
    "Mindestens ein Schuss bleibt. Ist keiner von dir, lösche die Scheibe unten bei „Löschen“.",
  missing: "Diese Scheibe gibt es nicht mehr.",
  changed: "Die Scheibe hat sich gerade geändert. Lade die Seite neu.",
  failed: "Das ließ sich nicht speichern.",
  reload: "Das geht gerade nicht. Lade die Seite neu.",
} as const

/** Zustand der Zeile, solange alle Schüsse zählen */
export const shotsState = (total: number) =>
  total === 1 ? "Der Schuss zählt." : `Alle ${total} Schüsse zählen.`

/** Zustand der Zeile mit herausgenommenen Schüssen: „2 Schüsse von 20:58 Uhr herausgenommen. Sie zählen nirgends.“ */
export function shotsOutState(times: readonly (string | null)[]): string {
  const span = timeSpan(times)
  const n = times.length
  return `${schuesse(n)}${span ? ` ${span}` : ""} herausgenommen. ${n === 1 ? "Er zählt" : "Sie zählen"} nirgends.`
}

/** Knopf vor den gefalteten frühen Schüssen im Blatt: „Schuss 1 bis 37“ */
export const foldText = (first: number, last: number) => `Schuss ${first} bis ${last}`

/** Fuß des Blatts: wie viele gewählt sind */
export const chosenCount = (n: number) => `${n} gewählt`

/** Trenner vor einem Schuss nach einer langen Pause: „15 Minuten Pause“ */
export function pauseText(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  return minutes < 1 ? "Pause" : minutes === 1 ? "1 Minute Pause" : `${minutes} Minuten Pause`
}

/** Meldung nach dem Speichern */
export function savedToast({ out, back }: { out: number; back: number }): string {
  if (back === 0) return `${schuesse(out)} herausgenommen.`
  if (out === 0) return `${schuesse(back)} wieder aufgenommen.`
  return "Herausgenommene Schüsse geändert."
}
