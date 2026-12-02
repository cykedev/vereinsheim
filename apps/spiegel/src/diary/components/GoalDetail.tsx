import type { GoalDetail as Detail } from "../goals/detail"
import { DETAIL_TEXTS, detailView, missedTable, type DetailCounts } from "../goals/detail-text"
import type { GoalRule } from "../goals/measure"
import type { CardReading } from "../goals/reading"
import { dayLabel } from "../summaries"

import { DiaryHelp } from "./DiaryHelp"
import { GoalCardTable } from "./GoalCardTable"
import { BOX } from "./styles"

/** „Wie oft jede Serie 87 schafft: S1 9 · S2 10 · S3 4 · S4 8 von 23“, die Zahlen in Gold */
function Counts({ counts }: { counts: DetailCounts }) {
  return (
    <p data-goal-detail-counts className="text-sm text-foreground-2 tabular-nums">
      {counts.title}{" "}
      {counts.items.map((item, i) => (
        <span key={item.label} className="whitespace-nowrap">
          {i > 0 && " · "}
          <span aria-hidden>{item.label}</span>
          <span className="sr-only">Serie {item.label.slice(1)}</span>{" "}
          {/* Schrift in `warning`: das Zeichen `gold` hat für Text zu wenig Kontrast */}
          <span className="font-semibold text-warning">{item.hits}</span>
          {item.of !== null && ` von ${item.of}`}
        </span>
      ))}
      {counts.of !== null && ` von ${counts.of}`}.
    </p>
  )
}

/** „Woran es hängt“: je Art eine große Zahl, Sätze, die Zahlen je Serie oder die verfehlten Scheiben */
export function GoalDetail({
  rule,
  detail,
  readings,
  timeZone,
}: {
  rule: GoalRule
  detail: Detail
  readings: CardReading[]
  timeZone: string
}) {
  const view = detailView(rule, detail, (day) => dayLabel(day, timeZone))
  const missed = missedTable(rule, detail, readings)
  if (!view.big && !view.lines.length && !view.counts && !missed) return null
  return (
    <section data-goal-detail aria-labelledby="goal-detail-title" className={`${BOX} grid gap-2.5`}>
      <div className="flex items-center gap-1.5">
        <h2 id="goal-detail-title" className="text-[15px] font-semibold">
          {DETAIL_TEXTS.title}
        </h2>
        <DiaryHelp id="goalDetail" />
      </div>
      {view.big && (
        <p data-goal-detail-big className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-[2.4rem] leading-none font-extrabold tabular-nums">
            {view.big.value}
          </span>
          <span className="text-[15px] font-semibold text-muted-foreground">
            {view.big.caption}
          </span>
        </p>
      )}
      {view.lines.map((line) => (
        <p key={line} className="text-sm text-foreground-2 tabular-nums">
          {line}
        </p>
      ))}
      {view.counts && <Counts counts={view.counts} />}
      {missed && (
        <div data-goal-detail-missed>
          <GoalCardTable
            rows={missed.rows}
            extraTitle={DETAIL_TEXTS.missing}
            footer={missed.footer}
            timeZone={timeZone}
            label={DETAIL_TEXTS.missedTitle}
          />
        </div>
      )}
      {view.after && <p className="text-sm text-foreground-2">{view.after}</p>}
    </section>
  )
}
