"use client"

import { DETAIL_TEXTS, readingLegend, readingRows } from "../goals/detail-text"
import type { GoalRule } from "../goals/measure"
import type { CardReading } from "../goals/reading"

import { GoalCardTable } from "./GoalCardTable"
import { BOX } from "./styles"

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
  if (!readings.length) return null
  return (
    <section data-goal-cards aria-labelledby="goal-cards-title" className={`${BOX} grid gap-2`}>
      <h2 id="goal-cards-title" className="text-[15px] font-semibold">
        {DETAIL_TEXTS.cardsTitle}
      </h2>
      <GoalCardTable
        rows={readingRows(rule, readings)}
        timeZone={timeZone}
        label={DETAIL_TEXTS.cardsTitle}
        note={
          <p data-goal-cards-legend className="text-[12px] text-muted-foreground">
            {readingLegend(rule, readings)}
          </p>
        }
      />
    </section>
  )
}
