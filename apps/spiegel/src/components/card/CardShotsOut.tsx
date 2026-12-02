"use client"

import { ChevronDown, ListX } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"

import { formatTimeOfDay } from "@vereinsheim/lib/format"
import { getErrorMessage } from "@vereinsheim/lib/forms/fieldErrors"
import type { TargetImage } from "@vereinsheim/shot-core/targets"
import { formatShotValue } from "@vereinsheim/shot-ui/shots"
import { MiniTarget } from "@vereinsheim/shot-ui/target/MiniTarget"
import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { Sheet } from "@vereinsheim/ui/design2/sheet"

import { cardShotsOut, type ShotRef } from "@/lib/admin/consequences"
import { setExcludedShots } from "@/lib/excluded-shots/actions"
import type { ShotChoice } from "@/lib/excluded-shots/rules"
import {
  chosenCount,
  foldText,
  pauseText,
  savedToast,
  SHOTS_TEXTS,
  shotsOutState,
  shotsState,
} from "@/lib/excluded-shots/texts"

import { ActionRow } from "./ActionRow"

const BUTTON =
  "inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold text-foreground hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"

const NEXT =
  "inline-flex h-10 items-center rounded-full bg-primary px-[18px] text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"

/** so viele Schüsse vor der letzten langen Pause stehen offen im Blatt, die früheren hinter „Schuss 1 bis …“ */
const BEFORE_PAUSE = 3
/** ohne lange Pause so viele am Ende */
const AT_END = 5

/**
 * ab welchem Schuss das Blatt die Liste offen zeigt: kurz vor der letzten langen Pause (dort beginnt oft ein anderer
 * Schütze), ohne Pause die letzten; ein herausgenommener davor öffnet alles. Unter zwei verborgenen alles offen.
 */
export function foldStart(choices: readonly Pick<ShotChoice, "out" | "pauseBeforeMs">[]): number {
  let lastPause = -1
  choices.forEach((choice, i) => {
    if (choice.pauseBeforeMs !== null) lastPause = i
  })
  const start =
    lastPause > 0 ? Math.max(0, lastPause - BEFORE_PAUSE) : Math.max(0, choices.length - AT_END)
  if (choices.slice(0, start).some((choice) => choice.out)) return 0
  return start < 2 ? 0 : start
}

/**
 * Zeile „Schüsse“ im Kasten „Diese Scheibe“ (SF-12): Hat jemand anderes auf die Scheibe geschossen, nimmt der Besitzer
 * diese Schüsse heraus. Das Blatt zeigt alle Schüsse samt herausgenommenen in Abgabefolge, lange Pausen als Trenner, die
 * gewählten rot umrandet auf der kleinen Scheibe; „Weiter“ fragt mit Folgen, danach rechnet die Seite neu.
 */
export function CardShotsOut({
  cardId,
  when,
  timeZone,
  target,
  choices,
}: {
  cardId: string
  /** Tag und Uhrzeit der Scheibe wie in Listen, für die Rückfrage */
  when: string
  timeZone: string
  target: TargetImage
  /** die Schüsse für das Blatt (`cardShotChoices`) */
  choices: readonly ShotChoice[]
}) {
  const router = useRouter()
  const [sheet, setSheet] = useState(false)
  const [asking, setAsking] = useState(false)
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [unfolded, setUnfolded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const timeOf = (choice: ShotChoice) =>
    choice.firedAtMs === null ? null : formatTimeOfDay(new Date(choice.firedAtMs), timeZone)
  const refOf = (choice: ShotChoice): ShotRef => ({ number: choice.number, time: timeOf(choice) })
  const outNow = choices.filter((choice) => choice.out)
  const taking = choices.filter((choice) => !choice.out && chosen.has(choice.fingerprint))
  const returning = choices.filter((choice) => choice.out && !chosen.has(choice.fingerprint))
  const changed = taking.length + returning.length > 0
  const noneLeft = chosen.size >= choices.length
  const start = unfolded ? 0 : foldStart(choices)
  const label = outNow.length ? SHOTS_TEXTS.change : SHOTS_TEXTS.take

  function toggle(fingerprint: string) {
    setChosen((before) => {
      const next = new Set(before)
      if (next.has(fingerprint)) next.delete(fingerprint)
      else next.add(fingerprint)
      return next
    })
  }

  return (
    <ActionRow
      data-card-shots
      {...(outNow.length ? { "data-shots-out": outNow.length } : {})}
      title={SHOTS_TEXTS.title}
      state={outNow.length ? shotsOutState(outNow.map(timeOf)) : shotsState(choices.length)}
      action={
        <button
          type="button"
          aria-label={outNow.length ? SHOTS_TEXTS.changeLabel : SHOTS_TEXTS.takeLabel}
          disabled={pending}
          onClick={() => {
            setError(null)
            setChosen(new Set(outNow.map((choice) => choice.fingerprint)))
            setUnfolded(false)
            setSheet(true)
          }}
          className={BUTTON}
        >
          <ListX aria-hidden className="size-4" />
          {pending ? `${label}…` : label}
        </button>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Sheet open={sheet} onClose={() => setSheet(false)} title={SHOTS_TEXTS.sheetTitle}>
        <p className="text-sm text-foreground-2">{SHOTS_TEXTS.sheetIntro}</p>
        <MiniTarget
          target={target}
          shots={choices}
          marked={(i) => chosen.has(choices[i].fingerprint)}
          className="mx-auto w-40"
        />
        <ul data-shot-choices className="grid">
          {start > 0 && (
            <li>
              <button
                type="button"
                aria-expanded={false}
                onClick={() => setUnfolded(true)}
                className="flex h-11 w-full items-center justify-between border-t border-border text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {foldText(choices[0].number, choices[start - 1].number)}
                <ChevronDown aria-hidden className="size-4" />
              </button>
            </li>
          )}
          {choices.slice(start).map((choice) => {
            const on = chosen.has(choice.fingerprint)
            const time = timeOf(choice)
            return (
              <li key={choice.fingerprint} className="grid">
                {choice.pauseBeforeMs !== null && (
                  <span
                    data-pause
                    className="flex items-center gap-2 py-1.5 text-xs text-muted-foreground before:flex-1 before:border-t before:border-dashed before:border-line-strong before:content-[''] after:flex-1 after:border-t after:border-dashed after:border-line-strong after:content-['']"
                  >
                    {pauseText(choice.pauseBeforeMs)}
                  </span>
                )}
                <label
                  data-shot-choice={choice.number}
                  className="grid h-11 cursor-pointer grid-cols-[2rem_1fr_auto_1.25rem] items-center gap-2.5 border-t border-border tabular-nums"
                >
                  <span className="font-display text-sm font-semibold text-muted-foreground">
                    {choice.number}
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    {time ? `${time} Uhr` : ""}
                  </span>
                  <span
                    className={
                      on
                        ? "font-display text-[15px] font-bold text-muted-foreground line-through"
                        : "font-display text-[15px] font-bold"
                    }
                  >
                    {formatShotValue({
                      xUm: choice.xUm,
                      yUm: choice.yUm,
                      decimalTenths: choice.decimalTenths,
                      ring: choice.ring,
                      innerTen: false,
                      firedAtMs: choice.firedAtMs,
                      kind: "match",
                      series: null,
                    })}
                  </span>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(choice.fingerprint)}
                    aria-label={`Schuss ${choice.number}${time ? ` von ${time} Uhr` : ""} herausnehmen`}
                    className="size-5 accent-destructive"
                  />
                </label>
              </li>
            )
          })}
        </ul>
        <div className="sticky bottom-0 -mx-5 -mb-5 grid gap-2 border-t border-border bg-card px-5 pt-3 pb-5">
          {noneLeft && (
            <p role="status" className="text-[13px] text-destructive">
              {SHOTS_TEXTS.noneLeft}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-muted-foreground">{chosenCount(chosen.size)}</span>
            <button
              type="button"
              data-shots-next
              disabled={!changed || noneLeft}
              onClick={() => {
                setSheet(false)
                setAsking(true)
              }}
              className={NEXT}
            >
              {SHOTS_TEXTS.next}
            </button>
          </div>
        </div>
      </Sheet>
      {changed && (
        <DecisionDialog
          decision={cardShotsOut({
            evening: when,
            shown: choices.length - outNow.length,
            all: choices.length,
            out: taking.map(refOf),
            back: returning.map(refOf),
          })}
          open={asking}
          onOpenChange={setAsking}
          onConfirm={() => {
            const fingerprints = [...chosen]
            setError(null)
            startTransition(async () => {
              const result = await setExcludedShots(cardId, fingerprints)
              if ("error" in result) {
                setError(getErrorMessage(result) ?? SHOTS_TEXTS.failed)
                return
              }
              if (result.data && result.data.out + result.data.back > 0)
                toast.success(savedToast(result.data))
              router.refresh()
            })
          }}
        />
      )}
    </ActionRow>
  )
}
