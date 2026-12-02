import { describe, expect, it } from "vitest"

import { shiftedSpan, shotFingerprint, withoutExcluded, type ShotInput } from "../db/cards"
import { shotChoices } from "./rules"

const START = Date.UTC(2026, 11, 1, 19, 4)

/** ein Schuss im Takt von 40 s; `atMs` setzt die Zeit selbst */
function shot(seq: number, stellung = 0, atMs?: number): ShotInput {
  return {
    seq,
    stellung,
    treffer: seq,
    series: stellung === 0 ? null : Math.ceil(seq / 10),
    xUm: seq * 100,
    yUm: -seq * 50,
    ring: 9,
    decimalTenths: 95,
    distanceTenthsUm: 1000,
    innerTen: false,
    displayMode: 1,
    firedAtMs: atMs ?? START + seq * 40_000,
    flags: [],
  }
}

/** 40 eigene Probeschüsse, dann 15 Minuten Pause und zwei fremde */
function evening(): ShotInput[] {
  const own = Array.from({ length: 40 }, (_, i) => shot(i + 1))
  const last = own[39].firedAtMs as number
  return [...own, shot(41, 0, last + 15 * 60_000), shot(42, 0, last + 15 * 60_000 + 38_000)]
}

describe("withoutExcluded", () => {
  it("trennt nach dem Fingerabdruck, nicht nach der Nummer", () => {
    const shots = evening()
    const foreign = shots.slice(40).map(shotFingerprint)
    const { kept, out } = withoutExcluded(shots, foreign)
    expect(kept.map((s) => s.seq)).toEqual(shots.slice(0, 40).map((s) => s.seq))
    expect(out.map((s) => s.seq)).toEqual([41, 42])
    // dieselbe Lage und Zeit unter anderer Nummer (nachgerückt, SF-22) bleibt draußen
    const moved = { ...shots[41], seq: 7, treffer: 7 }
    expect(withoutExcluded([moved], foreign).out).toHaveLength(1)
  })

  it("ohne herausgenommene bleibt alles", () => {
    const shots = evening()
    expect(withoutExcluded(shots, []).kept).toHaveLength(42)
  })
})

describe("shiftedSpan", () => {
  const shots = evening()
  // der Adapter hat 2 s Ausgleich der Uhr eingerechnet
  const span = {
    startedAtMs: (shots[0].firedAtMs as number) + 2000,
    endedAtMs: (shots[41].firedAtMs as number) + 2000,
  }

  it("das Ende rückt auf den letzten übrigen Schuss, der Ausgleich bleibt", () => {
    const next = shiftedSpan(span, shots, shots.slice(0, 40))
    expect(next.startedAtMs).toBe(span.startedAtMs)
    expect(next.endedAtMs).toBe((shots[39].firedAtMs as number) + 2000)
  })

  it("fehlt der erste Schuss, beginnt die Scheibe später", () => {
    const next = shiftedSpan(span, shots, shots.slice(1))
    expect(next.startedAtMs).toBe((shots[1].firedAtMs as number) + 2000)
    expect(next.endedAtMs).toBe(span.endedAtMs)
  })

  it("wieder aufgenommen rückt sie zurück", () => {
    const short = shiftedSpan(span, shots, shots.slice(0, 40))
    expect(shiftedSpan(short, shots.slice(0, 40), shots)).toEqual(span)
  })

  it("ein Schuss mit falscher Uhr verschiebt nichts, wie beim Adapter (SF-30)", () => {
    const jumped = [shot(0, 0, Date.UTC(2009, 0, 1, 12)), ...shots]
    // der Adapter rechnet den Beginn ohne den Sprung der Uhr
    const next = shiftedSpan(span, jumped, shots)
    expect(next).toEqual(span)
    expect(shiftedSpan(span, shots, jumped)).toEqual(span)
  })

  it("ohne Zeiten bleibt die Spanne", () => {
    const timeless = shots.map((s) => ({ ...s, firedAtMs: null }))
    expect(shiftedSpan(span, timeless, timeless.slice(0, 40))).toEqual(span)
    expect(
      shiftedSpan({ ...span, endedAtMs: null }, shots, shots.slice(0, 40)).endedAtMs
    ).toBeNull()
  })
})

describe("shotChoices", () => {
  it("alle Schüsse samt herausgenommenen, mit den Nummern der Seite und der Pause davor", () => {
    const shots = evening()
    const choices = shotChoices(shots.slice(0, 40), shots.slice(40))
    expect(choices).toHaveLength(42)
    expect(choices.map((c) => c.number)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1))
    expect(choices.filter((c) => c.out).map((c) => c.number)).toEqual([41, 42])
    // die Pause steht nur vor Schuss 41, im Takt keine
    const paused = choices.filter((c) => c.pauseBeforeMs !== null)
    expect(paused.map((c) => c.number)).toEqual([41])
    expect(paused[0].pauseBeforeMs).toBe(15 * 60_000)
    expect(choices[40].fingerprint).toBe(shotFingerprint(shots[40]))
  })

  it("in Abgabefolge, gleich wie die Liste übergeben wird", () => {
    const shots = evening()
    const choices = shotChoices([...shots.slice(0, 40)].reverse(), shots.slice(40))
    expect(choices.map((c) => c.number)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1))
  })

  it("mit Wertung wie die Seite: Probe neben Wertung steht nicht im Blatt", () => {
    const probe = [shot(1, 0), shot(2, 0)]
    const match = Array.from({ length: 5 }, (_, i) => ({ ...shot(i + 3, 1), treffer: i + 1 }))
    const choices = shotChoices([...probe, ...match], [])
    expect(choices).toHaveLength(5)
    expect(choices.map((c) => c.number)).toEqual([1, 2, 3, 4, 5])
    // die Probe davor reißt keine Lücke und keine Pause
    expect(choices.every((c) => c.pauseBeforeMs === null)).toBe(true)
  })
})
