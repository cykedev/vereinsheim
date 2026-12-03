import { describe, expect, it } from "vitest"

import { isDiaryPath, isGoalsPath } from "./diary-path"

describe("isDiaryPath", () => {
  it("/diary und alles darunter", () => {
    for (const path of ["/diary", "/diary/thread", "/diary/new", "/diary/c123"])
      expect(isDiaryPath(path), path).toBe(true)
  })

  it("keine andere Seite, auch nicht mit demselben Anfang", () => {
    for (const path of ["/", "/diaryx", "/cards", "/profile/diary"])
      expect(isDiaryPath(path), path).toBe(false)
  })
})

describe("isGoalsPath", () => {
  it("die Liste der Ziele und die Seiten eines Ziels, nicht das übrige Tagebuch", () => {
    for (const path of [
      "/diary/goals",
      "/diary/goals/new",
      "/diary/goals/g1",
      "/diary/goals/g1/edit",
    ])
      expect(isGoalsPath(path), path).toBe(true)
    for (const path of ["/diary", "/diary/goalsx", "/diary/thread", "/goals"])
      expect(isGoalsPath(path), path).toBe(false)
  })
})
