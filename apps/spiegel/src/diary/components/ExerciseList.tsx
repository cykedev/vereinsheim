import { Plus, Repeat } from "lucide-react"
import Link from "next/link"

import { percentText } from "@vereinsheim/shot-ui/format"
import { EmptyState } from "@vereinsheim/ui/empty-state"

import type { ExerciseSummary } from "../exercises/queries"
import { EXERCISE_TEXTS } from "../exercises/texts"
import { dayLabel } from "../summaries"

const NEW_LINK =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-[13px] font-semibold text-primary hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Der Abschnitt „Übungen“ im Reiter „Ziele“: je Übung eine Karte als Link (conventions §7) mit Name, Regel und
 * Disziplin, darunter wie oft geübt und der jüngste Abend. Ohne Übung ein Leerzustand mit „Neue Übung“.
 */
export function ExerciseList({
  exercises,
  timeZone,
}: {
  exercises: readonly ExerciseSummary[]
  timeZone: string
}) {
  return (
    <section data-exercise-list aria-labelledby="exercises-title" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="exercises-title" className="text-[13px] font-semibold text-muted-foreground">
          {EXERCISE_TEXTS.section}
        </h2>
        {exercises.length > 0 && (
          <Link href="/diary/exercises/new" data-exercise-new className={NEW_LINK}>
            <Plus aria-hidden className="size-4" />
            {EXERCISE_TEXTS.newExercise}
          </Link>
        )}
      </div>
      {exercises.length === 0 ? (
        <EmptyState
          title={EXERCISE_TEXTS.emptyTitle}
          description={EXERCISE_TEXTS.emptyText}
          icon={Repeat}
          actionLabel={EXERCISE_TEXTS.newExercise}
          actionHref="/diary/exercises/new"
        />
      ) : (
        <ul className="grid gap-3">
          {exercises.map((exercise) => (
            <li key={exercise.id}>
              <Link
                href={`/diary/exercises/${exercise.id}`}
                data-exercise={exercise.id}
                className="grid gap-1 rounded-2xl border border-border bg-card p-4 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="text-[15px] font-semibold">{exercise.name}</span>
                <span className="text-[13px] text-foreground-2 tabular-nums">
                  {[
                    exercise.kind === "above" ? EXERCISE_TEXTS.above : EXERCISE_TEXTS.series,
                    exercise.rule,
                    exercise.family?.name,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="mt-1 text-sm tabular-nums">
                  {exercise.last
                    ? `${EXERCISE_TEXTS.evenings(exercise.evenings)} · ${EXERCISE_TEXTS.lastEvening(
                        percentText(exercise.last.rate),
                        dayLabel(exercise.last.day, timeZone)
                      )}`
                    : EXERCISE_TEXTS.noEvening}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
