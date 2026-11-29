"use client"

import { cn } from "@vereinsheim/lib/utils"
import { createElement } from "react"

import { HelpButton } from "../help/HelpButton"
import { RouteLink } from "../nav/RouteLink"
import type { Route } from "../nav/routes"
import type { OwnPattern } from "./ownPattern"

/** Titel der Karte und Name ihrer Erklärung */
export const OWN_PATTERN_TITLE = "Dein Muster"
/** Id der Erklärung in `shot-help` */
export const OWN_PATTERN_HELP = "dein-muster"

/** ein Weg unter den Sätzen: zu den Belegen (Präzision, Lage) oder in den Fortschritt */
export interface OwnPatternLink {
  label: string
  route: Route
}

export interface OwnPatternCardProps {
  pattern: OwnPattern
  /** wofür das Muster gilt, wenn die Seite es nicht schon sagt: „Luftgewehr · letzte 90 Tage“ */
  caption?: string
  /** Rang der Überschrift: 2 als eigene Karte (Start), 3 in der Analyse eines Zeitraums */
  level?: 2 | 3
  /** „?“ im Kopf öffnet die Erklärung als Blatt; ohne kein „?“ */
  onHelp?: (id: string) => void
  links?: readonly OwnPatternLink[]
  className?: string
}

/**
 * Karte „Dein Muster“: höchstens drei Sätze, woran die Ringe hängen (Ringverlust, Lage, Form), darunter die Grundlage
 * und Wege zu den Belegen. Unter der Mindestzahl dieselbe Karte mit einem Satz, der sagt, was fehlt. Die Sätze kommen
 * fertig vom Server (`ownPattern`); hier wird nur gezeichnet.
 */
export function OwnPatternCard({
  pattern,
  caption,
  level = 2,
  onHelp,
  links = [],
  className,
}: OwnPatternCardProps) {
  return (
    <section
      data-own-pattern={pattern.reason ? "few" : "ready"}
      aria-label={OWN_PATTERN_TITLE}
      className={cn("grid gap-3 rounded-2xl border border-border bg-card p-4", className)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="grid min-w-0 gap-0.5">
          {createElement(
            `h${level}`,
            { className: "font-display text-base leading-tight font-bold" },
            OWN_PATTERN_TITLE
          )}
          {caption && <p className="text-[13px] text-muted-foreground">{caption}</p>}
        </div>
        {onHelp && (
          <HelpButton
            label={OWN_PATTERN_TITLE}
            helpId={OWN_PATTERN_HELP}
            onClick={() => onHelp(OWN_PATTERN_HELP)}
          />
        )}
      </div>
      {pattern.reason ? (
        <p data-own-pattern-reason className="text-[14px] leading-relaxed text-foreground-2">
          {pattern.reason}
        </p>
      ) : (
        <ul className="grid gap-2 text-[14px] leading-relaxed">
          {pattern.sentences.map((sentence) => (
            <li key={sentence.lead} data-own-pattern-sentence>
              <b className="font-semibold">{sentence.lead}</b>
              {sentence.more && <span className="text-foreground-2">{` ${sentence.more}`}</span>}
            </li>
          ))}
        </ul>
      )}
      {pattern.basis && (
        <p data-own-pattern-basis className="text-[13px] text-muted-foreground">
          {pattern.basis}
        </p>
      )}
      {links.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {links.map((link) => (
            <RouteLink
              key={link.label}
              route={link.route}
              data-own-pattern-link={link.label}
              className="w-fit font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {link.label} <span aria-hidden="true">›</span>
            </RouteLink>
          ))}
        </p>
      )}
    </section>
  )
}
