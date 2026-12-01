"use client"

import { Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { formatTimeOfDay } from "@vereinsheim/lib/format"
import { getErrorMessage } from "@vereinsheim/lib/forms/fieldErrors"
import { percentText } from "@vereinsheim/shot-ui/format"
import { Segmented } from "@vereinsheim/ui/design2/segmented"

import { saveEntryExercise } from "../actions"
import type { ExerciseCardResult } from "../exercises/measure"
import type { EntryExerciseView } from "../exercises/queries"
import { EVENING_VERDICT_TEXTS, EXERCISE_TEXTS } from "../exercises/texts"
import { ERRORS } from "../texts"

import { DiaryHelp } from "./DiaryHelp"
import { BOX, LABEL } from "./styles"

const NONE = "none"
const LINK =
  "text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/** der Grund neben „–“ in der Zeile einer Scheibe */
const reasonText = (card: ExerciseCardResult, seriesShots: number) =>
  card.reason === "noSeries" ? EXERCISE_TEXTS.noSeries(seriesShots) : EXERCISE_TEXTS.noShots

/**
 * Die Übung eines Eintrags mit Scheiben: die Wahl unter den Übungen der Disziplin (oder keine), darunter die Messung
 * der Scheiben des Eintrags mit dem Urteil gegen die Abende davor. Eine Scheibe nimmt man heraus, indem man sie aus dem
 * Eintrag löst.
 */
export function EntryExercise({
  entryId,
  familySlug,
  view,
  timeZone,
}: {
  entryId: string
  familySlug: string | null
  view: EntryExerciseView
  timeZone: string
}) {
  const router = useRouter()
  const [chosen, setChosen] = useState(view.chosen?.id ?? NONE)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // zurück in diesen Eintrag, die neue Übung dort gleich gewählt
  const newHref = `/diary/exercises/new?${new URLSearchParams({
    ...(familySlug ? { family: familySlug } : {}),
    entry: entryId,
  })}`
  const choose = (next: string) => {
    setChosen(next)
    setError(null)
    startTransition(async () => {
      const result = await saveEntryExercise(entryId, next === NONE ? null : next)
      if ("error" in result) {
        setError(getErrorMessage(result) ?? ERRORS.failed)
        setChosen(view.chosen?.id ?? NONE)
        return
      }
      toast.success(next === NONE ? EXERCISE_TEXTS.cleared : EXERCISE_TEXTS.saved)
      router.refresh()
    })
  }
  const evening = view.chosen && chosen === view.chosen.id ? view.evening : null
  const seriesShots = view.chosen?.seriesShots ?? 10
  const above = view.chosen?.kind !== "series"

  return (
    <section
      data-entry-exercise
      aria-labelledby={`${entryId}-exercise-title`}
      className={`${BOX} grid gap-3`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={`${entryId}-exercise-title`} className={LABEL}>
          {EXERCISE_TEXTS.entryTitle}
        </h2>
        <span className="flex items-center gap-3">
          <Link
            href={newHref}
            data-entry-exercise-new
            className={`${LINK} inline-flex items-center gap-1`}
          >
            <Plus aria-hidden className="size-3.5" />
            {EXERCISE_TEXTS.newExercise}
          </Link>
          <DiaryHelp id="exercise" />
        </span>
      </div>
      {view.options.length === 0 ? (
        <p className="text-sm text-foreground-2">{EXERCISE_TEXTS.entryNoneOfFamily}</p>
      ) : (
        <div className="grid gap-2">
          <Segmented
            label={EXERCISE_TEXTS.entryTitle}
            options={[
              { value: NONE, label: EXERCISE_TEXTS.none },
              ...view.options.map((option) => ({ value: option.id, label: option.name })),
            ]}
            value={chosen}
            onChange={choose}
            wrap
            className="justify-self-start"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
      {view.chosen && chosen === view.chosen.id && !pending && (
        <div data-entry-exercise-measure className="grid gap-2">
          <span className="text-[13px] text-muted-foreground">{view.chosen.rule}</span>
          {!evening || evening.cards.length === 0 ? (
            <p className="text-sm text-foreground-2">
              {evening && evening.uncounted > 0
                ? EXERCISE_TEXTS.entryOnlyUncounted
                : EXERCISE_TEXTS.entryNoCards}
            </p>
          ) : (
            <>
              {evening.rate !== null && (
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-[2rem] leading-none font-extrabold tabular-nums">
                    {percentText(evening.rate)}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {EXERCISE_TEXTS.share(view.chosen.kind, evening.count, evening.n)}
                  </span>
                </p>
              )}
              {evening.low !== null && evening.high !== null && (
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {EXERCISE_TEXTS.between(percentText(evening.low), percentText(evening.high))}
                </span>
              )}
              <ul className="grid divide-y divide-border text-sm tabular-nums">
                {evening.cards.map((card) => (
                  <li key={card.cardId} className="flex justify-between gap-3 py-1.5">
                    {/* nach der Uhrzeit wie die Scheiben des Eintrags oben, nicht nach Nummer */}
                    <span>{formatTimeOfDay(new Date(card.startedAtMs), timeZone)}</span>
                    {card.reason ? (
                      <span>
                        –{" "}
                        <span className="text-muted-foreground">
                          {reasonText(card, seriesShots)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-foreground-2">
                        {EXERCISE_TEXTS.cardLine(card.count, card.n, above ? card.run : null)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {view.verdict && (
                <p data-entry-exercise-verdict className="text-sm">
                  {EVENING_VERDICT_TEXTS[view.verdict]}
                </p>
              )}
            </>
          )}
          <Link
            href={`/diary/exercises/${view.chosen.id}`}
            className={`${LINK} justify-self-start`}
          >
            {EXERCISE_TEXTS.entryAll}
          </Link>
        </div>
      )}
    </section>
  )
}
