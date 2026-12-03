import Link from "next/link"

import type { GoalRowModel } from "../goals/row-text"
import { GOAL_TEXTS } from "../goals/texts"

import { GoalAsk, GoalRowBody } from "./GoalRow"

const ROW = "group grid gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Der Kasten „Deine Ziele“ auf Start ([[spiegel-diary]] „Ziele: messen, nicht urteilen“): oben die Frage nach einem
 * abgelaufenen Ziel, dann die laufenden Ziele je als Link mit Stand, den letzten zehn und Punkten (erreicht in der
 * Farbe der App, sonst leise). Ohne Hooks: rendert auf dem Server und kommt über `@/parts/start` als fertiger Knoten
 * auf Start.
 */
export function StartGoals({
  ask,
  rows,
  more,
}: {
  ask: { id: string; text: string } | null
  rows: readonly GoalRowModel[]
  more: number
}) {
  return (
    <section
      data-start-goals
      aria-labelledby="start-goals-title"
      className="grid gap-3 rounded-2xl border border-border bg-card p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="start-goals-title" className="text-[15px] font-semibold">
          {GOAL_TEXTS.startTitle}
        </h2>
        <Link
          href="/diary/goals"
          data-start-goals-all
          className="text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {more > 0 ? GOAL_TEXTS.startAllMore(more) : GOAL_TEXTS.startAll}
        </Link>
      </div>
      {ask && <GoalAsk id={ask.id} text={ask.text} />}
      {rows.length > 0 && (
        <ul className="grid gap-3">
          {rows.map((row, i) => (
            <li key={row.id} className={i > 0 || ask ? "border-t border-border pt-3" : ""}>
              <Link href={`/diary/goals/${row.id}`} data-start-goal={row.id} className={ROW}>
                <GoalRowBody row={row} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
