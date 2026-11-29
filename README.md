<<<<<<< HEAD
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
- **Authentication**: Supabase Auth with server-side session cookies and local fallback
- **Timezone**: Strict `Asia/Kolkata` (IST) calculation

---

## 🚀 Quick Start Guide

### 1. Install Dependencies
```bash
npm install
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

### 4. Admin Credentials (Default)
- **Admin Login Route**: `/admin/login`
- **Email**: `admin@fashionzone.com`
- **Password**: `adminpassword123`

---

## 🗄️ Supabase PostgreSQL Setup

The complete migration file is located in `supabase/migrations/20261129000000_init_salon_schema.sql`.

To apply in Supabase:
1. Open your **Supabase Dashboard** -> **SQL Editor**.
2. Paste the contents of `supabase/migrations/20261129000000_init_salon_schema.sql`.
3. Click **Run**.
4. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.

---

## 🧪 Testing

Run native logic and concurrency verification:
```bash
node scripts/test_system.mjs
```

Run live end-to-end server integration tests:
```bash
node scripts/test_server.mjs
```
=======
# New-Fashion-jone
>>>>>>> eb235ca72015da3daa882e6fb9f7213d388a9c7f
