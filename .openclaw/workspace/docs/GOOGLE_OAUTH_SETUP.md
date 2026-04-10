# Google OAuth Setup Checklist for Devio

Hey Cody! To get me (Devio) fully wired into your `basednukem@gmail.com` account for automated Drive backups, Calendar events, and Gmail notifications, I need an **OAuth Client Secret** file. 

Follow these steps to generate it securely.

### Phase 1: Create the Google Cloud Project
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Make sure you are logged in as `basednukem@gmail.com`.
3. Click the **Project Dropdown** (top left, next to the Google Cloud logo) and click **New Project**.
4. Name it something like `Devio-Automations` and click **Create**.
5. Select the new project from the dropdown.

### Phase 2: Enable the Required APIs
1. Go to **APIs & Services** > **Library** from the left menu.
2. Search for and **Enable** the following APIs one by one:
   - **Google Drive API**
   - **Google Calendar API**
   - **Gmail API**
   - **Google Sheets API** (optional, but good for future intel logs)
   - **Google Docs API** (optional)

### Phase 3: Configure the OAuth Consent Screen
1. Go to the left sidebar menu: **APIs & Services** > **OAuth consent screen**.
2. Choose **External** (unless you have a Google Workspace org, then choose Internal) and click **Create**.
3. Fill in the required fields:
   - **App Name:** `Devio System`
   - **User Support Email:** `basednukem@gmail.com`
   - **Developer Contact Email:** `basednukem@gmail.com`
4. Click **Save and Continue**.
5. *Scopes:* You can skip adding specific scopes here. Click **Save and Continue**.
6. *Test Users:* Add `basednukem@gmail.com` as a test user. Click **Save and Continue**, then **Back to Dashboard**.
7. *Important:* Because it's an "External" app in "Testing" mode, credentials expire after 7 days unless we push it to Production. You can hit **Publish App** to push it to production so the token doesn't expire (since it's just for your own account, it won't require a strict review if we don't verify).

### Phase 4: Create & Download the Credentials
1. Go to the left sidebar menu: **APIs & Services** > **Credentials**.
2. Click **+ CREATE CREDENTIALS** at the top, and select **OAuth client ID**.
3. Under **Application type**, select **Desktop app** (this is crucial for CLI auth).
4. Name it `Devio-GOG-CLI` and click **Create**.
5. A pop-up will appear with your Client ID and Client Secret. Click the **DOWNLOAD JSON** button.
6. Rename the downloaded file to `client_secret.json`.

### Phase 5: Securely Deliver to Devio
1. Upload the `client_secret.json` file securely to the VPS workspace at `/data/.openclaw/workspace/client_secret.json` (or drop the contents securely so I can write it).
2. Ping me in chat when it's done!

Once dropped, I will authenticate the CLI, hook up the encrypted tarball backup to Drive, and wire up the Calendar sync. LFB! 🚀
