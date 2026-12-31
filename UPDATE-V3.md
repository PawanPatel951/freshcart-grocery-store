# FreshCart V3 — IMPORTANT UPDATE FOR YOUR EXISTING GOOGLE SHEET

## Why Orders was empty
The V2 config defaulted to demo mode. Demo orders are stored in your browser, not Google Sheets. That is a likely explanation for the empty Orders tab. V3 is live by default and refuses an older backend or any response that does not confirm Google Sheets storage. There is no automatic migration of historical browser-only demo orders.

## Step 1 — Keep your current spreadsheet and .env
Extract this ZIP to a new folder. Copy the private .env from your old FreshCart folder into the new FreshCart folder (where package.json is). Do not copy the old public/js/config.js over V3. Keep all existing real credentials. Never share or commit .env.

## Step 2 — Replace Apps Script code
Open the SAME Google Sheet → Extensions → Apps Script.
Replace its Code.gs with the entire google-apps-script/Code.gs from this ZIP, then Save.

In Project Settings → Script Properties, keep your existing:
- BRIDGE_SECRET (same value as SHEETS_BRIDGE_SECRET in .env)
- RAZORPAY_KEY_ID (your Razorpay TEST key ID, starts rzp_test_)
- RAZORPAY_KEY_SECRET (matching test secret)
- SHEET_ID (setupStore maintains it)

Add:
- ADMIN_EMAIL = your real email address for order notifications.

Run these functions from the Apps Script editor:
1. setupStore — upgrades Orders with email/address/totals/notification status columns. Existing data is preserved. Do not delete any Sheet tabs.
2. setupEmailNotifications — approve email and trigger permissions. Creates one recurring queue trigger; normally processes within about a minute, subject to Google scheduling/quota.
3. checkStoreSetup — review the execution log. Checks Sheet counts, configuration flags, and Razorpay Test Mode API connection without revealing secrets.

## Step 3 — Redeploy the existing Apps Script web app
Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy.
Execute as: Me. Who has access: Anyone (bridge authentication is still mandatory).

Reusing the existing deployment keeps the same /exec URL. If it changes, update SHEETS_WEB_APP_URL in .env and Netlify. Opening /exec should now return:
```
{"ok":true,"message":"FreshCart bridge is online.","version":3}
```

## Step 4 — Run the new website
Open the new FreshCart project folder in VS Code, then:
```powershell
npm run dev
```
Website: http://localhost:5173/
Admin: http://localhost:5173/admin
Leave public/js/config.js mode set to "live" (V3 default). Use the ADMIN_PASSWORD you already configured in .env. If deploying to Netlify, add the existing .env values to Netlify's environment variables and deploy new project code.

## Step 5 — Test with cash on delivery FIRST
Add a product, open Checkout, enter a valid email, mobile, address, PIN and delivery slot. Select COD and place order. The centered success popup is displayed only after a Google Sheets-confirmed response. Open the Orders tab and check the new row, including email, address, order ID, total, status and notification statuses. Open /admin and refresh Orders.

Emails are queued after successful COD or after a captured, verified Razorpay test payment. They go to the customer (entered email) and ADMIN_EMAIL. Check customerEmailStatus and adminEmailStatus in Orders. Sending is best-effort and depends on authorization, Google quota and trigger scheduling. A temporary failure is retried up to three attempts; a stale Sending job is marked Needs review to avoid blind duplicate sending.

## Step 6 — Razorpay test payment
Check the Razorpay Dashboard is in Test Mode and automatic capture is enabled. The checkout option is enabled when the Script Properties contain test-mode keys.
Choose Razorpay from checkout: the backend creates a Razorpay order, checks stock & delivery slot and persists the Payment pending order before the checkout opens. It verifies the Razorpay signature, server-stored order ID, captured payment, currency and amount before confirming. Customer and admin email queues are activated only after confirmation.

Do not create a duplicate order if checkout or network verification stops. Use Track order (with order ID and phone) or the "Check whether order was already saved" button.

## Diagnostics
- "Google Sheets is not configured": verify the private .env copied to the project root and the BRIDGE_SECRET matches Script Properties.
- "Apps Script backend is an older version": save the new code, run setupStore, then deploy a new version from Manage deployments.
- Razorpay disabled: check RAZORPAY_KEY_ID/SECRET in Script Properties; run checkStoreSetup.
- Email Queued: configure ADMIN_EMAIL, run setupEmailNotifications and check Triggers/Executions. Do not create multiple triggers.
- No new Sheet row: confirm mode live in public/js/config.js, use localhost. A working GET health message does not prove authenticated POST works. Check displayed checkout error and Apps Script Executions.
- Prior demo orders are not uploaded automatically (to avoid submitting duplicates).

The provided tests mock Google Sheets and Razorpay; real credentials and Google/Razorpay deployment are required for end-to-end tests. No real-money keys are accepted. Sheets mutations across tabs are not an ACID transaction; this is a portfolio project.
