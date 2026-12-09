# Google Drive BYOS Connector — Google Cloud Console Setup

This connector uses OAuth 2.0 (Authorization Code Flow + PKCE `S256`) with the least-privilege `https://www.googleapis.com/auth/drive.file` scope so adstudioX can only access files and folders created by adstudioX or explicitly selected by the user.

## 1. Enable the Google Drive API
1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your project.
2. Go to **APIs & Services → Library**.
3. Search for **Google Drive API** and click **Enable**.

## 2. Configure the OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
2. Choose **External** (or **Internal** for Google Workspace org-only use).
3. Fill in App name (`adstudioX`), User support email, and Developer contact email.
4. Under **Scopes**, add:
   - `https://www.googleapis.com/auth/drive.file`
   - `openid`
   - `email`
   - `profile`
5. While in **Testing** mode, add your test Google accounts under **Test users**.

## 3. Create OAuth 2.0 Client Credentials
1. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. Add **Authorized redirect URIs**:
   - Local development:
     `http://localhost:3000/api/storage/google-drive/callback`
   - Production:
     `https://<your-domain>/api/storage/google-drive/callback`
4. Copy the generated **Client ID** and **Client Secret**.

## 4. Configure Environment Variables
Set the following variables in `.env` (see `.env.example`):

```env
GOOGLE_OAUTH_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=your-client-secret
GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3000/api/storage/google-drive/callback
ENCRYPTION_KEY=<32-byte-base64-key>
```

## 5. Security Notes
- Refresh tokens are encrypted at rest with **AES-256-GCM** using `ENCRYPTION_KEY`.
- `OAuth` state is HMAC-signed, bound to the logged-in workspace, stored server-side with a 10-minute TTL, and invalidated after single use.
- Users can revoke access at any time from **Disconnect & Revoke** in adstudioX or at `https://myaccount.google.com/permissions`.
