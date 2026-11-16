import { metricByKey } from "@vereinsheim/shot-core/metrics"
import { LG_10M } from "@vereinsheim/shot-core/targets"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { RouteLink } from "../nav/RouteLink"
import { CardReadout, cardKindText, deltaText } from "./CardReadout"
import type { PeriodLinkProps } from "./links"
import { centred, item, marksOf, miniViews, periodCard, TZ } from "./testSeason"

const metric = metricByKey("result.decimalMean")!
const raw = periodCard("k1", 2, [100, 102, 98], { kind: "competition" })
const card = item(raw)
const marks = marksOf([raw]).get("k1")!
const value = { id: "k1", atMs: card.startedAtMs, value: 10, n: 3 }
const point = { ...value, mean: 9.9, partial: false, band: { low: 9.6, high: 10.2 } }
const render = (props: Partial<Parameters<typeof CardReadout>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CardReadout, {
      card,
      marks,
      target: LG_10M,
      value,
      point,
      delta: { delta: 0.12, n: 5 },
      metric,
      timeZone: TZ,
      chosen: true,
      renderLink: (id: string, props: PeriodLinkProps) =>
        createElement(RouteLink, {
          route: {
            page: "card" as const,
            id,
            origin: null,
            selection: null,
            shot: null,
            scoring: "decimal" as const,
            anchor: null,
          },
          ...props,
        }),
      ...props,
    })
  )

describe("Ablesung einer Scheibe", () => {
  it("„?“ am Abstand zum Schnitt davor, nur mit `onHelp`", () => {
    expect(render({ onHelp: () => {} })).toMatch(
      /data-delta="true"[\s\S]*?<button type="button" aria-label="Erklärung: Abstand zum Schnitt davor" data-help="gegen-den-schnitt"/
    )
    expect(render()).not.toContain('data-help="gegen-den-schnitt"')
    // auch in ganzen Ringen (die Luftpistole rechnet so)
    expect(render({ onHelp: () => {}, metric: metricByKey("result.ringsMean")! })).toContain(
      'data-help="gegen-den-schnitt"'
    )
    // die Erklärung gilt dem Ø je Schuss; zeigt der Verlauf eine andere Kennzahl, kein „?“
    expect(render({ onHelp: () => {}, metric: metricByKey("group.sigma")! })).not.toContain(
      'data-help="gegen-den-schnitt"'
    )
  })

  it("gewählt: Datum, Art, Wert, Schusszahl, Abstand zum Schnitt davor, Formband, kleine Scheibe", () => {
    const html = render()
    expect(html).toContain("Gewählte Scheibe")
    expect(html).toContain("28.09.2026 · Wettkampf")
    expect(html).toMatch(/10,00<small[^>]*>Ringe<\/small>/)
    expect(html).toContain("3 Schuss")
    expect(html).toContain("+0,12 zum Schnitt der 5 Scheiben davor")
    expect(html).toContain('data-in-band="true"')
    expect(html).toMatch(/<svg viewBox=/)
    // „Scheibe öffnen“ ist ein Link auf die Adresse der Scheibe
    expect(html).toMatch(/<a href="\/cards\/[^"]+"[^>]*>Scheibe öffnen<\/a>/)
  })

  it("ohne Wahl die neueste; erste Scheibe ohne Schnitt; außerhalb des Bands; ohne Band nichts", () => {
    expect(render({ chosen: false })).toContain("Neueste Scheibe")
    expect(render({ delta: undefined })).toContain("erste Scheibe, kein Schnitt davor")
    const outside = render({ point: { ...point, band: { low: 10.1, high: 10.4 } } })
    expect(outside).toContain("liegt außerhalb des Formbands")
    expect(render({ point: { ...point, band: null } })).not.toContain("Formband")
  })

  it("ohne Lage der Platzhalter ohne Mitte, wie die kleinen Scheiben gemessener Scheiben; während die Lagen laden, ein leerer Platz", () => {
    const placeholder = render({ marks: [] })
    expect(placeholder).toMatch(
      /<svg viewBox="[^"]*" aria-hidden="true" data-mini-placeholder="true"/
    )
    expect(placeholder).not.toContain("<circle cx=")
    expect(placeholder).not.toContain("data-summary-center")
    const loading = render({ marks: null })
    expect(loading).not.toContain("ohne Lage")
    expect(loading).not.toMatch(/<svg viewBox=/)
    expect(loading).toMatch(
      /<span aria-hidden="true" data-marks-loading="true" class="[^"]*aspect-square/
    )
  })

  it("ohne Wert ein Strich, kein Abstand", () => {
    const html = render({ value: null })
    expect(html).toContain("Ø je Schuss: ohne Wert")
    expect(html).not.toContain("data-delta")
  })

  it("gleich hoch für jede Scheibe: fehlt Abstand oder Formband, hält ein leerer Platzhalter die Zeile", () => {
    // Wechselt die Höhe mit der gewählten Scheibe, verschiebt der Browser die Seite (Verankerung an der Liste darunter):
    // Ein Punkt in „Lage über Zeit“ rutscht dann unter dem Finger weg
    const lines = (html: string) => (html.match(/<p\b/g) ?? []).length
    const full = lines(render())
    for (const props of [
      { value: null },
      { delta: undefined },
      { point: { ...point, band: null } },
      { point: null },
    ])
      expect(lines(render(props)), JSON.stringify(Object.keys(props))).toBe(full)
    const placeholder = render({ point: { ...point, band: null } })
    expect(placeholder).toContain('<p aria-hidden="true" data-readout-placeholder="true"> </p>')
  })

  it("Art und Abstand in Worten", () => {
    expect(cardKindText(item(periodCard("t", 1, [100])))).toBe("Training")
    expect(cardKindText(item(periodCard("p", 1, [100], { probe: true })))).toBe(
      "Training nur Probe"
    )
    expect(
      cardKindText(item(periodCard("w", 1, [100], { probe: true, kind: "competition" })))
    ).toBe("Wettkampf nur Probe")
    expect(deltaText({ delta: -0.05, n: 1 }, 2)).toBe("−0,05 zum Schnitt der Scheibe davor")
  })
})

describe("Ablesung einer Scheibe nur aus Probe", () => {
  it("die Schusszahl sagt, als was die Probe zählt: Training oder Wettkampf", () => {
    const probe = (kind: "training" | "competition") =>
      render({ card: item(periodCard("k1", 2, [100, 102, 98], { probe: true, kind })) })
    expect(probe("training")).toContain("3 Schuss (Probe als Training)")
    expect(probe("competition")).toContain("3 Schuss (Probe als Wettkampf)")
    expect(render()).toContain(">3 Schuss<")
  })
})

describe("Kompakte Ablesung auf dem Telefon", () => {
  const compact = (props: Partial<Parameters<typeof CardReadout>[0]> = {}) =>
    render({ compact: true, ...props })

  it("Titel mit „Scheibe öffnen“, Tag, Art und Schusszahl, Wert, Abstand und kleine Scheibe, ohne Formband", () => {
    const html = compact()
    expect(html).toContain("Gewählte Scheibe")
    expect(compact({ chosen: false })).toContain("Neueste Scheibe")
    expect(html).toMatch(/<a href="\/cards\/[^"]+"[^>]*>Scheibe öffnen<\/a>/)
    expect(html).toContain("28.09. · Wettkampf · 3 Schuss")
    expect(html).toMatch(/10,00<\/span><span[^>]*>Ringe<\/span>/)
    expect(html).toContain("+0,12 zum Schnitt davor")
    expect(html).toMatch(/<svg viewBox=/)
    expect(html).not.toContain("Formband")
    expect(compact({ delta: undefined })).toContain("erste Scheibe, kein Schnitt davor")
  })

  it("„?“ am Abstand wie rechts: mit `onHelp` beim Ø je Schuss, auch bei der ersten Scheibe", () => {
    expect(compact({ onHelp: () => {} })).toMatch(
      /zum Schnitt davor[\s\S]*?<button type="button" aria-label="Erklärung: Abstand zum Schnitt davor" data-help="gegen-den-schnitt"/
    )
    expect(compact()).not.toContain("data-help")
    expect(compact({ onHelp: () => {}, delta: undefined })).toContain(
      'data-help="gegen-den-schnitt"'
    )
    expect(compact({ onHelp: () => {}, metric: metricByKey("group.sigma")! })).not.toContain(
      "data-help"
    )
  })

  it("ohne Wert ein Strich, darunter die Kennzahl und in der festen Zeile der Grund", () => {
    const html = compact({ value: null, reason: "Einschießen zählt nicht" })
    expect(html).toMatch(/>–<\/span>/)
    expect(html).toMatch(/<p class="truncate text-muted-foreground">Ø je Schuss<\/p>/)
    expect(html).toMatch(
      /<p data-no-value="true" title="Einschießen zählt nicht" class="[^"]*\bh-6\b[^"]*">Einschießen zählt nicht<\/p>/
    )
    expect(html).not.toContain("data-delta")
    expect(compact({ value: null })).toContain(">ohne Wert</p>")
  })

  it("gleich hoch für jede Scheibe: dieselben Zeilen, jede einzeilig, Wert- und letzte Zeile fest hoch", () => {
    // Wechselt die Höhe mit der gewählten Scheibe, verschiebt der Browser die Seite, und ein Punkt im Verlauf rutscht
    // unter dem Finger weg; ein langer Grund ohne Wert bräche ohne `truncate` bei 360 px um
    const fixed = (html: string) => ({
      value: (html.match(/class="[^"]*\bh-7\b/g) ?? []).length,
      last: (html.match(/class="[^"]*\bh-6\b/g) ?? []).length,
      truncated: (html.match(/class="[^"]*\btruncate\b/g) ?? []).length,
      lines: (html.match(/<p\b/g) ?? []).length,
    })
    const full = fixed(compact({ onHelp: () => {} }))
    expect(full).toEqual({ value: 1, last: 1, truncated: 2, lines: 4 })
    for (const props of [
      { value: null },
      { value: null, reason: "zu wenige Schüsse mit Lage je Schuss für diese Kennzahl" },
      { delta: undefined },
      { point: null },
      { marks: null },
    ]) {
      const html = compact({ onHelp: () => {}, ...props })
      expect(fixed(html), JSON.stringify(props)).toEqual(full)
    }
  })
})

describe("Kleine Scheibe der Ablesung", () => {
  it("steht um die Mitte, der Spiegel so groß wie überall", () => {
    const tiles = miniViews(render())
    // Luftgewehr, Treffer auf 0 bis 0,2 mm: 15,25 · 1,6 · 2 = 48,8
    expect(tiles).toHaveLength(1)
    expect(tiles.every(centred)).toBe(true)
    expect(Math.abs(tiles[0].w - 48.8)).toBeLessThan(0.001)
  })
})
