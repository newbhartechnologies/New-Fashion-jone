# New Fashion jone – Salon Booking Automation System

A production-ready, mobile-first salon appointment booking automation system designed for **New Fashion jone**.

Customers scan a QR code displayed at the salon counter, open the mobile booking website, pick a service, choose Today or Tomorrow, select an available time slot, and instantly confirm their appointment.

The salon owner/admin operates the entire salon from a dedicated mobile dashboard on their smartphone to view bookings, direct-dial customers, manage appointment slots, configure operating hours and breaks, and generate printable QR codes.

---

## 🌟 Key Features

### 👤 Customer Experience (Mobile-First)
- **Fast 45-Second Booking Flow**: Scan QR code -> Enter Name & Mobile -> Select Service -> Choose Date & Slot -> Instant Confirmation.
- **Strict Two-Day Booking Rule**: Appointments can ONLY be booked for **TODAY** or **TOMORROW** (Asia/Kolkata timezone). No past slots, no dates beyond tomorrow, dynamic midnight rollover.
- **Dynamic Service Selection**: Hair Cut, Beard, Facial with live prices, durations, and descriptions loaded from the database.
- **Real-Time Slot Availability**: Live states (Available, Booked, Blocked, Passed).
- **Instant Booking Confirmation**: Generates unique references (`FZ-XXXXXX`), downloadable/shareable details, and celebratory confetti.
- **Secure Self-Cancellation**: Unique cancellation token with cryptographic SHA-256 hash validation allowing customers to release slots.

### 🛡️ Mobile Admin Dashboard
- **Smartphone-First Interface**: Built specifically for 360px–430px viewports with bottom navigation bar, large touch targets, and zero horizontal scrolling.
- **Home Dashboard**: Quick 2-column analytics (Today, Tomorrow, Completed, Cancelled), active appointment feeds, quick status toggles.
- **Direct Phone Dialing**: One-tap calling (`tel:+91XXXXXXXXXX`) directly from appointment and customer cards.
- **Advanced Slot Management**:
  - Live Overview (Total, Booked, Available, Blocked)
  - Color-coded slot cards (Green: Available, Blue: Booked, Red: Blocked)
  - Tap-to-action: Block slot, Unblock slot, View customer booking details, Cancel booking
  - **Bulk Slot Generator**: Configure opening/closing times, intervals (30/45/60 mins), and capacity; apply to Today, Tomorrow, or Both
  - **Copy Schedule**: One-tap copy of today's schedule to tomorrow
  - **Break Time Configuration**: Lunch breaks, staff teas automatically block overlapping customer slots
- **Customer Directory**: Searchable profiles with visit count, last visit date, and complete appointment history.
- **Service Management**: Add, edit, price, duration, and toggle active/inactive status.
- **Printable Salon QR Code**: High-resolution QR code generator pointing to `/book`, with PNG download and direct poster printing.

---

## 🛠️ Technology Stack

- **Frontend**: Next.js 14+ (App Router), React 18, Tailwind CSS, Lucide React Icons, Canvas Confetti
- **Backend**: Next.js Server Actions & API Routes, Supabase PostgreSQL, Row Level Security (RLS)
- **Database & Concurrency**: Supabase PostgreSQL with atomic transaction function `book_appointment_atomic` preventing overbooking and race conditions
- **Authentication**: Supabase Auth with validated server-side session cookies and an admin email allowlist
- **Timezone**: Strict `Asia/Kolkata` (IST) calculation

---

## 🚀 Quick Start Guide

### 1. Install Dependencies
```bash
npm ci
```

### 2. Environment Configuration
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

### 3. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) on your mobile browser or device simulator.

### 4. Admin sign-in

Create or confirm the salon administrator in Supabase Authentication. Set `ADMIN_EMAIL` to that account's email. Sign in at `/admin/login` using the Supabase account password.

---

## 🗄️ Supabase PostgreSQL Setup

Apply the SQL files in `supabase/migrations` in filename order on a fresh project. For an existing project, inspect its migration history and apply only pending migrations. Test the upgrade against a staging copy and take a backup before the production upgrade. The Worker uses Supabase's HTTPS Data API for persistence.

If saving or deleting a slot reports that slot editing is unavailable, apply the pending [`20261130223000_manage_salon_slots.sql`](supabase/migrations/20261130223000_manage_salon_slots.sql) migration. It installs the database function used to save slot changes and check existing bookings.

The booking form sends `p_service_ids` to `public.book_appointment_atomic`. If Supabase returns `PGRST202` and suggests `p_service_id`, or reports that `bookings.selected_services` is missing, apply [`20261130222200_multi_service_bookings.sql`](supabase/migrations/20261130222200_multi_service_bookings.sql) after the two earlier migrations. It adds the column and the matching RPC signature in one transaction. The RPC reserves capacity, writes the appointment, and links the slot together. Guest submissions go through the server API, and Supabase grants RPC execution only to the server role. Slot availability comes from confirmed bookings, so cancellation releases capacity.

During `npm run dev`, the Booking Notice, API response, and server console show the database error's `code`, `message`, `details`, and `hint`. Production responses use a generic message for unexpected failures and the server logs the error code.

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, and `ADMIN_EMAIL`. The service role key stays on the server. To use the optional filesystem backend for development, omit the service role key and set `SALON_LOCAL_DATA_FILE` to a disposable JSON file outside tracked paths. If the historic JSON contains records absent from Supabase, reconcile and import them in staging with UUID and relationship mapping before switching traffic.

## Cloudflare Workers deployment

### Offers & Promotions

If Supabase has the offer tables but the reporting or booking RPC is missing, run [migration 20261202020000](supabase/migrations/20261202020000_repair_offer_rpcs.sql) in the connected project's SQL Editor. It restores the offer functions and refreshes the Data API schema cache.

Apply [migration 20261202010000](supabase/migrations/20261202010000_salon_offers.sql) after the earlier migrations and before deploying the Worker that uses offer pricing. The migration adds offer settings, service mappings, redemption records, and booking price snapshots. Existing bookings retain their data and income rules. Offer tables have RLS enabled and the offer RPCs are restricted to the server role. The Worker uses its existing Supabase credentials and admin session. No offer-specific secrets, scheduled jobs, or starter promotions are required.

After deploying to staging, sign in and open **Offers & Promotions**. Select existing services, choose a discount and schedule in India Standard Time, and review the preview before publishing. Select WebP salon photography or enter an HTTPS image URL. Category and all-service selection copy the current eligible services into the offer. First-booking and per-customer rules use the phone number entered at checkout. A redeemed booking counts toward usage limits even if it is later cancelled. When combining offers, both offers must permit stacking and may only discount different services.

Verify a scheduled promotion, a coupon or combo booking, the saved confirmation price, the completed booking's collected amount, and the regular-price flow on staging before applying the migration and deploying the Worker to production. Keep the Supabase service role key in the Worker's runtime secrets.

Apply [the double-booking migration](supabase/migrations/20261201000600_prevent_double_bookings.sql) before deploying the Worker that requests duration-aware availability. The salon has no staff assignment table. Each slot's capacity defines which numbered salon resources can accept appointments starting at that time. A confirmed appointment holds one resource for its entire service duration, and another appointment can start at the exact end time. Cancellation, archival, and transitions out of confirmed status release capacity. The admin **New booking** link uses the existing booking form and reservation RPC.

The migration assigns resources to existing confirmed appointments that have yet to end. It retains historical records and rolls back if a live appointment cannot be allocated. If that happens in staging, review the reported booking reference, its start slot capacity, and overlapping appointments before retrying. The migration takes a write-blocking table lock during the backfill and index creation, so schedule the production migration accordingly. The Worker continues to use the Supabase Data API over HTTPS. This feature uses PostgreSQL and the Supabase-supported `btree_gist` extension without adding paid infrastructure.

For Store Closures, apply [migration 20261201000500](supabase/migrations/20261201000500_store_closures.sql) before rolling out the Worker that calls its RPCs. Verify the target Supabase project, its migration history, and its existing closure objects. If closure objects already exist, compare their definitions with the migration and reconcile the migration history before applying SQL. On staging, review `supabase db push --dry-run` before applying pending migrations. Use disposable staging bookings to verify a closure and a partial reopening, then take a backup and obtain approval before any production migration or deployment.

Use the existing `new-fashion-jone` Worker, which serves the Next.js API routes through OpenNext. In **Settings → Builds**, set the repository root to `/`, select the Git branch carrying the changes, and set the build command to `npx opennextjs-cloudflare build` and deploy command to `npx opennextjs-cloudflare deploy`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the build and runtime. Set `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_EMAIL` as runtime secrets in **Variables and Secrets**. The URL and both keys must belong to the same Supabase project. If using `NEXT_PUBLIC_APP_URL` for the QR fallback, set it to the public HTTPS origin at build time.

For a manual deployment from the repository root, apply the database migrations first, configure the variables, authenticate Wrangler to the account that owns the existing Worker, then run:

```bash
npm ci
npx opennextjs-cloudflare build
npx wrangler deploy --dry-run
npx opennextjs-cloudflare deploy
```

---

## 🧪 Testing

Run native logic and concurrency verification:
```bash
node scripts/test_system.mjs
```

Start the local Workers preview, then run the read-only HTTP smoke test from a second terminal:
```bash
npm run preview
node scripts/test_server.mjs
```

Set `SALON_TEST_URL` to target another preview. For booking and admin tests against a disposable staging database, set `SALON_TEST_STAGING_WRITES=true` along with `SALON_TEST_ADMIN_EMAIL`, `SALON_TEST_ADMIN_PASSWORD`, and `SALON_TEST_PHONE`. The test creates and cancels a staging booking and retains the cancelled record.

The PostgreSQL regression suite creates its own database from the repository migrations. Run it on Node.js 24 or newer with PGlite for calendar, duration, exclusion, cancellation and transaction coverage. The native runner also tests 2, 10, 50 and 100 simultaneous booking RPC calls over independent PostgreSQL connections, plus the two-session booking versus store closure race.

```bash
npm install --prefix .wrangler/closure-verification --no-save --no-package-lock @electric-sql/pglite@0.6.1
node scripts/test_store_closures.mjs .wrangler/closure-verification/node_modules/@electric-sql/pglite/dist/index.js

npm install --prefix .wrangler/closure-verification --no-save --no-package-lock embedded-postgres@18.7.0-beta.19
node scripts/test_store_closures.mjs .wrangler/closure-verification/node_modules/embedded-postgres/dist/index.js --native
```

Customers can book today and tomorrow in Asia/Kolkata. Expected reopening can appear beyond that booking window. Closure operations save cancellation audit records and display public notices on the booking page. This repository has no integrated email, SMS or WhatsApp delivery.
