import { cn } from "@vereinsheim/lib/utils"
import type { ReactNode } from "react"

import { PAGE_COLUMNS } from "./columns"

/**
 * Rahmen von Start: dasselbe Raster wie die Seite eines Zeitraums (`PAGE_COLUMNS`). Ab 768 px links der letzte Abend
 * (je Familie ein Block), darunter die Ziele (`goals`) und „Dein Muster“ (`pattern`), rechts „Offen“ und darunter die
 * Form; auf dem Telefon untereinander in dieser Folge: Offen, Abend, Ziele, Muster, Form. Die zweite Zeile nimmt den
 * Rest der Höhe, damit die Form direkt unter „Offen“ steht.
 */
export function StartPage({
  open,
  evenings,
  goals,
  pattern,
  form,
  className,
}: {
  open?: ReactNode
  evenings: ReactNode
  /** ein Kasten eines anderen Teils nach den Abenden (das Tagebuch: „Deine Ziele“) */
  goals?: ReactNode
  /** die Karte „Dein Muster“, nach den Abenden in ihrer Spalte */
  pattern?: ReactNode
  form?: ReactNode
  className?: string
}) {
  return (
    <div
      data-start-layout
      className={cn("grid gap-4 md:grid-rows-[auto_1fr] md:items-start", PAGE_COLUMNS, className)}
    >
      {open && <div className="min-w-0 md:col-start-2 md:row-start-1">{open}</div>}
      <div className="grid min-w-0 gap-4 md:col-start-1 md:row-span-2 md:row-start-1">
        {evenings}
        {goals}
        {pattern}
      </div>
      {form && <div className="min-w-0 md:col-start-2 md:row-start-2">{form}</div>}
    </div>
  )
}
