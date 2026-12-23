# AdStudioX — Meta Ads, Audiences & OAuth Redirect Links

> Quick-reference sheet containing all Meta Developer, Business Manager, Ads Manager, and AdStudioX callback URLs.
> **No secrets or access tokens are stored in this file.**

---

## 1. AdStudioX OAuth Callback (Redirect) URIs

Add these inside **Meta App → Facebook Login (or Facebook Login for Business) → Settings → Valid OAuth Redirect URIs**:

- `https://adstudiox.com/api/integrations/meta/callback`
- `https://adstudiox.com/api/integrations/meta/facebook/callback`
- `https://adstudiox.com/api/integrations/meta/instagram/callback`

**CRM OAuth Callback (HubSpot & Zoho):**
- Live: `https://adstudiox.com/api/crm/callback`
- Local: `http://localhost:3000/api/crm/callback`

**Google Drive OAuth Callback:**
- Live: `https://adstudiox.com/api/storage/google-drive/callback`
- Local: `http://localhost:3000/api/storage/google-drive/callback`

---

## 2. Meta Developer Portal Links

| Purpose | URL |
| :--- | :--- |
| Meta Apps Home | https://developers.facebook.com/apps |
| Current App Dashboard (`Mewtopia Gang Sync`) | https://developers.facebook.com/apps/1059460630486388/dashboard/?business_id=1047416928347712 |
| Facebook Login for Business Configurations | https://developers.facebook.com/apps/1059460630486388/business-login/configurations/?business_id=1047416928347712 |
| Graph API Explorer (Generate Ads Token) | https://developers.facebook.com/tools/explorer/ |

**Permissions needed in Graph API Explorer for Campaign Add Data:**
- `ads_read`
- `ads_management`
- `business_management`
- *(Optional for Instant Lead Forms)* `leads_retrieval`

---

## 3. Meta Business Manager & Ad Account Setup

| Purpose | URL |
| :--- | :--- |
| Business Settings → Ad Accounts (Create / Assign) | https://business.facebook.com/settings/ad-accounts?business_id=1047416928347712 |
| Custom Audience Terms of Service (One-time Accept) | https://business.facebook.com/ads/manage/customaudiences/tos/?act=1177891128292968 |

> For any other client Ad Account, replace `1177891128292968` with that client's numeric Ad Account ID.

---

## 4. Meta Ads Manager Verification Links

| Purpose | URL |
| :--- | :--- |
| Ads Manager → Audiences (Custom & Lookalike) | https://adsmanager.facebook.com/adsmanager/audiences?act=1177891128292968 |
| Ads Manager → Campaigns (Active / Paused / Spend) | https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1177891128292968 |

---

## 5. Quick Test Flow Checklist

1. **Social Integrations → Meta → Account & Setup** → Connect Facebook & Instagram.
2. Click **`Enable Paid Ads & Leads`** → paste Marketing API token (`ads_read`, `ads_management`, `business_management`) → **Verify & Save Token**.
3. Open **Custom Audience ToS** link above and click **Accept** (one-time per new Ad Account).
4. **Growth & Insights → Audience Builder** → connect HubSpot / Zoho / CSV and import leads.
5. **Growth & Insights → Campaign Add Data**:
   - Click **`Fetch from Audience Builder`** (safe preview popup — does NOT push to Meta).
   - Select report + Ad Account → click **`Upload & Send to Ad Manager`** (hashes emails in memory with SHA-256, pushes to Meta, opens animated Match Chart Popup).
   - Under **Step 2 (`Lookalike Audiences`)**: create & view Lookalikes (Meta Graph API v27 picks locations at Ad Set level).
   - Under **Step 3 (`Live Ad Manager Balance & Campaign Status`)**: view live Account Status, Balance, Spend, and published (`ACTIVE` / `PAUSED`) campaigns.

