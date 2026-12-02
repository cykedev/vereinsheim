import type { GoalDetail as Detail } from "../goals/detail"
import { DETAIL_TEXTS, detailView, type DetailRow } from "../goals/detail-text"
import type { GoalRule } from "../goals/measure"
import { dayLabel } from "../summaries"

import { DiaryHelp } from "./DiaryHelp"
import { BOX } from "./styles"

/** ein Balken, geteilt in geschafft (Gold) und nicht geschafft (leise) */
function Bar({ row }: { row: DetailRow }) {
  const total = row.hits + row.misses
  return (
    <span aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-surface-2">
      {row.hits > 0 && (
        <span className="bg-gold" style={{ width: `${(row.hits / total) * 100}%` }} />
      )}
      {row.misses > 0 && <span className="flex-1 bg-quiet" />}
    </span>
  )
}

/** „Woran es hängt“: je Art eine große Zahl, Sätze und eine Zeile je Serie oder Scheibe */
export function GoalDetail({
  rule,
  detail,
  timeZone,
}: {
  rule: GoalRule
  detail: Detail
  timeZone: string
}) {
  const view = detailView(rule, detail, (day) => dayLabel(day, timeZone))
  if (!view.big && !view.lines.length && !view.rows.length) return null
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
      {view.rowsTitle && (
        <p className="mt-1 text-[13px] font-semibold text-foreground-2">{view.rowsTitle}</p>
      )}
      {view.rows.length > 0 && (
        <ul className="grid grid-cols-[3.4rem_minmax(0,1fr)_auto] gap-x-2 gap-y-1.5">
          {view.rows.map((row) => (
            <li
              key={row.label}
              data-goal-detail-row
              className="col-span-3 grid grid-cols-subgrid items-center text-[13px]"
            >
              <span className="font-semibold text-muted-foreground tabular-nums">{row.label}</span>
              <Bar row={row} />
              <span className="text-right text-foreground-2 tabular-nums">
                <span aria-hidden>
                  {/* Schrift in `warning`: das Zeichen `gold` hat für Text zu wenig Kontrast */}
                  <span className="font-semibold text-warning">{row.yes}</span> · {row.no}
                </span>
                <span className="sr-only">{row.spoken}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {view.after && <p className="text-sm text-foreground-2">{view.after}</p>}
    </section>
  )
}
