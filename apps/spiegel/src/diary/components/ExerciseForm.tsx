"use client"

import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { getErrorMessage, getFieldError } from "@vereinsheim/lib/forms/fieldErrors"
import { useNavigationConfirm } from "@vereinsheim/lib/hooks/useNavigationConfirm"
import { useUnsavedChangesGuard } from "@vereinsheim/lib/hooks/useUnsavedChangesGuard"
import { PAGE_SINGLE } from "@vereinsheim/shot-ui/layout/columns"
import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { Page } from "@vereinsheim/ui/design2/page"
import { Segmented } from "@vereinsheim/ui/design2/segmented"

import type { ActionResult } from "@/lib/types"

import { saveEntryExercise } from "../actions"
import { exerciseDiscard, exerciseFamilyChange } from "../consequences"
import { createExerciseAction, updateExerciseAction } from "../exercises/actions"
import {
  EXERCISE_FORM_TEXTS as T,
  EXERCISE_TEXTS,
  millimeterText,
  thresholdText,
} from "../exercises/texts"
import { DEFAULT_SERIES_SHOTS, type ExerciseData, type ExerciseKind } from "../exercises/validation"
import type { GoalScoring } from "../goals/measure"
import type { FamilyDefaults } from "../goals/queries"
import { ERRORS } from "../texts"

import { FieldText, StickySaveBar } from "./FormParts"
import { BOX, CHIP, FIELD, LABEL } from "./styles"

interface FormState {
  name: string
  kind: ExerciseKind
  familyId: number | null
  threshold: string
  scoring: GoalScoring
  seriesShots: string
  cardShots: string
  note: string
}

function initialState(
  exercise: ExerciseData | null,
  families: readonly FamilyDefaults[],
  familySlug: string | null
): FormState {
  if (exercise)
    return {
      name: exercise.name,
      kind: exercise.kind,
      familyId: exercise.familyId,
      threshold:
        exercise.kind === "group"
          ? millimeterText(exercise.threshold)
          : thresholdText(exercise.threshold, exercise.scoring),
      scoring: exercise.scoring,
      seriesShots: String(exercise.seriesShots ?? DEFAULT_SERIES_SHOTS),
      cardShots: String(
        exercise.cardShots ?? families.find((f) => f.family.id === exercise.familyId)?.shots ?? 40
      ),
      note: exercise.note ?? "",
    }
  const first = families.find((f) => f.family.slug === familySlug) ?? families[0]
  return {
    name: "",
    kind: "above",
    familyId: first?.family.id ?? null,
    threshold: "",
    scoring: first?.scoring ?? "decimal",
    seriesShots: String(first?.seriesShots ?? DEFAULT_SERIES_SHOTS),
    cardShots: String(first?.shots ?? 40),
    note: "",
  }
}

/**
 * „Neue Übung“ und „Übung ändern“: Art, Messlatte (in der Wertung oder bei der Engen Gruppe in mm), die Schüsse je
 * Serie (Serien-Ziel, Enge Gruppe) bzw. der Scheibe (Soll-Schnitt), Disziplin, Name und Notiz. Gesteuert (conventions
 * §9), mit Rückfrage bei Ungespeichertem; Fehler an der klebenden Leiste.
 */
export function ExerciseForm({
  exerciseId,
  exercise,
  families,
  familySlug = null,
  entryId = null,
  entries = 0,
}: {
  exerciseId: string | null
  exercise: ExerciseData | null
  families: readonly FamilyDefaults[]
  /** vorgewählte Disziplin („Neue Übung“ aus einem Eintrag) */
  familySlug?: string | null
  /** aus einem Eintrag geöffnet: danach zurück dorthin, die neue Übung dort gewählt */
  entryId?: string | null
  /** beim Ändern: so viele Einträge haben die Übung gewählt (für die Rückfrage beim Wechsel der Disziplin) */
  entries?: number
}) {
  const router = useRouter()
  const id = useId()
  const [start] = useState(() => initialState(exercise, families, familySlug))
  const [form, setForm] = useState(start)
  const [result, setResult] = useState<ActionResult<unknown> | null>(null)
  const [pending, startTransition] = useTransition()
  const [askFamily, setAskFamily] = useState(false)
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  useUnsavedChangesGuard({ enabled: dirty && !pending })
  const leave = useNavigationConfirm({ isDirty: dirty && !pending })
  const back = exerciseId
    ? `/diary/exercises/${exerciseId}`
    : entryId
      ? `/diary/${entryId}`
      : "/diary/goals"
  const set = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }))
  const usesSeries = form.kind === "series" || form.kind === "group"
  const isTarget = form.kind === "target"
  const isGroup = form.kind === "group"

  // ein Toast der vorigen Seite läge über der klebenden Leiste (conventions §9)
  useEffect(() => {
    toast.dismiss()
  }, [])

  const chooseFamily = (familyId: number) => {
    const defaults = families.find((f) => f.family.id === familyId)
    set({
      familyId,
      ...(defaults && !exerciseId
        ? {
            scoring: defaults.scoring,
            seriesShots: String(defaults.seriesShots),
            cardShots: String(defaults.shots),
          }
        : {}),
    })
  }

  const submit = () =>
    startTransition(async () => {
      const shots = Number(form.seriesShots)
      const cardShots = Number(form.cardShots)
      const input = {
        name: form.name,
        kind: form.kind,
        familyId: form.familyId,
        threshold: form.threshold,
        scoring: form.scoring,
        seriesShots: usesSeries ? (Number.isInteger(shots) ? shots : 0) : null,
        cardShots: isTarget ? (Number.isInteger(cardShots) ? cardShots : 0) : null,
        note: form.note,
      }
      const answer = exerciseId
        ? await updateExerciseAction(exerciseId, input)
        : await createExerciseAction(input)
      setResult(answer)
      if ("error" in answer) return
      const target = exerciseId ?? (answer as { data?: { id: string } }).data?.id ?? null
      if (!exerciseId && entryId && target) {
        // die Übung ist angelegt; scheitert nur die Wahl, steht sie im Eintrag zur Wahl
        const chosen = await saveEntryExercise(entryId, target)
        toast.success("error" in chosen ? T.created : T.createdChosen)
        router.replace(`/diary/${entryId}`)
        return
      }
      toast.success(exerciseId ? T.savedForm : T.created)
      router.replace(target ? `/diary/exercises/${target}` : "/diary/goals")
    })

  const error = (field: string) => (result ? getFieldError(result, field) : undefined)
  const general =
    result && "error" in result && typeof result.error === "string"
      ? (getErrorMessage(result) ?? ERRORS.failed)
      : null

  return (
    <Page>
      <form
        data-exercise-form
        className={`grid gap-5 ${PAGE_SINGLE}`}
        onSubmit={(event) => {
          event.preventDefault()
          // eine andere Disziplin nimmt die Übung aus den Einträgen der alten (Kein Knopf ohne Folge)
          if (exercise && entries > 0 && form.familyId !== exercise.familyId) setAskFamily(true)
          else submit()
        }}
      >
        <Link
          href={back}
          onClick={(event) => {
            if (!dirty) return
            event.preventDefault()
            leave.requestNavigation(() => router.push(back))
          }}
          className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {exerciseId && exercise ? exercise.name : entryId ? T.backEntry : EXERCISE_TEXTS.back}
        </Link>
        <h1 className="font-display text-[1.7rem] leading-tight font-bold tracking-tight">
          {exerciseId ? T.titleEdit : T.titleNew}
        </h1>

        <div className={`${BOX} grid gap-4`}>
          <div className="grid gap-1.5">
            <span className={LABEL}>{T.kind}</span>
            <Segmented
              label={T.kind}
              options={[
                { value: "above", label: EXERCISE_TEXTS.above },
                { value: "series", label: EXERCISE_TEXTS.series },
                { value: "target", label: EXERCISE_TEXTS.target },
                { value: "group", label: EXERCISE_TEXTS.group },
              ]}
              value={form.kind}
              onChange={(kind) => set({ kind, threshold: "" })}
              wrap
              className="justify-self-start"
            />
            <span className="text-[13px] text-muted-foreground">
              {form.kind === "series"
                ? T.seriesHint
                : isTarget
                  ? T.targetHint
                  : isGroup
                    ? T.groupHint
                    : T.aboveHint}
            </span>
          </div>
          <div className="grid gap-1.5">
            <span className={LABEL}>{T.family}</span>
            <div role="group" aria-label={T.family} className="flex flex-wrap gap-2">
              {families.map(({ family }) => (
                <button
                  key={family.id}
                  type="button"
                  aria-pressed={form.familyId === family.id}
                  onClick={() => chooseFamily(family.id)}
                  className={CHIP}
                >
                  {family.name}
                </button>
              ))}
            </div>
            <FieldText message={error("familyId")} />
          </div>
          <div className={isGroup ? "hidden" : "grid gap-1.5"}>
            <span className={LABEL}>{T.scoring}</span>
            <Segmented
              label={T.scoring}
              options={[
                { value: "rings", label: T.rings },
                { value: "decimal", label: T.tenths },
              ]}
              value={form.scoring}
              onChange={(scoring) => set({ scoring })}
              className="justify-self-start"
            />
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-threshold`} className={LABEL}>
                {form.kind === "series"
                  ? T.thresholdSeries
                  : isTarget
                    ? T.thresholdTarget
                    : isGroup
                      ? T.thresholdGroup
                      : T.thresholdAbove}
              </label>
              <input
                id={`${id}-threshold`}
                data-exercise-threshold
                inputMode="decimal"
                value={form.threshold}
                placeholder={
                  form.scoring === "rings"
                    ? { above: "9", series: "92", target: "370", group: "6" }[form.kind]
                    : { above: "9,5", series: "93,5", target: "380,5", group: "6" }[form.kind]
                }
                aria-invalid={error("threshold") ? true : undefined}
                onChange={(event) => set({ threshold: event.target.value })}
                className={`${FIELD} w-0 max-w-28 min-w-20 grow`}
              />
              <FieldText message={error("threshold")} />
            </div>
            {isTarget && (
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-card-shots`} className={LABEL}>
                  {T.cardShots}
                </label>
                <input
                  id={`${id}-card-shots`}
                  data-exercise-card-shots
                  inputMode="numeric"
                  value={form.cardShots}
                  aria-invalid={error("cardShots") ? true : undefined}
                  onChange={(event) => set({ cardShots: event.target.value })}
                  className={`${FIELD} w-0 max-w-24 min-w-16 grow`}
                />
                <FieldText message={error("cardShots")} />
              </div>
            )}
            {usesSeries && (
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-shots`} className={LABEL}>
                  {T.seriesShots}
                </label>
                <input
                  id={`${id}-shots`}
                  inputMode="numeric"
                  value={form.seriesShots}
                  aria-invalid={error("seriesShots") ? true : undefined}
                  onChange={(event) => set({ seriesShots: event.target.value })}
                  className={`${FIELD} w-0 max-w-24 min-w-16 grow`}
                />
                <FieldText message={error("seriesShots")} />
              </div>
            )}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-name`} className={LABEL}>
              {T.name}
            </label>
            <input
              id={`${id}-name`}
              data-exercise-name
              value={form.name}
              placeholder={T.namePlaceholder}
              aria-invalid={error("name") ? true : undefined}
              onChange={(event) => set({ name: event.target.value })}
              className={FIELD}
            />
            <FieldText message={error("name")} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-note`} className={LABEL}>
              {T.note}
            </label>
            <textarea
              id={`${id}-note`}
              value={form.note}
              rows={2}
              placeholder={T.notePlaceholder}
              aria-invalid={error("note") ? true : undefined}
              onChange={(event) => set({ note: event.target.value })}
              className={FIELD}
            />
            <FieldText message={error("note")} />
          </div>
          <p className="text-[13px] text-muted-foreground">{T.counts}</p>
        </div>

        <StickySaveBar
          name="exercise"
          error={general}
          back={back}
          onBack={(event) => {
            if (!dirty) return
            event.preventDefault()
            leave.requestNavigation(() => router.push(back))
          }}
          cancel={T.cancel}
          save={exerciseId ? T.save : T.create}
          pending={pending}
        />
      </form>
      {exercise && (
        <DecisionDialog
          decision={exerciseFamilyChange({ name: exercise.name, entries })}
          open={askFamily}
          onOpenChange={setAskFamily}
          onConfirm={() => {
            setAskFamily(false)
            submit()
          }}
        />
      )}
      <DecisionDialog
        decision={exerciseDiscard()}
        open={leave.isConfirmOpen}
        onOpenChange={(open) => !open && leave.cancel()}
        onConfirm={leave.confirm}
      />
    </Page>
  )
}
