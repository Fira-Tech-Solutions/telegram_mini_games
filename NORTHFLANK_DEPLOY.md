# Northflank Sandbox Deployment Guide

Deploy the platform on Northflank's Sandbox plan using **1 PostgreSQL addon** and **2 always-on services** (`api` and `bot`), paired with **Upstash Redis**, **Cloudflare R2** (or **Supabase Storage**), and a static host for `frontend/`.

---

## 1. PostgreSQL Addon & Secret Group

1. In your Northflank project, create a **PostgreSQL** addon (e.g. `casino-postgres`).
2. Create a **Secret Group** (e.g. `casino-env`) and link the addon's connection string to:
   - `DATABASE_URL` (e.g. `postgresql://...?sslmode=require` or Northflank's injected Postgres URI)
   - `DIRECT_URL` (same value as `DATABASE_URL` unless using an external pooler like Neon/PgBouncer, in which case set `DIRECT_URL` to the non-pooled Postgres URI)
3. Add the shared environment variables to the Secret Group:
   - `JWT_SECRET` (random string, 32+ chars)
   - `JWT_EXPIRY=1h`
   - `JWT_REFRESH_EXPIRY=7d`
   - `BOT_TOKEN` (from `@BotFather`)
   - `TELEGRAM_MINI_APP_URL` (your deployed frontend HTTPS URL)
   - `TELEGRAM_ADMIN_CHANNEL_ID` (your private Telegram admin group ID, e.g. `-100...`)
   - `CHANNEL_BOT_SECRET` (random shared secret between `api` and `bot`)

---

## 2. Deploy `api/` (Service #1 — Public HTTP Service)

1. Create a **Combined Service** from your Git repository:
   - **Name:** `casino-api`
   - **Build Options:** Dockerfile
   - **Build Context:** `/api`
   - **Dockerfile Path:** `/api/Dockerfile`
2. **Networking:**
   - **Port:** `3000` (HTTP, **Publicly exposed**)
   - Note the public service URL (e.g. `https://p01--casino-api--xxxx.code.run`)
3. **Health Check:**
   - **Type:** HTTP `GET`
   - **Path:** `/health`
   - **Port:** `3000` (expects `200 OK` with `{"status":"ok"}`)
4. **Environment / Secret Group:**
   - Link the `casino-env` Secret Group
   - Set:
     - `NODE_ENV=production`
     - `PORT=3000`
     - `CORS_ORIGINS=https://your-frontend-domain.com` (comma-separated if multiple origins)
     - `REDIS_URL` (from Step 4 — Upstash)
     - `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` (from Step 4 — R2/Supabase)
     - Optional SMS webhook: `SMS_WEBHOOK_SECRET`, `ALLOWED_SMS_SENDERS=CBE,telebirr,CBEBirr`
5. On startup, the container automatically runs `npx prisma migrate deploy` and starts `node dist/main.js`.
6. *(First deploy only)* Either set `SEED_ON_BOOT=true` temporarily on `casino-api` (to auto-seed on startup) or run inside `casino-api`'s **Shell** tab:
   ```bash
   npm run prisma:seed:prod
   ```

---

## 3. Telegram Bot (`BotModule` Webhook in `api/`, or Optional `bot/` Worker)

The Grammy Telegram bot is integrated directly into `api/` (`BotModule`) via webhook (`POST /bot/webhook`), so you only need **1 always-on Northflank service (`casino-api`)** for both the API and the Telegram bot:

1. On `casino-api`, set:
   - `BOT_TOKEN` (from `@BotFather`)
   - `API_BASE_URL=https://your-northflank-api-url`
   - `BOT_WEBHOOK_SECRET` (optional random secret verified against `X-Telegram-Bot-Api-Secret-Token`)
   - `BOT_SET_WEBHOOK_ON_BOOT=true` (registers `https://<API_BASE_URL>/bot/webhook` automatically on boot; or trigger `POST /api/bot/set-webhook` with header `x-internal-secret: <CHANNEL_BOT_SECRET>`)
2. *(Optional standalone mode)* `bot/` remains in the repository if you ever want to deploy a separate long-polling worker (`Build Context: /bot`, `Dockerfile Path: /bot/Dockerfile`, no public ports, replica count `1`). Do not run polling and webhook simultaneously with the same `BOT_TOKEN`.

---

## 4. Upstash Redis, S3 Storage, Frontend & `@BotFather`

### Upstash Redis
1. Create a free Redis database at [Upstash](https://upstash.com/).
2. Copy the TLS connection string (`rediss://default:<password>@<host>:<port>`) and set `REDIS_URL` on `casino-api`.

### S3-Compatible Object Storage (Cloudflare R2 or Supabase Storage)
- **Cloudflare R2:**
  - Create a bucket (e.g. `casino-uploads`) and enable Public Development URL (`r2.dev`) or a custom domain.
  - Create an R2 API Token (Object Read & Write) and set:
    - `S3_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com`
    - `S3_REGION=auto`
    - `S3_BUCKET=casino-uploads`
    - `S3_ACCESS_KEY_ID=<key>`
    - `S3_SECRET_ACCESS_KEY=<secret>`
    - `S3_PUBLIC_BASE_URL=https://pub-<id>.r2.dev`
- **Supabase Storage:**
  - Create a public bucket (e.g. `casino-uploads`) and generate S3 access keys under Project Settings -> Storage -> S3 Access Keys.
  - Set:
    - `S3_ENDPOINT=https://<project_ref>.supabase.co/storage/v1/s3`
    - `S3_REGION=<project_region>`
    - `S3_BUCKET=casino-uploads`
    - `S3_ACCESS_KEY_ID=<key>`
    - `S3_SECRET_ACCESS_KEY=<secret>`
    - `S3_PUBLIC_BASE_URL=https://<project_ref>.supabase.co/storage/v1/object/public/casino-uploads`

### Frontend (Vercel) & `@BotFather`
1. Import the repository on **Vercel**:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Vite (configured in `frontend/vercel.json` with SPA fallback rewrites)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variable:** `VITE_API_URL=https://your-northflank-api-url` (no trailing slash)
2. Add your deployed Vercel URL (e.g. `https://your-app.vercel.app`) to `CORS_ORIGINS` on `casino-api` and `TELEGRAM_MINI_APP_URL` in `casino-env`.
3. In Telegram **`@BotFather`**:
   - Run `/setmenubutton` (or `/newapp`) and set the Mini App URL to your deployed HTTPS Vercel URL.
