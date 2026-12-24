#!/bin/sh
# Vercel's build (vercel.json -> `npm run vercel-build`). Docker and local builds
# use `npm run build`; docker-entrypoint.sh applies migrations there.
#
# Production applies pending migrations before the new deployment goes live, so
# the code never serves against a schema that lacks its columns. A failed
# migration fails the build and the previous deployment stays up.
#
# The migration runs after `next build`, so a build that fails leaves the
# database untouched. The old code keeps serving while the migration runs, so a
# migration must stay compatible with it (add first, remove in a later release).
set -eu

# Preview deployments must never migrate: an unmerged branch could otherwise
# change the production database. An unknown environment fails the build rather
# than silently skipping the migration.
case "${VERCEL_ENV:-}" in
  production | preview | development) ;;
  *)
    echo "vercel-build: VERCEL_ENV is '${VERCEL_ENV:-}'. Enable 'Automatically expose System Environment Variables' in the Vercel project settings." >&2
    exit 1
    ;;
esac

prisma generate
next build

if [ "$VERCEL_ENV" = "production" ]; then
  prisma migrate deploy
else
  echo "vercel-build: $VERCEL_ENV build, skipping database migrations"
fi
