import { Flag } from "lucide-react"
import Link from "next/link"

import { EmptyState } from "@vereinsheim/ui/empty-state"

import type { GoalSummary } from "../goals/queries"
import { goalRow } from "../goals/row-text"
import { GOAL_TEXTS } from "../goals/texts"

import { GoalAsk, GoalRowBody } from "./GoalRow"

/**
 * Die Ziele: oben die Frage nach einem abgelaufenen Ziel (dasselbe wie auf Start), dann drei Gruppen, laufend, kommend,
 * vorbei; eine leere Gruppe fehlt. Jede Karte zeigt die Zeile wie im Kasten „Deine Ziele“ auf Start (`goalRow`,
 * `GoalRowBody`); die ganze Karte ist der Link (conventions §7).
 */
export function GoalList({
  ask,
  groups,
  timeZone,
}: {
  ask: { id: string; text: string } | null
  groups: { running: GoalSummary[]; upcoming: GoalSummary[]; past: GoalSummary[] }
  timeZone: string
}) {
  const sections = [
    ["running", GOAL_TEXTS.running, groups.running],
    ["upcoming", GOAL_TEXTS.upcoming, groups.upcoming],
    ["past", GOAL_TEXTS.past, groups.past],
  ] as const
  if (!ask && sections.every(([, , goals]) => goals.length === 0))
    return (
      <EmptyState
        title={GOAL_TEXTS.emptyTitle}
        description={GOAL_TEXTS.emptyText}
        icon={Flag}
        actionLabel={GOAL_TEXTS.newGoal}
        actionHref="/diary/goals/new"
      />
    )
  return (
    <div data-goal-list className="grid gap-6">
      {ask && <GoalAsk id={ask.id} text={ask.text} />}
      {sections.map(([key, title, goals]) =>
        goals.length ? (
          <section key={key} data-goal-group={key} className="grid gap-3" aria-label={title}>
            <h2 className="text-[13px] font-semibold text-muted-foreground">{title}</h2>
            <ul className="grid gap-3">
              {goals.map((goal) => (
                <li key={goal.id}>
                  <Link
                    href={`/diary/goals/${goal.id}`}
                    data-goal={goal.id}
                    className="group grid gap-1 rounded-2xl border border-border bg-card p-4 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <GoalRowBody row={goalRow(goal, timeZone)} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null
      )}
    </div>
  )
}
