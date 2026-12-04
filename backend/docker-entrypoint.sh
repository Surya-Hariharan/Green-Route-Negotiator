#!/bin/sh
# Refuse an unfit production configuration, bring the schema and reference data up to date, then serve.
# One process: rate limits and audio caches are held in memory.
set -e
python -m app.manage check
python -m app.manage setup
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" \
    --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}"
