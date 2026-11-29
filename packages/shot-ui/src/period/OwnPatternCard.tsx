"use client"

import { cn } from "@vereinsheim/lib/utils"

import { HelpButton } from "../help/HelpButton"
import { RouteLink } from "../nav/RouteLink"
import type { Route } from "../nav/routes"
import type { OwnPattern } from "./ownPattern"

/** Titel der Karte und Name ihrer Erklärung */
export const OWN_PATTERN_TITLE = "Dein Muster"
/** Id der Erklärung in `shot-help` */
export const OWN_PATTERN_HELP = "dein-muster"

/**
 * ein Weg unter den Sätzen: eine Adresse (von Start in den Fortschritt) oder, auf derselben Seite, ein Rückruf (ein
 * Reiter der Analyse, wie die Reiterleiste)
 */
export type OwnPatternLink = { label: string } & ({ route: Route } | { onClick: () => void })

const LINK =
  "w-fit cursor-pointer font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"

/**
 * Inhalt von „Dein Muster“: höchstens drei Sätze, woran die Ringe hängen (Ringverlust, Lage, Form), darunter die
 * Grundlage und Wege zu den Belegen. Unter der Mindestzahl ein Satz, der sagt, was fehlt. Die Sätze kommen fertig vom
 * Server (`ownPattern`); hier wird nur gezeichnet. Steht in der Karte auf Start und im Reiter „Überblick“.
 */
export function OwnPatternBody({
  pattern,
  links = [],
}: {
  pattern: OwnPattern
  links?: readonly OwnPatternLink[]
}) {
  return (
    <>
      {pattern.reason ? (
        <p
          data-own-pattern-reason
          className="max-w-[46rem] text-[14px] leading-relaxed text-foreground-2"
        >
          {pattern.reason}
        </p>
      ) : (
        <ul className="grid max-w-[46rem] gap-2 text-[14px] leading-relaxed">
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
          {links.map((link) =>
            "route" in link ? (
              <RouteLink
                key={link.label}
                route={link.route}
                data-own-pattern-link={link.label}
                className={LINK}
              >
                {link.label} <span aria-hidden="true">›</span>
              </RouteLink>
            ) : (
              <button
                key={link.label}
                type="button"
                data-own-pattern-link={link.label}
                onClick={link.onClick}
                className={LINK}
              >
                {link.label} <span aria-hidden="true">›</span>
              </button>
            )
          )}
        </p>
      )}
    </>
  )
}

/**
 * „Dein Muster“ als Zeile im Kopf eines Zeitraums: die Antwort in einem Satz und, mit `onOpen`, der Weg zum Überblick
 * der Analyse. In beiden Zuständen dieselbe Zeile, damit der Kopf gleich hoch bleibt.
 */
export function OwnPatternLine({ pattern, onOpen }: { pattern: OwnPattern; onOpen?: () => void }) {
  return (
    <>
      <b className="font-semibold text-foreground">{`${OWN_PATTERN_TITLE}:`}</b> {pattern.headline}
      {onOpen && (
        <>
          {" "}
          <button
            type="button"
            data-own-pattern-open
            onClick={onOpen}
            className="cursor-pointer font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Ansehen
          </button>
        </>
      )}
    </>
  )
}

export interface OwnPatternCardProps {
  pattern: OwnPattern
  /** wofür das Muster gilt, wenn die Seite es nicht schon sagt: „Luftgewehr · letzte 90 Tage“ */
  caption?: string
  /** „?“ im Kopf öffnet die Erklärung als Blatt; ohne kein „?“ */
  onHelp?: (id: string) => void
  links?: readonly OwnPatternLink[]
  className?: string
}

/**
 * Karte „Dein Muster“ als eigener Kasten (Start): Titel mit „?“, wofür es gilt, dann der Inhalt (`OwnPatternBody`).
 * In der Analyse eines Zeitraums steht derselbe Inhalt in einer `AnalysisCard`.
 */
export function OwnPatternCard({
  pattern,
  caption,
  onHelp,
  links,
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
          <h2 className="font-display text-base leading-tight font-bold">{OWN_PATTERN_TITLE}</h2>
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
      <OwnPatternBody pattern={pattern} links={links} />
    </section>
  )
}
