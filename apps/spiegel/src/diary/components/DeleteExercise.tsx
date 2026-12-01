"use client"

import { Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { getErrorMessage } from "@vereinsheim/lib/forms/fieldErrors"
import { DecisionDialog } from "@vereinsheim/ui/design2/decision-dialog"
import { useUndo } from "@vereinsheim/ui/design2/undo"

import { ActionRow } from "@/components/card/ActionRow"

import { exerciseDelete } from "../consequences"
import { deleteExerciseAction, restoreExerciseAction } from "../exercises/actions"
import { EXERCISE_TEXTS } from "../exercises/texts"
import { ERRORS } from "../texts"

/**
 * Löschen als Zeile im Kasten „Diese Übung“, wie bei einem Ziel: fragt mit Folgen, legt die Übung in den Papierkorb,
 * geht zurück zu den Zielen und zeigt dort „Übung gelöscht · Rückgängig“.
 */
export function DeleteExercise({ exerciseId, name }: { exerciseId: string; name: string }) {
  const router = useRouter()
  const showUndo = useUndo()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <ActionRow
      data-delete-exercise
      title={EXERCISE_TEXTS.remove}
      state={EXERCISE_TEXTS.removeState}
      action={
        <button
          type="button"
          aria-label={EXERCISE_TEXTS.removeLabel}
          disabled={pending}
          onClick={() => setOpen(true)}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold text-destructive hover:bg-destructive-wash focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
        >
          <Trash2 aria-hidden className="size-4" />
          {pending ? "Löschen…" : EXERCISE_TEXTS.remove}
        </button>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DecisionDialog
        decision={exerciseDelete({ name })}
        open={open}
        onOpenChange={setOpen}
        onConfirm={() =>
          startTransition(async () => {
            setError(null)
            const result = await deleteExerciseAction(exerciseId)
            if ("error" in result) {
              setError(getErrorMessage(result) ?? ERRORS.failed)
              return
            }
            showUndo({
              text: EXERCISE_TEXTS.deleted,
              undo: () => restoreExerciseAction(exerciseId),
              navigating: true,
            })
            router.replace("/diary/goals")
          })
        }
      />
    </ActionRow>
  )
}
