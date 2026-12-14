# BloodConnect

A blood bank management and emergency donor alert application. Donors find banks and raise emergency requests, blood bank staff manage inventory and record donations, and administrators verify who may take part.

![Sign-in screen](docs/screenshots/login.png)

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Data model](#data-model)
- [Key workflows](#key-workflows)
- [API reference](#api-reference)
- [Security](#security)
- [Configuration](#configuration)
- [Testing](#testing)
- [Deployment](#deployment)
- [Known limitations](#known-limitations)

## Features

| Role | What they can do |
|---|---|
| **Donor** | Search verified banks by blood type and distance, view them on a map, raise emergency requests, answer alerts, earn and redeem points, pause alerts |
| **Staff** | Adjust their own bank's stock, record donations, close emergency requests, search donors, send messages |
| **Admin** | Approve or suspend blood banks, add donors, deactivate and reactivate accounts, view totals |

| Blood banks and map | Staff inventory | Mobile |
|---|---|---|
| ![Banks](docs/screenshots/banks.png) | ![Inventory](docs/screenshots/inventory.png) | ![Mobile](docs/screenshots/mobile.png) |

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, Tailwind CSS 4 |
| Language | TypeScript 5 |
| Database | SQLite through Node's built-in `node:sqlite` |
| Validation | Zod 4 |
| Maps | Leaflet with OpenStreetMap tiles (no API key) |
| SMS and email | Twilio, SendGrid or SMTP through Nodemailer (all optional) |
| Tests | Node's built-in test runner |

## Getting started

Requires **Node.js 22.15 or newer**.

```bash
git clone https://github.com/nithishjude/Blood-Connect.git
cd Blood-Connect
npm install
npm run dev
```

Open <http://localhost:3000>. The database is created on the first request, with demo data:

| Role | Sign in | Password |
|---|---|---|
| Donor | `donor@test.com` | `password123` |
| Staff | `staff001` | `admin123` |
| Admin | `admin` | `admin123` |

No `.env` file is needed for local development. To start again, stop the server and delete the `data/` folder.

## Architecture

One Next.js application serves both the React pages and the JSON API.

```mermaid
flowchart LR
  subgraph Browser
    P["React pages<br/>donor · staff · admin"]
  end
  subgraph Server["Next.js server (Node.js)"]
    R["Route handler<br/>app/api/[...path]"]
    A["API layer<br/>origin check · session · role · Zod"]
    D["Domain rules<br/>lib/domain.ts"]
    N["Notifier<br/>lib/server/notify.ts"]
  end
  DB[("SQLite<br/>data/bloodbank.db")]
  EXT["Twilio · SendGrid · SMTP"]
  OSM["OpenStreetMap tiles"]

  P -- "fetch /api/* (cookie)" --> R --> A
  A --> DB
  A --> D
  P --> D
  A --> N -. "only when NOTIFY_MODE=live" .-> EXT
  P -.-> OSM
```

### Request lifecycle

1. `app/api/[...path]/route.ts` passes every API call to `handle()` in `lib/server/api.ts`.
2. The route table matches the method and path, and declares who may call it: `public`, `any` signed-in user, or one role.
3. For writes, the server requires a JSON content type, a matching origin and a body under 10 KB.
4. The session cookie is resolved to an active user. Staff must also belong to an approved bank.
5. The handler validates input with Zod and reads or writes SQLite. Changes spanning several rows run in a transaction.
6. Errors return `{ "error": "message" }` with a matching HTTP status.

### Design decisions

- **One route table** keeps every permission visible in one place.
- **`lib/domain.ts` is shared** by browser and server, so compatibility, distance and reward rules cannot drift apart.
- **SQLite built into Node** needs no database server and no native build step.
- **The server is the authority.** The pages hide what a role cannot do, but the API enforces it.
- **Polling, not sockets.** Pages refresh their data every 20 seconds and when the tab regains focus.

## Project structure

```
app/
  page.tsx               Sign in, donor sign-up, bank registration
  donor/                 Home, banks, emergency, rewards, profile
  staff/                 Inventory, requests, donors
  admin/                 Overview and bank approval, users
  api/[...path]/route.ts Single API entry point
components/
  Shell.tsx              Navigation and role guard
  ui.tsx                 API client, hooks, toasts, form controls
  BankMap.tsx            Leaflet map
  RequestCard.tsx        Emergency request summary
  DonorFields.tsx        Donor form fields
lib/
  domain.ts              Blood types, compatibility, areas, rewards, shared types
  server/
    api.ts               Routes, validation, sessions, rate limits
    db.ts                Schema, seed data, password hashing
    config.ts            Environment loading
    matching.ts          Donor matching and radius widening
    scheduler.ts         Timer that widens due requests
    notify.ts            SMS and email delivery
test/api.test.ts         API tests
```

## Data model

```mermaid
erDiagram
  banks ||--o{ stock : holds
  banks ||--o{ users : employs
  banks ||--o{ donations : receives
  users ||--o{ sessions : has
  users ||--o{ donations : gives
  users ||--o{ requests : raises
  users ||--o{ alerts : receives
  users ||--o{ redemptions : makes
  requests ||--o{ alerts : triggers

  banks { int id PK
          text license UK
          text locality
          text status "pending, approved, suspended" }
  stock { int bank_id PK
          text blood_type PK
          int units "never negative" }
  users { int id PK
          text role "donor, staff, admin"
          text password_hash
          text blood_type
          int points "never negative"
          text last_donation_at }
  requests { int id PK
             text blood_type
             text urgency
             real radius_km
             text status "open, fulfilled, cancelled" }
  alerts { int id PK
           int request_id "empty for staff messages"
           text response "accepted, declined" }
```

## Key workflows

### Emergency request

```mermaid
sequenceDiagram
  actor R as Requester
  participant S as Server
  participant DB as SQLite
  actor D as Nearby donor
  R->>S: POST /api/donor/requests
  S->>DB: Find compatible, available, eligible donors in range
  S->>DB: Save request and one alert per donor
  S-->>D: SMS and email (live mode only)
  S-->>R: Number of donors alerted
  D->>S: POST /api/donor/alerts/:id (accepted)
  R->>S: GET /api/donor/requests
  S-->>R: Name and phone of donors who accepted
```

#### Automatic radius widening

Alerts start with donors **within 1 km** and widen to **3, 5 and 10 km**.

- If a radius has nobody new, the search moves to the next one immediately.
- If donors were alerted but nobody accepts, it widens after **5 minutes** (Critical), **15** (Urgent) or **30** (Normal).
- It stops once a donor accepts, the request is closed or 10 km is reached. No donor is alerted twice for one request.
- The seeker is told the result at every step, including when SMS and email could not be delivered.

A timer started by `instrumentation.ts` checks for due requests every 15 seconds. Set `WIDEN_AFTER_SECONDS=60` to demonstrate it quickly. The radii and waits are in `lib/domain.ts`.

Matching uses GPS: donors save their location from the home page (refreshed on later visits if location access stays allowed), and the seeker shares theirs with the request. Donor locations are never shown to other users. Browsers provide location only on `localhost` or over HTTPS.

Donors can turn on browser notifications, which work while the app is open in a tab.

A donor can have one open request per blood type and send at most 3 requests an hour.

### Donation

Staff record a donation from the Donors page. In one transaction the server saves the donation, adds 500 points, adds 1 unit to the bank's stock and starts a 90-day waiting period.

### Blood bank onboarding

A bank registers, receives a staff ID and starts as `pending`. Staff tools stay locked until an administrator approves the license.

### Red cell compatibility

| Donor | Can give to |
|---|---|
| O- | every type |
| O+ | O+, A+, B+, AB+ |
| A- | A-, A+, AB-, AB+ |
| A+ | A+, AB+ |
| B- | B-, B+, AB-, AB+ |
| B+ | B+, AB+ |
| AB- | AB-, AB+ |
| AB+ | AB+ |

## API reference

All paths start with `/api`. Request and response bodies are JSON.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/me` | Public | Current user, or null |
| GET | `/meta` | Public | Demo and live mode flags |
| POST | `/auth/login` | Public | Sign in with email, phone or staff ID |
| POST | `/auth/logout` | Public | End the session |
| POST | `/auth/register-donor` | Public | Create a donor |
| POST | `/auth/register-bank` | Public | Register a bank and its first staff account |
| GET | `/banks` | Signed in | Banks and stock (admins also see unapproved ones) |
| POST | `/requests/:id/status` | Signed in | Close a request (donors: their own only) |
| GET | `/donor/summary` | Donor | Donations, alerts and reward codes |
| PATCH | `/donor/profile` | Donor | Update profile and availability |
| GET | `/donor/requests` | Donor | Own requests |
| POST | `/donor/requests` | Donor | Raise an emergency request |
| POST | `/donor/location` | Donor | Save GPS location for matching |
| POST | `/donor/alerts/:id` | Donor | Accept or decline an alert |
| POST | `/donor/redeem` | Donor | Redeem points |
| GET | `/staff/summary` | Staff | Own bank, stock and recent donations |
| POST | `/staff/stock` | Staff | Add or remove units |
| GET | `/staff/requests` | Staff | All requests |
| GET | `/staff/donors` | Staff | Active donors |
| POST | `/staff/donations/:id` | Staff | Record a donation for donor `id` |
| POST | `/staff/broadcast` | Staff | Message available donors |
| GET | `/admin/summary` | Admin | Totals |
| GET | `/admin/users` | Admin | All users |
| POST | `/admin/banks/:id` | Admin | Approve or suspend a bank |
| POST | `/admin/users/:id` | Admin | Deactivate or reactivate a user |

## Security

- Passwords are hashed with **scrypt** and a random salt.
- Sessions are random 256-bit tokens. Only their hash is stored, and the cookie is `HttpOnly` and `SameSite=Strict` (`Secure` over HTTPS). They last 7 days.
- Every protected route checks the role on the server.
- SQL uses bound parameters; React escapes rendered text.
- Sign-in, registration, alerts and messages are rate limited.
- Donor phone numbers are visible to staff and administrators. Another donor sees one only when that donor accepts their request.
- Secrets belong in `.env`, which Git ignores.

> **Earlier commits of this repository contain a `.env` file with real credentials.** Those keys must be revoked or rotated; removing the file does not remove it from history.

## Configuration

Copy `.env.example` to `.env`.

| Variable | Purpose |
|---|---|
| `ADMIN_PASSWORD` | Password for the first administrator (required in production) |
| `SEED_DEMO` | `true` creates demo data; defaults to on outside production |
| `DB_PATH` | Database file, default `data/bloodbank.db` |
| `WIDEN_AFTER_SECONDS` | Overrides the wait before widening a search |
| `NOTIFY_MODE` | `live` sends real messages; anything else simulates |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Twilio credentials |
| `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID` | SMS sender |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL` | Email through SendGrid |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email through SMTP, used if SendGrid is not set |

## Testing

```bash
npm test            # API tests against an in-memory database
npm run typecheck   # TypeScript
npm run build       # Production build
```

The tests cover access control, emergency alert matching, donation and reward rules, bank approval and input validation.

## Deployment

```bash
npm run build
npm start
```

- Set `ADMIN_PASSWORD` before the first run. Demo accounts are not created in production.
- Delete any `data/` folder made during development, because it holds the demo accounts.
- Serve over HTTPS, behind a proxy that sets `X-Forwarded-For`.
- Use a host with a **persistent disk** and a single instance. Serverless hosts will not keep the SQLite file.

## Backups

```bash
npm run backup   # writes a copy of the database to backups/
```

Schedule this on the server and copy the files elsewhere. To restore, stop the app and replace `data/bloodbank.db`, removing any `-wal` or `-journal` files beside it.

## Known limitations

- Donor locations are the last one they saved, not live tracking. Blood bank distances use approximate area centres.
- Rate limits are held in memory and reset when the server restarts.
- There is no password reset, or email and phone verification.
- Real SMS and email delivery has not been tested.
- Before sending real messages, add donor consent and follow local SMS rules (in India, DLT registration).
- This is not a certified medical system. Eligibility and compatibility must be confirmed by qualified staff.
