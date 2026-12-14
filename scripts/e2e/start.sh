#!/usr/bin/env bash
# A local Supabase for the test bench: the repository's migrations on an empty database, in Docker.
# Writes its addresses and keys to /tmp/sb.env (SB_API_URL, SB_ANON_KEY, SB_SERVICE_ROLE_KEY, SB_DB_URL...).
set -euo pipefail
cd "$(dirname "$0")/../.."
# the live project is configured online: the local one needs a config file
[ -f supabase/config.toml ] || supabase init --force > /dev/null
# the alerts trigger calls the live push function by its address: here, the local one (inside Docker's network)
sed -i 's#https://jmedorwtksxxnzwyjvbz.supabase.co/functions/v1/push#http://kong:8000/functions/v1/push#g' supabase/migrations/*.sql
supabase start -x studio,imgproxy,logflare,vector,supavisor,mailpit 2>&1 | tee /tmp/start.log | grep -v -i "key\|secret\|jwt"
supabase status -o env 2>/dev/null | grep -E '^[A-Z_]+=' | sed 's/^/SB_/' > /tmp/sb.env
grep -o '^SB_[A-Z_]*' /tmp/sb.env | tr '\n' ' '; echo
