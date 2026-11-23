-- The user's default calculation system for new charts (planetary model +
-- ayanamsa), chosen on /account. Nullable: null means the app default
-- (Drik + Lahiri), so existing users are unaffected and nothing is backfilled.
-- Written by hand and applied with `prisma migrate deploy`, because
-- `migrate dev` also tries to rewrite the place-table indexes
-- (see tests/place-schema-indexes.test.ts).

-- AlterTable
ALTER TABLE "user" ADD COLUMN "defaultCalculationSystem" JSONB;
