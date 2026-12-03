# Live assessment spreadsheet setup

The app accepts participant IDs containing 4 to 7 digits. It saves progress in Supabase when a participant selects **Next**. The Google Sheet receives the completed session once the participant finishes, reducing sheet traffic during simultaneous assessments. Deleting a session removes its row from the sheet. Visible columns are `Subject No` (numbered separately within Timed and Untimed), `Mode`, `Status`, `Item 1 Time Taken (seconds)` through `Item 80 Time Taken (seconds)`, `Answered`, `Total Questions`, and `Score`. Hidden participant, session, and timestamp fields support updates and deletes.

To convert an existing `Live Results` tab from the previous column layout, paste and save the current `Code.gs` in Apps Script, select `migrateExistingResults` in the function picker, and click **Run** once. Then deploy it as a new web app version so future webhook events use the updated layout.

## 1. Add the Apps Script to the spreadsheet

1. Open the spreadsheet and choose **Extensions → Apps Script**.
2. Replace the editor contents with `Code.gs` from this folder and save.
3. In Apps Script, open **Project Settings → Script Properties** and add `SHEETS_WEBHOOK_TOKEN` with a long random token. Keep the token private.
4. Choose **Deploy → New deployment → Web app**. Set **Execute as** to yourself and access to **Anyone**, then deploy and authorize it. Copy the web app URL ending in `/exec`.

The endpoint must accept requests from Supabase without a Google sign-in. The shared token is checked by the script before it writes any row. Keep the spreadsheet itself shared only with its intended viewers.

## 2. Deploy the Supabase function

From the `iqtest` project directory, deploy `sync-assessment-to-sheets` and set these three Supabase Function secrets:

- `ASSESSMENT_WEBHOOK_SECRET`: a private random token for authenticating the database webhook.
- `GOOGLE_APPS_SCRIPT_URL`: the Apps Script `/exec` URL.
- `GOOGLE_SHEETS_WEBHOOK_TOKEN`: the same token entered in Apps Script Script Properties.

For example, use `supabase functions deploy sync-assessment-to-sheets`, then `supabase secrets set` with the three values. Do not put these secrets in the React app or commit them to the repository.

## 3. Create the database webhook

In the Supabase Dashboard, open **Integrations → Webhooks** (direct route: `https://supabase.com/dashboard/project/<your-project-ref>/integrations/webhooks/overview`) and create a database webhook for `public.assessment_sessions` with **INSERT**, **UPDATE**, and **DELETE** enabled. Choose an HTTP request, use `POST`, and set the URL to `https://<your-project-ref>.supabase.co/functions/v1/sync-assessment-to-sheets`. Add the headers `Content-Type: application/json` and `x-assessment-webhook-secret: <same value as ASSESSMENT_WEBHOOK_SECRET>`.

After setup, answer progress is stored in Supabase. Final submission marks the session `complete` and sends its result and score to the sheet. Deleting a session removes its row. A hidden `Sync Tombstones` tab prevents delayed webhook events from restoring deleted rows. The **View Google Sheet** link in Analytics opens this spreadsheet.

In Analytics, select a completed subject and use **Send to Google Sheet** below the item timing list to restore a row removed directly from the sheet. The script checks participant ID and mode first; it reports when that subject already has a row and otherwise sends the session. To enable this button, copy the latest `Code.gs` into Apps Script and deploy it as a new web app version, then deploy the updated `sync-assessment-to-sheets` Edge Function. The function verifies the signed-in admin and loads the selected session using that admin's Supabase access token and the project's anon key, so the existing admin read policy applies. The button is available only for completed sessions.
