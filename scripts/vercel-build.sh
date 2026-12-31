#!/bin/sh
# Vercel's build command (see vercel.json).
# Only the production build may change the database. Preview builds run for every
# pull request, before anyone has approved it, and may share the live database.
set -e

case "$VERCEL_ENV" in
  production)
    # Stop before anything changes when file storage is not set up. A failed
    # build is safe: the live site keeps running its current version.
    missing=""
    for name in R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET; do
      eval "value=\${$name:-}"
      if [ -z "$value" ]; then missing="$missing $name"; fi
    done
    if [ -n "$missing" ]; then
      echo "File storage is not set up. Add these variables in Vercel, for Production:$missing" >&2
      exit 1
    fi
    prisma migrate deploy
    ;;
  preview | development)
    echo "Skipping database migrations: this is a $VERCEL_ENV build."
    ;;
  *)
    echo "VERCEL_ENV is not set, so this build can't tell whether it is production." >&2
    echo "Turn on 'Automatically expose System Environment Variables' in Vercel." >&2
    exit 1
    ;;
esac

prisma generate
next build

# Bring over files that are still only in Supabase, before this version goes live
if [ "$VERCEL_ENV" = production ]; then
  tsx scripts/copy-files-to-r2.ts
fi
