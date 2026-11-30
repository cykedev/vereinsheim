import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { MetricShot } from "@vereinsheim/shot-core/metrics"
import { projectCard } from "@vereinsheim/shot-core/projection"
import type { OwnPattern } from "@vereinsheim/shot-ui/period/ownPattern"
import { startModel } from "@vereinsheim/shot-ui/start/model"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/",
}))
vi.mock("@/lib/scoring-actions", () => ({ setFamilyScoring: async () => ({ success: true }) }))

const { StartScreen, waitingText } = await import("./StartScreen")

const NOW = Date.UTC(2026, 9, 17, 18)
const CONTEXT = { timeZone: "Europe/Berlin", nowMs: NOW, named: [] }

const render = (waiting: number) =>
  renderToStaticMarkup(
    createElement(StartScreen, {
      model: { day: null, blocks: [], form: null },
      marks: {},
      families: [],
      context: CONTEXT,
      open: [],
      waiting,
    })
  )

describe("Start: Scheiben, deren Disziplin wartet", () => {
  it("kein Hinweis ohne wartende, Einzahl und Mehrzahl", () => {
    expect(render(0)).not.toContain("data-waiting-discipline")
    expect(render(1)).toContain(
      "Eine Scheibe wartet darauf, dass ein Admin ihre Disziplin einordnet. Danach erscheint sie hier von selbst."
    )
    expect(render(3)).toContain(
      "3 Scheiben warten darauf, dass ein Admin ihre Disziplin einordnet. Danach erscheinen sie hier von selbst."
    )
    expect(waitingText(0)).toBeNull()
  })
})

describe("Start: „Dein Muster“", () => {
  const shots: MetricShot[] = [101, 98, 95, 104].map((tenths, i) => ({
    seq: i + 1,
    xUm: 300 * i,
    yUm: 0,
    decimalTenths: tenths,
    ring: Math.floor(tenths / 10),
    innerTen: false,
    firedAtMs: NOW - 3_600_000 + i * 50_000,
    kind: "match",
    series: 1,
  }))
  const model = startModel({
    cards: [
      {
        card: projectCard({
          id: "c1",
          startedAtMs: NOW - 3_600_000,
          kind: "training",
          complete: true,
          shots,
        }),
        family: "lp-freihand",
      },
    ],
    ...CONTEXT,
    scoringOf: () => "decimal",
    family: "lp-freihand",
  })
  const own: OwnPattern = {
    sentences: [
      {
        lead: "Die Ringe hängen an der Streuung.",
        more: "Auf 40 Schuss fehlen dir im Schnitt 51,3 Ringe. Sie gehen auf die Streuung, ein Versatz ist nicht belegt.",
      },
    ],
    headline: "Die Ringe hängen an der Streuung.",
    reason: null,
    basis: "Über 12 Scheiben mit Lage je Schuss, zusammen 480 Schuss.",
  }
  const start = (pattern: { family: string; own: OwnPattern } | null) =>
    renderToStaticMarkup(
      createElement(StartScreen, {
        model,
        marks: {},
        families: [{ value: "lp-freihand", label: "Luftpistole", targetId: "lp-10m" }],
        context: CONTEXT,
        open: [],
        pattern,
      })
    )

  it("die Karte nach dem Abend: für welche Familie und welchen Zeitraum, mit „?“ und dem Weg in den Fortschritt", () => {
    const html = start({ family: "lp-freihand", own })
    expect(html).toContain('data-own-pattern="ready"')
    expect(html).toMatch(/<p class="[^"]*">Luftpistole · letzte 90 Tage<\/p>/)
    expect(html).toContain("Die Ringe hängen an der Streuung.")
    expect(html.match(/data-help="dein-muster"/g)).toHaveLength(1)
    // die letzten 90 Tage wie die Karte, das Trefferbild als Hauptbild
    expect(html).toMatch(
      /<a href="\/progress\?family=lp-freihand&amp;show=target"[^>]*data-own-pattern-link="Im Fortschritt ansehen"/
    )
    // im DOM nach dem Abend und vor der Form
    expect(html.indexOf("data-evening-block")).toBeLessThan(html.indexOf("data-own-pattern="))
    expect(html.indexOf("data-own-pattern=")).toBeLessThan(html.indexOf("data-form-line"))
  })

  it("ohne Muster keine Karte", () => {
    expect(start(null)).not.toContain("data-own-pattern")
  })
})
