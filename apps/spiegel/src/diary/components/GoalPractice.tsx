import { practiceView } from "../goals/detail-text"
import type { PracticeComparison } from "../goals/judgement"
import type { GoalRule } from "../goals/measure"
import { PRACTICE_TEXTS } from "../goals/texts"

import { DiaryHelp } from "./DiaryHelp"
import { BOX } from "./styles"

/** „Beim Üben“: geübte Scheiben gegen die übrigen, das Urteil mit Grund, was nicht zählt */
export function GoalPractice({ rule, practice }: { rule: GoalRule; practice: PracticeComparison }) {
  const view = practiceView(rule, practice)
  return (
    <section
      data-goal-practice
      aria-labelledby="goal-practice-title"
      className={`${BOX} grid gap-2.5`}
    >
      <div className="flex items-center gap-1.5">
        <h2 id="goal-practice-title" className="text-[15px] font-semibold">
          {PRACTICE_TEXTS.box}
        </h2>
        {view.tiles && <DiaryHelp id="goalJudgement" />}
      </div>
      {view.tiles && (
        <div className="grid grid-cols-2 gap-2">
          {view.tiles.map((tile) => (
            <div key={tile.label} className="grid gap-0.5 rounded-xl bg-surface-2 px-2.5 py-2">
              <span className="text-[12px] font-semibold text-muted-foreground">{tile.label}</span>
              <span className="font-display text-lg font-bold tabular-nums">{tile.value}</span>
              <span className="text-[12px] text-muted-foreground tabular-nums">{tile.sub}</span>
            </div>
          ))}
        </div>
      )}
      {view.verdict && (
        <p data-goal-practice-verdict className="text-sm font-semibold">
          {view.verdict}
        </p>
      )}
      {view.reason && <p className="text-sm text-foreground-2">{view.reason}</p>}
      {view.notCounting && (
        <p className="text-[12px] text-muted-foreground tabular-nums">{view.notCounting}</p>
      )}
    </section>
  )
}
