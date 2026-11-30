"use client"

import { cn } from "@vereinsheim/lib/utils"
import type { MouseEvent } from "react"

import { JUMP_BAR } from "@vereinsheim/ui/design2/bar"
import { PAGE_SECTIONS } from "./sections"
import { SECTION_JUMP_EVENT } from "./useActiveSection"

/**
 * Sprung zum Abschnitt ohne den Sprung des Browsers: In einer `data:`-Seite (Vorschau) oder einem Rahmen mit
 * Sandbox blockt der Browser die Navigation zum Anker, die Leiste spränge dann nirgends hin. Die Leiste
 * scrollt selbst, sofort, und schreibt den Anker, wo der Browser es erlaubt. Ein
 * Klick mit Taste (neuer Tab) bleibt dem Browser.
 */
export function jumpToSection(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.defaultPrevented || event.button !== 0) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const target = document.getElementById(id)
  if (!target) return
  event.preventDefault()
  target.scrollIntoView({ block: "start" })
  try {
    history.pushState(null, "", `#${id}`)
  } catch {
    // ohne Verlauf (data:-Seite, Sandbox) gilt der Sprung ohne Anker in der Adresse
  }
  window.dispatchEvent(new Event(SECTION_JUMP_EVENT))
}

/** Spalten auf dem Telefon je Zahl der Abschnitte; Klassen wörtlich für Tailwind */
const PHONE_COLUMNS: Readonly<Record<number, string>> = {
  3: "max-sm:grid-cols-3",
  4: "max-sm:grid-cols-4",
}

/**
 * Sprungleiste: klebt unter dem Kopf am oberen Rand, Anker zu den Abschnitten (drei auf der
 * Scheibe, vier im Zeitraum), der sichtbare unterstrichen. Sie sieht anders aus als Reiter und Umschalter (gefüllte
 * Pillen): Sie wechselt nichts, sie zeigt, wo man auf der Seite steht. Auf dem Telefon teilen sich die Einträge die
 * Breite, nichts wird angeschnitten.
 */
export function SectionNav({
  active,
  sections = PAGE_SECTIONS,
  className,
}: {
  active: string | null
  /** Abschnitte in Seitenreihenfolge; ohne Angabe die der Seite einer Scheibe */
  sections?: readonly { id: string; label: string }[]
  className?: string
}) {
  return (
    <nav
      aria-label="Abschnitte"
      // mit Fokus über dem Streifen der Analyse, der sie auf dem Telefon sonst abdeckt
      className={cn(
        "sticky top-0 z-20 -mx-4 flex",
        JUMP_BAR.height,
        "items-end bg-background px-4 focus-within:z-40",
        className
      )}
    >
      <div
        className={cn(
          "flex w-full gap-6 border-b border-border max-sm:grid max-sm:gap-0",
          PHONE_COLUMNS[sections.length] ?? PHONE_COLUMNS[4]
        )}
      >
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            onClick={(event) => jumpToSection(event, section.id)}
            aria-current={active === section.id ? "location" : undefined}
            className="-mb-px border-b-2 border-transparent px-0.5 pt-2 pb-3 text-center text-[13px] leading-none font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=location]:border-primary aria-[current=location]:text-foreground"
          >
            {section.label}
          </a>
        ))}
      </div>
    </nav>
  )
}
