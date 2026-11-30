"use client"

import { useRouter, useSearchParams } from "next/navigation"
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react"

import { markShots, type CardMark, type MarkShot } from "@vereinsheim/shot-core/projection"
import { TARGETS } from "@vereinsheim/shot-core/targets"
import { helpForMetric } from "@vereinsheim/shot-help/lookup"
import { ChartSlot } from "@vereinsheim/shot-ui/analysis/charts/frame"
import { ScoringChip } from "@vereinsheim/shot-ui/controls/ScoringChip"
import { HelpButton, HelpIcon } from "@vereinsheim/shot-ui/help/HelpButton"
import { PeriodPage } from "@vereinsheim/shot-ui/layout/PeriodPage"
import { ReturnPill } from "@vereinsheim/shot-ui/layout/ReturnPill"
import { SectionNav } from "@vereinsheim/shot-ui/layout/SectionNav"
import {
  PERIOD_SECTIONS,
  parsePeriodAnchor,
  periodSections,
  type PeriodSection,
  type PeriodTab,
  TAB_ANCHORS,
} from "@vereinsheim/shot-ui/layout/sections"
import { useActiveSection } from "@vereinsheim/shot-ui/layout/useActiveSection"
import { useReturnJump } from "@vereinsheim/shot-ui/layout/useReturnJump"
import {
  compareFromProgress,
  listFromProgress,
  openCard,
  progressRoute,
} from "@vereinsheim/shot-ui/nav/navigate"
import { ProgressSwitch } from "@vereinsheim/shot-ui/nav/ProgressSwitch"
import { RouteLink } from "@vereinsheim/shot-ui/nav/RouteLink"
import { isCardId, urlFromRoute } from "@vereinsheim/shot-ui/nav/routes"
import { rangeDays } from "@vereinsheim/shot-ui/period/calendar"
import { CardList } from "@vereinsheim/shot-ui/period/CardList"
import { CardReadout } from "@vereinsheim/shot-ui/period/CardReadout"
import type { RenderItemLink } from "@vereinsheim/shot-ui/period/links"
import { patternIds, periodReading, type PeriodModel } from "@vereinsheim/shot-ui/period/model"
import type { OwnPattern } from "@vereinsheim/shot-ui/period/ownPattern"
import { OwnPatternLine } from "@vereinsheim/shot-ui/period/OwnPatternCard"
import { PatternPanel } from "@vereinsheim/shot-ui/period/PatternPanel"
import { PeriodAnalysis } from "@vereinsheim/shot-ui/period/PeriodAnalysis"
import { PeriodChart } from "@vereinsheim/shot-ui/period/PeriodChart"
import { PeriodChartBar } from "@vereinsheim/shot-ui/period/PeriodChartBar"
import { PeriodControls, PeriodCount, PeriodHeader } from "@vereinsheim/shot-ui/period/PeriodHeader"
import { PeriodResult } from "@vereinsheim/shot-ui/period/PeriodResult"
import { PeriodTiles } from "@vereinsheim/shot-ui/period/PeriodTiles"
import { emptyPeriodText, periodSentence } from "@vereinsheim/shot-ui/period/sentence"
import {
  periodReducer,
  type PeriodAction,
  type PeriodState,
} from "@vereinsheim/shot-ui/period/state"
import { VolumeChart } from "@vereinsheim/shot-ui/period/VolumeChart"
import { CalendarBrowser } from "@vereinsheim/shot-ui/period/CalendarChart"
import { JUMP_BAR } from "@vereinsheim/ui/design2/bar"
import { Segmented } from "@vereinsheim/ui/design2/segmented"
import { ToggleChip } from "@vereinsheim/ui/design2/toggle-chip"

import { useHelp } from "@vereinsheim/ui/design2/help-sheet"
import { Page } from "@vereinsheim/ui/design2/page"
import { useSavedChoice } from "@/components/shell/useSavedChoice"
import { cardMarksAction } from "@/lib/marks-actions"
import { marksById } from "@/lib/marks"
import type { PageContext } from "@/lib/page-context"
import type { FamilyOption } from "@/lib/pages"
import { rememberPeriod } from "@/lib/period-memory-client"
import { setFamilyScoring } from "@/lib/scoring-actions"

import { usePatternView } from "./usePatternView"
import { usePeriodPattern } from "./usePeriodPattern"

const PERIOD_IDS: readonly PeriodSection[] = PERIOD_SECTIONS.map((s) => s.id)

/** der Anker der Adresse, mit Wechseln (`hashchange`); auf dem Server und beim Hydrieren leer */
const subscribeHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener)
  return () => window.removeEventListener("hashchange", listener)
}
const useHash = () =>
  useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => ""
  )
/** so lange ruht die Wahl, bevor sie in die Adresse geht bzw. ihre Lagen geholt werden */
const ADDRESS_DELAY_MS = 250
const MARKS_DELAY_MS = 150

/** die Analyse ins Bild, nach dem nächsten Zeichnen (der Reiter wechselt im selben Zug) */
const showAnalysis = () =>
  requestAnimationFrame(() =>
    document.getElementById("analysis")?.scrollIntoView({ block: "start" })
  )

/**
 * die Adresse des Fortschritts: ohne Wertung, sie ist die der Familie (gespeichert) und gehört nicht in die Adresse; ein
 * `scoring` darin gilt beim Laden nicht
 */
const addressOf = (state: PeriodState) =>
  urlFromRoute(progressRoute({ ...state, scoring: "decimal" }, null))

/**
 * Fortschritt: die Seite eines Zeitraums aus `shot-ui`, das Modell hat der Server gerechnet (`periodModel` aus den
 * Projektionen, leicht gemacht). Filter schreiben die Adresse und
 * rechnen auf dem Server neu; eine Wahl (Verlauf, Liste, Rekord) bleibt im Browser: Sie ändert die Ablesung, schreibt
 * `pick` verzögert mit `replaceState` und holt die Lagen der kleinen Scheibe nach (`cardMarksAction`). Gerechnet wird in
 * der Wertung der Familie; der Schalter in der Ergebnis-Box speichert sie (`setFamilyScoring`), danach rechnet der Server
 * neu (`router.refresh()` in `useSavedChoice`, ohne zu scrollen).
 */
export function ProgressScreen({
  model: base,
  state,
  marks: initialMarks,
  own,
  families,
  context,
}: {
  /** leichtes Modell vom Server, mit der Ablesung zur Wahl der Adresse */
  model: PeriodModel
  /** „Dein Muster“ des Zeitraums, fertig vom Server: die Zeile im Kopf und der Reiter „Überblick“ */
  own: OwnPattern
  state: PeriodState
  /** die Lagen der Scheibe, die die Ablesung beim Laden zeigt */
  marks: Record<string, CardMark[]>
  families: FamilyOption[]
  context: PageContext
}) {
  const router = useRouter()
  const help = useHelp()
  const onHelp = useCallback((id: string | null) => id && help(id), [help])
  const { timeZone, named } = context
  // die Wertung der Familie als Wechsel-Chip in der Zeile der Filter
  const familyScoring = useSavedChoice({
    value: state.scoring,
    scope: state.family,
    save: (scoring) => setFamilyScoring(state.family, scoring),
    notSaved: "Die Wertung ließ sich nicht speichern.",
  })
  const active = useActiveSection(PERIOD_IDS)
  const { pill, jumpTo, back, close } = useReturnJump()
  const [explain, setExplain] = useState(false)
  // Umfang als Säulen je Woche oder als Kalender der Trainingstage (T7); wie gezeichnet, nicht in der Adresse
  const [volumeView, setVolumeView] = useState<"weeks" | "calendar">("weeks")
  // der Reiter der Analyse: gewählt, sonst aus dem Anker (`#result`, `#precision`, `#position`), sonst der Überblick.
  // Der zuletzt im Anker gesehene bleibt, wenn ein Filter die Adresse ohne Anker neu schreibt (wie auf der Seite einer
  // Scheibe)
  const hash = useHash()
  const [chosenTab, setChosenTab] = useState<PeriodTab | null>(null)
  const hashTab = parsePeriodAnchor(hash)?.tab ?? null
  const [seenTab, setSeenTab] = useState<PeriodTab | null>(null)
  if (hashTab && hashTab !== seenTab) setSeenTab(hashTab)
  const tab: PeriodTab = chosenTab ?? hashTab ?? seenTab ?? "overview"
  const changeTab = useCallback((next: PeriodTab) => {
    setChosenTab(next)
    window.history.replaceState(null, "", `#${TAB_ANCHORS[next]}`)
  }, [])
  // ein Reiter im Anker (etwa `#result` von Start) zeigt auch die Analyse: Der Browser kennt kein Element dazu. Beim
  // Laden und bei einem neuen Anker; die Reiterleiste schreibt ihn ohne Ereignis und springt deshalb nicht
  useEffect(() => {
    const show = () => {
      if (parsePeriodAnchor(window.location.hash)?.tab) showAnalysis()
    }
    show()
    window.addEventListener("hashchange", show)
    return () => window.removeEventListener("hashchange", show)
  }, [])
  // „Ansehen“ an der Zeile „Dein Muster“ im Kopf: der Überblick, und die Analyse ins Bild
  const openOverview = useCallback(() => {
    changeTab("overview")
    showAnalysis()
  }, [changeTab])

  const search = useSearchParams()
  const [pending, startTransition] = useTransition()

  // die Lagen der kleinen Scheibe: die vom Server, weitere zu einer neuen Wahl nachgeholt und gemerkt
  const [marks, setMarks] = useState<ReadonlyMap<string, readonly MarkShot[]>>(() =>
    marksById(initialMarks)
  )
  // die Wahl lebt im Browser. Beim ersten Zeichnen gilt `pick` der Adresse: Nach Zurück im Browser zeigt der Router den
  // Stand vom Server ohne die Wahl, die Adresse trägt sie. Ein neuer Stand vom Server (Filter) bringt seine
  // eigene Wahl und die Lagen ihrer Ablesung mit
  const [chosen, setChosen] = useState(() => {
    const pick = search.get("pick")
    return pick && isCardId(pick) ? pick : state.chosen
  })
  const [seen, setSeen] = useState(state)
  const [dirty, setDirty] = useState(false)
  if (seen !== state) {
    setSeen(state)
    setChosen(state.chosen)
    setDirty(false)
    setMarks((previous) => new Map([...previous, ...marksById(initialMarks)]))
  }
  const current: PeriodState = useMemo(() => ({ ...state, chosen }), [state, chosen])
  const model = useMemo(() => ({ ...base, reading: periodReading(base, chosen) }), [base, chosen])

  const dispatch = useCallback(
    (action: PeriodAction) => {
      const next = periodReducer(current, action)
      if (action.type === "choose" || action.type === "pick") {
        // das Lineal meldet jede Bewegung: nur die Ablesung, die Adresse folgt verzögert (unten)
        setChosen(next.chosen)
        setDirty(true)
        return
      }
      // ein übernommener Zeitraum gilt auch beim nächsten Öffnen, nie das bloße Öffnen
      if (action.type === "setFilters" || action.type === "setChoice") rememberPeriod(next.choice)
      // die Seite bleibt, wo sie ist (die Schalter stehen im Verlauf, der ab 768 px klebt)
      startTransition(() => router.push(addressOf(next), { scroll: false }))
    },
    [current, router]
  )

  // die Wahl in die Adresse, erst wenn sie ruht: Ein Zug über den Verlauf wählt bei jeder Bewegung, und Browser
  // begrenzen `replaceState` (Safari wirft). Nicht während eine Navigation läuft, sonst bricht der Router sie ab
  const address = useMemo(() => addressOf(current), [current])
  useEffect(() => {
    if (!dirty || pending) return
    const timer = setTimeout(() => {
      window.history.replaceState(null, "", `${address}${window.location.hash}`)
    }, ADDRESS_DELAY_MS)
    return () => clearTimeout(timer)
  }, [address, dirty, pending])

  const reading = model.reading
  const readingId = reading?.card.id ?? null
  // die Lagen der Ablesung, erst wenn die Wahl ruht; eine Antwort gilt für ihre Scheibe, auch wenn schon eine andere
  // gewählt ist. Ein Fehler wird nicht gemerkt, die nächste Wahl versucht es wieder
  useEffect(() => {
    if (!readingId || marks.has(readingId)) return
    const timer = setTimeout(() => {
      cardMarksAction(readingId)
        .then((result) => {
          if ("success" in result)
            setMarks((previous) =>
              new Map(previous).set(readingId, result.data ? markShots(result.data) : [])
            )
        })
        .catch(() => {})
    }, MARKS_DELAY_MS)
    return () => clearTimeout(timer)
  }, [readingId, marks])

  const readingValue = reading ? (model.values.find((v) => v.id === reading.card.id) ?? null) : null
  // die Wege als Adressen: eine Scheibe mit diesem Fortschritt als Herkunft, in ihrer Wertung; „Alle in Scheiben zeigen“
  // ohne Wertung
  const cardLink: RenderItemLink = (id, props) => (
    <RouteLink route={openCard(progressRoute(current, null), id)} {...props} />
  )
  const here = progressRoute({ ...current, scoring: "decimal" }, null)
  const chooseFromList = useCallback(
    (id: string) => {
      // nur eine neue Wahl holt den Verlauf ins Bild, das Abwählen nicht
      if (id !== chosen) jumpTo(document.querySelector('[data-section="history"]'), "Scheiben")
      dispatch({ type: "choose", id })
    },
    [dispatch, jumpTo, chosen]
  )
  const chooseFromRecord = useCallback(
    (id: string) => {
      if (chosen !== id) dispatch({ type: "choose", id })
      // nach oben zur gewählten Scheibe, sobald die sichtbare Ablesung außer Sicht ist. Steht sie unter dem Diagramm
      // (am Telefon), geht der Sprung ans Diagramm, ohne die Schalter darüber; sonst an den Anfang des Verlaufs
      const shown = [...document.querySelectorAll("[data-card-readout]")].find(
        (el) => el.getClientRects().length > 0
      )
      const chart = document.getElementById("history-chart")
      const below = !!shown && !!chart?.parentElement?.contains(shown)
      jumpTo(below ? chart : document.getElementById("history"), "Analyse", shown ?? null)
      // auf kurzen Telefonen läge sonst die Pille über der letzten Zeile: so weit weiter, dass die Ablesung über ihr
      // endet (Abstand unten aus `scroll-mb-…` an der Ablesung)
      if (below) shown.scrollIntoView({ block: "nearest" })
    },
    [dispatch, jumpTo, chosen]
  )

  // das Trefferbild der Scheiben, die das Ergebnis zählt, erst wenn Bild oder Reiter es brauchen
  const ids = useMemo(() => patternIds(base, state.includeWarmup), [base, state.includeWarmup])
  const pattern = usePeriodPattern(
    ids,
    state.show === "target" || tab === "precision" || tab === "position"
  )
  const [patternView, setPatternView] = usePatternView()
  // ein Schwerpunkt im Reiter Lage wählt seine Scheibe, ohne zu springen: Das Bild bleibt im Blick
  const pickFromPosition = useCallback((id: string) => dispatch({ type: "pick", id }), [dispatch])

  const option = families.find((f) => f.value === state.family)
  const target = TARGETS[option?.targetId ?? "lp-10m"]
  const result = <PeriodResult model={model} timeZone={timeZone} onHelp={onHelp} />
  const sentence = periodSentence(model)
  // Einschießen zählt nur mit dem Schalter: sonst steht es in der Liste, aber nicht im Ergebnis; das „?“ erklärt es
  const excluded = model.excludedWarmup
  const cardsText = (
    <PeriodCount
      cards={model.cards.length}
      warmup={excluded}
      onHelp={() => onHelp("einschiessen")}
    />
  )
  const empty = model.cards.length === 0

  return (
    <Page>
      <ProgressSwitch
        current="progress"
        progress={progressRoute({ ...state, scoring: "decimal" }, null)}
        compare={compareFromProgress(state, state.family)}
      />
      <PeriodPage
        header={
          <PeriodHeader
            title={model.range.label}
            meta={[option?.label ?? "", cardsText, rangeDays(model.range, timeZone)]}
            controls={
              // die Wertung der Familie in der Zeile der Filter wie in der Liste, ein Fehler darunter
              <div className="grid gap-2">
                <PeriodControls
                  state={current}
                  dispatch={dispatch}
                  range={model.range}
                  compareRange={model.compareRange}
                  named={named}
                  timeZone={timeZone}
                  families={families}
                  // Vergleiche laufen über die Seite Vergleichen, der Satz führt dorthin
                  withCompare={false}
                  actions={
                    <ScoringChip
                      scoring={familyScoring.shown}
                      texts={{ rings: "In ganzen Ringen", decimal: "In Zehnteln" }}
                      label="Wertung"
                      onChange={familyScoring.change}
                    />
                  }
                />
                {familyScoring.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {familyScoring.error}
                  </p>
                )}
              </div>
            }
            result={empty ? null : result}
            sentence={empty ? null : sentence}
            sentenceAction={
              <RouteLink
                route={compareFromProgress(state, state.family)}
                data-compare-link
                className="font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                Genauer vergleichen
              </RouteLink>
            }
            pattern={!empty && <OwnPatternLine pattern={own} onOpen={openOverview} />}
          />
        }
        nav={<SectionNav active={active} sections={periodSections(state.show)} />}
        empty={
          empty ? (
            <p className="rounded-2xl border border-border bg-card p-4 text-[14px] text-foreground-2">
              {emptyPeriodText(model.calendar.all.at(-1)?.key ?? null, timeZone)}
            </p>
          ) : undefined
        }
        chart={
          <div className="grid min-w-0 gap-3 rounded-2xl border border-border bg-card p-3.5">
            <PeriodChartBar
              metric={state.metric}
              view={model.compareRange ? null : model.view}
              onMetric={(metric) => dispatch({ type: "setMetric", metric })}
              onView={(view) => dispatch({ type: "setView", view })}
              onHelp={() => onHelp("verlauf-und-form")}
              show={state.show}
              onShow={(show) => dispatch({ type: "setShow", show })}
              onPatternHelp={() => onHelp("langzeit-trefferbild")}
            />
            {state.show === "target" ? (
              <PatternPanel
                state={pattern.state}
                target={target}
                onRetry={pattern.retry}
                view={patternView}
                onView={setPatternView}
              />
            ) : (
              // am Telefon das Ziel des Sprungs von einem Rekord: Verlauf und Ablesung darunter ganz im Bild
              <div id="history-chart" className={`min-w-0 ${JUMP_BAR.scrollMargin}`}>
                <ChartSlot height={300}>
                  {(width) => (
                    <PeriodChart
                      // je Menge der Scheiben, Darstellung und Kennzahl neu: das Lineal fängt ohne Wahl an
                      key={`${state.family}:${state.kind}:${state.includeWarmup}:${model.range.fromMs}:${model.range.toMs}:${state.metric}:${model.view}:${model.compareRange?.fromMs ?? ""}`}
                      width={width}
                      model={model}
                      timeZone={timeZone}
                      chosen={chosen}
                      onChoose={(id) => dispatch({ type: "pick", id })}
                    />
                  )}
                </ChartSlot>
              </div>
            )}
            {reading && (
              <CardReadout
                compact
                // unten Platz für die Leiste und die Pille „Zurück zu …“ darüber
                className="scroll-mb-[calc(var(--app-bar,0px)+5rem)] border-t border-border pt-3 md:hidden"
                card={reading.card}
                marks={marks.get(reading.card.id) ?? null}
                target={target}
                value={readingValue}
                point={reading.point}
                delta={model.deltas.get(reading.card.id)}
                reason={model.reasons[reading.card.id] ?? null}
                metric={model.metric}
                timeZone={timeZone}
                chosen={reading.chosen}
                renderLink={cardLink}
                onHelp={onHelp}
              />
            )}
          </div>
        }
        under={
          <div className="grid gap-2 rounded-2xl border border-border bg-card p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold">
                {volumeView === "weeks" ? "Umfang je Woche" : "Trainingstage"}
              </h2>
              <div className="flex items-center gap-2">
                <Segmented
                  label="Umfang zeigen als"
                  options={[
                    { value: "weeks", label: "Wochen" },
                    { value: "calendar", label: "Kalender" },
                  ]}
                  value={volumeView}
                  onChange={setVolumeView}
                />
                <HelpButton
                  label="Trainingsumfang"
                  helpId="trainingsumfang"
                  onClick={() => onHelp("trainingsumfang")}
                />
              </div>
            </div>
            {volumeView === "weeks" ? (
              <ChartSlot height={170}>
                {(width) => (
                  <VolumeChart
                    key={`${state.family}:${state.kind}:${model.range.fromMs}:${model.range.toMs}`}
                    width={width}
                    weeks={model.weeks}
                  />
                )}
              </ChartSlot>
            ) : (
              <CalendarBrowser
                // ein neuer Zeitraum beginnt wieder an seinem Ende
                key={`${state.family}:${state.kind}:${model.calendar.from}:${model.calendar.to}`}
                end={model.calendar.to}
                period={{ from: model.calendar.from, to: model.calendar.to }}
                today={model.calendar.today}
                days={model.calendar.all}
                dayRoute={(day) => {
                  // an den Abend, ohne die Wahl des Verlaufs: sonst wäre in der Liste eine fremde Scheibe markiert
                  const { pick: _pick, ...list } = listFromProgress(here)
                  // ein Tag außerhalb des Zeitraums (geblättert) steht nur in der Liste ohne Zeitraum
                  const inPeriod = day >= model.calendar.from && day <= model.calendar.to
                  return {
                    ...list,
                    query: inPeriod ? list.query : { ...list.query, range: null },
                    evening: day,
                  }
                }}
              />
            )}
          </div>
        }
        result={result}
        aside={
          reading && (
            <div className="rounded-2xl border border-border bg-card p-4 max-md:hidden">
              <CardReadout
                card={reading.card}
                marks={marks.get(reading.card.id) ?? null}
                target={target}
                value={readingValue}
                point={reading.point}
                delta={model.deltas.get(reading.card.id)}
                reason={model.reasons[reading.card.id] ?? null}
                metric={model.metric}
                timeZone={timeZone}
                chosen={reading.chosen}
                renderLink={cardLink}
                onHelp={onHelp}
              />
            </div>
          )
        }
        beside={[
          {
            id: "cards",
            node: (
              <div
                id="card-list"
                className="rounded-2xl border border-border bg-card p-2 md:flex md:max-h-full md:flex-col"
              >
                <CardList
                  className="md:min-h-0"
                  cards={model.cards}
                  values={model.values}
                  deltas={model.deltas}
                  metric={model.metric}
                  timeZone={timeZone}
                  chosen={chosen}
                  onChoose={chooseFromList}
                  reasons={model.reasons}
                  showAll={(props) => <RouteLink route={listFromProgress(here)} {...props} />}
                />
              </div>
            ),
          },
        ]}
        below={[
          {
            id: "numbers",
            node: (
              <PeriodTiles
                tiles={model.tiles}
                compareLabel={model.compareRange?.label ?? null}
                onHelp={(key) => onHelp(helpForMetric(key)?.id ?? null)}
              />
            ),
          },
          {
            id: "analysis",
            node: (
              <PeriodAnalysis
                tab={tab}
                onTab={changeTab}
                model={model}
                own={own}
                scoring={state.scoring}
                timeZone={timeZone}
                pattern={pattern.state}
                onRetry={pattern.retry}
                explain={explain}
                onHelp={onHelp}
                onChoose={(id) => (tab === "result" ? chooseFromRecord(id) : pickFromPosition(id))}
                chosen={chosen}
                action={
                  <ToggleChip pressed={explain} icon={<HelpIcon />} onPressedChange={setExplain}>
                    Erklärungen
                  </ToggleChip>
                }
              />
            ),
          },
        ]}
      />
      <ReturnPill label={pill?.label ?? null} onReturn={back} onDismiss={close} />
    </Page>
  )
}
