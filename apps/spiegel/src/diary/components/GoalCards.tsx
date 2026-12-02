"use client"

import { useEffect, useRef, useState } from "react"

import { DETAIL_TEXTS, readingView } from "../goals/detail-text"
import type { GoalRule } from "../goals/measure"
import type { CardReading } from "../goals/reading"
import { dayLabel } from "../summaries"

import { BOX } from "./styles"

/** so viele Scheiben stehen zuerst, die übrigen hinter „Alle … Scheiben“ */
const FIRST_CARDS = 5

const LINK =
  "cursor-pointer justify-self-start text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/** „Die letzten Scheiben“: je gezählter Scheibe, was sie zum Ziel beigetragen hat, die neueste zuerst */
export function GoalCards({
  rule,
  readings,
  timeZone,
}: {
  rule: GoalRule
  readings: CardReading[]
  timeZone: string
}) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // der Knopf verschwindet beim Tippen: der Fokus geht auf die erste Scheibe, die dazukam
  useEffect(() => {
    if (all) list.current?.querySelectorAll<HTMLElement>("[data-goal-card]")[FIRST_CARDS]?.focus()
  }, [all])
  if (!readings.length) return null
  const shown = all ? readings : readings.slice(0, FIRST_CARDS)
  return (
    <section data-goal-cards aria-labelledby="goal-cards-title" className={`${BOX} grid gap-2`}>
      <h2 id="goal-cards-title" className="text-[15px] font-semibold">
        {DETAIL_TEXTS.cardsTitle}
      </h2>
      <ul ref={list} className="grid divide-y divide-border">
        {shown.map((reading) => {
          const view = readingView(rule, reading)
          return (
            <li
              key={reading.cardId}
              data-goal-card={reading.cardId}
              tabIndex={-1}
              className="grid grid-cols-[3.4rem_minmax(0,1fr)] gap-x-2.5 gap-y-0.5 py-2 text-[13.5px] first:pt-0.5 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="text-muted-foreground tabular-nums">
                {dayLabel(reading.day, timeZone)}
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 tabular-nums">
                <span className="font-semibold">{view.value}</span>
                {view.parts.map((part) => (
                  <span key={part.text} className={part.hit ? "font-semibold text-success" : ""}>
                    · {part.text}
                  </span>
                ))}
                {view.chips && (
                  <span className="flex flex-wrap gap-1">
                    {view.chips.map((chip, i) => (
                      <span
                        key={i}
                        className={`inline-grid h-[22px] min-w-[26px] place-items-center rounded-full px-1.5 text-[12px] font-semibold ${
                          chip.hit
                            ? "bg-success-wash text-success"
                            : "bg-surface-2 text-foreground-2"
                        }`}
                      >
                        {chip.text}
                        {chip.hit && <span className="sr-only"> erreicht</span>}
                      </span>
                    ))}
                  </span>
                )}
                {reading.practiced && (
                  <span className="text-[12px] font-semibold text-primary">
                    {DETAIL_TEXTS.practiced}
                  </span>
                )}
              </span>
              {view.extra && (
                <span className="col-start-2 text-[12.5px] text-muted-foreground tabular-nums">
                  {view.extra}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {!all && readings.length > FIRST_CARDS && (
        <button type="button" onClick={() => setAll(true)} className={LINK}>
          {DETAIL_TEXTS.allCards(readings.length)}
        </button>
      )}
    </section>
  )
}
