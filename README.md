# FreshCart 3.0 — Online Grocery Store

A responsive, multi-page grocery e-commerce portfolio project written in plain HTML, CSS and JavaScript. Includes a Google Sheets data backend, secure Netlify API bridge, Razorpay Test Mode integration and a management dashboard.

## 1. Run locally (live mode is the V3 default)

1. Extract this ZIP into a NEW folder. If you already configured the old project, retain your original private .env and copy it to the new FreshCart project folder. Do not overwrite your secrets.
2. Open the FreshCart folder (the folder containing package.json) in VS Code.
3. Open a terminal and run:

```powershell
npm run dev
```

No npm install is needed: the local HTTP server uses Node's built-in modules. Node 20.12+ is recommended (for loading the private .env file).

Website: http://localhost:5173/

Admin: http://localhost:5173/admin

The customer pages now have clean URLs: /shop, /product?id=p01, /cart, /checkout, /track, /about and /contact. The admin has no customer-footer link. Bookmark /admin directly; hiding a link is not security, so the backend still validates signed admin sessions.

Do not double-click public/index.html or use file:///.../index.html/admin. Browsers cannot provide clean application URLs or the payment/API backend under file://. Use the local HTTP server instead. The server also redirects old .html paths.

V3 defaults to live Google Sheets. Read UPDATE-V3.md to upgrade your existing spreadsheet and deploy the new Code.gs. For an intentional offline demo only, change mode to "demo" in public/js/config.js. Demo orders are clearly labeled and cannot send emails. Demo uses localStorage: products, cart, stock, coupons, delivery slots and orders work on this browser. Data is not shared across devices. No actual payments are accepted in demo mode.

Demo password: `freshcart123` (not a production credential).

Demo coupons:
- FRESH10: 10% off, minimum ₹299, maximum ₹100 discount
- WELCOME15: 15% off, minimum ₹499, maximum ₹150 discount

Footer and contact details are clearly marked SAMPLE values. Replace the contact fields in public/js/config.js with your real information and set isDemo: false. By default the example email/phone are not treated as real support channels.

### Existing Google Sheets setup

If you previously deployed V1/V2 Apps Script, retain the SAME spreadsheet and deployment, replace Code.gs with V3, add ADMIN_EMAIL, run setupStore and setupEmailNotifications once, then update the existing deployment to a new version. Existing Sheet rows are preserved. Copy your private .env to the new project folder. Follow UPDATE-V3.md for exact steps.

## 2. Set up the Google Sheets backend

1. Create a new Google Sheet named FreshCart Database.
2. Open **Extensions → Apps Script**.
3. Replace the contents of Code.gs with the ENTIRE contents of `google-apps-script/Code.gs`. Save.
4. Open **Project Settings → Script Properties**. Add the following values:
   - BRIDGE_SECRET: create a long random secret (24+ characters), e.g. a unique 64-character hex string.
   - ADMIN_EMAIL: your actual admin inbox for new order notifications.
   - RAZORPAY_KEY_ID: Razorpay Test Mode Key ID (starts with rzp_test_).
   - RAZORPAY_KEY_SECRET: corresponding Razorpay Test Mode Key Secret.
5. Select `setupStore` from the functions dropdown, run it once and approve permission prompts. It creates Products, Coupons, Slots, Orders and stores SHEET_ID. Existing data is preserved on rerun.
6. Run setupEmailNotifications and grant MailApp / trigger permissions, then run checkStoreSetup. For a new install select **Deploy → New deployment → Web app**; for an existing app choose Manage deployments → Edit → New version. Execute as **Me**; access **Anyone** (the bridge verifies its secret). Deploy and copy the web app URL ending in /exec. Do NOT share the secret or your spreadsheet.
7. Open the /exec URL in your browser; it should display a JSON online message.

The Products, Coupons and Slots sheets have editable columns. Use headers exactly as generated; edit using the admin UI where possible. The Orders tab includes a JSON snapshot — do not edit its JSON manually. Change order statuses through admin dashboard. Avoid direct edits while orders are processing.

## 3. Netlify deployment

1. Put this project folder in your GitHub repository. Push the folder contents, so netlify.toml is at the repository root.
2. Import the repo into Netlify. It reads netlify.toml automatically:
   - Publish directory: public
   - Functions directory: netlify/functions
3. Add these environment variables in Netlify site settings (mark as secret, scope to Functions where available):
   - SHEETS_WEB_APP_URL = your Apps Script /exec deployment URL.
   - SHEETS_BRIDGE_SECRET = same exact value as BRIDGE_SECRET in Apps Script.
   - ADMIN_PASSWORD = a new strong admin password (12+ characters).
   - ADMIN_SESSION_SECRET = a separate random secret (32+ characters).
4. To generate unique random strings in your terminal, run:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Run once for each separate secret.
5. Keep `public/js/config.js` set to **mode: "live"** (V3 default).
6. Commit and deploy again. Open your Netlify URL. Products load from Google Sheets; admin login uses your Netlify ADMIN_PASSWORD.
7. To test locally against the live backend, copy the private .env to the project root, set mode to "live" and run `npm run dev`. The supplied Node server exposes /api/store. Netlify deployment uses the rewrites declared in netlify.toml.

No Razorpay or bridge secret belongs in public/js/config.js or any frontend file.

## 4. Razorpay Test Mode

1. In your Razorpay account enable Test Mode and generate the test key pair.
2. Add the test key pair in **Apps Script Project Settings → Script Properties** as above.
3. Check Razorpay's payment capture configuration (automatic capture is required for this demo's order confirmation). Use only Razorpay test payment methods.
4. Go to checkout on the live deployed website. Choose Razorpay. The backend validates current stock, coupon, delivery capacity and amount, creates a Razorpay order (amount in paise), reserves the items/slot, and only then opens Razorpay Checkout.
5. After a test payment, the server validates the HMAC signature using the saved Razorpay order ID, fetches payment details from Razorpay, confirms matching INR amount and captured status, and marks the local order Confirmed.
6. If closed, failed, or verification is interrupted, use **Track order** with the order ID and phone. The pending order can resume the same Razorpay order, and tracking checks captured payments against the Razorpay API. Do not place a duplicate order for a pending payment.

The integration intentionally rejects live Razorpay keys. No card credentials are collected by FreshCart; Razorpay provides its own checkout. Test payment setup requires the user's Razorpay account and credentials, which are not included. Reference: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/

## 5. Features

- Customer email and admin email notifications via Apps Script MailApp queue, after COD save or captured Razorpay confirmation.
- Animated centered order confirmation and processing popups, bottom-right product-specific basket notifications.
- Incremental order-row writes with save confirmation, request ID recovery and no live-to-demo fallback.

- Home, Shop, Product Detail, Cart, Checkout, Track Order, About, Contact and Admin pages, with clean URLs.
- 16 demo products, responsive CSS grids, search/category filters, sorting, product detail, hover and entry animations (reduced-motion support).
- Cart quantity controls and local persistence; subtotal, coupon discount, delivery fee and final amount.
- Free delivery on ₹499+; ₹39 below threshold. Configured in both frontend and Apps Script; change them together.
- Three upcoming delivery dates and capacity-controlled delivery windows.
- COD and Razorpay test checkout; server-side stock and pricing verification.
- Order status tracking, dashboard stats, product CRUD-style add/edit/deactivate, inventory, coupons and delivery-slot capacity.
- Admin order status and details, COD cancellation restores stock.
- Google Apps Script uses LockService to serialize store writes; Netlify uses server-only bridge credentials and signed expiring admin sessions.

## 6. Project structure

```
FreshCart/
  public/
    index.html, shop.html, product.html, cart.html
    checkout.html, track.html, about.html, contact.html, admin.html
    css/style.css
    js/config.js, data.js, core.js, api.js, app.js
    assets/hero.webp, market-hero.webp, products.webp
  google-apps-script/Code.gs
  netlify/functions/store.js
  netlify.toml
  dev-server.cjs
  package.json
  tests/
  .env.example
  README.md
  UPDATE-V3.md
```

## 7. Tests and limits

Run `npm test`. Tests cover demo stock/order/coupon logic, mocked Google Sheets row writes, stock reservation, email queue, clean routes and mocked Razorpay HMAC/captured-payment flow.
Live Google Sheets and Razorpay are not end-to-end tested without your accounts. This is a portfolio/demo system, not a production-ready payment platform. For production, use a transactional database, durable rate limits, payment webhooks/reconciliation jobs, secure customer authentication, proper serviceability, tax/invoicing, refunds and a privacy policy. Sheets writes across multiple tabs are not an ACID transaction. Pending payment reservations remain locked until reconciliation; abandoned payments require administrator investigation before any manual adjustment. Online paid orders cannot be cancelled from this dashboard because a refund workflow is not implemented. Do not use real-money keys. Product photographs are AI-generated demo assets, and products, prices, categories and branding are sample data.
