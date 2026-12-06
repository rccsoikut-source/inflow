# Inflow CRM

Inflow is a CRM for a small sales team that sells through social media. It brings Facebook Messenger, Facebook comments, Instagram DMs and comments, WhatsApp and Facebook Lead Ads into one inbox. It turns new conversations into leads, tracks them through a pipeline, and schedules posts to your Pages and Instagram accounts.

| Module | What it does |
|---|---|
| **Today** | The landing screen. It shows who is waiting for a reply (longest wait first), follow-ups due today, and posts going out next. |
| **Inbox** | All conversations and comments from every channel in one list. It has a *response clock*, assignment, team notes, saved replies (type `/`), close and snooze, and a WhatsApp template sender for when the 24-hour window is closed. |
| **Leads** | A drag-and-drop pipeline board and a list view. Each lead has a page with a stage stepper, deal value, follow-ups, a call/meeting/note timeline, contact details and Lead Ad form answers. |
| **Calendar** | A month view for planning posts. Write once, then publish now or schedule to Facebook Pages and Instagram. Supports single images, carousels, Reels and link posts, plus drafts. |
| **Analytics** | Follower growth, first-reply time against your target, lead sources, pipeline by stage, reasons deals were lost, and a team leaderboard. |
| **Settings** | Connected channels, the team and its roles, pipeline stages, saved replies and your own password. |

**The response clock.** Every customer's avatar has a ring that fills while they wait for a reply. It is jade at first, turns amber at half your reply target, and turns coral once the target has passed. The default target is 15 minutes; change it with `RESPONSE_TARGET_MINUTES`.

---

## Quick start (local)

Requirements: Node 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env              # fill in DATABASE_URL, SESSION_SECRET, ENCRYPTION_KEY, CRON_SECRET
npm run db:migrate
npm run db:seed -- --demo         # admin user + sample data (leave out --demo for a clean start)
npm run dev                       # http://localhost:3000
```

To generate the secrets:

```bash
openssl rand -hex 32       # SESSION_SECRET
openssl rand -base64 32    # ENCRYPTION_KEY (must decode to 32 bytes)
openssl rand -hex 16       # CRON_SECRET
```

Sign in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. If you didn't set them, the defaults are `admin@inflow.local` / `change-me-now`; change that password straight away under **Settings → Your account**. The demo data also creates `tanvir@`, `nadia@` and `rakib@inflow.local` with the same password, so you can try the Manager and Agent roles.

Demo channels (any channel whose ID starts with `demo-`) never call Meta. Replies and publishing are simulated, so you can try every flow offline.

---

## Connecting Meta (Facebook, Instagram, WhatsApp)

All three platforms go through **one Meta app**.

### 1. Create the app
1. Go to developers.facebook.com, choose **My Apps → Create app**, and pick the **Business** type.
2. Add these products: **Facebook Login for Business**, **Messenger**, **Instagram** (API setup with Facebook Login), **Webhooks** and **WhatsApp**.
3. Copy the **App ID** and **App Secret** into `META_APP_ID` and `META_APP_SECRET`.

### 2. OAuth redirect
Under *Facebook Login for Business → Settings*, add this valid OAuth redirect URI:
```
https://YOUR-DOMAIN/api/integrations/meta/callback
```

### 3. Webhooks
Use **one callback URL for every object**:
```
Callback URL:  https://YOUR-DOMAIN/api/webhooks/meta
Verify token:  the value of META_WEBHOOK_VERIFY_TOKEN
```
| Object | Fields to subscribe |
|---|---|
| Page | `messages`, `message_echoes`, `message_reads`, `messaging_postbacks`, `feed`, `leadgen` |
| Instagram | `messages`, `comments` |
| WhatsApp Business Account | `messages` |

Every request is checked against the `X-Hub-Signature-256` HMAC. Events are stored in `webhook_events` before they are processed, so you can inspect or replay any that fail.

### 4. Connect accounts in Inflow
- **Facebook and Instagram:** go to *Settings → Channels → Connect Facebook & Instagram*, log in, and choose your Pages. Every Page you pick is connected, along with the Instagram professional account linked to it. Inflow subscribes each Page to webhooks automatically.
- **WhatsApp:** in Meta Business Settings, create a **System User**, give it access to your WhatsApp account, and generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management`. Then paste the Phone number ID, the WABA ID and the token into *Settings → Channels → Add a WhatsApp number*.

### 5. App Review
In Development mode the app only works for people who have a role on the app. Before your real customers' messages will arrive, submit these permissions for **Advanced Access**:

`pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`, `pages_manage_posts`, `read_insights`, `leads_retrieval`, `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `instagram_content_publish`, `instagram_manage_insights`, `business_management`.

To reply to Messenger and Instagram messages more than 24 hours old (up to 7 days), you also need the **Human Agent** feature.

### Platform rules Inflow enforces
- **Messenger and Instagram:** you can reply freely within 24 hours of the customer's last message, and for up to 7 days using the `HUMAN_AGENT` tag. After that, replies are blocked and the reply box explains why.
- **WhatsApp:** you can send free-form replies only within the 24-hour window. After that, only approved templates can be sent; the inbox lists them from your WhatsApp account.
- **Instagram posts** need at least one image or video, and captions are limited to 2,200 characters.
- **Insights:** Meta retires metrics often. Inflow tries several candidate metrics for each stat and ignores any that have been removed, so a deprecation never breaks the sync.

---

## Deploying

### Option A: Docker (VPS, includes Postgres and the scheduler)
```bash
cp .env.example .env    # set APP_URL to your public https URL
docker compose up -d --build
docker compose exec app npx tsx scripts/seed.ts
```
Put it behind a reverse proxy with HTTPS (Caddy, Nginx or Cloudflare Tunnel). Meta requires HTTPS for webhooks and OAuth.

### Option B: Vercel + managed Postgres (Neon, Supabase, RDS)
1. Set the environment variables in Vercel, and run `npm run db:migrate` against the production database.
2. `vercel.json` already sets up two cron jobs: publish every minute and sync insights every 6 hours. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically. Per-minute crons need a Pro plan.
3. **Media uploads:** serverless file systems are temporary. Replace the two functions in `src/lib/storage.ts` with S3, R2 or Cloudinary uploads that return a public URL.

### Scheduler
Scheduled posts and insight syncs run through `GET /api/cron/publish` and `GET /api/cron/insights`, protected by `CRON_SECRET`. On your own server, `npm run worker` calls both on a timer; Docker runs it for you. Claiming posts to publish is atomic, so running more than one worker never double-posts.

---

## Roles

| | Agent | Manager | Admin |
|---|---|---|---|
| Own and unassigned leads and conversations | ✓ | ✓ | ✓ |
| All leads and conversations, reassign to anyone | | ✓ | ✓ |
| Analytics, pipeline stages, saved replies | | ✓ | ✓ |
| Connect channels, manage the team | | | ✓ |

When someone replies to an unassigned conversation, it is assigned to them. New conversations are assigned to the active teammate with the fewest open conversations. Changing someone's role, deactivating them or resetting their password signs them out everywhere straight away.

---

## Architecture

```
src/
  app/
    (app)/            Signed-in pages: Today, inbox, leads, calendar, analytics, settings
    api/webhooks/meta One endpoint for Page, Instagram and WhatsApp events
    api/integrations  Meta OAuth connect + callback
    api/cron          Publish due posts, sync insights
    api/media         Upload and serve post media
    login/
  db/schema.ts        Drizzle schema (Postgres)
  lib/
    meta/             Graph client, OAuth, messaging, publishing, insights, webhook handling
    inbox/ingest.ts   Contact matching, threads, dedupe, auto-leads
    auth.ts           Signed JWT session cookies, re-checked against the DB on every request
    crypto.ts         AES-256-GCM encryption for stored access tokens
    scheduler.ts      Publishing pipeline
  proxy.ts            Route protection (Next.js 16 proxy)
drizzle/              SQL migrations
scripts/              migrate, seed, worker
```

**Stack:** Next.js 16 (App Router, Server Actions) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM + PostgreSQL · jose · bcrypt · Recharts · dnd-kit.

**Security:**
- Access tokens are encrypted at rest, and every Graph call carries `appsecret_proof`.
- Webhooks are signature-checked, and the OAuth `state` is checked in constant time.
- Session cookies are httpOnly and SameSite.
- Every server action re-checks permissions.
- Login takes the same time whether or not the account exists.
- Security headers are set in `next.config.ts`.

### Changing the schema
Edit `src/db/schema.ts`, then:
```bash
npm run db:generate     # writes a new SQL migration in drizzle/
npm run db:migrate
```

## Next steps you may want
- Store media in S3 or R2 (needed for serverless hosting).
- Import leads from CSV, and export them.
- Real-time inbox updates over Server-Sent Events. The inbox currently refreshes every 5 seconds.
- Two-factor sign-in for admins.
