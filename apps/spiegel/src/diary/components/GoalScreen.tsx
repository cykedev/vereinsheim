"use client"

import { ArrowLeft, BookOpen, ChevronRight } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"

import { useNavigationConfirm } from "@vereinsheim/lib/hooks/useNavigationConfirm"
import { useUnsavedChangesGuard } from "@vereinsheim/lib/hooks/useUnsavedChangesGuard"
import { markShots, type CardMark } from "@vereinsheim/shot-core/projection"
import { TARGETS } from "@vereinsheim/shot-core/targets"
import { PAGE_SINGLE } from "@vereinsheim/shot-ui/layout/columns"
import { MiniTarget } from "@vereinsheim/shot-ui/target/MiniTarget"
import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { Page } from "@vereinsheim/ui/design2/page"

import { ActionRow } from "@/components/card/ActionRow"

import { goalDiscard } from "../consequences"
import { saveGoalNote, saveGoalOutcome } from "../goals/actions"
import { goalHeadMeta, goalPhaseText } from "../goals/labels"
import type { GoalView } from "../goals/queries"
import { basisLine, bigNumber, chartScale, nothingCounted, standTiles } from "../goals/stand-text"
import { closerView, DETAIL_TEXTS } from "../goals/detail-text"
import { GOAL_TEXTS } from "../goals/texts"
import type { EntrySummary } from "../queries"
import { dayLabel, entryLine, entryTitle } from "../summaries"

import { DeleteGoal } from "./DeleteGoal"
import { DiaryHelp } from "./DiaryHelp"
import { EntryText } from "./EntryText"
import { GoalCards } from "./GoalCards"
import { GoalChart } from "./GoalChart"
import { GoalDetail } from "./GoalDetail"
import { GoalPractice } from "./GoalPractice"
import { GoalState } from "./GoalList"
import { OutcomeChoice } from "./OutcomeChoice"
import { PlusRow } from "./FormParts"
import { BOX, ROW_BUTTON } from "./styles"

const LINK =
  "text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
/** so viele Einträge stehen zuerst, die übrigen hinter „Alle … zeigen“ */
const FIRST_ENTRIES = 5

/**
 * Die Seite eines Ziels, für jedes Ziel gleich gebaut: Stand mit „Kommst du näher?“, mit Messung „Woran es hängt“,
 * „Beim Üben“ und „Die letzten Scheiben“, dann Notiz, „Hat es geklappt?“, Einträge im Zeitraum, „Dieses Ziel“. Der
 * Inhalt hängt von der Art der Messung ab, die Folge der Kästen nicht. Spiegel zeigt Zahlen, die Antwort gibt der
 * Schütze.
 */
export function GoalScreen({
  goal,
  marks,
  timeZone,
}: {
  goal: GoalView
  marks: Record<string, CardMark[]>
  timeZone: string
}) {
  const router = useRouter()
  const [dirty, setDirty] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [allEntries, setAllEntries] = useState(false)
  const onDirty = useCallback((_: string, isDirty: boolean) => setDirty(isDirty), [])
  useUnsavedChangesGuard({ enabled: dirty })
  const leave = useNavigationConfirm({ isDirty: dirty })
  const edit = `/diary/goals/${goal.id}/edit`
  const entries = allEntries ? goal.entryList : goal.entryList.slice(0, FIRST_ENTRIES)

  return (
    <Page>
      <section data-goal-page className={`grid gap-5 ${PAGE_SINGLE}`}>
        <Link
          href="/diary/goals"
          onClick={(event) => {
            if (!dirty) return
            event.preventDefault()
            leave.requestNavigation(() => router.push("/diary/goals"))
          }}
          className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {GOAL_TEXTS.back}
        </Link>
        <div className="grid gap-1">
          <h1 className="font-display text-[1.7rem] leading-tight font-bold tracking-tight">
            {goal.title}
          </h1>
          <p className="text-foreground-2 tabular-nums">{goalHeadMeta(goal, timeZone)}</p>
        </div>

        <GoalStand goal={goal} edit={edit} timeZone={timeZone} />

        {goal.rule && goal.detail && (
          <GoalDetail
            rule={goal.rule}
            detail={goal.detail}
            readings={goal.recentCards}
            timeZone={timeZone}
          />
        )}

        {goal.rule && goal.practice && <GoalPractice rule={goal.rule} practice={goal.practice} />}

        {goal.rule && (
          <GoalCards rule={goal.rule} readings={goal.recentCards} timeZone={timeZone} />
        )}

        <div data-goal-note className={`${BOX} grid gap-1`}>
          {goal.note === null && !noteOpen ? (
            <PlusRow
              name="note"
              title={GOAL_TEXTS.note}
              hint={GOAL_TEXTS.noteEmpty}
              onClick={() => setNoteOpen(true)}
            />
          ) : (
            <EntryText
              name="note"
              label={GOAL_TEXTS.note}
              placeholder={GOAL_TEXTS.noteEmpty}
              value={goal.note}
              rows={3}
              save={(text) => saveGoalNote(goal.id, text)}
              savedText={GOAL_TEXTS.noteSaved}
              onDirty={onDirty}
            />
          )}
        </div>

        {/* Ziel des Links „Hat es geklappt?“ auf Start */}
        <div id="goal-outcome" className={`${BOX} scroll-mt-20`}>
          <OutcomeChoice
            id={goal.id}
            value={goal.outcome}
            save={(next) => saveGoalOutcome(goal.id, next)}
            hint={GOAL_TEXTS.outcomeHint}
          />
        </div>

        <section
          data-goal-entries
          aria-labelledby="goal-entries-title"
          className={`${BOX} grid gap-2`}
        >
          <h2 id="goal-entries-title" className="text-[15px] font-semibold">
            {GOAL_TEXTS.entries}
          </h2>
          {goal.entryList.length === 0 ? (
            <p className="text-sm text-muted-foreground">{GOAL_TEXTS.noEntries}</p>
          ) : (
            <ul className="grid divide-y divide-border">
              {entries.map((entry) => (
                <EntryRow key={entry.id} entry={entry} marks={marks} timeZone={timeZone} />
              ))}
            </ul>
          )}
          {!allEntries && goal.entryList.length > FIRST_ENTRIES && (
            <button
              type="button"
              onClick={() => setAllEntries(true)}
              className={`${LINK} cursor-pointer justify-self-start`}
            >
              {GOAL_TEXTS.allEntries(goal.entryList.length)}
            </button>
          )}
        </section>

        <section data-goal-actions aria-labelledby="goal-actions-title" className={BOX}>
          <h2 id="goal-actions-title" className="mb-3 text-[15px] font-semibold">
            {GOAL_TEXTS.thisGoal}
          </h2>
          <div className="grid divide-y divide-border">
            <ActionRow
              title={goal.kind === "result" ? GOAL_TEXTS.basicsResult : GOAL_TEXTS.basicsProcess}
              state=""
              action={
                <Link href={edit} className={ROW_BUTTON}>
                  {GOAL_TEXTS.change}
                </Link>
              }
            />
            <DeleteGoal goalId={goal.id} title={goal.title} />
          </div>
        </section>
      </section>
      <DecisionDialog
        decision={goalDiscard()}
        open={leave.isConfirmOpen}
        onOpenChange={(open) => !open && leave.cancel()}
        onConfirm={leave.confirm}
      />
    </Page>
  )
}

/** der Kasten „Stand“: ohne Disziplin, ohne Messung oder mit den Zahlen der Messung */
function GoalStand({ goal, edit, timeZone }: { goal: GoalView; edit: string; timeZone: string }) {
  const { rule, stand } = goal
  const big = rule && stand ? bigNumber(rule, stand) : null
  const tiles = rule && stand ? standTiles(rule, stand, (day) => dayLabel(day, timeZone)) : null
  const basis = stand ? basisLine(stand) : null
  return (
    <section data-goal-stand aria-labelledby="goal-stand-title" className={`${BOX} grid gap-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="goal-stand-title" className="text-[15px] font-semibold">
          {GOAL_TEXTS.stand}
        </h2>
        <GoalState
          text={goalPhaseText(goal, timeZone)}
          running={goal.phase.phase === "running" && !goal.outcome}
        />
      </div>
      {!goal.family && (
        <PlusRow
          name="family"
          title={GOAL_TEXTS.setFamily}
          hint={GOAL_TEXTS.setFamilyHint}
          href={edit}
        />
      )}
      {goal.family && goal.kind === "result" && !rule && (
        <PlusRow
          name="measure"
          title={GOAL_TEXTS.setMeasure}
          hint={GOAL_TEXTS.setMeasureHint}
          href={edit}
        />
      )}
      {goal.kind === "process" && (
        <p className="text-sm text-foreground-2">{GOAL_TEXTS.processHint}</p>
      )}
      {rule && stand && (
        <div className="grid gap-3 @container">
          {goal.phase.phase === "upcoming" ? (
            <p className="text-sm text-foreground-2">
              {GOAL_TEXTS.beforeStart(dayLabel(goal.from, timeZone))}
            </p>
          ) : big ? (
            <div className="grid gap-3 @min-[34rem]:grid-cols-2 @min-[34rem]:items-center">
              <div className="grid gap-3">
                <p data-goal-big className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-[2.6rem] leading-none font-extrabold tabular-nums">
                    {big.value}
                  </span>
                  <span className="text-[15px] font-semibold text-muted-foreground">
                    {big.caption}
                  </span>
                </p>
                {tiles && (
                  <div
                    className={`grid gap-2 ${tiles.recent === null ? "grid-cols-2" : "grid-cols-3"}`}
                  >
                    {[
                      ...(tiles.recent === null ? [] : [[tiles.recent, GOAL_TEXTS.recent]]),
                      [tiles.best.value, GOAL_TEXTS.best(tiles.best.day)],
                      [tiles.mean, GOAL_TEXTS.mean],
                    ].map(([value, label]) => (
                      <div key={label} className="grid rounded-xl bg-surface-2 px-2.5 py-2">
                        <span className="font-display text-[clamp(0.95rem,4.2vw,1.125rem)] font-bold whitespace-nowrap tabular-nums">
                          {value}
                        </span>
                        <span className="text-[12px] text-muted-foreground">{label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <GoalChart points={stand.points} {...chartScale(rule)} timeZone={timeZone} />
            </div>
          ) : (
            <p className="text-sm text-foreground-2">{nothingCounted(rule, stand)}</p>
          )}
          {goal.closer && goal.phase.phase !== "upcoming" && big && (
            <CloserLine rule={rule} closer={goal.closer} />
          )}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            {basis && <span className="text-[12px] text-muted-foreground">{basis}</span>}
            {goal.progressHref && (
              <Link href={goal.progressHref} className={`${LINK} ml-auto`}>
                {GOAL_TEXTS.toProgress}
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

/** „Kommst du näher?“ unter dem Verlauf: die Zahlen beider Seiten und das Urteil */
function CloserLine({
  rule,
  closer,
}: {
  rule: NonNullable<GoalView["rule"]>
  closer: NonNullable<GoalView["closer"]>
}) {
  const view = closerView(rule, closer)
  return (
    <div data-goal-closer className="grid gap-0.5 border-t border-border pt-2.5 text-sm">
      <div className="flex items-center gap-1.5">
        <span className="font-semibold">{DETAIL_TEXTS.closerTitle}</span>
        <DiaryHelp id="goalJudgement" />
      </div>
      {view.numbers && <p className="text-foreground-2 tabular-nums">{view.numbers}</p>}
      <p className={closer.state === "tooFew" ? "text-foreground-2" : "font-semibold"}>
        {view.verdict}
      </p>
    </div>
  )
}

/** ein Eintrag im Zeitraum wie in der Liste des Tagebuchs: kleine Scheibe, Vorhaben, Tag und Scheiben */
function EntryRow({
  entry,
  marks,
  timeZone,
}: {
  entry: EntrySummary
  marks: Record<string, CardMark[]>
  timeZone: string
}) {
  const family = entry.family?.name ?? null
  const first = entry.cards[0]
  return (
    <li>
      <Link
        href={`/diary/${entry.id}`}
        data-goal-entry={entry.id}
        className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 py-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {first?.targetId ? (
          <MiniTarget
            target={TARGETS[first.targetId]}
            shots={markShots(marks[first.id] ?? [])}
            placeholder={(marks[first.id] ?? []).length === 0}
            className="size-9"
          />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-muted-foreground">
            <BookOpen aria-hidden className="size-4" />
          </span>
        )}
        <span className="grid min-w-0">
          <span className="truncate text-sm font-semibold">
            {entryTitle({ intention: entry.intention, family, kind: entry.kind })}
          </span>
          <span className="text-[12px] text-muted-foreground tabular-nums">
            {entryLine({ ...entry, family }, timeZone)}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
      </Link>
    </li>
  )
}
