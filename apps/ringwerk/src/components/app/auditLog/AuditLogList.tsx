import {
  ClipboardCheck,
  ScrollText,
  Shield,
  Trash2,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@vereinsheim/ui/badge"
import { EmptyState } from "@vereinsheim/ui/empty-state"
import { formatDateTime } from "@vereinsheim/lib/format"
import {
  AUDIT_EVENT_CATEGORY,
  AUDIT_EVENT_LABELS,
  formatAuditDetails,
  getAuditDescription,
  type AuditEventCategory,
} from "@/lib/auditLog/types"
import type { AuditLogEntry, AuditLogEntryWithCompetition } from "@/lib/auditLog/queries"

/** die Art eines Ereignisses als Symbol und Wort: Die Farbe allein trennt Orange, Rot und Grün bei Farbschwäche nicht */
const CATEGORY_ICON: Record<AuditEventCategory, LucideIcon> = {
  participant: Users,
  result: ClipboardCheck,
  playoff: Trophy,
  destructive: Trash2,
  admin: Shield,
}

const CATEGORY_LABEL: Record<AuditEventCategory, string> = {
  participant: "Teilnehmer",
  result: "Ergebnis",
  playoff: "Playoffs",
  destructive: "Löschen oder ersetzen",
  admin: "Verwaltung",
}

const CATEGORY_BADGE_CLASS: Record<AuditEventCategory, string> = {
  participant: "bg-warning/15 text-warning",
  result: "bg-info/15 text-info",
  playoff: "bg-chart-4/15 text-chart-4",
  destructive: "bg-destructive/15 text-destructive",
  admin: "bg-success/15 text-success",
}

type Entry = AuditLogEntry | AuditLogEntryWithCompetition

function hasCompetition(entry: Entry): entry is AuditLogEntryWithCompetition {
  return "competition" in entry
}

interface Props {
  entries: Entry[]
  displayTimeZone: string
  showLeagueName?: boolean
}

export function AuditLogList({ entries, displayTimeZone, showLeagueName = false }: Props) {
  if (entries.length === 0) {
    return <EmptyState title="Keine Protokolleinträge vorhanden" icon={ScrollText} />
  }

  return (
    <div className="rounded-2xl border bg-card">
      <div className="divide-y">
        {entries.map((entry) => {
          const label = AUDIT_EVENT_LABELS[entry.eventType] ?? entry.eventType
          const category = AUDIT_EVENT_CATEGORY[entry.eventType] ?? "result"
          const badgeClass = CATEGORY_BADGE_CLASS[category]
          const Icon = CATEGORY_ICON[category]
          const details = formatAuditDetails(entry.eventType, entry.details)
          const description = getAuditDescription(entry.eventType, entry.details)
          const leagueName =
            showLeagueName && hasCompetition(entry) ? (entry.competition?.name ?? null) : null

          return (
            <details key={entry.id} className="group">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 hover:bg-muted/40">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      data-audit-category={category}
                      title={CATEGORY_LABEL[category]}
                      className={`shrink-0 text-xs font-medium ${badgeClass}`}
                    >
                      <Icon role="img" aria-label={CATEGORY_LABEL[category]} className="size-3" />
                      {label}
                    </Badge>
                    {leagueName && (
                      <span className="text-xs text-muted-foreground">{leagueName}</span>
                    )}
                  </div>
                  {description && <p className="text-sm font-medium">{description}</p>}
                  <p className="text-xs text-muted-foreground">
                    {entry.user.name ?? "Unbekannt"} ·{" "}
                    {formatDateTime(entry.createdAt, displayTimeZone)}
                  </p>
                </div>
                <span className="mt-0.5 shrink-0 text-xs text-muted-foreground group-open:hidden">
                  Details
                </span>
                <span className="mt-0.5 hidden shrink-0 text-xs text-muted-foreground group-open:block">
                  Schließen
                </span>
              </summary>
              {details.length > 0 && (
                <div className="border-t bg-muted/20 px-4 py-3">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    {details.map((row) => (
                      <div key={row.label} className="contents">
                        <dt className="text-xs text-muted-foreground">{row.label}</dt>
                        <dd className="text-xs font-medium">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </details>
          )
        })}
      </div>
    </div>
  )
}
