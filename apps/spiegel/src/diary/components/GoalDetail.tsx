import type { GoalDetail as Detail } from "../goals/detail"
import { DETAIL_TEXTS, detailView, type DetailRow } from "../goals/detail-text"
import type { GoalRule } from "../goals/measure"
import { dayLabel } from "../summaries"

import { DiaryHelp } from "./DiaryHelp"
import { BOX } from "./styles"

/**
 * ein Balken: gegen eine Mittellinie (Tempo), von links mit einer Linie bei der Messlatte oder geteilt in erreicht (Gold)
 * und darunter (leise)
 */
function Bar({ row }: { row: DetailRow }) {
  const color = row.ok ? "bg-success" : "bg-quiet"
  const { bar } = row
  return (
    <span aria-hidden className="relative h-2.5 rounded-full bg-surface-2">
      {bar.type === "split" ? (
        <span className="absolute inset-0 flex gap-0.5 overflow-hidden rounded-full">
          {bar.value > 0 && (
            <span className="bg-gold" style={{ width: `${Math.min(1, bar.value) * 100}%` }} />
          )}
          {bar.value < 1 && <span className="flex-1 bg-quiet" />}
        </span>
      ) : bar.type === "diverge" ? (
        <>
          <span className="absolute -inset-y-1 left-1/2 w-0.5 bg-line-strong" />
          <span
            className={`absolute inset-y-0 rounded-full ${color}`}
            style={
              bar.value < 0
                ? { right: "50%", width: `${Math.min(1, -bar.value) * 50}%` }
                : { left: "50%", width: `${Math.min(1, bar.value) * 50}%` }
            }
          />
        </>
      ) : (
        <>
          <span
            className={`absolute inset-y-0 left-0 rounded-full ${color}`}
            style={{ width: `${Math.min(1, bar.value) * 100}%` }}
          />
          {bar.mark !== null && (
            <span
              className="absolute -inset-y-1 w-0.5 bg-line-strong"
              style={{ left: `${Math.min(1, bar.mark) * 100}%` }}
            />
          )}
        </>
      )}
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
        {rule.measure === "card" && <DiaryHelp id="goalReach" />}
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
          {/* mehrere Scheiben eines Abends tragen dasselbe Datum */}
          {view.rows.map((row, i) => (
            <li
              key={`${i}-${row.label}`}
              data-goal-detail-row
              className="col-span-3 grid grid-cols-subgrid items-center text-[13px]"
            >
              <span className="font-semibold text-muted-foreground tabular-nums">{row.label}</span>
              <Bar row={row} />
              <span className="text-right text-foreground-2 tabular-nums">{row.text}</span>
            </li>
          ))}
        </ul>
      )}
      {view.after && <p className="text-sm text-foreground-2">{view.after}</p>}
      {view.note && <p className="text-[12px] text-muted-foreground">{view.note}</p>}
    </section>
  )
}
