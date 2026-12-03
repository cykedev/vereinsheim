// Zeiträume eines Ziels: die Saison vom 1. September bis 31. August und wo ein Ziel heute steht. Reine Funktionen auf
// ISO-Tagen („2026-09-01“), ohne Zeitzone: Welcher Tag heute ist, sagt der Aufrufer.

export interface Season {
  /** ISO-Tag, eingeschlossen */
  from: string
  /** ISO-Tag, eingeschlossen */
  to: string
  /** „Saison 26/27“ */
  label: string
}

const twoDigits = (year: number) => String(year % 100).padStart(2, "0")

const seasonStarting = (year: number): Season => ({
  from: `${year}-09-01`,
  to: `${year + 1}-08-31`,
  label: `Saison ${twoDigits(year)}/${twoDigits(year + 1)}`,
})

/** die Saison, in der ein Tag liegt: ab dem 1. September die neue */
export function seasonOf(day: string): Season {
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7))
  return seasonStarting(month >= 9 ? year : year - 1)
}

/** die Saison nach der, in der ein Tag liegt */
export function nextSeason(day: string): Season {
  return seasonStarting(Number(seasonOf(day).from.slice(0, 4)) + 1)
}

export type GoalPhase =
  | { phase: "upcoming" }
  /** `daysLeft`: Tage bis zum Ende, der heutige und der letzte eingeschlossen; null: offen, ohne Ende */
  | { phase: "running"; daysLeft: number | null }
  | { phase: "past" }

const DAY_MS = 86_400_000
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`)

/**
 * Wo ein Ziel heute steht: vor dem Beginn, läuft (mit den Tagen bis zum Ende, am letzten Tag einer; offen ohne Tage)
 * oder vorbei. Erster und letzter Tag gehören dazu.
 */
export function goalPhase(goal: { from: string; to: string | null }, today: string): GoalPhase {
  if (today < goal.from) return { phase: "upcoming" }
  if (goal.to === null) return { phase: "running", daysLeft: null }
  if (today > goal.to) return { phase: "past" }
  // `dayMs` liest die Tage in UTC, eine Zeitumstellung verschiebt nichts; `round` nur zur Sicherheit
  return { phase: "running", daysLeft: Math.round((dayMs(goal.to) - dayMs(today)) / DAY_MS) + 1 }
}
