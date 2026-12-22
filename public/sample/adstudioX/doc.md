# Ad Studio X — Meta, Facebook & Instagram Integration Architecture (`doc.md`)

**Platform:** Ad Studio X  
**Framework:** Next.js `16.4.6` (App Router + Turbopack), React `19.3.0`, Tailwind CSS `4.3.3`  
**Database:** MongoDB (`mongodb` `7.10.0`, database `adstudioX`)  
**Meta Integration:** Meta Graph API `v27.0`  
**Testing:** Vitest `3.2.7`  

---

## 1. Executive Summary

Ad Studio X is a multi-tenant social media management, publishing, analytics, scheduling, and customer engagement platform built around **per-workspace, per-user Meta OAuth 2.0 integration**.

Unlike single-tenant apps that hardcode global tokens or Meta credentials in server environment variables, **Ad Studio X uses zero default Meta accounts or global permanent tokens**. Every user configures and authenticates their own Meta App and connects their own Facebook Pages and Instagram Business accounts strictly isolated inside their workspace.

```mermaid
flowchart LR
  User["Workspace User"] --> UI["Ad Studio X UI (Dashboard & Publisher)"]
  UI -->|"1. Configure App ID / Secret / config_id"| Setup["MetaAppConfig (Encrypted)"]
  UI -->|"2. OAuth 2.0 PKCE/State"| MetaOAuth["Meta Graph API v27.0 OAuth"]
  MetaOAuth -->|"3. Short -> Long-Lived Token"| Conns["MetaConnection & SocialConnection"]
  Conns --> FB["Facebook Page Tab (Analytics, Posts, Comments, Page Messages)"]
  Conns --> IG["Instagram Tab (Analytics, Posts/Reels, Comments, DMs)"]
  Conns --> Pub["Publisher Studio (Facebook, Instagram, Multi-Platform + Scheduler)"]
  Webhook["Meta Webhooks (HMAC-SHA256)"] -->|"Real-Time Events"| InboxDB["InboxThreads & InboxMessages"]
```

---

## 2. Core Security & Multi-Tenant Architecture

### 2.1 Zero Global Credentials
- Server environment variables (`.env.example`) hold **only infrastructure config**:
  - `MONGODB_URI`, `MONGODB_DB_NAME`
  - `ADSTUDIOX_ADMIN_PASSWORD`, `ADSTUDIOX_SESSION_SECRET`, `AUTH_REMEMBER_SECRET`
  - `TOKEN_ENCRYPTION_KEY`, `MEDIA_SIGNING_SECRET`
  - `APP_PUBLIC_URL`, `META_GRAPH_VERSION=v27.0`, `MEDIA_STORAGE_DIR`
- **No Meta App ID, App Secret, User Access Token, or Page Token exists in global server configuration.**

### 2.2 Per-Workspace Isolation & Encryption
- Every API request resolves its authenticated identity and active workspace exclusively through `requireWorkspaceSession()` in `src/Backend/Auth/workspaceSession.ts` (never trusting client-supplied workspace IDs).
- Sensitive credentials (`appSecret`, user OAuth access tokens, Page access tokens) are encrypted before database storage using `encryptSecret()` / `decryptSecret()` in `src/Backend/Security/crypto.ts`.
- OAuth state nonces (`oauth_states`) and account selection tokens (`oauth_pending_selections`) are hashed (`sha256Hex`) before storage and strictly verified against the initiating user and workspace.
- Disconnecting Meta completely removes **only** that workspace's Meta app configuration, OAuth tokens, discovered Facebook Pages, Instagram accounts, inbox threads/messages, and clears default leftovers so a fresh Meta account or different company can be connected from scratch.

---

## 3. Meta Onboarding, OAuth 2.0 & Account Lifecycle

### 3.1 Step-by-Step Connection Flow
1. **Configure Meta App (`Account & Setup`)**
   - Under **Social Integrations → Meta**, users enter their own **Meta App ID**, **Meta App Secret**, and optional **Facebook Login Configuration ID (`config_id`)**.
   - Includes a concise **"Where can I find these details?"** guide linking to Meta for Developers, plus copyable **OAuth Redirect URI**.
2. **OAuth Authorization (`GET /api/integrations/meta/connect`)**
   - Redirects to Meta Dialog with cryptographically signed `state` tied to `workspaceId` and `userId`.
   - When `config_id` is configured, launches **Facebook Login for Business** (`config_id`); otherwise requests standard scoped Meta permissions.
3. **Token Exchange & Asset Discovery (`GET /api/integrations/meta/callback`)**
   - Exchanges authorization `code` via `metaGraphFetch` and upgrades to long-lived tokens where supported.
   - Automatically discovers all accessible **Facebook Pages** (`/me/accounts` + granular scope target fallback) and **Instagram Business Accounts** (`instagram_business_account`, `connected_instagram_account`, `/me/assigned_instagram_accounts`).
   - Saves and auto-connects the discovered Pages and Instagram accounts into `social_connections` (or opens selective picker via `/api/integrations/meta/accounts/select`), preventing duplicates across connected vs. available account lists.
4. **Dynamic Sidebar & Meta Sub-Tabs**
   - Once connected, the UI dynamically reveals:
     - **Facebook** tab (`tab=fb`) **only** when at least one Facebook Page is connected.
     - **Instagram** tab (`tab=instagram`) **only** when at least one Instagram Professional account is connected.
5. **Clean Account Switching & Full Reset (`POST /api/integrations/meta/disconnect`)**
   - Users can disconnect an individual Page/IG account or execute a **Full Meta Disconnect**, which clears `meta_app_configs`, `meta_connections`, `social_connections`, `oauth_states`, `oauth_pending_selections`, `inbox_threads`, and `inbox_messages` for that workspace—returning Meta Integration to its fresh initial setup state with zero leftover credentials.

```mermaid
sequenceDiagram
  participant User
  participant AdStudioX as Ad Studio X Backend
  participant MongoDB
  participant Meta as Meta Graph API v27.0

  User->>AdStudioX: Save Meta App ID, Secret & config_id
  AdStudioX->>MongoDB: Encrypt & store in meta_app_configs
  User->>AdStudioX: Click Connect Meta Account
  AdStudioX->>MongoDB: Store hashed OAuthState (workspaceId, userId)
  AdStudioX-->>User: Redirect to Meta OAuth Consent
  User->>Meta: Approve Permissions & Assets (Pages / IG)
  Meta-->>AdStudioX: Redirect to /api/integrations/meta/callback?code=...&state=...
  AdStudioX->>Meta: Exchange code -> token + discover Pages & IG accounts
  AdStudioX->>MongoDB: Encrypt & save tokens in meta_connections + social_connections
  AdStudioX-->>User: Redirect to /dashboard?tab=meta (FB & IG tabs unlocked)
```

---

## 4. Platform Dashboards: Facebook & Instagram Analytics, Editing & Moderation

Implemented across `src/Backend/Meta/analytics.ts`, `src/Frontend/DashBoard/Components/MetaPlatformDashboard.tsx`, and `src/Frontend/DashBoard/Components/MetaIntegrationHub.tsx`:

### 4.1 Instagram Tab (`Social Integrations → Meta → Instagram`)
- **Account Overview:** Total Posts, Total Followers, Total Following, profile bio/picture, and verification timestamp.
- **Post & Reel Management:** Paginated grid of live published images, carousels (interactive slide navigation), videos, and Reels fetched from `/{igUserId}/media`.
- **Per-Post Performance & Analytics:** Click any item to inspect `views`, `reach`, `likes`, `comments`, `shares`, `saves`, and calculated `engagementRate` (`totalInteractions / reach * 100`).
- **Delete & Repost:** Supports `DELETE /{mediaId}` (requires `instagram_manage_contents`) with 2-step confirmation and `"Edit & Repost in Publisher"` deep-link prefill (respecting Meta API's restriction against caption edits on published IG media).

### 4.2 Facebook Tab (`Social Integrations → Meta → Facebook`)
- **Page Overview:** Total Followers, Total Likes, Total Published Posts, Page category/about.
- **Post Management & Analytics:** Paginated published posts (`Photo`, `Video`, `Reel`, `Album`, `Link`, `Post`) with `views`, `reach`, `impressions`, `likesAndReactions`, `comments`, `shares`, `totalEngagement`, and `engagementRate`.
- **Edit & Delete Posts:** Supports updating Facebook post captions (`POST /{postId}` via `updateFacebookPagePost`) and permanent post deletion (`DELETE /{postId}` via `deleteFacebookPagePost`) with confirmation modals.
- **Permission & Token Resilience:**
  - Resolves Page Access Tokens across both `/{pageId}?fields=access_token` and `/me/accounts`.
  - Uses progressive field fallback tiers on `/{pageId}/published_posts` so Meta `#10` (`pages_read_user_content`) on inline `comments.summary` never hides Page posts or crashes Page overview metrics.

---

## 5. Comments, Replies & Direct Messages (Embedded Platform Experience)

Comments and messages are **integrated directly inside the Facebook and Instagram platform tabs** (no separate sidebar Inbox tab):

### 5.1 Contextual Post Comments (`PostCommentsSection.tsx` + `/api/integrations/meta/posts/comments`)
- Opening any post or Reel inside the **Instagram** or **Facebook** tab renders live comments directly beneath the post metrics and caption:
  - View commenter avatars, usernames, timestamps, and text.
  - Expand/collapse nested comment replies (`View replies (N)`).
  - Post new top-level comments or reply directly to a specific customer comment (`POST /{commentId}/replies` on Instagram, `POST /{targetId}/comments` on Facebook).
  - Delete supported comments with inline 2-step confirmation (`DELETE /{commentId}`).

### 5.2 Platform-Scoped Direct Messages (`PlatformMessagesModal.tsx`)
- Inside the **Instagram** tab (**Messages** button & floating pill), users access Instagram DMs (`ig_dms`) for that connected IG account.
- Inside the **Facebook** tab (**Page Messages** button & floating pill), users access Facebook Page Messenger conversations (`fb_messages`).
- Features include:
  - Search conversations and filter unread threads.
  - Meta **24-hour standard messaging window** enforcement (`messagingWindowExpiresAt` tracked per thread).
  - Text and image replies (image attachments use workspace-scoped signed URLs requiring public HTTPS `APP_PUBLIC_URL`).
  - Automatic 15-second background polling while open plus unread notifications in `Top Bar.tsx` linking straight back to the exact post modal (`&postId=...`) or Messages drawer (`&messages=1`).

### 5.3 Real-Time Meta Webhooks (`/api/webhooks/meta`)
- **`GET /api/webhooks/meta`:** Verifies Meta's `hub.mode=subscribe` and `hub.verify_token` challenge.
- **`POST /api/webhooks/meta`:** Reads unparsed raw body, validates `X-Hub-Signature-256` HMAC-SHA256 signature via `crypto.timingSafeEqual` against the owning workspace's decrypted `App Secret`, routes `instagram` vs. `page` entries to matching workspace connections, ingests incoming DMs/comments/read/delivery events, and deduplicates via unique compound indexes on `externalMessageId`.
- **`POST /api/integrations/meta/inbox/subscribe`:** Subscribes connected Facebook Pages via `/{pageId}/subscribed_apps`.

---

## 6. Platform-Based Publisher & Automated Scheduler

Implemented in `src/Frontend/Publisher/PublisherWorkspace.tsx`, `src/Backend/Publisher/publishOrchestrator.ts`, `src/Backend/Publisher/scheduler.ts`, `src/Backend/Meta/facebookPublisher.ts`, and `src/Backend/Meta/instagramPublisher.ts`:

### 6.1 Horizontal Ribbon Platform Selector
- Dynamically renders connected platforms only:
  - **Facebook** — dedicated **Facebook Publishing Studio** with Page selector, format controls (`Text / Link`, `Photo`, `Album`, `Video / Reel`), copy editor, optional media uploader, and Facebook Feed preview.
  - **Instagram** — dedicated **Instagram Publishing Studio** with `@username` selector, format controls (`Post`, `Carousel`, `Reel`), 2,200-char counter, required media validations (8 MB image check, video Reel check, 2–10 Carousel ordering), and mobile IG preview.
  - **Multi-Platform** (displayed only when both Facebook & Instagram are connected) — lets users select multiple destinations simultaneously, optionally toggle **Customize per Platform** (`platformContents?: { facebook?: string; instagram?: string }`), switch live previews, and track per-platform publish results independently.

### 6.2 Idempotency, Media Storage & Background Scheduler
- **Idempotency:** Every publish attempt carries an `Idempotency-Key` enforced by MongoDB unique index on `publish_batches` (`{ workspaceId, idempotencyKey }`), preventing duplicate social posts on retries or double-clicks.
- **Partial Failure Handling:** Independent `Promise.allSettled` execution per connected account preserves partial successes (`Facebook succeeds` even if `Instagram fails` due to token expiry) and records exact per-account Meta API error codes.
- **Media Handling:** Server-side uploads (`/api/media/upload`) validate MIME/size limits, store assets under `.adstudiox-storage/media` scoped to workspace, and serve HMAC-signed public URLs (`/api/media/[id]/raw`) so Meta's servers can ingest Instagram photos, carousels, and Reels.
- **Automated Scheduler (`/api/publisher/scheduled` + `scheduler.ts`):** Converts wall-clock date/time + IANA timezone cleanly to UTC, stores jobs in `scheduled_posts`, executes via background worker with atomic lock acquisition (`status: "publishing"` preventing duplicates), and supports **Edit / Reschedule**, **Cancel**, **Retry**, and live status pills (`scheduled`, `publishing`, `published`, `failed`, `partial`, `cancelled`).

---

## 7. Codebase & API Inventory

### 7.1 Backend Modules (`src/Backend/`)
| Module | Purpose |
| :--- | :--- |
| `Config/env.ts` | Validates `META_GRAPH_VERSION` (`v27.0`), encryption/media secrets, public HTTPS origin, and webhook verify token. |
| `DB/mongodb.ts` & `DB/models.ts` | MongoDB connection lifecycle, collection getters, and unique/multi-tenant compound indexes across all 15 collections. |
| `Auth/workspaceSession.ts` | Session verification, workspace RBAC/isolation checks (`requireWorkspaceSession`). |
| `Security/crypto.ts` & `logger.ts` | AES-GCM secret encryption/decryption, SHA-256 hashing, and secret-redacted structured logging. |
| `Meta/graphClient.ts` & `httpError.ts` | Typed Meta Graph API `v27.0` HTTP client (`MetaApiError` with code/subcode flags) and consistent API error mapper. |
| `Meta/oauth.ts` | Meta app configuration, OAuth URL builder, code exchange, Page/IG discovery, selective connection, token verification, and complete disconnect/cleanup. |
| `Meta/analytics.ts` | Live Instagram & Facebook account metrics, paginated media/posts, post-level insights, Facebook caption edits, and post deletions. |
| `Meta/facebookPublisher.ts` & `instagramPublisher.ts` | Platform-specific publishing engines (FB text/photo/multi-photo/video; IG container upload, polling, carousel, Reel). |
| `Meta/inbox.ts` | Comment & DM synchronization, per-post comments (`getOrSyncPostComments`, `createOrReplyPostComment`), reply/delete actions, webhook HMAC verification & ingestion, and Page webhook subscriptions. |
| `Publisher/publishOrchestrator.ts` | Idempotent multi-platform fan-out with optional per-platform custom captions and partial-failure preservation. |
| `Publisher/draftsAndHistory.ts` & `scheduler.ts` | Workspace post drafts, publishing history batches/records, timezone-aware scheduling, and background job execution. |
| `Media/storage.ts` | Workspace-isolated local media storage and HMAC-signed raw delivery URLs. |

### 7.2 API Endpoints (`src/app/api/`)
- **Meta Setup, OAuth & Accounts:**
  - `GET/POST /api/integrations/meta/setup`
  - `GET /api/integrations/meta/status`
  - `GET /api/integrations/meta/connect`, `GET /api/integrations/meta/callback`
  - `GET /api/integrations/meta/facebook/connect`, `callback`, `pages`
  - `GET /api/integrations/meta/instagram/connect`, `callback`, `accounts`
  - `POST /api/integrations/meta/accounts/select`
  - `GET /api/integrations/meta/discover`, `GET /api/integrations/meta/connections`, `POST/DELETE /api/integrations/meta/connections/[id]`, `POST /api/integrations/meta/disconnect`
- **Facebook & Instagram Analytics, Posts, Comments & Messages:**
  - `GET/PATCH/DELETE /api/integrations/meta/facebook/analytics`
  - `GET/DELETE /api/integrations/meta/instagram/analytics`
  - `GET/POST /api/integrations/meta/facebook/posts`, `GET/POST /api/integrations/meta/instagram/posts`
  - `GET/POST/DELETE /api/integrations/meta/posts/comments`
  - `GET/POST /api/integrations/meta/inbox`, `GET/POST/DELETE /api/integrations/meta/inbox/[threadId]`, `GET/POST /api/integrations/meta/inbox/subscribe`
  - `GET/POST /api/webhooks/meta`
- **Publisher, Media & Scheduler:**
  - `POST /api/media/upload`, `GET /api/media/[id]`, `GET /api/media/[id]/raw`
  - `GET/POST /api/publisher/drafts`, `PATCH/DELETE /api/publisher/drafts/[id]`
  - `POST /api/publisher/publish`, `GET /api/publisher/history`
  - `GET/POST /api/publisher/scheduled`, `PATCH/DELETE /api/publisher/scheduled/[id]`, `POST /api/publisher/scheduled/process`

### 7.3 Primary Frontend Components (`src/Frontend/`)
- `DashBoard/Components/MetaIntegrationHub.tsx` — Meta app setup wizard, `"Where can I find these details?"` guidance, OAuth connect/switch/disconnect lifecycle, and dynamic platform sub-tabs.
- `DashBoard/Components/MetaPlatformDashboard.tsx` — Facebook & Instagram live analytics dashboards, paginated post grids, Edit/Delete modals, and embedded Messages triggers.
- `DashBoard/Components/PostCommentsSection.tsx` — Native comment threads, expandable replies, live reply composer, and comment deletion directly inside post modals.
- `DashBoard/Components/PlatformMessagesModal.tsx` — Platform-scoped Instagram DM & Facebook Page Messages interface with search, 24h window indicator, attachments, and webhook panel.
- `DashBoard/Components/Side Bar.tsx` & `Top Bar.tsx` — Dynamic connected Meta sub-navigation and live unread comment/DM notification routing to the respective platform tab.
- `Publisher/PublisherWorkspace.tsx` — Top horizontal ribbon platform selector with tailored Facebook, Instagram, and Multi-Platform composers, live previews, drafts, history, and scheduler UI.

### 7.4 MongoDB Collections (`src/Backend/DB/models.ts`)
`users`, `workspaces`, `workspace_members`, `meta_app_configs`, `meta_connections`, `oauth_states`, `oauth_pending_selections`, `social_connections`, `media_assets`, `post_drafts`, `publish_batches`, `publish_records`, `scheduled_posts`, `inbox_threads`, `inbox_messages`.

---

## 8. Meta for Developers Setup Checklist

When configuring a Meta App for any company workspace:
1. **Valid OAuth Redirect URI:** `https://<your-domain>/api/integrations/meta/callback` (displayed dynamically in Ad Studio X's Setup card).
2. **Public HTTPS URL:** Set `APP_PUBLIC_URL` to a public HTTPS domain/tunnel so Meta's servers can fetch Instagram media and deliver real-time Webhooks.
3. **Permissions & Use Cases (Meta App Dashboard → Use cases → Manage everything on your Page / Instagram / Messenger):**
   - **Core Connection & Publishing:** `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`
   - **Analytics, Edit/Delete & Comments:** `read_insights`, `instagram_manage_insights`, `instagram_manage_contents`, `instagram_manage_comments`, `pages_read_user_content`, `pages_manage_engagement`
   - **Direct Messages:** `instagram_manage_messages`, `pages_messaging`
4. **Webhooks (`Meta App Dashboard → Webhooks`):**
   - Callback URL: `https://<your-domain>/api/webhooks/meta`
   - Verify Token: Shown inside the platform **Messages → Webhooks** panel (`getMetaWebhookVerifyToken()`).
   - Subscribed fields: Page (`feed`, `messages`, `messaging_postbacks`) and Instagram (`comments`, `messages`).

---

## 9. Verification & Automated Test Suite

The automated test suite under `tests/` (`vitest run`) covers multi-tenant security, encryption, OAuth setup/disconnect, publishing orchestrator, scheduler, analytics, comments, DMs, and webhook HMAC verification:
- `tests/securityAndCrypto.test.ts` (5 tests)
- `tests/metaWorkspaceSetup.test.ts` (6 tests)
- `tests/metaPublishing.test.ts` (6 tests)
- `tests/multiTenantOrchestrator.test.ts` (3 tests)
- `tests/scheduler.test.ts` (3 tests)
- `tests/metaAnalytics.test.ts` (4 tests)
- `tests/metaInbox.test.ts` (5 tests)

Latest verified suite: **7 test files passed (32 tests total)**, `npx tsc --noEmit` passed with 0 errors, `npm run lint` passed with 0 errors, and `npm run build` succeeded cleanly.

