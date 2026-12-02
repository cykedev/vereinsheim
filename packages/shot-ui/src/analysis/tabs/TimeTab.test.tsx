import {
  cardTrend,
  fatigue,
  movingAverage,
  mpiPath,
  pauseRecovery,
  rhythmProfile,
  seriesCurve,
  seriesSigma,
  tempoSpread,
} from "@vereinsheim/shot-core/analysis"
import { computeMetric, inScoring, metricByKey } from "@vereinsheim/shot-core/metrics"
import { describe, expect, it } from "vitest"

import { durationText, formatSigned, formatValue, percentText } from "../../format"
import { fortyCard, withSighterAfter } from "../testCard"
import { cardHtml, cardText, renderTab } from "../testPanel"
import { pauseRuleText } from "./TimeTab"

const BASE = fortyCard().filter((s) => s.kind === "match")
const all = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((m) => m[1])

describe("was als Pause gilt, nach der Grundlage der Schwelle", () => {
  it("Takt, Mindestminute, feste Grenze, zu wenige Abstände", () => {
    expect(pauseRuleText({ thresholdMs: 80_000, typicalMs: 40_000, basis: "takt" })).toBe(
      "Als Pause gilt ein Abstand über 1:20 min: das Doppelte deines üblichen Abstands von 40,0 s."
    )
    expect(pauseRuleText({ thresholdMs: 60_000, typicalMs: 20_000, basis: "mindestens" })).toBe(
      "Als Pause gilt ein Abstand über 1:00 min: Das Doppelte deines üblichen Abstands von 20,0 s wäre kürzer, eine Pause dauert aber mindestens 1:00 min."
    )
    expect(pauseRuleText({ thresholdMs: 180_000, typicalMs: 90_000, basis: "hoechstens" })).toBe(
      "Als Pause gilt ein Abstand über 3:00 min: Dein üblicher Abstand von 90,0 s ist lang. Über 3:00 min ist es immer eine Pause."
    )
    expect(pauseRuleText({ thresholdMs: 180_000, typicalMs: null, basis: "fest" })).toBe(
      "Als Pause gilt ein Abstand über 3:00 min: Deinen üblichen Abstand gibt es erst ab 5 Abständen."
    )
  })
})

describe("Reiter Zeit und Verlauf, Diagramme", () => {
  const html = renderTab("time")

  it("Verlauf: ein Punkt je Schuss mit Wert, Schnitt erst gestrichelt, dann voll", () => {
    const avg = movingAverage(BASE, "decimal", 10)
    const card = cardHtml(html, "verlauf-und-trend")
    expect(all(card, /data-course-point="(\d+)"/g).map(Number)).toEqual(avg.map((p) => p.number))
    expect(card).toContain('data-average="partial"')
    expect(card).toContain('data-average="full"')
    expect(card).toMatch(/data-average="partial"[^>]*stroke-dasharray="4 4"/)
  })

  it("Verlauf je Schuss auch in ganzen Ringen in Zehnteln, mit gleitendem Schnitt", () => {
    const rings = cardHtml(renderTab("time", { scoring: "rings" }), "verlauf-und-trend")
    const decimal = cardHtml(html, "verlauf-und-trend")
    // Diagramm und Tabelle der Werte gleich, nur die Zahl des Trends folgt der Wertung wie in den Beobachtungen
    const chart = (card: string) => card.slice(0, card.indexOf("Trend:"))
    expect(chart(rings)).toBe(chart(decimal))
    expect(rings).toMatch(/<td[^>]*>\d+,\d<\/td>/)
    const trend = cardTrend(BASE, "rings")!
    expect(cardText(renderTab("time", { scoring: "rings" }), "verlauf-und-trend")).toContain(
      `Trend: Wert je Schuss ${formatSigned(trend.perTenShots, 2)} Ringe`
    )
    // ohne Zehntel (SF-18) in ganzen Ringen statt ohne Verlauf
    const tenthless = BASE.map((s) => ({ ...s, decimalTenths: null }))
    const card = cardHtml(renderTab("time", { shots: tenthless }), "verlauf-und-trend")
    expect(all(card, /data-course-point="(\d+)"/g).length).toBe(BASE.length)
  })

  it("Verlauf: Trenner zwischen den Serien und eine Linie je Pause", () => {
    const card = cardHtml(html, "verlauf-und-trend")
    expect(all(card, /data-series-separator="(\d+)"/g).map(Number)).toEqual([10, 20, 30])
    const recovery = pauseRecovery(BASE, "decimal")!
    expect(all(card, /data-pause-line="(\d+)"/g).map(Number)).toEqual(
      recovery.effects.map((e) => e.afterShot)
    )
    expect(recovery.effects.map((e) => e.afterShot)).toEqual([21])
    expect(card).toMatch(/data-pause-line="21"[^>]*stroke="var\(--warning\)"/)
  })

  it("Verlauf: der Trend-Satz aus dem Fachkern, breite Karte", () => {
    const trend = cardTrend(BASE, "decimal")!
    expect(cardText(html, "verlauf-und-trend")).toContain(
      `Trend: Wert je Schuss ${formatSigned(trend.perTenShots, 2)} Ringe alle zehn Schuss (je Zehnerserie ${formatSigned(trend.perTenShots * 10, 1)} Ringe), ${trend.clear ? `klar ${trend.direction === "up" ? "steigend" : "fallend"}` : "nicht klar"}`
    )
    expect(html).toMatch(/data-card="verlauf-und-trend" data-wide="true"/)
    expect(html).toMatch(/data-card="rhythmus" data-wide="true"/)
  })

  it("Rhythmus: eine Säule je Abstand, die Pause markiert und beschriftet", () => {
    const profile = rhythmProfile(BASE, 5)
    const timed = profile.filter((p) => p.intervalMs !== null)
    const card = cardHtml(html, "rhythmus")
    expect(all(card, /data-interval="(\d+)"/g).map(Number)).toEqual(timed.map((p) => p.number))
    const pauses = timed.filter((p) => p.pause)
    expect(pauses.map((p) => p.number)).toEqual([21])
    expect(all(card, /data-interval="(\d+)" data-pause="true"/g).map(Number)).toEqual(
      pauses.map((p) => p.number)
    )
    for (const p of pauses)
      expect(cardText(html, "rhythmus")).toContain(durationText(p.intervalMs!))
    expect(card).toContain('data-median="true"')
  })

  it("eine späte Probe in der Pause vor Schuss 21 verdeckt die Pause nicht (SF-04)", () => {
    const card = fortyCard()
    const twenty = card.filter((s) => s.kind === "match")[19]
    const shots = withSighterAfter(card, 20, (twenty.firedAtMs as number) + 200_000)
    const html = renderTab("time", { shots })
    const verlauf = cardHtml(html, "verlauf-und-trend")
    expect(all(verlauf, /data-pause-line="(\d+)"/g).map(Number)).toEqual([21])
    const rhythmus = cardHtml(html, "rhythmus")
    expect(all(rhythmus, /data-interval="(\d+)" data-pause="true"/g).map(Number)).toEqual([21])
    expect(cardText(html, "pausen")).toContain("Vor Schuss 21")
  })

  it("eine späte Probe mitten im Takt ist keine Lücke: Median und Tempo-Streuung (SF-04)", () => {
    // nach Wertungsschuss 7: Median und Anteil der Streuung unterscheiden sich mit und ohne Karte
    const shots = withSighterAfter(fortyCard(), 7)
    const base = shots.filter((s) => s.kind === "match")
    const median = metricByKey("time.intervalMedian")!
    const withCard = formatValue(computeMetric(median, base, shots)!, 0)
    expect(withCard).not.toBe(formatValue(computeMetric(median, base)!, 0))
    const relative = percentText(tempoSpread(base, shots)!.relative!)
    expect(relative).not.toBe(percentText(tempoSpread(base)!.relative!))
    const text = cardText(renderTab("time", { shots }), "tempo-und-dauer")
    expect(text).toContain(`${withCard} s`)
    expect(text).toContain(`(${relative} vom Median)`)
  })

  it("wenige Schüsse oder ohne Zeit: der Grund statt eines Diagramms", () => {
    const one = renderTab("time", { shots: BASE.slice(0, 1) })
    expect(cardText(one, "verlauf-und-trend")).toContain("ab 2 Schuss")
    const timeless = BASE.map((s) => ({ ...s, firedAtMs: null }))
    expect(cardText(renderTab("time", { shots: timeless }), "rhythmus")).toContain(
      "ab 3 Schuss mit Zeit"
    )
    const short = renderTab("time", { shots: BASE.slice(0, 5) })
    expect(cardText(short, "verlauf-und-trend")).toContain("Einen Trend gibt es ab 10 Schuss.")
  })
})

describe("Reiter Zeit und Verlauf, Karten", () => {
  const html = renderTab("time")

  it("Tempo und Dauer aus dem Fachkern", () => {
    const pace = tempoSpread(BASE)!
    const duration = computeMetric(inScoring(metricByKey("time.duration")!, "decimal"), BASE)!
    const text = cardText(html, "tempo-und-dauer")
    expect(text).toContain(`Tempo (Median) ${formatValue(pace.medianMs / 1000, 0)} s`)
    expect(text).toContain(
      `Mittlere Hälfte (IQR) ${formatValue(pace.iqrMs / 1000, 0)} s (${percentText(pace.relative!)} vom Median)`
    )
    expect(text).toContain(`Dauer ${durationText(duration * 1000)}`)
  })

  it("Tempo ab 3 Schuss mit Zeit wie die Kachel, die Streuung ab 4", () => {
    const three = renderTab("time", { shots: BASE.slice(0, 3) })
    expect(tempoSpread(BASE.slice(0, 3))).toBeNull()
    const median = computeMetric(metricByKey("time.intervalMedian")!, BASE.slice(0, 3))!
    expect(cardText(three, "tempo-und-dauer")).toContain(
      `Tempo (Median) ${formatValue(median, 0)} s`
    )
    expect(cardText(three, "tempo-und-dauer")).toContain(
      "Mittlere Hälfte (IQR) – ab 4 Schuss mit Zeit"
    )
    const timeless = BASE.map((s) => ({ ...s, firedAtMs: null }))
    expect(cardText(renderTab("time", { shots: timeless }), "tempo-und-dauer")).toContain(
      "ab 4 Schuss mit Zeit"
    )
  })

  it("Pausen: je Pause Dauer und Wirkung danach", () => {
    const recovery = pauseRecovery(BASE, "decimal")!
    const profile = rhythmProfile(BASE)
    const text = cardText(html, "pausen")
    expect(text).toContain(
      `Pausen ${recovery.pauses} · zusammen ${durationText(recovery.totalPauseMs)}`
    )
    for (const e of recovery.effects) {
      const interval = profile.find((p) => p.number === e.afterShot)!.intervalMs!
      // je Schuss und gegen die übrigen, nicht gegen die ganze Scheibe
      expect(text).toContain(
        `Vor Schuss ${e.afterShot} ${durationText(interval)} Pause · danach Ø ${formatSigned(e.deltaRings!, 2)} Ringe je Schuss`
      )
    }
    expect(text).toContain(
      "„Danach“: Ø der bis zu drei Schüsse nach der Pause gegen den Ø deiner übrigen Schüsse."
    )
    const one = renderTab("time", { shots: BASE.slice(0, 1) })
    expect(cardText(one, "pausen")).toContain("ab 2 Schuss mit Zeit")
    // die Schwelle der Karte steht dabei, mit und ohne Pause: Median 55,6 s, doppelt 111 s
    expect(text).toContain(
      "Als Pause gilt ein Abstand über 1:51 min: das Doppelte deines üblichen Abstands von 55,6 s."
    )
    // die ersten 20: Median 52,9 s, doppelt 106 s, keine Pause
    const calm = renderTab("time", { shots: BASE.slice(0, 20) })
    expect(cardText(calm, "pausen")).toContain("Keine Pause: kein Abstand über 1:46 min.")
    expect(cardText(calm, "pausen")).toContain(
      "Als Pause gilt ein Abstand über 1:46 min: das Doppelte deines üblichen Abstands von 52,9 s."
    )
  })

  it("Ermüdung erst ab 20 Wertungsschüssen", () => {
    const tired = fatigue(BASE, "decimal")!
    const text = cardText(html, "ermuedung")
    expect(text).toContain(`Erste zehn Ø ${formatValue(tired.firstMeanRings, 2)}`)
    expect(text).toContain(`Letzte zehn Ø ${formatValue(tired.lastMeanRings, 2)}`)
    // der Unterschied ist je Schuss; zehn Schuss verlieren das Zehnfache
    expect(text).toContain(
      `Unterschied je Schuss ${formatSigned(tired.deltaRings, 2)} Ringe (zehn Schuss: ${formatSigned(tired.deltaRings * 10, 1)} Ringe)`
    )
    expect(text).toContain(`R50 letzte gegen erste ${formatSigned(tired.deltaR50Um! / 1000, 2)} mm`)
    expect(cardText(renderTab("time", { shots: BASE.slice(0, 19) }), "ermuedung")).toContain(
      "ab 20 Wertungsschüssen"
    )
  })

  it("Serien im Vergleich: eine Zeile je Serie mit Ergebnis, Streuung und Versatz", () => {
    const series = seriesCurve(BASE, "decimal")
    const spreads = seriesSigma(BASE)
    const path = mpiPath(BASE)
    const card = cardHtml(html, "serien-im-vergleich")
    const rows = [...card.matchAll(/<tr data-series-row="(\d+)"[^>]*>(.*?)<\/tr>/g)]
    expect(rows.map((m) => Number(m[1]))).toEqual(series.map((p) => p.series))
    for (const [i, p] of series.entries()) {
      const cells = [...rows[i][2].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) =>
        m[1].replace(/<[^>]+>/g, "")
      )
      const sigma = spreads.find((q) => q.series === p.series)!.sigmaMm
      const offset = path.find((q) => q.series === p.series)!.offsetUm
      expect(cells).toEqual([
        `S${p.series} (${p.shots})`,
        formatValue(p.total!, 1),
        sigma === null ? "–" : formatValue(sigma, 1),
        formatValue(offset / 1000, 2),
      ])
    }
    // schmal: mit Tempo, Pausen und Ermüdung zwei volle Zeilen im Raster
    expect(html).not.toMatch(/data-card="serien-im-vergleich" data-wide/)
  })

  it("Ermüdung mit Urteil: klar schwächer oder kann Zufall sein", () => {
    // die letzten zehn Werte je 1,6 Ringe unter den ersten: klar schwächer
    const tiring = BASE.map((s, i) =>
      i < 10
        ? { ...s, decimalTenths: 100, ring: 10 }
        : i >= 30
          ? { ...s, decimalTenths: 84, ring: 8 }
          : s
    )
    const clear = cardHtml(renderTab("time", { shots: tiring }), "ermuedung")
    expect(clear).toMatch(/data-verdict="warn"[^>]*>klar schwächer</)
    const plain = cardHtml(html, "ermuedung")
    expect(plain).toMatch(/data-verdict="none"[^>]*>kann Zufall sein</)
    expect(cardText(html, "ermuedung")).toContain(
      "„Klar“ heißt: Reiner Zufall brächte einen so großen Unterschied nur in 5 von 100 Fällen. Das Urteil gilt für den Wert, nicht für die Gruppe."
    )
    // genau im Schnitt der ersten zehn: kein Etikett
    const even = BASE.map((s, i) =>
      i < 10 || i >= 30 ? { ...s, decimalTenths: 100, ring: 10 } : s
    )
    expect(cardHtml(renderTab("time", { shots: even }), "ermuedung")).not.toContain("data-verdict")
  })

  it("Pausen und Ermüdung ohne Verweis auf andere Scheiben oder Abende", () => {
    expect(cardText(html, "pausen")).toContain(
      "„Danach“: Ø der bis zu drei Schüsse nach der Pause gegen den Ø deiner übrigen Schüsse. „Klar“ heißt: Reiner Zufall brächte einen so großen Unterschied nur in 5 von 100 Fällen."
    )
    for (const key of ["pausen", "ermuedung"]) {
      const text = cardText(html, key)
      expect(text).not.toMatch(/mehrere(n)? Scheiben|über Abende|Drei Schuss sind zu wenig|;/)
    }
  })

  it("Pausen mit Urteil je Zeile, bei zwei Pausen die strengere Grenze", () => {
    // die übrigen Werte ein Kreis um 10,0, Schuss 21 bis 23 nach der Pause (240 s vor Schuss 21) mit `after`
    const CYCLE = [100, 97, 103, 99, 101, 96, 104, 98, 102]
    const paused = (after: readonly number[], second = false) =>
      BASE.map((s, i) => {
        const tenths =
          i >= 20 && i <= 22 ? after[i - 20] : CYCLE[(i < 20 ? i : i - 3) % CYCLE.length]
        const firedAtMs = second && i >= 30 ? (s.firedAtMs as number) + 300_000 : s.firedAtMs
        return { ...s, decimalTenths: tenths, ring: Math.floor(tenths / 10), firedAtMs }
      })
    const row = (html: string) => cardHtml(html, "pausen")
    expect(row(renderTab("time", { shots: paused([70, 70, 70]) }))).toMatch(
      /data-verdict="warn"[^>]*>klar schwächer</
    )
    expect(row(renderTab("time", { shots: paused([109, 109, 109]) }))).toMatch(
      /data-verdict="ok"[^>]*>klar stärker</
    )
    const plain = row(renderTab("time", { shots: paused([99, 101, 102]) }))
    expect(plain).toMatch(/data-verdict="none"[^>]*>kann Zufall sein</)
    expect(plain).not.toContain("Grenze strenger")
    // genau im Schnitt: kein Etikett
    expect(row(renderTab("time", { shots: paused([99, 100, 101]) }))).not.toContain("data-verdict")
    const two = cardText(renderTab("time", { shots: paused([99, 101, 102], true) }), "pausen")
    expect(two).toContain(
      "Bei 2 Pausen ist die Grenze strenger. Sonst wäre leicht eine davon zufällig „klar“."
    )
    expect(
      cardHtml(renderTab("time", { shots: paused([99, 101, 102], true) }), "pausen").match(
        /data-verdict=/g
      )
    ).toHaveLength(2)
  })
})
