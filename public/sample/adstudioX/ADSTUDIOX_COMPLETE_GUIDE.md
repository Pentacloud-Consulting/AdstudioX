# AdStudioX (`adstudioX`) — Complete Codebase & Feature Documentation

**Project Directory:** `c:\Users\User\Downloads\adstudioX\adstudioX`  
**Tech Stack:** Next.js `16.4.6` (App Router + Turbopack), React `19.3.0`, TypeScript `5.x`, Tailwind CSS `4.3.3`, Zod `4.6.7`, GSAP + Lenis + Framer Motion (`motion`)  
**Databases & Cloud SDKs:** MongoDB (`mongodb` `7.10.0`), AWS S3 & DynamoDB (`@aws-sdk/*`), Google Cloud Storage & Firestore (`@google-cloud/*`), Google Drive (`googleapis`)  
**Testing:** Vitest `3.2.7` (`tests/` — 20 test files)  

---

## 1. High-Level Overview — What Is AdStudioX?

**AdStudioX** (by Pentacloud Studio / Consulting) is a **multi-tenant, zero-retention enterprise social media marketing, paid advertising, publishing, analytics, CRM audience sync, and AI sentiment platform**.

It brings together:
1. **Multi-Workspace Auth & Tenant Isolation**
2. **Unified Cross-Channel Overview Dashboard & Reporting**
3. **Meta (Facebook & Instagram) Per-Workspace OAuth, Insights, Embedded Comments/DMs, & Comment Automation**
4. **LinkedIn Advertising, Organization Community Pages, Matched Audiences, & Sentiment**
5. **Campaigns Suite (Organic + Paid Meta/LinkedIn Ads, Lead Forms, Campaign Analysis, Sentiment, & Approval Calendar)**
6. **Platform-Based Publisher (Facebook, Instagram, Multi-Platform + Scheduler + Best-Time-to-Post + Cropper + Approvals)**
7. **Creative Studio (Workspace Assets Library & Multi-Channel Aspect Ratio Templates)**
8. **CRM & Growth Sync (HubSpot, Zoho CRM, Zapier Webhooks -> Meta & LinkedIn Audiences with SHA-256 Zero-Retention Hashing)**
9. **BYOS (Bring Your Own Storage — Zero-Retention Direct Write to Client MongoDB, AWS S3/DynamoDB, GCP GCS/Firestore, or Google Drive)**

```mermaid
flowchart TB
  Auth["Workspace Session Auth (/login)"] --> App["AdStudioX Workspace (/dashboard & /publisher)"]
  App --> Meta["Meta Integration (FB Pages, IG Pro, Ads, Webhooks, Automation)"]
  App --> LinkedIn["LinkedIn Integration (Ads API, Community Pages, Matched Audiences)"]
  App --> Pub["Publisher Studio (FB / IG / Multi-Platform, Scheduler, Approvals, Best-Time)"]
  App --> Camp["Campaigns (All Campaigns, Paid Ads, Lead Forms, Analysis, Calendar, Sentiment AI)"]
  App --> Creative["Creative Studio (Media Assets Library & Channel Templates)"]
  App --> CRM["CRM & Audiences (HubSpot, Zoho, Zapier -> Meta/LinkedIn Audiences)"]
  App --> BYOS["BYOS Zero-Retention Storage (MongoDB, AWS, GCP, Google Drive)"]
```

---

## 2. Navigation & Page Map

### 2.1 Public & Legal Pages (`src/app/`)
| Route | Purpose | File |
| :--- | :--- | :--- |
| `/` | Animated marketing landing page (`GSAP` ScrollTrigger + `Lenis` smooth scroll) showcasing hero, collage, platform integrations, stack, testimonials, and CTA | `src/app/page.tsx` -> `src/Frontend/Home/Landing page.tsx` |
| `/login` | Admin / workspace user login with signed cookie + "Remember Me" (`30d` token) | `src/app/login/page.tsx` -> `src/Frontend/Sign/Login.tsx` |
| `/contact`, `/privacy`, `/terms`, `/data-deletion` | Contact form and Meta/LinkedIn-compliant Privacy Policy, Terms of Service, and User Data Deletion instructions | `src/Frontend/Contact/*` |
| `/lead-form/[id]` | Public shareable Paid Lead Capture Form for Meta/LinkedIn campaigns | `src/app/lead-form/[id]/page.tsx` |
| `/inbox` | Redirects cleanly to `/dashboard?tab=meta` (comments & DMs live directly inside FB & IG tabs) | `src/app/inbox/page.tsx` |

### 2.2 Authenticated Application Views (`/dashboard` & `/publisher`)
Controlled by [Side Bar.tsx](src/Frontend/DashBoard/Components/Side%20Bar.tsx) and [OverAll.tsx](src/Frontend/DashBoard/DashBoard/OverAll.tsx):
- **Dashboard** (`tab=dashboard`) — Cross-channel overview (`7d / 30d / 90d`), KPI cards, Channel Activity Chart, Reach by Platform, Connected Channels Summary, BYOS Storage Delivery telemetry, Cross-Channel Reports (CSV/PDF export & recurring schedules), Published/Scheduled Posts feed, Campaigns summary, Recent Activity, and LinkedIn Ad Accounts & Daily Report.
- **Publisher** (`/publisher`) — Standalone Composer with top horizontal ribbon selector (**Facebook**, **Instagram**, **Multi-Platform**), media cropper, Assets library picker popups, Best-Time-to-Post recommendations, and Scheduled/Drafts/History tabs.
- **Campaigns:**
  - **All Campaigns** (`tab=campaigns`) — Organic & Paid Meta/LinkedIn campaign creation, editing, Paid Ad setup (`OUTCOME_LEADS`, `TRAFFIC`, `AWARENESS`, `ENGAGEMENT`), Campaign Analysis drilldown, and CSV/BYOS export.
  - **Campaign Calendar** (`tab=calendar`) — Month & Week content calendar combining campaigns, scheduled posts, published posts, and **Approval Queue** (`pending_approval`, `approved`, `changes_requested`).
- **Creative Studio:**
  - **Assets** (`tab=assets`) — Reusable workspace images, videos, and GIFs with dimension/aspect ratio tracking.
  - **Templates** (`tab=templates`) — Ad & organic copy templates built on platform presets (`1:1`, `4:5`, `9:16`, `1.91:1`).
- **Growth & Insights:**
  - **Social Channels** (`tab=channels`), **Sentiment Analysis** (`tab=sentiment`), **Audience Builder** (`tab=audiences` — CRM + Zapier audience sync).
- **Social Integrations:**
  - **Meta** (`tab=meta`) -> dynamically unlocks **Facebook** (`tab=fb`) & **Instagram** (`tab=instagram`) once connected.
  - **LinkedIn** (`tab=linkedin`) — Ad Accounts Analytics, Matched Audiences Builder, Organization Community Posts/Comments/Sentiment, & optional Member profile posting.
  - **Placeholder Connector Previews:** **TikTok**, **Snapchat**, **Google Ads** (`CHANNEL_META` UI cards in `OverAll.tsx` showing planned integration scopes).
- **Storage (BYOS):**
  - **MongoDB** (`tab=mongodb`), **AWS** (`tab=aws` — S3 / DynamoDB), **GCP** (`tab=gcp` — Cloud Storage / Firestore), **Google Drive** (`tab=google-drive`).
- **Settings** (`tab=settings`) — Workspace overview, quick links to integrations, and BYOS storage connectors.

---

## 3. Authentication, Workspaces & Security Layer

- **Session & Workspace Resolution (`src/Backend/Auth/workspaceSession.ts`):**
  - Every private API route verifies session cookies using `requireWorkspaceSession()`, returning `AuthenticatedWorkspaceContext` (`userId`, `email`, `name`, `role`, `workspaceId`, `workspaceName`, `workspaceSlug`).
  - Supports multiple workspaces per user (`/api/workspaces`, `/api/workspaces/switch`) with workspace role enforcement (`owner`, `admin`, member).
- **Encryption & Redaction (`src/Backend/Security/` & `src/Backend/lib/crypto/`):**
  - Secrets (Meta App Secrets, OAuth access/refresh tokens, BYOS database URIs, AWS/GCP credentials, HubSpot/Zoho tokens) are encrypted via AES-256-GCM before storage.
  - Logs use `safeLog()` to redact tokens and sensitive secrets automatically.
  - Sentiment analysis runs PII redaction (`src/Backend/Campaigns/Sentiment/redact.ts`) before passing text to either rule-based classifiers or optional LLMs.

---

## 4. Social Media Integrations (Implemented Deeply)

### 4.1 Meta Integration (Facebook Pages & Instagram Professional — Graph API `v27.0`)
Located in `src/Backend/Meta/`, `src/Frontend/Social Media/Meta/`, and `src/app/api/integrations/meta/*`:

1. **Per-Workspace OAuth Setup (`oauth.ts`, `MetaIntegrationHub.tsx`):**
   - **Zero global Meta tokens:** Each workspace saves its own encrypted `Meta App ID`, `Meta App Secret`, and optional `Facebook Login Configuration ID (config_id)`.
   - Full **Connect**, **Switch Account**, **Verify Token**, and **Disconnect / Reset** (clearing all workspace Meta configs, tokens, pages, IG accounts, inbox threads, and messages).
   - Also supports saving an Ads Management token (`/api/integrations/meta/ads-token`) for Paid Ads operations.
2. **Facebook & Instagram Dashboards (`analytics.ts`, `MetaPlatformDashboard.tsx`):**
   - Account overviews (Followers, Likes, Post count, Bio), paginated Posts & Reels grids, slide-by-slide Carousels, post insights (`views`, `reach`, `impressions`, `likes`, `comments`, `shares`, `saves`, `engagementRate`), Facebook caption editing, and post deletion.
   - Progressive field fallback on Facebook `published_posts` so partial Meta permissions (like missing `pages_read_user_content`) don't hide Page posts.
3. **Embedded Comments, Replies & Direct Messages (`inbox.ts`, `inboxUpgrades.ts`, `PostCommentsSection.tsx`, `PlatformMessagesModal.tsx`):**
   - Clicking any post opens live **Comments & Replies** directly underneath post metrics (view nested replies, reply inline, delete supported comments via `/api/integrations/meta/posts/comments`).
   - Platform-scoped **Messages / Page Messages** drawers (`ig_dms` inside Instagram tab, `fb_messages` inside Facebook tab) with Meta **24-hour messaging window** enforcement, saved replies / quick shortcuts (`inbox_saved_replies`), thread status tagging (`open` / `pending` / `resolved`), assignment tracking (`inboxUpgrades.ts`), image attachments, and unread TopBar alerts.
4. **Comment-to-DM & Auto-Reply Automation (`automation.ts`, `MetaAutomationPanel.tsx`, `/api/integrations/meta/automation`):**
   - Create keyword-triggered rules (`contains`, `exact`, or `any`) scoped to Facebook, Instagram, or both that automatically **reply to matching comments** and/or **send a DM** to the commenter, tracking `triggerCount` and `lastTriggeredAt`.
5. **Real-Time Webhooks (`/api/webhooks/meta`):**
   - Validates `hub.verify_token` on `GET` challenge and `X-Hub-Signature-256` HMAC signatures on `POST`, deduplicating repeated events and triggering comment automation rules automatically.

### 4.2 LinkedIn Integration (Ads, Community Pages & Matched Audiences)
Located in `src/Backend/LinkedIn/`, `src/Frontend/Social Media/LinkedIn/`, and `src/app/v1/auth/linkedin/*`:

1. **Three OAuth Flows (`auth.ts`, `config.ts`, `refresh.ts`):**
   - **LinkedIn Ads OAuth** (`/v1/auth/linkedin`): Advertising accounts (`r_ads`, `rw_ads`, `r_ads_reporting`, `rw_dmp_segments`) with daily automated refresh cron (`/api/cron/refresh-tokens` configured in `vercel.json`).
   - **LinkedIn Community Management OAuth** (`/v1/auth/linkedin/community`): Company Page organization administration, posting, commenting, and analytics.
   - **LinkedIn Member OAuth (Optional Feature Flag)** (`/v1/auth/linkedin/member`): Personal profile posting (`LINKEDIN_MEMBER_ENABLED`).
2. **Ad Reporting & Campaign Analytics (`analytics.ts`, `LinkedInAdReportPanel.tsx`):**
   - Fetches Ad Accounts, campaign performance telemetry (impressions, clicks, spend, currency, daily time series), and supports unified BYOS export.
3. **DMP Matched Audiences Builder (`audiences.ts`, `LinkedInAudienceBuilder.tsx`):**
   - Create LinkedIn Matched Audiences and chunk-upload hashed company/user lists (`/api/integrations/linkedin/audiences/*`) enforcing configurable batch/email limits.
4. **Organization Community & Sentiment (`community.ts`, `sentiment.ts`, `LinkedInCommunityPanel.tsx`):**
   - Manage organization posts with image upload & `@mention` autocomplete (`mentions.ts`, `MentionDropdown.tsx`), emoji picker, reactions, comments, and rule/lexicon-based LinkedIn comment sentiment (`sentiment-lexicon.ts`).

### 4.3 Planned Channels (UI Preview Cards Only)
- **TikTok**, **Snapchat**, and **Google Ads** appear in the sidebar and `CHANNEL_META` (`OverAll.tsx`) as connector status preview cards. Full Graph/Ads OAuth flows are currently implemented for **Meta (Facebook & Instagram)** and **LinkedIn**.

---

## 5. Platform-Based Publisher, Scheduler & Approvals

Implemented in `src/Backend/Publisher/`, `src/Backend/Meta/*Publisher.ts`, `src/Frontend/DashBoard/Publisher/`, and `src/app/api/publisher/*`:

- **Horizontal Platform Ribbon:** Dynamically displays only connected platforms (**Facebook**, **Instagram**, and **Multi-Platform** when both are connected).
- **Tailored Format Composers & Live Previews:**
  - **Facebook Publishing Studio:** `Text / Link`, `Photo`, `Album` (up to 10 images), `Video / Reel`.
  - **Instagram Publishing Studio:** `Post`, `Carousel` (2–10 items with reordering), `Reel` (MP4/MOV video), live 2,200-char limit, 8 MB image check.
  - **Multi-Platform:** Publish simultaneously across Facebook Pages & Instagram accounts with optional **Customize per Platform** captions (`platformContents`).
- **Built-in Creative Tools (`Crop image.tsx`, `MediaSourceChoiceModal.tsx`, `SaveToAssetsPromptModal.tsx`):**
  - Crop uploaded images inline to platform aspect ratios, pick existing media from **Creative Studio → Assets**, or save newly uploaded images straight to the workspace Assets library.
- **Best-Time-to-Post AI/Heuristic Advisor (`bestTime.ts`, `BestTimeSuggestions.tsx`):**
  - Analyzes workspace publishing history and blends channel-specific engagement peak baselines (e.g., IG Reels, FB link clicks, LinkedIn B2B mornings) to propose top upcoming date/time slots with one-click scheduling autofill.
- **Background Scheduler & Idempotency (`scheduler.ts`, `publishOrchestrator.ts`):**
  - `Idempotency-Key` guards prevent duplicate posts on retries; partial-failure isolation preserves successful channels when another fails.
  - Wall-clock local date + time + IANA timezone converts cleanly to UTC with DST handling and atomic `publishing` locks. Supports Edit/Reschedule, Cancel, Retry, and `/api/publisher/scheduled/process` for external cron execution.
- **Team Approval Workflow (`approvals.ts`, `ApprovalQueueCard.tsx`):**
  - Workspace creators submit scheduled posts or drafts for review (`pending_approval`); workspace `owner` / `admin` members can **Approve** or **Request Changes** with review notes.

---

## 6. Campaigns, Paid Ads, Lead Forms & AI Sentiment Suite

Located in `src/Backend/Campaigns/`, `src/Frontend/DashBoard/Campaigns/`, and `src/app/api/campaigns/*`:

1. **All Campaigns (`AllCampaignsPage.tsx`, `campaigns.service.ts`):**
   - Full CRUD for **Organic** and **Paid** campaigns across Facebook, Instagram, and LinkedIn with budgets, objectives, date windows, and target accounts.
2. **Paid Ads Orchestration (`meta-ads.service.ts`, `linkedin-ads.service.ts`, `PaidAdSetupModal.tsx`):**
   - Discover Meta Ad Accounts (`/api/campaigns/paid/accounts`) and launch real Paid Campaigns / Ad Sets / Creatives / Ads directly to Facebook, Instagram, or both with aspect ratio presets (`original`, `1:1`, `4:5`, `1.91:1`, `9:16`) and CTAs (`SIGN_UP`, `LEARN_MORE`, `GET_QUOTE`, `APPLY_NOW`, `CONTACT_US`, `SEND_MESSAGE`).
   - **Lead Capture Forms & Public Lead Pages (`leads.service.ts`, `/lead-form/[id]`, `PaidLeadsPage.tsx`):**
     - Create hosted Lead Forms tied to campaigns, accept submissions via `/api/public/lead-forms/[id]`, sync native Meta Lead Gen leads (`/api/campaigns/paid/leads/sync`), inspect leads cleanly, and track lead status.
3. **Campaign Deep Analysis (`analysis.service.ts`, `paid-analysis.service.ts`, `CampaignAnalysisPage.tsx`):**
   - Aggregates **Organic KPIs + Comments + Reactions + Sentiment** AND **Paid Ad Metrics** (Spend, Budget Utilization %, Impressions, Reach, Clicks, CTR, CPC, CPM, Leads, Cost Per Lead, daily breakdown charts, ad-by-ad tables), plus CSV/BYOS storage export (`/api/campaigns/[id]/analysis/export`).
4. **Sentiment Analysis Engine (`Sentiment/`, `CampaignSentimentsPage.tsx`):**
   - Always runs PII redaction (`redact.ts`) first, then classifies comments (`positive`, `neutral`, `negative`) via configurable LLM provider (`llm.provider.ts`) with automatic concurrency control and deterministic fallback to `rule-based.provider.ts`.

---

## 7. CRM Integrations & Audience Sync

Located in `src/Backend/CRM/`, `src/Frontend/DashBoard/CRM/`, and `src/app/api/crm/*`:

- **Supported Sources:** **HubSpot** (OAuth 2.0 + lists), **Zoho CRM** (multi-region OAuth 2.0 + modules/lists), and **Zapier Webhooks** (`/api/crm/zapier/ingest` authenticated by rotatable per-workspace API keys via `/api/crm/zapier/key`).
- **Zero-Retention Audience Sync (`sync.service.ts`):**
  - Fetches CRM contact lists or ingests Zapier contact payloads, normalizes and hashes emails **in memory** with SHA-256, and pushes hashed Custom Audiences directly to **Meta Ad Accounts** or **LinkedIn DMP Matched Audiences**.
  - **Zero PII retention:** Only summary telemetry counts (`fetchedCount`, `validHashedCount`, `skippedInvalidCount`, `succeededCount`, `failedCount`) are saved in sync audit history (`CrmSyncHistoryRecord`); emails and names are discarded after sync.

---

## 8. Unified Reporting & Scheduled Exports

Located in `src/Backend/Reporting/` & `src/app/api/reporting/*`:

- **`unified-reporting.service.ts`:** Aggregates real-time metrics across **Facebook**, **Instagram**, and **LinkedIn** (`impressionsOrViews`, `reach`, `engagement`, `clicks`, `followers`, `spend`) for `7`, `30`, or `90` day windows.
- **`export-reports.service.ts`:** Generates downloadable cross-channel **CSV / PDF** reports (`/api/reporting/export`), pushes snapshots to the workspace's active BYOS storage provider, and manages recurring scheduled report configs (`daily`, `weekly`, `monthly` via `/api/reporting/schedules`).

---

## 9. BYOS (Bring Your Own Storage) Zero-Retention Data Plane

Located in `src/Backend/Storage/`, `src/Backend/DB/clientByosDb.ts`, and `src/Frontend/DashBoard/Storage/`:

AdStudioX follows a **BYOS (Bring Your Own Storage)** architecture so organizations can route drafts, sentiment outputs, reports, campaign records, creative metadata, and lead data straight into infrastructure they own and control:

| Connector | Cloud Resources | Authentication & Security Model |
| :--- | :--- | :--- |
| **MongoDB** | Client Atlas / Self-hosted MongoDB DB + collection mappings | Encrypted URI + `clientByosDb.ts` dynamic client pool & collection verification |
| **AWS** | S3 Buckets + DynamoDB Tables | IAM `sts:AssumeRole` (Cross-account role assumption with external ID) or scoped credentials |
| **GCP** | Cloud Storage (GCS) + Firestore | Service Account JSON / Grant Access IAM verification + bucket/collection path mapping |
| **Google Drive** | User/Team Google Drive Folders | Google OAuth 2.0 (`drive.file` + PKCE) with folder browser & token refresh |

- **Storage Router (`src/Backend/Storage/core/storage.router.ts`):** Unified `WritePayload -> AdapterRegistry -> WriteResult` pipeline with timing telemetry, audit logs, connection tests, health checks (`healthy`, `degraded`, `reauth_required`), and automatic secret redaction on all errors.

---

## 10. Database & Persistence Model

1. **Platform / Control-Plane Collections (`src/Backend/DB/models.ts` + feature collections):**
   - Core models in `models.ts`: `users`, `workspaces`, `workspace_members`, `meta_app_configs`, `meta_connections`, `oauth_states`, `oauth_pending_selections`, `social_connections`, `media_assets`, `post_drafts`, `publish_batches`, `publish_records`, `scheduled_posts`, `inbox_threads`, `inbox_messages`.
   - Additional feature collections: `meta_automation_rules`, `inbox_saved_replies`, `post_approvals`, `scheduled_reports`, LinkedIn models (`linkedinModels.ts` / `.data/linkedin-store.json` in file mode), CRM & Zapier stores (`src/Backend/CRM/*.store.ts`), BYOS connector vaults (`.data/byos-*-vault.json` fallback when local MongoDB isn't running).
2. **Client BYOS MongoDB (`clientByosDb.ts`):**
   - Campaigns, Paid Lead Forms, Paid Leads, and Creative Templates/Assets read/write directly to the customer's connected **BYOS MongoDB** database.

---

## 11. Environment Configuration Summary (`.env.example`)

- **Core Database & Auth:** `MONGODB_URI`, `MONGODB_DB_NAME`, `CONTROL_PLANE_DB_NAME`, `ADSTUDIOX_SESSION_SECRET`, `ADSTUDIOX_ADMIN_PASSWORD`, `AUTH_REMEMBER_SECRET`, `ENCRYPTION_KEY`, `MEDIA_SIGNING_SECRET`, `APP_PUBLIC_URL`
- **Meta:** `META_GRAPH_VERSION=v27.0`, `META_WEBHOOK_VERIFY_TOKEN` *(Meta App ID/Secret/config_id are strictly per-workspace in DB, not env)*
- **LinkedIn:** `LINKEDIN_ADS_CLIENT_ID/SECRET`, `LINKEDIN_COMMUNITY_CLIENT_ID/SECRET`, `LINKEDIN_MEMBER_ENABLED`, `LINKEDIN_MEMBER_CLIENT_ID/SECRET`, `LINKEDIN_API_VERSION`, `LINKEDIN_DMP_*`, `LINKEDIN_STORE`
- **BYOS Cloud Connectors:** `AWS_PLATFORM_ACCOUNT_ID`, `AWS_STS_*`, `GCP_PLATFORM_*`, `GOOGLE_OAUTH_CLIENT_ID/SECRET/REDIRECT_URI`, `STORAGE_FALLBACK_MODE`
- **Automation / Crons:** `CRON_SECRET` (`0 3 * * *` `/api/cron/refresh-tokens` in `vercel.json`), `SCHEDULER_CRON_SECRET` (`/api/publisher/scheduled/process`)

---

## 12. Automated Test Coverage (`tests/` — 20 Suites)

| Area | Test File(s) |
| :--- | :--- |
| **Security & Crypto** | `tests/securityAndCrypto.test.ts` |
| **Meta Integration** | `tests/metaWorkspaceSetup.test.ts`, `tests/metaPublishing.test.ts`, `tests/metaAnalytics.test.ts`, `tests/metaInbox.test.ts`, `tests/multiTenantOrchestrator.test.ts`, `tests/scheduler.test.ts` |
| **LinkedIn Integration** | `tests/linkedin-api-requests.test.ts`, `tests/linkedin-client-storage.test.ts`, `tests/linkedin-enterprise.test.ts`, `tests/linkedin-sentiment.test.ts`, `tests/tests/linkedin-analytics.test.ts`, `tests/tests/linkedin-audiences.test.ts`, `tests/tests/linkedin-audiences-builder.test.ts`, `tests/tests/linkedin-config.test.ts`, `tests/tests/linkedin-token-encryption.test.ts` |
| **Campaigns, Paid Ads & Sentiment** | `tests/campaignAnalysisAndSentiment.test.ts`, `tests/paidCampaignsPhase2.test.ts` |
| **CRM & BYOS Storage** | `tests/crm-audience-sync.test.ts`, `tests/storageSummary.test.ts` |

---

> [!NOTE]
> For a dedicated deep-dive specifically covering Meta OAuth 2.0, Meta Graph API `v27.0` endpoints, and Meta App setup details, see [doc.md](doc.md).

