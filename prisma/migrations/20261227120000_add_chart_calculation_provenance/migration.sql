-- The calculation system behind each saved chart (spec surya-siddhanta-makaranda,
-- Task 6). Additive and nullable, so the previous release keeps working while
-- this runs. Written by hand and applied with `prisma migrate deploy`, because
-- `migrate dev` also tries to rewrite the place-table indexes
-- (see tests/place-schema-indexes.test.ts).

-- AlterTable
ALTER TABLE "unified_chart" ADD COLUMN "calculationPreset" TEXT,
ADD COLUMN "calculationPresetVersion" TEXT,
ADD COLUMN "calculationSettings" JSONB;

-- Every computed chart so far is Drik + Lahiri: saving any other system was
-- refused until now. Only the new columns are written; chart data and
-- "chartHash" stay as they are. The component versions were never recorded for
-- these rows, so they are left empty rather than guessed.
UPDATE "unified_chart"
SET "calculationPreset" = 'drik_lahiri_v1',
    "calculationPresetVersion" = '1.0.0',
    "calculationSettings" = jsonb_build_object(
      'settings', jsonb_build_object(
        'planetaryModel', 'drik',
        'ayanamsa', jsonb_build_object('id', 'lahiri', 'adjustmentArcseconds', 0),
        'nodeModel', 'true',
        'houseSystem', 'whole_sign',
        'sunrise', CASE
          WHEN COALESCE("birthInput"->>'sunriseMode', "sunriseMode") = 'jhora' THEN 'jhora_6am'
          ELSE 'precise_swiss'
        END,
        'vimshottariYearBasis', 'gregorian_mean'
      ),
      'componentVersions', '{}'::jsonb
    )
WHERE "source" = 'compute'
  AND COALESCE("birthInput"->>'calculationProfile', 'drik_lahiri_v1') = 'drik_lahiri_v1';
