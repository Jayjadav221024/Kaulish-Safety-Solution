# Kualish Billing

Billing and invoicing software for **KUALISH SAFETY SOLUTION**, built with the MERN stack (MongoDB, Express, React, Node.js).

```
Kualish Safety Solution/
├── backend/     Express + MongoDB API, PDF generation (PDFKit)
├── frontend/    React (Vite) + Tailwind CSS web app
└── package.json Helper scripts to run both together
```

## Features

- **GST tax invoices and quotations**: auto numbering per financial year (`KSS/26-27/001`)
- **Automatic GST**: CGST + SGST for Gujarat customers, IGST for other states (from place of supply)
- **Professional A4 PDF**: company header, Bill To / Ship To, items with HSN, bank details, **UPI QR code with the balance amount**, amount in words, terms, signature, page numbers
- **Quotation → Invoice** conversion in one click
- **Payments**: record full or partial payments (Cash / UPI / Bank / Cheque); status updates to Unpaid / Partially Paid / Paid / Overdue
- **Dashboard**: monthly sales chart, outstanding amount, top products, recent activity
- **Customers and Products**: searchable pickers while billing; GSTIN auto-fills the state
- **Share on WhatsApp**, download, print, duplicate
- **Settings**: logo upload, business details, bank and UPI, invoice prefixes, default terms, round-off, HSN summary toggle
- **Users & Access (admin panel)**: create logins for your team, choose a role (Administrator, Manager, Billing Staff, Accountant, Viewer) or pick exact permissions per module (view / create / edit / delete), disable or delete users, reset passwords. Every rule is enforced on the server, not just hidden in the UI.
- **PDF colour themes**: 8 presets plus any custom colour (Settings → PDF design), with a PAID stamp on fully paid invoices
- Clean modern UI using the Plus Jakarta Sans font (bundled, works offline); works on desktop and mobile

## Requirements

- Node.js 18 or newer (tested on Node 24)
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas connection string

## First-time setup

```bash
# from the project root
npm run install:all
```

Then check `backend/.env` (already created; copy from `backend/.env.example` on a new machine):

| Variable | Meaning |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random secret for login tokens; **change it on every new install** |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First login account, created automatically on first start |
| `CLIENT_URL` | Frontend URL (for CORS in production) |

## Run (development)

```bash
npm run dev
```

- Web app: http://localhost:5173 (Vite picks the next free port, e.g. 5174, if 5173 is busy; check the terminal)
- API: http://localhost:5000/api

**Default login:** `admin@kualish.com` / `admin123`. Change the password in **My account** (top-right menu) right away.

### Adding team members
Go to **Users & Access → Add user**, enter their name, email and a password, pick a role, and adjust permissions if needed. Share the email and password with them; they can change the password from **My account**.

You can also run each part on its own: `cd backend && npm run dev` and `cd frontend && npm run dev`.

## Before the first real invoice

Open **Settings** and fill in:
1. **Bank & UPI**: account details and UPI ID (the QR code appears on PDFs only after a UPI ID is set)
2. **Business profile**: upload the logo and confirm the address. The default is the GST-registered address (SBF 25); the business card shows FF 132.
3. **Invoice settings**: prefixes, due days, terms, signatory name
4. **Products**: set your **selling** rates. The three Garware nets were added from the supplier quotation at ₹590/KG, which is the purchase price.

## Production build

```bash
npm run build            # builds frontend into frontend/dist
npm start                # starts the API
```

Serve `frontend/dist` with any static host (Nginx, Netlify, Vercel). Set `VITE_API_URL` in `frontend/.env` to the full API URL before building, and set `CLIENT_URL` in `backend/.env` to the frontend URL.

## Useful commands

| Command | What it does |
|---|---|
| `npm run seed --prefix backend` | Re-creates the company profile, admin and starter products if missing |
| `npm run seed --prefix backend -- --reset` | **Deletes all data** and starts fresh |

## API overview

All routes are under `/api` and need `Authorization: Bearer <token>` except login.

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/login` | Log in |
| GET/PUT | `/company` | Business profile and settings |
| GET/POST/PUT/DELETE | `/customers`, `/products` | Master data |
| GET | `/invoices?type=invoice\|quotation&status=&q=&from=&to=&page=` | List with summary |
| POST/PUT/DELETE | `/invoices`, `/invoices/:id` | Create, update, delete |
| GET | `/invoices/:id/pdf` | Generated PDF (`?download=1` to download) |
| POST | `/invoices/:id/payments` | Record payment |
| POST | `/invoices/:id/convert` | Quotation → invoice |
| POST | `/invoices/:id/duplicate` | Copy |
| GET | `/dashboard` | Dashboard stats |
| GET/POST/PUT/DELETE | `/users`, `/users/:id` | User management (admin only) |
| PUT | `/users/:id/password` | Reset a user's password (admin only) |

The app and PDFs use the open-source Plus Jakarta Sans font (bundled in `backend/src/assets/fonts` and `frontend/src/assets/fonts`, SIL Open Font License), which includes the ₹ symbol.
