import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/excluded-shots/actions", () => ({
  setExcludedShots: async () => ({ success: true }),
}))

const { foldStart } = await import("./CardShotsOut")

const shots = (n: number, pauseAt: number[] = [], out: number[] = []) =>
  Array.from({ length: n }, (_, i) => ({
    out: out.includes(i),
    pauseBeforeMs: pauseAt.includes(i) ? 900_000 : null,
  }))

describe("foldStart: welche Schüsse das Blatt offen zeigt", () => {
  it("drei vor der letzten langen Pause", () => {
    // 42 Schüsse, Pause vor dem 41. (Index 40): offen ab Index 37, also Schuss 38
    expect(foldStart(shots(42, [40]))).toBe(37)
    expect(foldStart(shots(42, [10, 40]))).toBe(37)
  })

  it("ohne Pause die letzten fünf", () => {
    expect(foldStart(shots(42))).toBe(37)
  })

  it("ein herausgenommener davor öffnet alles, kurze Listen sind ganz offen", () => {
    expect(foldStart(shots(42, [40], [5]))).toBe(0)
    expect(foldStart(shots(6))).toBe(0)
    expect(foldStart(shots(4, [3]))).toBe(0)
  })
})
