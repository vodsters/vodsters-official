#!/bin/bash
set -u
DB="postgresql://postgres.wmyoqarcjxyfxbhblcqo:TACHIpi1000@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
BACKUP="vodsters-initial-db.backup"
SKIP="auth|storage|realtime|_realtime|supabase_functions|supabase_migrations|extensions|graphql|graphql_public|pgsodium|pgsodium_masks|vault|net|cron|pgbouncer"

# 0) Placeholder for Lovable's internal role, so the permission grants don't fail
psql "$DB" -c "DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sandbox_exec') THEN
    CREATE ROLE sandbox_exec NOLOGIN;
  END IF;
END \$\$;"

# 1) User accounts first: your tables point to them, so they must exist before the rest
#    users goes first, then the other auth tables; login-token tables are skipped
pg_restore -l "$BACKUP" | grep -E "TABLE DATA auth users " > auth_list.txt
pg_restore -l "$BACKUP" | grep -E "TABLE DATA auth " \
  | grep -vE "schema_migrations|TABLE DATA auth users |sessions|refresh_tokens|mfa_amr_claims|flow_state|one_time_tokens" \
  >> auth_list.txt

pg_restore --no-owner --data-only -L auth_list.txt -d "$DB" "$BACKUP" 2>&1 | tee restore_auth.log

# 2) Storage bucket settings (no file contents)
pg_restore -l "$BACKUP" | grep -E "TABLE DATA storage buckets " > storage_list.txt

pg_restore --no-owner --data-only -L storage_list.txt -d "$DB" "$BACKUP" 2>&1 | tee restore_storage.log

# 3) Everything else: your tables, data, functions, types, policies, permissions
pg_restore -l "$BACKUP" \
| grep -vE "^[0-9]+; [0-9]+ [0-9]+ [A-Z ]+ ($SKIP) " \
| grep -vE "SCHEMA - ($SKIP|public) " \
> main_list.txt

pg_restore --no-owner -v -L main_list.txt -d "$DB" "$BACKUP" 2>&1 | tee restore_main.log

# Optional cleanup: remove the placeholder role
psql "$DB" -c "REASSIGN OWNED BY sandbox_exec TO postgres; DROP OWNED BY sandbox_exec; DROP ROLE sandbox_exec;"

echo "---- Errors (ignore 'already exists') ----"
grep -h "error:" restore_auth.log restore_storage.log restore_main.log | grep -v "already exists"


#https://wmyoqarcjxyfxbhblcqo.supabase.co/auth/v1/callback

#https://wmyoqarcjxyfxbhblcqo.supabase.co

