// Die Zeilen im Kasten „Deine Ziele“ auf Start: je Ziel Stand in seinen Worten, die letzten zehn und die Frage nach
// einem abgelaufenen Ziel. Reine Funktionen über `goalList`. Keine Prozentzahl: Ein Ziel wie „jede Scheibe ab 355“ hat
// kein „voll“, und ob es erreicht ist, sagt der Schütze selbst ([[spiegel-diary]] „Ziele: messen, nicht
// urteilen“).

import { dateText, goalListStand } from "./labels"
import { RECENT } from "./measure"
import type { GoalSummary } from "./queries"
import { averageGap } from "./stand-text"
import { GOAL_TEXTS } from "./texts"

export interface StartGoalRow {
  id: string
  /** der Titel des Ziels, wie der Schütze ihn schrieb */
  title: string
  /** Disziplin und Restzeit: „LG · noch 3 Monate“, „LP · offen“ */
  meta: string
  /** der Stand wie in der Liste: „12 von 40 Scheiben ab 355“ */
  stand: string
  /** „zuletzt 5 von 10“, beim Schnitt der Abstand zur Messlatte; null, wenn der Stand schon alles sagt */
  recent: string | null
  /** ob die letzten bis zu zehn gezählten Scheiben oder Serien die Messlatte erreichen, älteste zuerst */
  dots: boolean[] | null
}

/** eine Zeile für ein laufendes Ziel */
export function startGoalRow(goal: GoalSummary): StartGoalRow {
  const months = goal.phase.phase === "running" ? goal.phase.months : null
  return {
    id: goal.id,
    title: goal.title,
    meta: `${goal.family?.name ?? GOAL_TEXTS.noFamily} · ${
      months === null ? GOAL_TEXTS.open : GOAL_TEXTS.monthsLeft(months)
    }`,
    stand: goalListStand(goal),
    ...recentOf(goal),
  }
}

function recentOf(goal: GoalSummary): Pick<StartGoalRow, "recent" | "dots"> {
  const { rule, stand } = goal
  const none = { recent: null, dots: null }
  if (!rule || !stand) return none
  if (rule.measure === "average")
    return stand.mean === null ? none : { recent: averageGap(rule, stand.mean), dots: null }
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
