"use client"

import { ArrowLeft, ChevronRight } from "lucide-react"
import Link from "next/link"

import { percentText } from "@vereinsheim/shot-ui/format"
import { PAGE_SINGLE } from "@vereinsheim/shot-ui/layout/columns"
import { Page } from "@vereinsheim/ui/design2/page"

import { ActionRow } from "@/components/card/ActionRow"

import { reasonText } from "../exercises/lines"
import type { ExerciseEvening } from "../exercises/measure"
import type { ExerciseView } from "../exercises/queries"
import { EXERCISE_TEXTS, EXERCISE_VERDICT_TEXTS, millimeterText } from "../exercises/texts"
import { dayLabel } from "../summaries"

import { DeleteExercise } from "./DeleteExercise"
import { DiaryHelp } from "./DiaryHelp"
import { ExerciseChart } from "./ExerciseChart"
import { BOX, ROW_BUTTON } from "./styles"

/** warum ein Abend keinen Anteil hat: keine Scheiben, nur ungezählte, sonst der Grund der ersten Scheibe */
export function eveningReason(evening: ExerciseEvening, seriesShots: number): string {
  if (evening.cards.length === 0)
    return evening.uncounted > 0
      ? EXERCISE_TEXTS.eveningOnlyUncounted
      : EXERCISE_TEXTS.eveningNoCards
  return reasonText(evening.cards[0], seriesShots)
}

/** die Antwort auf „Gelingt sie öfter?“ in einem Satz */
export function verdictSentence(verdict: ExerciseView["verdict"]): string {
  if (verdict.verdict === "few" || verdict.recent === null || verdict.earlier === null)
    return EXERCISE_VERDICT_TEXTS.few(verdict.evenings)
  const recent = percentText(verdict.recent)
  const earlier = percentText(verdict.earlier)
  return EXERCISE_VERDICT_TEXTS[verdict.verdict](recent, earlier)
}

/**
 * Die Seite einer Übung, gebaut wie die eines Ziels: Kopf mit Regel, „Gelingt sie öfter?“ mit Verlauf und Zahlen, die
 * Abende (je ein Link auf den Eintrag), „Diese Übung“ mit Ändern und Löschen.
 */
export function ExerciseScreen({
  exercise,
  timeZone,
}: {
  exercise: ExerciseView
  timeZone: string
}) {
  const counted = exercise.all.filter((evening) => evening.rate !== null)
  const reached = counted.reduce((sum, evening) => sum + evening.count, 0)
  const edit = `/diary/exercises/${exercise.id}/edit`
  return (
    <Page>
      <section data-exercise-page className={`grid gap-5 ${PAGE_SINGLE}`}>
        <Link
          href="/diary/goals"
          className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {EXERCISE_TEXTS.back}
        </Link>
        <div className="grid gap-1">
          <h1 className="font-display text-[1.7rem] leading-tight font-bold tracking-tight">
            {exercise.name}
          </h1>
          <p className="text-foreground-2 tabular-nums">
            {[EXERCISE_TEXTS[exercise.kind], exercise.rule, exercise.family?.name]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <section
          data-exercise-stand
          aria-labelledby="exercise-stand-title"
          className={`${BOX} grid gap-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="exercise-stand-title" className="text-[15px] font-semibold">
              {EXERCISE_TEXTS.question}
            </h2>
            <DiaryHelp id="exercise" />
          </div>
          {counted.length === 0 ? (
            <p className="text-sm text-foreground-2">{EXERCISE_TEXTS.noEvenings}</p>
          ) : (
            <>
              <p data-exercise-verdict className="text-[15px]">
                {verdictSentence(exercise.verdict)}
              </p>
              <ExerciseChart evenings={counted} kind={exercise.kind} timeZone={timeZone} />
              <dl className="grid divide-y divide-border text-sm tabular-nums">
                <div className="flex justify-between gap-3 py-1.5">
                  <dt className="text-muted-foreground">{EXERCISE_TEXTS.practiced}</dt>
                  <dd>
                    {EXERCISE_TEXTS.evenings(counted.length)} ·{" "}
                    {exercise.kind === "above"
                      ? EXERCISE_TEXTS.shotsCount(exercise.n)
                      : exercise.kind === "target"
                        ? EXERCISE_TEXTS.cardsCount(exercise.n)
                        : EXERCISE_TEXTS.seriesCount(exercise.n)}
                  </dd>
                </div>
                {exercise.kind === "target" && (
                  <div className="flex justify-between gap-3 py-1.5">
                    <dt className="text-muted-foreground">{EXERCISE_TEXTS.reached}</dt>
                    <dd>{EXERCISE_TEXTS.countOf(reached, exercise.n)}</dd>
                  </div>
                )}
                {exercise.kind === "target" && exercise.outOfReach !== null && (
                  <div className="flex justify-between gap-3 py-1.5">
                    <dt className="text-muted-foreground">{EXERCISE_TEXTS.outOfReachMean}</dt>
                    <dd>{EXERCISE_TEXTS.fromShot(Math.round(exercise.outOfReach))}</dd>
                  </div>
                )}
                {exercise.kind === "group" && exercise.spread !== null && (
                  <div className="flex justify-between gap-3 py-1.5">
                    <dt className="text-muted-foreground">{EXERCISE_TEXTS.spreadMean}</dt>
                    <dd>{EXERCISE_TEXTS.millimeters(millimeterText(exercise.spread))}</dd>
                  </div>
                )}
                {exercise.bestRun && (
                  <div className="flex justify-between gap-3 py-1.5">
                    <dt className="text-muted-foreground">{EXERCISE_TEXTS.longestRun}</dt>
                    <dd>
                      {EXERCISE_TEXTS.runOn(
                        exercise.bestRun.length,
                        exercise.bestRun.shots,
                        dayLabel(exercise.bestRun.day, timeZone)
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </>
          )}
        </section>

        {exercise.all.length > 0 && (
          <section
            data-exercise-evenings
            aria-labelledby="exercise-evenings-title"
            className={`${BOX} grid gap-2`}
          >
            <h2 id="exercise-evenings-title" className="text-[15px] font-semibold">
              {EXERCISE_TEXTS.eveningsTitle}
            </h2>
            <ul className="grid divide-y divide-border">
              {[...exercise.all].reverse().map((evening) => (
                <li key={evening.entryId}>
                  <Link
                    href={`/diary/${evening.entryId}`}
                    data-exercise-evening={evening.entryId}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="text-sm font-semibold">{dayLabel(evening.day, timeZone)}</span>
                    <span className="text-sm tabular-nums">
                      {evening.rate === null ? (
                        <>
                          –{" "}
                          <span className="text-muted-foreground">
                            {eveningReason(evening, exercise.data.seriesShots ?? 10)}
                          </span>
                        </>
                      ) : // beim Soll-Schnitt die Zahl der Scheiben wie im Eintrag, sonst der Anteil
                      exercise.kind === "target" ? (
                        <>
                          {EXERCISE_TEXTS.countOf(evening.count, evening.n)}{" "}
                          <span className="text-muted-foreground">
                            {EXERCISE_TEXTS.cardsReached}
                          </span>
                        </>
                      ) : (
                        <>
                          {percentText(evening.rate)}{" "}
                          <span className="text-muted-foreground">
                            ({EXERCISE_TEXTS.countOf(evening.count, evening.n)})
                          </span>
                        </>
                      )}
                    </span>
                    <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section data-exercise-actions aria-labelledby="exercise-actions-title" className={BOX}>
          <h2 id="exercise-actions-title" className="mb-3 text-[15px] font-semibold">
            {EXERCISE_TEXTS.thisExercise}
          </h2>
          <div className="grid divide-y divide-border">
            <ActionRow
              title={EXERCISE_TEXTS.basics}
              state=""
              action={
                <Link href={edit} className={ROW_BUTTON}>
                  {EXERCISE_TEXTS.change}
                </Link>
              }
            />
            <DeleteExercise exerciseId={exercise.id} name={exercise.name} />
          </div>
        </section>
      </section>
    </Page>
  )
}
