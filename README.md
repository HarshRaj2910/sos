# LifeLink — Disaster-Ready Emergency SOS Prototype

> **Disclaimer:** LifeLink is a **college prototype**. All police stations, ambulances, hospitals, blood banks, rescue teams, and SMS gateway endpoints are **simulated demo accounts**. In a real emergency in India, call **112** directly.

LifeLink lets any citizen (including **guests without login**) tap one **SOS** button to send their GPS location immediately to the nearest verified police dashboard with a live siren alert. Depending on the emergency (`medical`, `accident`, `flood`, `cyclone`, `building_collapse`, `blood_request`), it automatically fans out to ambulances, hospitals, rescue teams, blood banks, and compatible blood donors.

---

## Tech Stack

- **Frontend:** React 18 (Vite 6), Tailwind CSS v3, React-Leaflet (OpenStreetMap), Socket.io Client, IndexedDB (`idb`), PWA (`vite-plugin-pwa`), Capacitor Android
- **Backend:** Node.js, Express 4, Socket.io 4, MongoDB Atlas + Mongoose 8 (`2dsphere` geospatial indexes), JWT, `bcryptjs`, `zod`, `multer`, `express-rate-limit`, `helmet`
- **AI Triage:** Optional server-side Google Gemini API (`GEMINI_API_KEY`) with built-in **English / Hindi / Bengali** keyword fallback

---

## Key Features

1. **Instant One-Tap SOS (Guest-Friendly):** Sends GPS location immediately with a unique `clientEventId`. Details (emergency type, people count, injuries, text, 30s voice note) come afterwards. Includes a direct **Call 112** button.
2. **Offline PWA Queue (IndexedDB):** Saves failed/offline SOS alerts locally as `NOT_SENT`, retries automatically on reconnect (and every 15s), and never creates duplicates thanks to MongoDB's unique `clientEventId` index.
3. **Android App + SMS Fallback:** Wrapped with Capacitor (`client/android/`). Offers a compact `<160`-char SMS composer link (`sms:`) plus a simulated SMS gateway (`POST /api/sms-gateway/inbound`) sharing the same duplicate protection.
4. **Honest Status Lifecycle:** `NOT_SENT` (device only) → `RECEIVED` (server confirmed) → `ACCEPTED` (at least one dispatch accepted) → `COMPLETED`.
5. **Multi-Service Routing & Blood Compatibility:** Police always; Ambulance + Hospital for medical/accident/collapse; Rescue Team for flood/cyclone/collapse; Blood Bank + compatible donors for blood requests.
6. **Atomic Acceptance & 60s Escalation:** MongoDB `findOneAndUpdate({ status: 'PENDING' })` prevents double-booking. A persistent scanner checks `escalateAt` every 5 seconds and alerts the next nearest unit + Admin if nobody accepts within 60 seconds.
7. **Live Responder Tracking & Siren:** Web Audio API siren synthesizer, live React-Leaflet map with pulsing SOS pins, `watchPosition` live GPS broadcasting, and a **Demo: Move Closer** button for projector demos.
8. **Donor Privacy:** Donor name, phone, and exact location stay strictly hidden until the donor accepts.
9. **Disaster Tools:** Emergency Shelter Map (`/shelters`) and **"I Am Safe"** check-in (`/safe`).
10. **Non-Blocking Multilingual AI Triage:** Analyzes English, Hindi, and Bengali notes asynchronously after the HTTP response. API keys stay on the server, and AI can **upgrade** severity — **never** lower it.

---

## Quickstart (Windows PowerShell)

### 1. Backend Setup
```powershell
cd d:\Projet\sos\server
Copy-Item .env.example .env   # skip if you already created .env
# Edit .env with your MONGODB_URI, JWT_SECRET, and optional GEMINI_API_KEY
npm install
npm run seed                  # creates simulated demo accounts + 4 Kolkata shelters
npm run dev                   # runs on http://localhost:5000
```

Health check: `http://localhost:5000/api/health`

### 2. Frontend Setup (new terminal)
```powershell
cd d:\Projet\sos\client
npm install
npm run dev                   # runs on http://localhost:5173
```

### 3. Production PWA Preview
```powershell
cd d:\Projet\sos\client
npm run build
npm run preview               # tests Service Worker & offline IndexedDB queue
```

---

## Seeded Demo Accounts (Simulated Only)

After running `npm run seed`, all accounts below use password **`Demo@12345`** (override with `SEED_DEMO_PASSWORD` in `.env`):

| Role | Email | Location / Details |
| :--- | :--- | :--- |
| Admin | `admin@lifelink.demo` | Central Control (verify accounts, escalations, SMS & shelters) |
| Police #1 | `police1@lifelink.demo` | Salt Lake (`22.5804, 88.4179`) |
| Police #2 | `police2@lifelink.demo` | Park Street (`22.5535, 88.3526`) |
| Ambulance | `ambulance1@lifelink.demo` | Kolkata Unit A-1 (`22.5702, 88.3991`) |
| Hospital | `hospital1@lifelink.demo` | Demo General Hospital (`22.5675, 88.3742`) |
| Blood Bank | `bloodbank1@lifelink.demo` | Pre-stocked with all 8 blood groups |
| Donor #1 | `donor1@lifelink.demo` | Blood Group **`O-`** (universal donor) |
| Donor #2 | `donor2@lifelink.demo` | Blood Group **`A+`** |
| Rescue Team | `rescue1@lifelink.demo` | Flood & Collapse Team (`22.5855, 88.4015`) |
| Citizen | `citizen@lifelink.demo` | Optional logged-in citizen account |

> **Tip:** Citizens do **not** need to log in to send an SOS, submit "I Am Safe", or browse shelters.

---

## Automated Tests

```powershell
cd d:\Projet\sos\server
npm test
```

Runs unit tests with Node's built-in `node:test` runner covering GeoJSON coordinate ordering, blood compatibility rules, constant-time token comparison, compact SMS parsing, and multi-service routing.

---

## Android App (Capacitor)

```powershell
cd d:\Projet\sos\client
# Set VITE_API_BASE_URL in client/.env to your HTTPS backend URL before building an APK
npm run build
npx cap sync android
npx cap open android
```

In Android Studio, add `ACCESS_FINE_LOCATION` and `RECORD_AUDIO` permissions to `android/app/src/main/AndroidManifest.xml` when testing GPS and voice notes on a physical device. The `sms:` fallback composer works without restricted `SEND_SMS` permissions.

---

## Deployment Guide

### 1. MongoDB Atlas
1. Create a free **M0** cluster on MongoDB Atlas.
2. Add a database user and allow network access (`0.0.0.0/0` for demo cloud hosts).
3. Copy the connection string into `MONGODB_URI`.

### 2. Backend on Render (`server/render.yaml`)
1. Push this repo to GitHub.
2. Create a new **Blueprint** or **Web Service** on Render pointing to `rootDir: server`.
3. Set `MONGODB_URI`, `CLIENT_ORIGIN` (your Vercel URL), and optional `GEMINI_API_KEY` / `SMS_GATEWAY_KEY`. (`JWT_SECRET` can be auto-generated.)
4. Health check path: `/api/health`.

### 3. Frontend on Vercel (`client/vercel.json`)
1. Import the repo into Vercel with **Root Directory: `client`**.
2. Add environment variable: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`.
3. Deploy! `vercel.json` handles SPA routing so refreshing `/sos/:id` or `/shelters` never returns 404.
4. *(Optional)* Update Render's `CLIENT_ORIGIN` to the deployed Vercel URL for strict CORS and Socket.io security.

---

## Environment Variables (`server/.env`)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | Long random secret (>=16 chars) |
| `JWT_EXPIRES_IN` | No | JWT lifetime (default `7d`) |
| `CLIENT_ORIGIN` | Yes | Allowed frontend origin for CORS & Socket.io |
| `PORT` | No | Backend port (default `5000`) |
| `SMS_GATEWAY_KEY` | No | Optional shared header for `/api/sms-gateway/inbound` |
| `GEMINI_API_KEY` | No | Server-side key for Gemini EN/HI/BN triage (falls back to keyword engine if blank) |
| `GEMINI_MODEL` | No | Default `gemini-2.0-flash` |
