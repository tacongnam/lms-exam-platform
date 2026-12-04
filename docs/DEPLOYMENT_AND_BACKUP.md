# Free-Tier Deployment & Backup Guide

## 1. Architecture Summary
- **Frontend & API Routes**: Next.js (App Router) deployed on **Vercel Hobby (Free)**.
- **Backend, Auth, Database & Storage**: **Supabase Free Tier** (PostgreSQL, Auth, Storage, RLS).
- **Email Services**: None. Email confirmation and email-based password recovery are disabled; account recovery is administrator-assisted via `/account-recovery` and `/admin/recovery`.
- **Autosave**: Strictly device-local via **IndexedDB** (`src/lib/local-autosave/indexeddb.ts`). No temporary answers are transmitted to Supabase before explicit submission.

## 2. Supabase Free Configuration Checklist
1. Create a Supabase project on the Free plan.
2. Run migrations in order inside **SQL Editor** (or `supabase db push`):
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_storage.sql`
3. **Auth Settings**:
   - Under **Authentication → Providers → Email**, disable **Confirm email** so students can register and sign in immediately without SMTP/email delivery.
   - Under **Authentication → Providers → Google**, enter `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` and add `${NEXT_PUBLIC_APP_URL}/auth/callback` to authorized redirect URIs.
4. **Environment Variables** (set in Vercel Project Settings and `.env.local`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (Server-only; never prefix with `NEXT_PUBLIC_`)
   - `AUTH_GOOGLE_ID`
   - `AUTH_GOOGLE_SECRET`
   - `NEXT_PUBLIC_APP_URL`

## 3. Free-Tier Constraints & Mitigation
- **Database Size (500 MB)**: Temporary autosave drafts are never written to PostgreSQL; only official final submissions and grading results are stored.
- **File Storage (1 GB) & Bandwidth (5 GB)**: Images are compressed client-side to WebP (`compressImageIfNeeded`), MIME types are strictly whitelisted, and per-file limits (10–15 MB) are enforced.
- **Inactivity Pausing**: Supabase Free projects pause after 7 days of inactivity. Resume via the Supabase Dashboard before scheduled exam windows, or ping `/api/health` during active school days.

## 4. Zero-Cost Database Export & Backup Procedures
Perform regular backups without paid infrastructure:

### Option A: `pg_dump` (Full Schema + Data)
```bash
pg_dump "postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres" \
  --format=custom \
  --no-owner \
  --file="lms_backup_$(date +%Y%m%d).dump"
```

### Option B: SQL / CSV Table Export via Supabase CLI
```bash
supabase db dump --db-url "postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres" -f backup.sql
```
Store encrypted `.dump` / `.sql` backups in your institution's offline archive or Google Drive.
