# Creator Sprint 2027 — Enrollment Form

One-question-per-screen enrollment form for Sellixa's Creator Sprint 2027.
Only students with a **verified ₹1,499 Razorpay payment** are added to the registrations sheet.

- Frontend: Vite + React (`src/`)
- Backend: Vercel Functions (`api/`)
- Payments: Razorpay (in-form Checkout + webhook)
- Storage: Google Sheet via an Apps Script web app (`google-sheet/Code.gs`)

```
src/            React app: App.tsx (steps), components/, lib/ (API client, draft, checkout)
api/            Vercel Functions: order, confirm, webhook
api/_lib/       Shared server code. form.ts holds the questions and rules, used by the app too
google-sheet/   Apps Script that stores registrations
docs/           Original brief and unused assets (not deployed)
```

## Flow

1. Student answers 15 questions (progress is saved on their device).
2. **Pay ₹1,499 & enroll**: `/api/order` validates every answer, creates a Razorpay order with a fixed amount,
   and saves the answers in the sheet's **Pending** tab. Then Razorpay Checkout opens on the same page.
3. After payment, `/api/confirm` checks the order with Razorpay and copies the answers to **Registrations**.
   There is nothing to paste and no separate Submit.
4. If the student closes the browser right after paying, Razorpay calls `/api/webhook`, which does the same thing.

**Registrations** = paid students only. **Pending** = everyone who pressed Pay; `status` is `pending`, `paid`, or
`DUPLICATE PAYMENT pay_…` (an already enrolled email paid again: refund it from the Razorpay Dashboard).
A student who retries with changed answers can have more than one Pending row.

## Security checks (all on the server)

| Attack | Defence |
|---|---|
| Fake "paid" in the browser / calling the API directly | The server reads the order and its payment from Razorpay with the secret key. The client only sends an order ID. |
| Pay less (₹1) | The order amount is set on the server and must match the fee exactly. |
| Fake webhook calls | HMAC-SHA256 signature check over the raw body, compared in constant time. The order is then re-read from Razorpay anyway. |
| Reusing one payment for many students | A payment belongs to one order, and an order to one set of saved answers. payment_id and email are also checked under a lock. |
| Changing answers after paying | Answers are saved before payment and copied from the sheet, not from the browser. |
| Failed, refunded or partly refunded payment | Status must be `captured`, with no refund. |
| Payments for other Sellixa products | The order must carry this programme's tag, which only the server sets. |
| Registering twice | One row per email, checked under the same lock. Also checked before payment opens, and a retry first checks whether the last order was already paid. |
| Over 80 seats | Checked before a payment is started (`SEAT_LIMIT`). |
| Junk or injected fields | Strict allow-list of fields and options, length limits, control characters stripped, 16 KB body limit. |
| Sheet formula injection | Cells are saved as plain text, values starting with `= + - @` get a `'` prefix, and an email must start with a letter or a digit. |
| Writing to the sheet directly | The script rejects any request without the 32+ character secret, and that secret exists only on the server. Keep the sheet itself private. |
| XSS / clickjacking / CSRF | React escaping, strict CSP, `frame-ancestors 'none'`, Origin check, JSON-only API. |

## Setup

### 1. Google Sheet
1. Create a new Google Sheet (keep it private, don't share it).
2. **Extensions → Apps Script**. Delete the starter code and paste in `google-sheet/Code.gs`. Save.
3. **Project Settings (⚙) → Script Properties → Add property**:
   `SECRET` = the `SHEETS_WEBHOOK_SECRET` value from `.env.local`.
4. **Deploy → New deployment → ⚙ Web app**. Set *Execute as*: **Me** and *Who has access*: **Anyone**. Click Deploy
   and allow the permissions it asks for.
5. Copy the **Web app URL** (it ends in `/exec`) into `SHEETS_WEBHOOK_URL`.
   The script creates the `Registrations` and `Pending` tabs on the first save.
   If you edit the script later, use **Deploy → Manage deployments → Edit → New version**. Otherwise the URL keeps
   running the old code.

### 2. Razorpay
1. Dashboard → Account & Settings → **API Keys**: copy the key ID and secret as a pair.
2. Turn on *automatic capture* (the server also captures authorized payments itself).
3. Once the site is deployed: Account & Settings → **Webhooks → Add**. URL `https://<your-domain>/api/webhook`,
   secret = `RAZORPAY_WEBHOOK_SECRET`, events `payment.authorized`, `payment.captured`, `order.paid`.
   Webhooks can't reach localhost; there, only the in-browser confirmation runs.

### 3. Run
Copy `.env.example` to `.env.local` and fill it in first.
```bash
npm install
npm run dev        # the frontend and /api both run on localhost:5173 (reads .env.local)
npm run build      # typecheck (app + api) and build
```

### 4. Vercel
Add the variables from `.env.example` (leave out `FEE_PAISE`) and deploy.

### Testing with ₹1
Set `FEE_PAISE=100` in `.env.local` and checkout charges ₹1 (the page still says ₹1,499).
Production ignores `FEE_PAISE`, so a leftover value cannot sell ₹1 seats.

## Recommended in production

- Add a Vercel Firewall rate-limit rule on `/api/order` and `/api/confirm` (for example 20 requests/min per IP), but not on `/api/webhook`.
- Use Razorpay **test keys** for a full dry run before you switch to live keys.
