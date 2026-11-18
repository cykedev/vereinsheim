"use client"

import { CircleCheck, CircleSlash } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { getErrorMessage } from "@vereinsheim/lib/forms/fieldErrors"

import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { cardExclude, cardInclude } from "@/lib/admin/consequences"
import { setCardCounts } from "@/lib/card-count-actions"

import { ActionRow } from "./ActionRow"

const BUTTON =
  "inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold text-foreground hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"

/** Zustand der Zeile „Zahlen“ in Worten */
export const COUNTS_STATE = {
  counts: "Zählt im Fortschritt, für Rekorde und Ziele.",
  excluded: "Zählt nicht. Die Scheibe bleibt in der Liste und im Tagebuch.",
} as const

/**
 * Zeile „Zahlen“ im Kasten „Diese Scheibe“: ob die Scheibe in den Zahlen zählt ([[spiegel-navigation]] „Zählt nicht“).
 * Nimmt sie nach der Rückfrage heraus oder wieder hinein; danach rechnet die Seite über `router.refresh()` neu.
 */
export function CardCounts({
  cardId,
  when,
  excluded,
}: {
  cardId: string
  /** Tag und Uhrzeit der Scheibe wie in Listen, für die Rückfrage */
  when: string
  excluded: boolean
}) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const label = excluded ? "Wieder mitzählen" : "Nicht mitzählen"

  return (
    <ActionRow
      data-card-counts
      {...(excluded ? { "data-excluded": true } : {})}
      title="Zahlen"
      state={excluded ? COUNTS_STATE.excluded : COUNTS_STATE.counts}
      action={
        <button
          type="button"
          aria-label={excluded ? "Scheibe wieder mitzählen" : "Scheibe nicht mitzählen"}
          disabled={pending}
          onClick={() => setOpen(true)}
          className={BUTTON}
        >
          {excluded ? (
            <CircleCheck aria-hidden className="size-4" />
          ) : (
            <CircleSlash aria-hidden className="size-4" />
          )}
          {pending ? `${label}…` : label}
        </button>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DecisionDialog
        decision={excluded ? cardInclude({ evening: when }) : cardExclude({ evening: when })}
        open={open}
        onOpenChange={setOpen}
        onConfirm={() => {
          const counts = excluded
          setError(null)
          startTransition(async () => {
            const result = await setCardCounts(cardId, counts)
            if ("error" in result) {
              setError(getErrorMessage(result) ?? "Das ließ sich nicht speichern.")
              return
            }
            router.refresh()
          })
        }}
      />
    </ActionRow>
  )
}
