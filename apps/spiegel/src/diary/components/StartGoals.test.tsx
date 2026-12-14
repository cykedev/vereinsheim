import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { GoalRowModel } from "../goals/row-text"
import { StartGoals } from "./StartGoals"

const row = (id: string, extra: Partial<GoalRowModel> = {}): GoalRowModel => ({
  id,
  title: `Ziel ${id}`,
  meta: "LG · noch 3 Monate",
  stand: "12 von 40 Scheiben ab 355",
  recent: "zuletzt 5 von 10",
  dots: [true, false, true, false, true, false, true, false, false, true],
  state: null,
  ...extra,
})

const render = (props: Parameters<typeof StartGoals>[0]) =>
  renderToStaticMarkup(h(StartGoals, props))

describe("Kasten „Deine Ziele“", () => {
  it("die Frage oben führt zu „Hat es geklappt?“ auf der Seite des Ziels, danach die Ziele als Links", () => {
    const html = render({
      ask: { id: "old", text: "„Saison“ ist am 30.11.2026 zu Ende gegangen." },
      rows: [row("a"), row("b", { recent: null, dots: null }), row("c")],
      more: 1,
    })
    expect(html).toContain('href="/diary/goals/old#goal-outcome"')
    expect(html.indexOf("Hat es geklappt?")).toBeLessThan(html.indexOf("Ziel a"))
    expect(html.match(/data-start-goal="[abc]"/g)).toEqual([
      'data-start-goal="a"',
      'data-start-goal="b"',
      'data-start-goal="c"',
    ])
    expect(html).toContain('href="/diary/goals/b"')
    expect(html).toContain("Alle Ziele (1 mehr)")
    expect(html).toContain("12 von 40 Scheiben ab 355<span")
    expect(html).toContain(" · zuletzt 5 von 10")
  })

  it("zehn Punkte je Zeile mit Punkten: erreicht voll in der Farbe der App, sonst ein leiser Ring; ohne Punkte keine", () => {
    const html = render({ ask: null, rows: [row("a"), row("b", { dots: null })], more: 0 })
    expect(html.match(/data-goal-dots/g)).toHaveLength(1)
    expect(html.match(/size-2 rounded-full bg-primary/g)).toHaveLength(5)
    expect(html.match(/size-2 rounded-full ring-\[1\.5px\] ring-quiet ring-inset/g)).toHaveLength(5)
    expect(html).not.toContain("bg-quiet")
    expect(html).toContain(">Alle Ziele<")
    expect(html).not.toContain("Hat es geklappt?")
  })
})
