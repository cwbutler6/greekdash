#!/bin/sh
# Vercel's build command (see vercel.json).
# Only the production build may change the database. Preview builds run for every
# pull request, before anyone has approved it, and may share the live database.
set -e

case "$VERCEL_ENV" in
  production)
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
