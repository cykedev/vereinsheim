# Spiegel: „Woran arbeiten“ (Koordinationsplan, ADR-035)

Vorhaben aus dem Konzept vom 29. November 2026: Start und Fortschritt sagen, woran zu arbeiten ist („Dein Muster“), die
Rekorde bekommen Reihenfolge und Bedeutung, die Wertung wird verständlich, Trend-Kachel und Vergleichen werden
aufgeräumt. Die koordinierende Session arbeitet im Haupt-Checkout auf `feat/spiegel-woran-arbeiten` und schreibt keinen
Code.

## Grundsätze

- Entfernen entfernt nur, was entfernt wird (abhängige Daten bleiben).
- Immer das Maximum an Daten speichern (speichern, was die Quelle gibt; geurteilt wird in der Ansicht).
- Auf Vorhandenem aufbauen statt Neues erfinden.
- Ein Satz steht nur, wenn sein Test ihn trägt. Keine Hinweise zum Visier, keine Fachbegriffe auf den ersten Ebenen.
- Eine übliche Schusszahl für alles (`usualShots` aus dem Fachkern).

## Branches

- Basis `feat/spiegel-woran-arbeiten`, abgezweigt von `feat/spiegel-usability-pass` (Durchsicht vom 29. November 2026,
  ein Commit, noch nicht auf `main`).
- Beide Teile bleiben auf der Basis. Nach `main` geht sie erst nach der Prüfung auf einer Kopie der Produktionsdaten
  und mit dem OK des Users, ff-only. Keine Merge-Commits.
- **Abhängigkeit:** Task B1 (`usualShots`) muss vor Task A6 auf der Basis liegen. Die Kindsession B beginnt mit B1 und
  meldet den Commit, sobald das Gate grün ist. Die Basis geht per `git merge --ff-only <sha>` auf diesen Commit, die
  Kindsession A rebased vor Task 6 auf die Basis.

## Regeln für Kindsessions

- Genau den freigegebenen Teilplan umsetzen, nicht neu planen. Abweichungen melden und warten.
- Eigener Worktree, eigener Branch `feat/woran-<teil>`. Der Stop-Hook prüft den Haupt-Checkout: `pnpm check` und
  `node .claude/vault-lint.mjs` im eigenen Worktree selbst laufen lassen.
- Geschützte Pfade (ADR-023: Schema und Migrationen, `vault/decisions/`, `.claude/`, `scripts/`): Diff an die
  koordinierende Session, Commit erst nach ihrem OK.
- Nur Teil A ändert das Schema der App (eine Kindsession je Schema, geteilte Dev-Datenbank). Die Dev-Datenbank nie
  zurücksetzen.
- Teil A hebt `PROJECTION_VERSION`. Sein Dev-Server rechnet beim Start die Projektionen der Dev-Datenbank auf Version 8,
  der von Teil B zurück auf 7. Deshalb startet jede Kindsession ihren Server nur für ihre Prüfung im Browser und fragt
  vorher.
- Ports: Teil A Dev-Server 3022, Teil B 3023. Die Skriptprüfung (`pruefen --start`, fest auf 3012) und
  `seed:own --demo` teilen sich Port und Demo-Konto: vor jedem Lauf fragen, ein Signal gilt für einen Lauf, die Rückgabe
  `seed:own --email …` im selben Befehl.
- Keine Personendaten außerhalb von `reports/` (ADR-029). Kein Merge, Push, Release, Deploy.
- Gespräch nur mit der koordinierenden Session, nie mit dem User. Keine Sessions starten (Sub-Agenten sind erlaubt).

## Teile und Status

| Teil | Plan | Branch | Session | Status |
| --- | --- | --- | --- | --- |
| A „Dein Muster“ | (umgesetzt, Plan im Branch gelöscht) | `feat/woran-muster` (2ef20b09) | „Dein Muster“ auf Start und Fortschritt | übernommen 30.11.2026 per ff-only; Branch, Worktree und Session aufgeräumt, Berichte in `reports/` |
| B, C, D Rekorde, Wertung, Trend, Vergleichen | (umgesetzt, Plan im Branch gelöscht) | `feat/woran-rekorde` (baa274c1) | Rekorde, Wertung, Trend, Vergleichen | übernommen 30.11.2026 per ff-only nach Rebase auf Teil A; mit Chips für Art und Wertung oben an der Zahl (Wunsch des Users) |

## Entscheidungen unterwegs

- 29.11.2026, B5: „neu“ an einem Rekord steht nur, wenn es etwas unterscheidet, also nicht, wenn alle Rekorde im
  gewählten Zeitraum liegen (etwa „Alles“).
- 29.11.2026, B3: Kurze Bezeichnungen nur, wo der Kopf „Scheiben zu 40 Schuss“ die Schusszahl schon sagt. Zeilen über
  Serien behalten ihre Länge („Beste Serie zu 10 Schuss“).
- 29.11.2026: Teil A nimmt für die übliche Schusszahl die Helfer aus B2 (`itemUsual`, `projectedUsual`), keinen
  eigenen Aufruf von `usualShots`.

- 30.11.2026: Beide Teile lagen zum Ausprobieren als ein Commit auf `feat/woran-zusammen`. Die Basis hat sie danach
  einzeln bekommen (Teil A per Fast-Forward, Teil B nach Rebase), der Vorschau-Branch ist gelöscht.
- 30.11.2026, Wunsch des Users: Art und Wertung als zwei gleiche Chips („⇄ Training“ oder golden „⇄ Wettkampf“,
  „⇄ Ganze“/„⇄ Zehntel“), ab 25rem Breite der Box oben rechts an der großen Zahl, sonst darunter.
- 30.11.2026: Auf der Basis Gate grün, Skriptprüfung 0 FAIL von 403.

## Abschluss

1. Beide Branches übernommen, Gate und Skriptprüfung auf der Basis grün.
2. Der User spielt einen frischen Dump ein (`./scripts/vereinsheim dev-restore spiegel`). Geprüft wird nach den
   Abschnitten „Verification“ beider Teilpläne an seinem Konto, er meldet sich selbst an.
3. Mit seinem OK nach `main`, danach Release. Nach dem Release rechnet Spiegel alle Projektionen im Hintergrund neu.
