"use client"

import { Check } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { getErrorMessage } from "@vereinsheim/lib/forms/fieldErrors"
import { cn } from "@vereinsheim/lib/utils"
import { SHEET_CHIP, SHEET_OPTION } from "@vereinsheim/shot-ui/controls/SwitchChip"
import { Sheet } from "@vereinsheim/ui/design2/sheet"

import { saveCardPractice } from "../actions"
import type { PracticeOption } from "../goals/practice-read"
import { PRACTICE_TEXTS as T } from "../goals/texts"
import { ERRORS } from "../texts"

/** ohne Ziel umrandet und leise, statt blau getönt */
const NONE = "border-line-strong bg-card text-muted-foreground"

/**
 * „Geübt: <Ziel>“ an einer Scheibe im Eintrag, ohne Ziel leise „nichts geübt“. Ein Tipp öffnet ein Blatt wie die
 * Disziplin einer Scheibe: je Ziel zur Wahl ein Knopf mit der Messlatte darunter, „Nichts geübt“, unten „Neues Ziel“.
 * Keine Rückfrage: Die Wahl ist eine Einstellung und jederzeit änderbar.
 */
export function PracticeChip({
  entryId,
  cardId,
  cardLabel,
  goalId,
  options,
}: {
  entryId: string
  cardId: string
  /** die Scheibe in Worten für Screenreader („18:30 Uhr“) */
  cardLabel: string
  goalId: string | null
  options: readonly PracticeOption[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const chosen = options.find((option) => option.id === goalId) ?? null
  const choose = (next: string | null) => {
    setOpen(false)
    if (next === (chosen?.id ?? null)) return
    startTransition(async () => {
      setError(null)
      const result = await saveCardPractice(entryId, cardId, next)
      if ("error" in result) {
        setError(getErrorMessage(result) ?? ERRORS.failed)
        return
      }
      router.refresh()
    })
  }
  return (
    <>
      <button
        type="button"
        data-practice-chip={cardId}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${chosen ? T.chip(chosen.title) : T.none}. ${T.chipLabel(cardLabel)}`}
        disabled={pending}
        onClick={() => setOpen(true)}
        className={cn(SHEET_CHIP, "max-w-[11rem] shrink-0", !chosen && NONE)}
      >
        <span className="truncate">{chosen ? T.chip(chosen.title) : T.none}</span>
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={T.sheetTitle}>
        <PracticeSheetBody
          entryId={entryId}
          cardId={cardId}
          goalId={chosen?.id ?? null}
          options={options}
          onChoose={choose}
        />
      </Sheet>
    </>
  )
}

/** der Inhalt des Blatts „Was hast du auf dieser Scheibe geübt?“ */
export function PracticeSheetBody({
  entryId,
  cardId,
  goalId,
  options,
  onChoose,
}: {
  entryId: string
  cardId: string
  goalId: string | null
  options: readonly PracticeOption[]
  onChoose: (goalId: string | null) => void
}) {
  const newGoal = `/diary/goals/new?entry=${encodeURIComponent(entryId)}&card=${encodeURIComponent(cardId)}`
  return (
    <div data-practice-sheet className="grid gap-3">
      {options.length === 0 && <p className="text-sm text-foreground-2">{T.noGoal}</p>}
      <div className="grid gap-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            data-practice-option={option.id}
            aria-current={option.id === goalId}
            onClick={() => onChoose(option.id)}
            className={SHEET_OPTION}
          >
            <span className="grid min-w-0 justify-items-start">
              <span className="max-w-full truncate">{option.title}</span>
              <span className="text-[12.5px] text-muted-foreground group-aria-[current=true]:text-primary-foreground">
                {option.rule}
              </span>
            </span>
            {option.id === goalId && <Check aria-hidden className="size-4 shrink-0" />}
          </button>
        ))}
        <button
          type="button"
          data-practice-option="none"
          aria-current={goalId === null}
          onClick={() => onChoose(null)}
          className={SHEET_OPTION}
        >
          <span>{T.nothing}</span>
          {goalId === null && <Check aria-hidden className="size-4 shrink-0" />}
        </button>
      </div>
      <Link
        href={newGoal}
        data-practice-new
        className="justify-self-start text-[13px] font-semibold text-foreground-2 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
      >
        {T.newGoal}
      </Link>
    </div>
  )
}
