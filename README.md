# Colony Ledger

Modern residential colony and housing society management platform for transparent financial tracking, monthly maintenance accounting, online/offline payments, and community operations.

## Key Features

- **4 Role-Based Interfaces**:
  - **Society Committee (`/secretary`)**: Unified admin panel for residents, onboarding approvals, announcements, polls, fundraising campaigns, events, meetings, document vault, complaints assignment, colony configuration, bulk invoicing, offline payment reconciliation, expense submission, and audit log.
  - **Society Treasurer (`/secretary`)**: Finance panel for bulk invoice generation, Maker-Checker expense approvals/rejections, offline payment reconciliation, Auto Monthly Accounts, billing/bank settings, and audit log export.
  - **Security Guard (`/visitors`)**: Restricted Gate Visitor Desk for visitor check-in/check-out logging (financial and admin sections blocked).
  - **Resident (`/dashboard`)**: Flat maintenance dues, online checkout, PDF payment receipts, transparent ledger, monthly collection accounts, polls, donations, complaints, and notices.
- **Auto Monthly Accounts & Client-Side PDFs**: Automated monthly billing vs. collection counting, flat-by-flat tallies, category expense summaries, downloadable `.pdf` receipts and statements (`jspdf`), and CSV exports.
- **Payment Checkout Foundation**: Order → Checkout → Verification payload structure via Razorpay Demo Checkout (`UPI`, `Card`, `NetBanking`, `Wallets`).
- **File Storage**: Supabase Storage integration (`expense-receipts` and `colony-documents` buckets) with automatic local fallback.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query
- **Backend / Services**: Supabase Auth & Storage, jsPDF

## Local Setup

```sh
# 1. Install dependencies
npm install

# 2. Configure environment variables
# Copy .env.example to .env.local and add your Supabase project URL & publishable key

# 3. Start the development server
npm run dev
```

## Available Scripts

- `npm run dev` — Start local Vite development server
- `npm run build` — Build production bundle in `dist/`
- `npm run lint` — Run ESLint checks
