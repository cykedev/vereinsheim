// Die Zeile eines Ziels, gleich im Kasten „Deine Ziele“ auf Start und in der Liste der Ziele: Stand in seinen Worten,
// bei laufenden die letzten zehn, dazu die Frage nach einem abgelaufenen Ziel. Reine Funktionen über `GoalSummary`. Keine Prozentzahl: Ein Ziel wie „jede Scheibe ab 355“ hat
// kein „voll“, und ob es erreicht ist, sagt der Schütze selbst ([[spiegel-diary]] „Ziele: messen, nicht
// urteilen“).

import { dateText, goalListStand, OUTCOME_WORDS } from "./labels"
import { RECENT } from "./measure"
import type { GoalSummary } from "./queries"
import { averageGap } from "./stand-text"
import { GOAL_TEXTS } from "./texts"

export interface GoalRowModel {
  id: string
  /** der Titel des Ziels, wie der Schütze ihn schrieb */
  title: string
  /**
   * Disziplin und Zeit: laufend die Restzeit („LG · noch 3 Monate“, „LP · offen“), kommend der Beginn („LG · beginnt am
   * 01.01.2027“), vorbei der ganze Zeitraum („LG · 01.09.2026 – 30.11.2026“)
   */
  meta: string
  /** der Stand wie in der Liste: „12 von 40 Scheiben ab 355“ */
  stand: string
  /**
   * laufend „zuletzt 5 von 10“, laufend und vorbei beim Schnitt der Abstand zur Messlatte; null, wenn der Stand schon
   * alles sagt
   */
  recent: string | null
  /** nur laufend: ob die letzten zehn gezählten Scheiben oder Serien die Messlatte erreichen, älteste zuerst */
  dots: boolean[] | null
  /** rechts neben dem Stand: die Antwort, vorbei ohne Antwort „vorbei“; sonst null */
  state: string | null
}

/** die Zeile eines Ziels in jeder Phase */
export function goalRow(goal: GoalSummary, timeZone: string): GoalRowModel {
  const { phase } = goal
  return {
    id: goal.id,
    title: goal.title,
    meta: `${goal.family?.name ?? GOAL_TEXTS.noFamily} · ${timeOf(goal, timeZone)}`,
    stand: goalListStand(goal),
    ...(phase.phase === "running"
      ? recentOf(goal)
      : phase.phase === "past"
        ? { recent: averageOf(goal), dots: null }
        : { recent: null, dots: null }),
    state: goal.outcome
      ? OUTCOME_WORDS[goal.outcome]
      : phase.phase === "past"
        ? GOAL_TEXTS.statePast
        : null,
  }
}

function timeOf(goal: GoalSummary, timeZone: string): string {
  const { phase } = goal
  if (phase.phase === "running")
    return phase.daysLeft === null ? GOAL_TEXTS.open : GOAL_TEXTS.timeLeft(phase.daysLeft)
  if (phase.phase === "upcoming") return GOAL_TEXTS.stateUpcoming(dateText(goal.from, timeZone))
  return `${dateText(goal.from, timeZone)} – ${dateText(goal.to!, timeZone)}`
}

/** beim Schnitt der Abstand zur Messlatte; sonst null */
function averageOf({ rule, stand }: GoalSummary): string | null {
  return rule?.measure === "average" && stand && stand.mean !== null
    ? averageGap(rule, stand.mean)
    : null
}

function recentOf(goal: GoalSummary): Pick<GoalRowModel, "recent" | "dots"> {
  const { rule, stand } = goal
  const none = { recent: null, dots: null }
  if (!rule || !stand) return none
  if (rule.measure === "average") return { recent: averageOf(goal), dots: null }
  // die letzten zehn Scheiben; ein Punkt je Schuss wäre zu viel
  if (rule.measure === "shot")
    return stand.points.length > RECENT
      ? { recent: `zuletzt ${stand.recent.hits} von ${stand.recent.counted} Schüssen`, dots: null }
      : none
  // bis zehn gezählte sagt der Stand dasselbe
  if (stand.counted <= RECENT) return none
  return {
    recent: `zuletzt ${stand.recent.hits} von ${stand.recent.counted}`,
    dots: stand.points.slice(-RECENT).map((p) => p.hit === true),
  }
}

/** der Satz unter „Hat es geklappt?“ */
export function askText(goal: { title: string; to: string }, timeZone: string): string {
  return GOAL_TEXTS.startAskText(goal.title, dateText(goal.to, timeZone))
}
