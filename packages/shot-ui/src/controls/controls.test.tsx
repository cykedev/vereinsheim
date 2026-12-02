import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { KindChip } from "./KindChip"
import { ScoringChip } from "./ScoringChip"
import { SHEET_CHIP, SWITCH_CHIP } from "./SwitchChip"

/** die Klassen eines Chips im Markup, wie im Quelltext (ohne `&amp;`) */
const classOf = (html: string) => (/class="([^"]*)"/.exec(html)?.[1] ?? "").replaceAll("&amp;", "&")

describe("KindChip: die Art als Wechsel-Chip in Worten", () => {
  const html = (kind: "training" | "competition") =>
    renderToStaticMarkup(createElement(KindChip, { kind, onChange: () => {} }))

  it("„Training“ oder „Wettkampf“ mit ⇄, Name mit Zustand und Wirkung", () => {
    const training = html("training")
    expect(training).toMatch(/^<button type="button"/)
    expect(training).toContain('aria-label="Art: Training, auf Wettkampf umstellen"')
    expect(training).toContain('title="Training"')
    expect(training).toMatch(/lucide-arrow-right-left[\s\S]*<\/svg>Training<\/button>$/)
    expect(training).toContain('data-kind-chip="" data-kind="training"')
    const competition = html("competition")
    expect(competition).toContain('aria-label="Art: Wettkampf, auf Training umstellen"')
    expect(competition).toMatch(/<\/svg>Wettkampf<\/button>$/)
    expect(competition).toContain('data-kind="competition"')
    // kein Pokal mehr, kein Zeichen, das sich nicht erklärt
    expect(training + competition).not.toMatch(/trophy|<mask/)
  })

  it("Gold nur beim Wettkampf: Fläche und Rahmen golden, der Text bleibt in seiner Farbe", () => {
    const competition = classOf(html("competition"))
    expect(competition).toContain("bg-gold-wash")
    expect(competition).toContain("border-gold-line")
    expect(competition).toContain("text-foreground")
    expect(competition).not.toMatch(/\btext-gold\b|border-line-strong|bg-card/)
    const training = classOf(html("training"))
    expect(training).not.toMatch(/gold/)
    expect(training).toContain("border-line-strong bg-card")
  })

  it("im selben Bau wie der Chip der Wertung", () => {
    const scoring = renderToStaticMarkup(
      createElement(ScoringChip, { scoring: "rings", onChange: () => {} })
    )
    for (const chip of [html("training"), html("competition"), scoring])
      expect(classOf(chip).startsWith(SWITCH_CHIP)).toBe(true)
  })
})

describe("ScoringChip: die Wertung als Wechsel-Chip in Worten", () => {
  const TEXTS = { rings: "Ø in ganzen Ringen", decimal: "Ø in Zehnteln" } as const
  const html = (scoring: "rings" | "decimal") =>
    renderToStaticMarkup(
      createElement(ScoringChip, {
        scoring,
        texts: TEXTS,
        label: "Wertung für Ø und Abstand",
        onChange: () => {},
      })
    )
  /** neben einer Zahl: ohne eigene Texte und ohne eigenen Namen */
  const plain = (props: Partial<Parameters<typeof ScoringChip>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(ScoringChip, { scoring: "decimal", onChange: () => {}, ...props })
    )

  it("in Worten mit Bezug, ⇄ davor, Name mit Zustand und Wirkung", () => {
    const rings = html("rings")
    expect(rings).toMatch(/^<button type="button"/)
    expect(rings).toContain(
      'aria-label="Wertung für Ø und Abstand: ganze Ringe, auf Zehntel umstellen"'
    )
    expect(rings).toMatch(/lucide-arrow-right-left[\s\S]*<\/svg>Ø in ganzen Ringen<\/button>$/)
    expect(rings).toContain('data-scoring="rings"')
    expect(html("decimal")).toContain(">Ø in Zehnteln</button>")
    expect(html("decimal")).toContain(
      'aria-label="Wertung für Ø und Abstand: Zehntel, auf ganze Ringe umstellen"'
    )
  })

  it("neben einer Zahl kurz wie die Spalten der Liste: „Ganze“, „Zehntel“; Name und Tooltip voll", () => {
    const decimal = plain()
    expect(decimal).toMatch(/<\/svg>Zehntel<\/button>$/)
    expect(decimal).toContain('aria-label="Wertung: Zehntel, auf ganze Ringe umstellen"')
    expect(decimal).toContain('title="Zehntel"')
    expect(decimal).toContain('data-scoring="decimal"')
    expect(decimal).toContain("data-scoring-chip")
    const rings = plain({ scoring: "rings" })
    expect(rings).toMatch(/<\/svg>Ganze<\/button>$/)
    expect(rings).toContain('aria-label="Wertung: ganze Ringe, auf Zehntel umstellen"')
    expect(rings).toContain('title="Ganze Ringe"')
    // kein Zeichen, das sich nicht erklärt: weder eine 1 noch ein Bruch
    expect(rings).not.toMatch(/>1<|1\/10|diagonal-fractions/)
    expect(decimal).not.toMatch(/>1<|1\/10|diagonal-fractions/)
  })

  it("die amtliche nennt sich so, gezeigt im Zustand, sonst in der Wirkung; ein eigener Name für einen Teil der Seite", () => {
    expect(plain({ scoring: "rings", official: "rings" })).toContain(
      'aria-label="Wertung: ganze Ringe, amtlich, auf Zehntel umstellen"'
    )
    expect(plain({ scoring: "rings", official: "rings" })).toContain('title="Ganze Ringe, amtlich"')
    expect(plain({ scoring: "decimal", official: "rings" })).toContain(
      'aria-label="Wertung: Zehntel, auf ganze Ringe (amtlich) umstellen"'
    )
    expect(plain({ scoring: "decimal", official: "rings" })).toContain('title="Zehntel"')
    // ohne amtliche Wertung nennt der Name keine
    expect(plain()).not.toContain("amtlich")
    expect(plain({ label: "Wertung für Ø (Luftgewehr)" })).toContain(
      'aria-label="Wertung für Ø (Luftgewehr): Zehntel, auf ganze Ringe umstellen"'
    )
    // der Tooltip nennt die Wertung, auch wenn der Chip sie mit Bezug zeigt
    expect(html("rings")).toContain('title="Ganze Ringe"')
  })

  it("so groß wie der Chip „Filter“, neutral umrandet (der blaue öffnet ein Blatt), bricht nicht um", () => {
    const rings = classOf(html("rings")).split(" ")
    for (const token of [
      "rounded-full",
      "border",
      "border-line-strong",
      "bg-card",
      "px-3",
      "py-1.5",
      "text-[13px]",
      "leading-tight",
      "font-semibold",
    ])
      expect(rings, token).toContain(token)
    expect(rings).toContain("whitespace-nowrap")
    expect(rings).not.toContain("border-primary")
  })
})

describe("SHEET_CHIP: der Chip, der ein Blatt öffnet", () => {
  it("so groß wie der Wechsel-Chip, blau umrandet und getönt", () => {
    const sheet = SHEET_CHIP.split(" ")
    const sizes = [
      "rounded-full",
      "border",
      "px-3",
      "py-1.5",
      "text-[13px]",
      "leading-tight",
      "font-semibold",
    ]
    for (const token of sizes) {
      expect(sheet, token).toContain(token)
      expect(SWITCH_CHIP.split(" "), token).toContain(token)
    }
    expect(sheet).toContain("border-primary")
    expect(sheet).toContain("bg-accent-wash")
  })
})
