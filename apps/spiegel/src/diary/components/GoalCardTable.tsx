"use client"

import { Check } from "lucide-react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { DETAIL_TEXTS, type CardRow, type ReadingPill } from "../goals/detail-text"
import { dayLabel } from "../summaries"

/** so viele Scheiben stehen zuerst, die übrigen hinter „Alle … Scheiben“ */
export const FIRST_CARDS = 5

const PILL =
  "inline-flex h-[22px] min-w-[26px] items-center justify-center gap-0.5 rounded-full px-1.5 text-[12px] font-semibold"
// Schrift in `warning`: das Zeichen `gold` hat für Text zu wenig Kontrast
const HIT = "bg-gold-wash text-warning ring-1 ring-gold-line ring-inset"
const MISS = "bg-surface-2 text-foreground-2 ring-1 ring-line-strong ring-inset"

/** ein Wert als Pille, geschafft in Gold mit ✓ (Gold allein sagt es bei Farbschwäche nicht); für Screenreader mit „geschafft“ */
function Pill({ pill }: { pill: { text: string; hit: boolean } }) {
  return (
    <span className={`${PILL} ${pill.hit ? HIT : MISS}`}>
      {pill.hit && <Check aria-hidden="true" strokeWidth={3} className="size-3" />}
      {pill.text}
      {pill.hit && <span className="sr-only"> geschafft</span>}
    </span>
  )
}

function Total({ total }: { total: ReadingPill }) {
  return total.hit === null ? (
    <span className="font-semibold">{total.text}</span>
  ) : (
    <Pill pill={{ text: total.text, hit: total.hit }} />
  )
}

const LINK =
  "cursor-pointer justify-self-start text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
const HEAD = "pb-1 pr-1.5 text-[12px] font-semibold text-muted-foreground"
const CELL = "py-1.5 pr-1.5 align-top"

/**
 * Scheiben als Tabelle: eine Zeile je Scheibe, die neueste zuerst, eine Spalte je Serie, damit eine schwache Serie als
 * leise Spalte auffällt. Fünf Zeilen stehen zuerst, die übrigen hinter „Alle … Scheiben“; die Fußzeile zählt je Spalte.
 */
export function GoalCardTable({
  rows,
  extraTitle,
  footer,
  timeZone,
  label,
  note,
}: {
  rows: readonly CardRow[]
  /** Kopf der Spalte zwischen Ergebnis und Serien; ohne Text bleibt er leer */
  extraTitle?: string
  footer?: { label: string; cells: string[] } | null
  timeZone: string
  /** Name der Tabelle für Screenreader */
  label: string
  /** steht unter der Tabelle, vor „Alle … Scheiben“ */
  note?: ReactNode
}) {
  const [all, setAll] = useState(false)
  const body = useRef<HTMLTableSectionElement>(null)
  // der Knopf verschwindet beim Tippen: der Fokus geht auf die erste Scheibe, die dazukam
  useEffect(() => {
    if (all) body.current?.querySelectorAll<HTMLElement>("[data-goal-card]")[FIRST_CARDS]?.focus()
  }, [all])
  if (!rows.length) return null
  const shown = all ? rows : rows.slice(0, FIRST_CARDS)
  const series = Math.max(0, ...rows.map((row) => row.chips?.length ?? 0))
  const extra = rows.some((row) => row.extra !== null)
  return (
    <div className="grid gap-2">
      {/* breiter als ein schmales Telefon nur bei vielen Serien: dann wischt die Tabelle, nicht die Seite */}
      <div className="overflow-x-auto">
        <table aria-label={label} className="w-full text-[13.5px] tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${HEAD} text-left`}>
                Tag
              </th>
              <th scope="col" className={`${HEAD} text-left`}>
                Ergebnis
              </th>
              {extra && (
                <th scope="col" className={`${HEAD} text-left`}>
                  {extraTitle}
                </th>
              )}
              {Array.from({ length: series }, (_, i) => (
                <th key={i} scope="col" className={`${HEAD} text-center`}>
                  <span aria-hidden>S{i + 1}</span>
                  <span className="sr-only">Serie {i + 1}</span>
                </th>
              ))}
              <td className="w-full" />
            </tr>
          </thead>
          <tbody ref={body} className="divide-y divide-border">
            {shown.map((row) => (
              <tr
                key={row.id}
                data-goal-card={row.id}
                tabIndex={-1}
                className="focus-visible:outline-2 focus-visible:outline-ring"
              >
                <td className={`${CELL} whitespace-nowrap text-muted-foreground`}>
                  {dayLabel(row.day, timeZone)}
                  {row.practiced && (
                    <span className="block text-[12px] font-semibold text-primary">
                      {DETAIL_TEXTS.practiced}
                    </span>
                  )}
                </td>
                <td className={`${CELL} whitespace-nowrap`}>
                  <Total total={row.total} />
                </td>
                {extra && (
                  <td className={`${CELL} whitespace-nowrap text-foreground-2`}>{row.extra}</td>
                )}
                {Array.from({ length: series }, (_, i) => (
                  <td key={i} className={`${CELL} text-center`}>
                    {row.chips?.[i] && <Pill pill={row.chips[i]} />}
                  </td>
                ))}
                <td />
              </tr>
            ))}
          </tbody>
          {footer && (
            <tfoot data-goal-cards-footer className="border-t border-line-strong">
              <tr>
                <th
                  scope="row"
                  colSpan={extra ? 3 : 2}
                  className={`${CELL} text-left text-[12px] font-semibold text-muted-foreground`}
                >
                  {footer.label}
                </th>
                {footer.cells.map((cell, i) => (
                  <td key={i} className={`${CELL} text-center font-semibold`}>
                    {cell}
                  </td>
                ))}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {note}
      {!all && rows.length > FIRST_CARDS && (
        <button type="button" onClick={() => setAll(true)} className={LINK}>
          {DETAIL_TEXTS.allCards(rows.length)}
        </button>
      )}
    </div>
  )
}
