import Link from "next/link"

import type { GoalRowModel } from "../goals/row-text"
import { GOAL_TEXTS } from "../goals/texts"

/**
 * Der Inhalt der Zeile eines Ziels, gleich im Kasten „Deine Ziele“ auf Start und in der Liste der Ziele: Titel, rechts
 * Disziplin und Zeit, darunter der Stand mit den letzten zehn und rechts die Antwort, bei laufenden die Punkte
 * (erreicht voll in der Farbe der App, sonst ein leiser Ring: auch ohne Farbe zu unterscheiden). Ohne Link: Den setzt der Aufrufer um die Zeile, mit `group` für das
 * Unterstreichen des Titels.
 */
export function GoalRowBody({ row }: { row: GoalRowModel }) {
  return (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm font-semibold group-hover:underline">{row.title}</span>
        <span className="text-[12px] text-muted-foreground tabular-nums">{row.meta}</span>
      </span>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[13px] tabular-nums">
          {row.stand}
          {row.recent && <span className="text-muted-foreground"> · {row.recent}</span>}
        </span>
        {row.state && (
          <span data-goal-row-state className="text-[12px] font-semibold text-muted-foreground">
            {row.state}
          </span>
        )}
      </span>
      {row.dots && (
        <span data-goal-dots aria-hidden className="mt-0.5 flex gap-1">
          {row.dots.map((hit, i) => (
            <span
              key={i}
              className={`size-2 rounded-full ${hit ? "bg-primary" : "ring-[1.5px] ring-quiet ring-inset"}`}
            />
          ))}
        </span>
      )}
    </>
  )
}

/** „Hat es geklappt?“ als goldener Link zur Antwort auf der Seite des Ziels */
export function GoalAsk({ id, text }: { id: string; text: string }) {
  return (
    <Link
      href={`/diary/goals/${id}#goal-outcome`}
      data-goal-ask={id}
      className="group grid gap-1 rounded-xl bg-gold-wash p-3 ring-1 ring-gold-line ring-inset focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="text-sm font-semibold text-warning group-hover:underline">
        {GOAL_TEXTS.startAsk}
      </span>
      <span className="text-[13px] text-foreground-2">{text}</span>
    </Link>
  )
}

/** der Zustand im Kopf der Seite eines Ziels, mit einem weichen Punkt davor: blau, solange das Ziel läuft und unbeantwortet ist */
export function GoalState({ text, running }: { text: string; running: boolean }) {
  return (
    <span
      data-goal-state
      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground"
    >
      <span aria-hidden className={`size-2 rounded-full ${running ? "bg-primary" : "bg-quiet"}`} />
      {text}
    </span>
  )
}
