import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { AuditLogEntry } from "@/lib/auditLog/queries"
import { AUDIT_EVENT_CATEGORY, type AuditEventCategory } from "@/lib/auditLog/types"

import { AuditLogList } from "./AuditLogList"

// je Art das erste Ereignis, das zu ihr gehört
const firstOf = (category: AuditEventCategory) =>
  Object.entries(AUDIT_EVENT_CATEGORY).find(([, c]) => c === category)?.[0] ?? ""

const entry = (eventType: string, i: number) =>
  ({
    id: `e${i}`,
    eventType,
    details: {},
    createdAt: new Date("2026-12-01T10:00:00Z"),
    user: { name: "Test" },
  }) as unknown as AuditLogEntry

describe("AuditLogList", () => {
  const expected = [
    ["participant", "lucide-users", "Teilnehmer"],
    ["result", "lucide-clipboard-check", "Ergebnis"],
    ["playoff", "lucide-trophy", "Playoffs"],
    ["destructive", "lucide-trash-2", "Löschen oder ersetzen"],
    ["admin", "lucide-shield", "Verwaltung"],
  ] as const

  it("jede Art hat ihr Symbol und ihr Wort, nicht nur ihre Farbe", () => {
    const html = renderToStaticMarkup(
      createElement(AuditLogList, {
        entries: expected.map(([category], i) => entry(firstOf(category), i)),
        displayTimeZone: "Europe/Berlin",
      })
    )
    for (const [category, icon, word] of expected) {
      expect(firstOf(category), category).not.toBe("")
      expect(html).toMatch(
        new RegExp(
          `data-audit-category="${category}"[^>]*title="${word}"[^>]*><svg[^>]*class="lucide [^"]*\\b${icon}\\b[^"]*"[^>]*aria-label="${word}"`
        )
      )
    }
  })
})
