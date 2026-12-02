import Link from "next/link"

import type { StartGoalRow } from "../goals/start-text"
import { GOAL_TEXTS } from "../goals/texts"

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
  rows: readonly StartGoalRow[]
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
      {ask && (
        <Link
          href={`/diary/goals/${ask.id}#goal-outcome`}
          data-start-goal-ask={ask.id}
          className="group grid gap-1 rounded-xl bg-gold-wash p-3 ring-1 ring-gold-line ring-inset focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="text-sm font-semibold text-warning group-hover:underline">
            {GOAL_TEXTS.startAsk}
          </span>
          <span className="text-[13px] text-foreground-2">{ask.text}</span>
        </Link>
      )}
      {rows.length > 0 && (
        <ul className="grid gap-3">
          {rows.map((row, i) => (
            <li key={row.id} className={i > 0 || ask ? "border-t border-border pt-3" : ""}>
              <Link href={`/diary/goals/${row.id}`} data-start-goal={row.id} className={ROW}>
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm font-semibold group-hover:underline">{row.title}</span>
                  <span className="text-[12px] text-muted-foreground">{row.meta}</span>
                </span>
                <span className="text-[13px] tabular-nums">
                  {row.stand}
                  {row.recent && <span className="text-muted-foreground"> · {row.recent}</span>}
                </span>
                {row.dots && (
                  <span data-start-goal-dots aria-hidden className="mt-0.5 flex gap-1">
                    {row.dots.map((hit, j) => (
                      <span
                        key={j}
                        className={`size-2 rounded-full ${hit ? "bg-primary" : "bg-quiet"}`}
                      />
                    ))}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
