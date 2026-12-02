"use client"

import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useState, useTransition } from "react"
import { toast } from "sonner"

import { getErrorMessage, getFieldError } from "@vereinsheim/lib/forms/fieldErrors"
import { useNavigationConfirm } from "@vereinsheim/lib/hooks/useNavigationConfirm"
import { useUnsavedChangesGuard } from "@vereinsheim/lib/hooks/useUnsavedChangesGuard"
import { cn } from "@vereinsheim/lib/utils"
import { formatValue } from "@vereinsheim/shot-ui/format"
import { PAGE_SINGLE } from "@vereinsheim/shot-ui/layout/columns"
import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { Page } from "@vereinsheim/ui/design2/page"
import { Segmented } from "@vereinsheim/ui/design2/segmented"

import type { ActionResult } from "@/lib/types"

import { goalDiscard } from "../consequences"
import { createGoalAction, previewGoalAction, updateGoalAction } from "../goals/actions"
import { dateText } from "../goals/labels"
import type { GoalCards, GoalMeasure, GoalScoring } from "../goals/measure"
import type { FamilyDefaults } from "../goals/queries"
import type { Season } from "../goals/season"
import type { Suggestions } from "../goals/suggest"
import { GOAL_FORM_TEXTS as T, GOAL_TEXTS } from "../goals/texts"
import type { GoalData } from "../goals/validation"
import { ERRORS } from "../texts"

import { FieldText, StickySaveBar } from "./FormParts"
import { BOX, CHIP, FIELD, LABEL } from "./styles"

type Period = "current" | "next" | "free" | "open"

/** aus dem Blatt einer Scheibe: Eintrag und Scheibe; das neue Ziel gehört danach zu dieser Scheibe */
export interface GoalFormEntry {
  id: string
  cardId: string | null
  /** der Abend des Eintrags, Beginn eines offenen Ziels */
  day: string
  familyId: number | null
}

/** Serie und Streuung zählen Serien, sonst Scheiben: daraus folgt die Schusszahl */
const perSeries = (measure: GoalMeasure) => measure === "series" || measure === "spread"

/** wie die Messlatte im Feld steht: ganze Ringe ohne Stelle, Zehntel und mm mit einer */
const thresholdDecimals = (measure: GoalMeasure, scoring: GoalScoring) =>
  measure === "spread" || scoring === "decimal" ? 1 : 0

interface FormState {
  title: string
  kind: "result" | "process"
  familyId: number | null
  period: Period
  from: string
  to: string
  measured: boolean
  measure: GoalMeasure
  threshold: string
  scoring: GoalScoring
  shots: string
  cards: GoalCards
}

/**
 * der Anfangszustand: ein bestehendes Ziel; aus einem Eintrag offen seit seinem Abend mit seiner Disziplin; sonst die
 * laufende Saison und die erste Disziplin, Messung an
 */
function initialState(
  goal: GoalData | null,
  families: readonly FamilyDefaults[],
  seasons: { current: Season; next: Season },
  entry: GoalFormEntry | null
): FormState {
  const fromEntry =
    entry?.familyId != null ? families.find((f) => f.family.id === entry.familyId) : undefined
  const first = fromEntry ?? families[0]
  if (!goal)
    return {
      title: "",
      kind: "result",
      familyId: first?.family.id ?? null,
      period: entry ? "open" : "current",
      from: entry ? entry.day : seasons.current.from,
      to: seasons.current.to,
      measured: Boolean(first),
      measure: "card",
      threshold: "",
      scoring: first?.scoring ?? "decimal",
      shots: String(first?.shots ?? 40),
      cards: "all",
    }
  const defaults = families.find((f) => f.family.id === goal.familyId) ?? first
  const period: Period =
    goal.to === null
      ? "open"
      : goal.from === seasons.current.from && goal.to === seasons.current.to
        ? "current"
        : goal.from === seasons.next.from && goal.to === seasons.next.to
          ? "next"
          : "free"
  const m = goal.measure
  return {
    title: goal.title,
    kind: goal.kind,
    familyId: goal.familyId,
    period,
    from: goal.from,
    to: goal.to ?? seasons.current.to,
    measured: m !== null,
    measure: m?.measure ?? "card",
    threshold: m ? formatValue(m.threshold, thresholdDecimals(m.measure, m.scoring)) : "",
    scoring: m?.scoring ?? defaults?.scoring ?? "decimal",
    shots: String(
      m?.shots ??
        (m && perSeries(m.measure) ? defaults?.seriesShots : defaults?.shots) ??
        (m && perSeries(m.measure) ? 10 : 40)
    ),
    cards: m?.cards ?? "all",
  }
}

/**
 * Vorschläge für die Messlatte als drei Chips; ein Tipp übernimmt den Wert ins Feld. `undefined`: noch keine Antwort
 * (nichts), `null`: zu wenige Werte (ein Satz).
 */
export function SuggestionChips({
  suggestions,
  measure,
  scoring,
  value,
  onPick,
}: {
  suggestions: Suggestions | null | undefined
  measure: GoalMeasure
  scoring: GoalScoring
  value: string
  onPick: (threshold: string) => void
}) {
  if (suggestions === undefined) return null
  if (suggestions === null)
    return (
      <p data-goal-suggestions className="text-[13px] text-muted-foreground">
        {T.tooFew}
      </p>
    )
  const decimals = thresholdDecimals(measure, scoring)
  return (
    <div data-goal-suggestions className="grid gap-1.5">
      <span className="text-[13px] text-muted-foreground tabular-nums">
        {T.suggestFrom(suggestions.n, suggestions.unit)}
      </span>
      <div className="flex flex-wrap gap-2">
        {(["usual", "quarter", "tenth"] as const).map((key) => {
          const text = formatValue(suggestions[key], decimals)
          return (
            <button
              key={key}
              type="button"
              data-goal-suggestion={key}
              aria-pressed={value === text}
              onClick={() => onPick(text)}
              className={cn(CHIP, "tabular-nums")}
            >
              {`${T[key]} ${text}${measure === "spread" ? ` ${T.mm}` : ""}`}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * „Neues Ziel“ und „Ziel ändern“: die Fragen in der Reihenfolge, in der man denkt (was, welche Disziplin, wann, ob
 * Spiegel mitzählt). Wertung und Schusszahl sind vorbelegt und stehen als eine Zeile mit „Ändern“. Unter der Messlatte
 * stehen Vorschläge aus den letzten 180 Tagen, darunter, was die Messung mit den Scheiben im Zeitraum ergäbe.
 * Gesteuert (conventions §9), Speichern klebt unten. Aus dem Blatt einer Scheibe (`entry`) geht es danach zurück in
 * den Eintrag.
 */
export function GoalForm({
  goalId,
  goal,
  families,
  seasons,
  today,
  timeZone,
  entry = null,
}: {
  goalId: string | null
  goal: GoalData | null
  families: readonly FamilyDefaults[]
  seasons: { current: Season; next: Season }
  /** der Abend von heute: Beginn eines offenen Ziels, wenn nichts anderes gilt */
  today: string
  timeZone: string
  entry?: GoalFormEntry | null
}) {
  const router = useRouter()
  const id = useId()
  const [start] = useState(() => initialState(goal, families, seasons, entry))
  const [form, setForm] = useState(start)
  const [details, setDetails] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  // undefined: noch keine Antwort; null: zu wenige Werte
  const [suggestions, setSuggestions] = useState<Suggestions | null | undefined>(undefined)
  const [result, setResult] = useState<ActionResult<unknown> | null>(null)
  const [pending, startTransition] = useTransition()
  const dirty = JSON.stringify(form) !== JSON.stringify(start)
  useUnsavedChangesGuard({ enabled: dirty && !pending })
  const leave = useNavigationConfirm({ isDirty: dirty && !pending })
  const back = goalId ? `/diary/goals/${goalId}` : entry ? `/diary/${entry.id}` : "/diary/goals"
  const defaultsOf = (familyId: number | null) =>
    families.find((f) => f.family.id === familyId) ?? null
  const set = (patch: Partial<FormState>) => setForm((current) => ({ ...current, ...patch }))
  const canMeasure = form.kind === "result" && form.familyId !== null
  const measuring = canMeasure && form.measured
  const shots = Number(form.shots)
  const open = form.period === "open"

  // ein Toast der vorigen Seite läge über der klebenden Leiste (conventions §9)
  useEffect(() => {
    toast.dismiss()
  }, [])

  // Vorschläge und Vorschau 300 ms nach der letzten Änderung, nur mit Messung und Disziplin
  useEffect(() => {
    if (!measuring || form.familyId === null) return
    const familyId = form.familyId
    // eine spätere Eingabe gilt: eine Antwort, die nach ihr kommt, setzt nichts mehr
    let current = true
    const timer = setTimeout(async () => {
      try {
        const answer = await previewGoalAction({
          familyId,
          from: form.from,
          to: open ? null : form.to,
          measure: form.measure,
          threshold: form.threshold,
          scoring: form.scoring,
          shots: form.measure === "shot" ? null : shots,
          cards: form.cards,
        })
        if (!current) return
        setPreview("success" in answer ? (answer.data?.text ?? null) : null)
        setSuggestions("success" in answer ? (answer.data?.suggestions ?? null) : null)
      } catch {
        if (current) {
          setPreview(null)
          setSuggestions(null)
        }
      }
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [
    measuring,
    form.familyId,
    form.from,
    form.to,
    open,
    form.measure,
    form.threshold,
    form.scoring,
    shots,
    form.cards,
  ])

  const chooseFamily = (familyId: number | null) => {
    const d = defaultsOf(familyId)
    set({
      familyId,
      // ohne geöffnetes „Ändern“ folgen Wertung und Schusszahl der Disziplin
      ...(d && !details
        ? { scoring: d.scoring, shots: String(perSeries(form.measure) ? d.seriesShots : d.shots) }
        : {}),
    })
  }
  const chooseMeasure = (measure: GoalMeasure) => {
    const d = defaultsOf(form.familyId)
    // die Messlatte bedeutet je Art etwas anderes; nur Scheibe und Schnitt teilen sie
    const same = [form.measure, measure].every((m) => m === "card" || m === "average")
    setSuggestions(undefined)
    set({
      measure,
      ...(same ? {} : { threshold: "" }),
      ...(d && perSeries(form.measure) !== perSeries(measure)
        ? { shots: String(perSeries(measure) ? d.seriesShots : d.shots) }
        : {}),
    })
  }
  const choosePeriod = (period: Period) => {
    if (period === "current") set({ period, from: seasons.current.from, to: seasons.current.to })
    else if (period === "next") set({ period, from: seasons.next.from, to: seasons.next.to })
    else if (period === "open") set({ period, from: goal?.from ?? entry?.day ?? today })
    else set({ period })
  }
  const decimals = thresholdDecimals(form.measure, form.scoring)

  const submit = () =>
    startTransition(async () => {
      const input = {
        title: form.title,
        kind: form.kind,
        familyId: form.familyId,
        from: form.from,
        to: open ? null : form.to,
        measure: measuring
          ? {
              measure: form.measure,
              threshold: form.threshold,
              scoring: form.scoring,
              shots: form.measure === "shot" ? null : Number.isInteger(shots) ? shots : 0,
              cards: form.cards,
            }
          : null,
      }
      const answer = goalId
        ? await updateGoalAction(goalId, input)
        : await createGoalAction(
            input,
            entry?.cardId ? { entryId: entry.id, cardId: entry.cardId } : null
          )
      setResult(answer)
      if ("error" in answer) {
        if (getFieldError(answer, "threshold") || getFieldError(answer, "shots")) setDetails(true)
        return
      }
      const data =
        "success" in answer ? (answer.data as { practiced?: boolean } | undefined) : undefined
      toast.success(
        goalId
          ? T.saved
          : entry?.cardId && data?.practiced === false
            ? T.createdNotPracticed
            : T.created
      )
      if (!goalId && entry) {
        router.replace(`/diary/${entry.id}`)
        return
      }
      const target = goalId ?? (answer as { data?: { id: string } }).data?.id ?? null
      router.replace(target ? `/diary/goals/${target}` : "/diary/goals")
    })

  const error = (field: string) => (result ? getFieldError(result, field) : undefined)
  const general =
    result && "error" in result && typeof result.error === "string"
      ? (getErrorMessage(result) ?? ERRORS.failed)
      : null

  return (
    <Page>
      <form
        data-goal-form
        className={`grid gap-5 ${PAGE_SINGLE}`}
        onSubmit={(event) => {
          event.preventDefault()
          submit()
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
          {goalId && goal ? goal.title : entry ? T.backEntry : GOAL_TEXTS.back}
        </Link>
        <h1 className="font-display text-[1.7rem] leading-tight font-bold tracking-tight">
          {goalId ? T.titleEdit : T.titleNew}
        </h1>

        <div className={`${BOX} grid gap-4`}>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-title`} className={LABEL}>
              {T.sentence}
            </label>
            <input
              id={`${id}-title`}
              data-goal-title
              value={form.title}
              placeholder={T.sentencePlaceholder}
              aria-invalid={error("title") ? true : undefined}
              onChange={(event) => set({ title: event.target.value })}
              className={FIELD}
            />
            <FieldText message={error("title")} />
          </div>
          <div className="grid gap-1.5">
            <span className={LABEL}>{T.kind}</span>
            <Segmented
              label={T.kind}
              options={[
                { value: "result", label: T.result },
                { value: "process", label: T.process },
              ]}
              value={form.kind}
              onChange={(kind) => set({ kind })}
              className="justify-self-start"
            />
          </div>
          <div className="grid gap-1.5">
            <span className={LABEL}>{T.family}</span>
            <div role="group" aria-label={T.family} className="flex flex-wrap gap-2">
              {families.map(({ family }) => (
                <button
                  key={family.id}
                  type="button"
                  aria-pressed={form.familyId === family.id}
                  onClick={() => chooseFamily(form.familyId === family.id ? null : family.id)}
                  className={CHIP}
                >
                  {family.name}
                </button>
              ))}
            </div>
            <FieldText message={error("familyId")} />
          </div>
          <div className="grid gap-1.5">
            <span className={LABEL}>{T.period}</span>
            <Segmented
              label={T.period}
              options={[
                { value: "current", label: seasons.current.label },
                { value: "next", label: seasons.next.label },
                { value: "free", label: T.free },
                { value: "open", label: T.open },
              ]}
              value={form.period}
              onChange={choosePeriod}
              wrap
              className="justify-self-start"
            />
            {open ? (
              <div className="grid gap-1.5">
                <label className="grid gap-1 justify-self-start text-[13px] font-semibold">
                  {T.since}
                  <input
                    type="date"
                    data-goal-since
                    value={form.from}
                    onChange={(event) => set({ from: event.target.value })}
                    className={FIELD}
                  />
                </label>
                <p className="text-[13px] text-muted-foreground">{T.openHint}</p>
              </div>
            ) : form.period === "free" ? (
              <div className="flex flex-wrap gap-3">
                {(["from", "to"] as const).map((key) => (
                  <label key={key} className="grid gap-1 text-[13px] font-semibold">
                    {key === "from" ? T.from : T.to}
                    <input
                      type="date"
                      value={form[key]}
                      aria-invalid={key === "to" && error("to") ? true : undefined}
                      onChange={(event) => set({ [key]: event.target.value })}
                      className={FIELD}
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground tabular-nums">
                {T.range(dateText(form.from, timeZone), dateText(form.to, timeZone))}
              </p>
            )}
            <FieldText message={error("to")} />
          </div>
        </div>

        {form.kind === "result" && (
          <div data-goal-measure className={`${BOX} grid gap-4`}>
            <div className="flex items-center justify-between gap-3">
              <span className="grid">
                <span className="text-[15px] font-semibold">{T.measured}</span>
                <span className="text-[13px] text-muted-foreground">
                  {canMeasure ? T.measuredHint : T.needsFamily}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={measuring}
                aria-label={T.measured}
                disabled={!canMeasure}
                onClick={() => set({ measured: !form.measured })}
                className={cn(
                  "relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                  measuring ? "bg-primary" : "bg-line-strong"
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-1 size-5 rounded-full bg-card shadow-sm transition-[left]",
                    measuring ? "left-6" : "left-1"
                  )}
                />
              </button>
            </div>
            {measuring && (
              <>
                <div className="grid gap-1.5">
                  <span className={LABEL}>{T.measure}</span>
                  <Segmented
                    label={T.measure}
                    options={[
                      { value: "card", label: T.card },
                      { value: "series", label: T.series },
                      { value: "average", label: T.average },
                      { value: "shot", label: T.shot },
                      { value: "spread", label: T.spread },
                    ]}
                    value={form.measure}
                    onChange={chooseMeasure}
                    wrap
                    className="justify-self-start"
                  />
                  {form.measure === "spread" && (
                    <p data-goal-spread-hint className="text-[13px] text-muted-foreground">
                      {T.spreadHint}
                    </p>
                  )}
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor={`${id}-threshold`} className={LABEL}>
                    {form.measure === "shot"
                      ? T.thresholdShot
                      : form.measure === "spread"
                        ? T.thresholdSpread
                        : T.threshold}
                  </label>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <input
                      id={`${id}-threshold`}
                      data-goal-threshold
                      inputMode={decimals ? "decimal" : "numeric"}
                      value={form.threshold}
                      placeholder={
                        form.measure === "spread"
                          ? "10,0"
                          : form.measure === "shot"
                            ? decimals
                              ? "9,5"
                              : "9"
                            : decimals
                              ? "365,5"
                              : "355"
                      }
                      aria-invalid={error("threshold") ? true : undefined}
                      onChange={(event) => set({ threshold: event.target.value })}
                      className={cn(FIELD, "w-0 max-w-28 grow tabular-nums")}
                    />
                    <span className="text-[13px] text-muted-foreground">
                      {form.measure === "spread"
                        ? `${T.mm} · ${T.perSeries(Number.isInteger(shots) ? shots : 0)}`
                        : form.measure === "shot"
                          ? decimals
                            ? T.inTenths
                            : T.inRings
                          : `${decimals ? T.inTenths : T.inRings} · ${T.onShots(Number.isInteger(shots) ? shots : 0)}`}
                    </span>
                    {!details && (
                      <button
                        type="button"
                        onClick={() => setDetails(true)}
                        className="cursor-pointer text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {T.change}
                      </button>
                    )}
                  </div>
                  <FieldText message={error("threshold")} />
                  <SuggestionChips
                    suggestions={suggestions}
                    measure={form.measure}
                    scoring={form.scoring}
                    value={form.threshold}
                    onPick={(threshold) => set({ threshold })}
                  />
                </div>
                {details && (
                  <div data-goal-details className="grid gap-3 rounded-xl bg-surface-2 p-3">
                    {form.measure !== "spread" && (
                      <div className="grid gap-1.5">
                        <span className={LABEL}>{T.scoring}</span>
                        <Segmented
                          label={T.scoring}
                          options={[
                            { value: "rings", label: T.rings },
                            { value: "decimal", label: T.tenths },
                          ]}
                          value={form.scoring}
                          onChange={(scoring) => {
                            setSuggestions(undefined)
                            set({ scoring })
                          }}
                          className="justify-self-start"
                        />
                      </div>
                    )}
                    {form.measure !== "shot" && (
                      <label className="grid gap-1.5">
                        <span className={LABEL}>
                          {perSeries(form.measure) ? T.shotsPerSeries : T.shotsPerCard}
                        </span>
                        <input
                          data-goal-shots
                          inputMode="numeric"
                          value={form.shots}
                          aria-invalid={error("shots") ? true : undefined}
                          onChange={(event) => set({ shots: event.target.value })}
                          className={cn(FIELD, "w-0 max-w-20 grow tabular-nums")}
                        />
                      </label>
                    )}
                    <FieldText message={error("shots")} />
                  </div>
                )}
                <div className="grid gap-1.5">
                  <span className={LABEL}>{T.cards}</span>
                  <Segmented
                    label={T.cards}
                    options={[
                      { value: "all", label: T.all },
                      { value: "training", label: T.training },
                      { value: "competition", label: T.competition },
                    ]}
                    value={form.cards}
                    onChange={(cards) => set({ cards })}
                    className="justify-self-start"
                  />
                </div>
                {preview && (
                  <p
                    data-goal-preview
                    aria-live="polite"
                    className="rounded-xl bg-accent-wash px-3 py-2 text-sm tabular-nums"
                  >
                    {preview}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        <StickySaveBar
          name="goal"
          error={general}
          back={back}
          onBack={(event) => {
            if (!dirty) return
            event.preventDefault()
            leave.requestNavigation(() => router.push(back))
          }}
          cancel={T.cancel}
          save={goalId ? T.save : T.create}
          pending={pending}
        />
      </form>
      <DecisionDialog
        decision={goalDiscard()}
        open={leave.isConfirmOpen}
        onOpenChange={(open) => !open && leave.cancel()}
        onConfirm={leave.confirm}
      />
    </Page>
  )
}
