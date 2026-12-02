-- Übungen werden Ziele (ein Modell, „Ziele und Üben“ Stufe 2). Nur Daten, kein Schema; die Werte `shot` und `spread`
-- von "DiaryGoalMeasure" legt die Migration davor an, damit sie hier schon festgeschrieben sind.

-- Jede Übung wird ein offenes Ergebnisziel mit derselben Kennung, Messart und Messlatte. Beginn: der frühere von Anlage
-- (Tag in der Anzeige-Zone von Spiegel, Europe/Berlin) und erstem Abend, der die Übung gewählt hat; LEAST übergeht NULL.
-- Eine Übung im Papierkorb wird ein Ziel im Papierkorb mit derselben Löschzeit.
INSERT INTO "DiaryGoal" ("id", "userId", "familyId", "title", "note", "kind", "from", "to", "measure", "threshold",
  "scoring", "shots", "cards", "deletedAt", "createdAt", "updatedAt")
SELECT x."id", x."userId", x."familyId", x."name", x."note", 'result',
  LEAST((x."createdAt" AT TIME ZONE 'Europe/Berlin')::date,
        (SELECT min(e."day") FROM "DiaryEntry" e WHERE e."exerciseId" = x."id")),
  NULL,
  (CASE x."kind" WHEN 'above' THEN 'shot' WHEN 'series' THEN 'series' WHEN 'target' THEN 'card'
                 WHEN 'group' THEN 'spread' END)::"DiaryGoalMeasure",
  x."threshold", x."scoring",
  CASE x."kind" WHEN 'above' THEN NULL WHEN 'target' THEN x."cardShots" ELSE x."seriesShots" END,
  'all', x."deletedAt", x."createdAt", x."updatedAt"
FROM "DiaryExercise" x
ON CONFLICT ("id") DO NOTHING;

-- Alle Scheiben eines Eintrags mit Übung gelten als mit diesem Ziel geübt: die Übung wird die Vorgabe des Abends.
UPDATE "DiaryEntry" SET "practiceGoalId" = "exerciseId"
WHERE "exerciseId" IS NOT NULL AND "practiceGoalId" IS NULL;
