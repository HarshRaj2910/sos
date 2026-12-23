# LifeLink: Disaster-Ready Emergency SOS & Multi-Service Dispatch Prototype



> **Ethical & Safety Disclaimer:** LifeLink is an academic prototype built exclusively with **simulated** police, ambulance, hospital, blood bank, rescue team, and SMS gateway accounts. It does **not** connect to India's real 112/ERSS emergency infrastructure.

---

## 1. Abstract

During floods, cyclones, building collapses, road accidents, and medical emergencies in India, delays in locating victims and coordinating multiple response agencies can cost lives. **LifeLink** is a full-stack Progressive Web App (PWA) and Capacitor-wrapped Android prototype designed around one core principle: **send the victim's GPS location immediately in a single tap, never fake delivery, and intelligently coordinate responders without delays.**

Built with React, Node.js, Express, Socket.io, MongoDB Atlas (`2dsphere` geospatial queries), IndexedDB, and Capacitor, LifeLink supports eight roles, offline queueing with idempotent retry, simulated Android SMS fallback, atomic dispatch acceptance, persistent 60-second escalation, donor privacy protection, live responder tracking, emergency shelter mapping, "I Am Safe" check-ins, and non-blocking multilingual AI triage (English, Hindi, Bengali).

---

## 2. Problem Statement

Traditional emergency reporting faces four practical failure modes during disasters:
1. **High friction under panic:** Requiring account creation or multi-step forms delays reporting.
2. **Unreliable connectivity:** Mobile data drops during cyclones and floods, causing alerts to fail silently or create duplicate records on retry.
3. **Single-channel dispatching:** Different emergencies require distinct combinations of police, medical, rescue, and blood services, plus fallback when a unit does not respond.
4. **Language & privacy barriers:** Citizens in India communicate in regional languages (Hindi, Bengali, English), while voluntary blood donors hesitate to share phone numbers before agreeing to help.

---

## 3. Objectives

- Deliver a **guest-accessible, one-tap SOS** button that transmits GPS first and collects details afterward.
- Enforce **honest status reporting** (`NOT_SENT`, `RECEIVED`, `ACCEPTED`, `COMPLETED`) backed strictly by server acknowledgment.
- Guarantee **zero duplicate alerts** across offline IndexedDB retries and simulated SMS fallback via unique client-generated IDs (`clientEventId`).
- Route every SOS to the **nearest verified, available** responder(s) using geospatial indexing, with **atomic acceptance** and **60-second automatic escalation**.
- Protect citizen, guest, and donor privacy via role-based access control (RBAC), authenticated Socket.io rooms, and post-acceptance disclosure rules.
- Integrate **non-blocking multilingual AI triage** (English, Hindi, Bengali) that can elevate — never lower — emergency severity.

---

## 4. System Architecture

```mermaid
flowchart LR
    C[Citizen Web / PWA / Android App] -->|HTTPS + clientEventId| API[Node + Express REST API]
    C -->|Offline| IDB[(IndexedDB Queue)]
    C -->|No Data / Mobile Signal| SMS[SMS Fallback / Simulated Gateway]
    SMS --> API
    API --> DB[(MongoDB Atlas - 2dsphere)]
    API --> AI[Async AI Triage EN/HI/BN]
    API --> ESC[60s Persistent Escalation Scanner]
    API <-->|Authenticated Rooms| WS[Socket.io]
    WS --> R[Responder Dashboards + Live Map + Siren]
    WS --> A[Admin Operations Panel]
```

### Technology Stack
- **Client:** React 18, Vite 6, Tailwind CSS v3, React-Leaflet (OpenStreetMap), Socket.io Client, `idb`, `vite-plugin-pwa`, Capacitor Android
- **Server:** Node.js (v26 LTS), Express 4, Socket.io 4, Mongoose 8, JWT, `bcryptjs`, `zod`, `multer` 2, `helmet`, `express-rate-limit`
- **Database:** MongoDB Atlas with `2dsphere` geospatial indexes on `users`, `sos_alerts`, `shelters`, and `safe_checkins`

---

## 5. Database Design

Six Mongoose collections separate core concerns cleanly:
1. **`users`** — Stores all 8 roles (`citizen`, `police`, `ambulance`, `hospital`, `blood_bank`, `donor`, `rescue_team`, `admin`), verification state (`isVerified`, `verificationStatus`), duty flag (`isAvailable`), sparse `2dsphere` `location`, `donorDetails.bloodGroup`, and `bloodStock`.
2. **`sos_alerts`** — Unique `clientEventId` (idempotency), `shortCode` (`LL-XXXX`), `guestAccessToken` (`select: false`), GeoJSON `location`, optional details, `voiceNoteFile`, `status`, and `aiTriage` metadata.
3. **`dispatches`** — One independent document per `(alertId, serviceType)` pair, tracking `offeredTo`, `currentCandidateId`, `acceptedBy`, `status`, `escalationLevel`, `escalateAt`, and audit `history`.
4. **`shelters`** — Relief camp coordinates, type (`flood`, `cyclone`, `medical`, `general`), capacity, occupancy, and open status.
5. **`safe_checkins`** — "I Am Safe" records linked optionally to a shelter and GPS location (phone access restricted to Admin, Police, and Rescue).
6. **`sms_gateway_logs`** — Audit inbox of inbound simulated SMS fallback payloads (`RECEIVED`, `DUPLICATE_IGNORED`, `PARSE_ERROR`).

---

## 6. Key Algorithms & Reliability Mechanisms

### 6.1 Idempotent Offline & SMS Sync
Every SOS generates a UUID `clientEventId` on the device **before** transmission and saves it to IndexedDB as `NOT_SENT`. Both `POST /api/sos` and `POST /api/sms-gateway/inbound` check `clientEventId` (backed by a MongoDB unique index), guaranteeing duplicate retries never spawn duplicate alerts.

### 6.2 Atomic Dispatch Acceptance
To prevent race conditions when multiple responders tap **Accept** simultaneously, acceptance executes as a single atomic MongoDB update:
```js
Dispatch.findOneAndUpdate(
  { _id: dispatchId, status: 'PENDING', serviceType: req.user.role, offeredTo: req.user._id },
  { $set: { status: 'ACCEPTED', acceptedBy: req.user._id, acceptedAt: now, escalateAt: null } },
  { new: true }
);
```
If another unit already claimed the document, MongoDB returns `null` and the API responds cleanly with HTTP `409 Conflict`.

### 6.3 Persistent 60-Second Escalation
Instead of volatile in-memory `setTimeout` calls that vanish on server restart, every pending dispatch persists `escalateAt = now + 60s` in MongoDB. A background scanner polls every 5 seconds, atomically claims overdue records, notifies the next nearest un-notified unit (honoring blood compatibility for donors), and alerts the Admin Ops room.

### 6.4 Non-Blocking Monotonic AI Triage
AI triage runs inside `setImmediate(...)` **after** the HTTP response returns. Using `GEMINI_API_KEY` strictly on the server (with a 6-second timeout and multilingual keyword fallback for English, Hindi Devanagari, and Bengali script), it updates `aiTriage` asynchronously and enforces:
```
if rank(suggestedSeverity) > rank(currentSeverity) -> upgrade severity
else -> keep current severity unchanged
```

---

## 7. Security & Privacy Controls

- **Password Security:** `bcryptjs` (cost 12) with `passwordHash` excluded from queries (`select: false`).
- **Role-Based Access Control (RBAC):** Public signup forbids the `admin` role; responder accounts require Admin verification before receiving dispatches.
- **Guest Security:** Guests authenticate solely to their own SOS using a cryptographically random `guestAccessToken` verified with constant-time `crypto.timingSafeEqual`.
- **Authenticated Socket.io Rooms:** Every WebSocket handshake verifies either a JWT or a scoped `(alertId, guestToken)` pair before joining private rooms.
- **Protected Media:** Voice notes are stored outside public static folders and streamed via authenticated Axios blob fetches.
- **Input Validation & Abuse Prevention:** `zod` schemas validate all API bodies, `helmet` adds HTTP security headers, and `express-rate-limit` caps SOS floods.
- **Donor Privacy:** Donor name, phone, and exact location are stripped from citizen responses until the donor accepts the dispatch.

---

## 8. Testing & Verification

### Automated Unit Tests (`server/tests/core.test.js`)
Executed with Node's built-in `node:test` runner (`npm test`):

| Test Case | Result |
| :--- | :---: |
| GeoJSON helpers preserve `[lng, lat]` order without swapping | PASS |
| Blood compatibility matrix (`O-`, `A+`, `AB+`, invalid input) | PASS |
| `safeTokenEquals` constant-time token comparison | PASS |
| `parseCompactSms` parses valid Android SMS payload | PASS |
| `parseCompactSms` rejects invalid prefix, coords, and short ID | PASS |
| `getRequiredServices` routes all emergency types additively | PASS |

- **Total:** 6 passed, 0 failed (`496ms`).
- **Frontend Production Build:** `npm run build` (`vite v6.4.6` + `vite-plugin-pwa v0.21.2`) passed with `1749` modules transformed and generated `sw.js`, `manifest.webmanifest`, and Workbox precache.
- **Android Sync:** `npx cap sync android` succeeded (`0.135s`).

---

## 9. Limitations & Safety Disclaimer

- All responder units, blood banks, and SMS gateway deliveries are **simulated** for academic evaluation.
- Browser autoplay policies require one user click (**Enable Siren Sound**) before dashboard audio plays automatically.
- Direct silent SMS sending on Android requires restricted telecom permissions; the prototype uses standard `sms:` intent links plus a simulated HTTP SMS gateway.

---

## 10. Future Scope

1. Integration with authorized telecom SMS gateways (e.g., MSG91/Twilio) and native Android foreground services.
2. Live push notifications (Web Push / Firebase Cloud Messaging) when responder dashboards are minimized.
3. Speech-to-text transcription for Hindi/Bengali voice notes feeding into the async triage pipeline.
4. Road-network ETA routing (OSRM/Mapbox) instead of straight-line Haversine distance.
5. Automated end-to-end Playwright tests across multi-browser responder/citizen scenarios.

---

## 11. Conclusion

LifeLink demonstrates how modern web, geospatial, real-time, offline-first, and mobile technologies can be combined responsibly to address real disaster-response challenges in India. By prioritizing instant GPS delivery, honest status feedback, duplicate prevention, responder verification, atomic concurrency control, privacy by design, and non-blocking multilingual AI assistance, the prototype provides a complete, demonstrable foundation for college evaluation and future civic-tech extension.
