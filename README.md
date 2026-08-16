# PulseMind — Real-Time ECG Monitoring & AI Health Assistant

PulseMind is a full-stack, IoT-based educational ECG (electrocardiogram) monitoring system. An AD8232 sensor wired to an ESP8266 microcontroller captures a live heart signal, streams it over WiFi to a serverless FastAPI backend, which processes the signal (filtering, R-peak detection, heart-rate/HRV calculation), stores it in Firebase Firestore, and serves a real-time bilingual (English/Bengali) web dashboard with an AI health assistant, historical trends, shareable reports, and PDF export.

The entire stack — backend and frontend — is designed to run **fully serverless on Vercel**, with **Firebase Firestore** as the database, so there is no server to keep running and no local machine required once deployed.

> **Disclaimer:** This is a student / educational project. It is **not** a certified medical device and does not provide medical diagnoses. All AI output and pattern flags are descriptive/educational only — always consult a qualified healthcare professional for medical concerns.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [How It Works — Data Flow](#how-it-works--data-flow)
- [Signal Processing](#signal-processing)
- [AI Integration](#ai-integration)
- [Firestore Data Model](#firestore-data-model)
- [Backend API Reference](#backend-api-reference)
- [Screenshots](#screenshots)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Environment Variables](#environment-variables)
- [Deployment (Vercel + Firestore)](#deployment-vercel--firestore)
- [Hardware Wiring](#hardware-wiring)
- [Multi-language Support](#multi-language-support)
- [Mobile & Desktop Responsiveness](#mobile--desktop-responsiveness)
- [Known Limitations & Trade-offs](#known-limitations--trade-offs)
- [License](#license)

---

## Features

- **Real-time ECG waveform** rendered on an HTML canvas, streamed live via Firestore.
- **Heart rate (BPM)** calculated from R-peak detection on the filtered signal.
- **Heart Rate Variability (HRV)**: SDNN (overall variability) and RMSSD (beat-to-beat variability).
- **Rhythm regularity** classification (regular / irregular / insufficient data) based on RR-interval coefficient of variation.
- **Non-diagnostic pattern flags** — plain-language, descriptive observations (e.g. "rate above typical resting range"), never a diagnosis.
- **AI-powered explanations** of the computed metrics via Groq LLM — the AI only explains numbers that signal processing already computed, it never invents them.
- **AI chatbot assistant** with live ECG context injected, answering in the same language the user writes in (English or Bengali).
- **Historical BPM trend charts** (day / week / month) via Recharts.
- **Shareable public reports** — generate a link (`/report/{id}`) that anyone can view without authentication.
- **PDF export** of the dashboard or a shared report (client-side, via html2canvas + jsPDF).
- **Bilingual UI** — English and Bengali (বাংলা), persisted per-user in `localStorage`.
- **Fully responsive UI** — desktop sidebar chat vs. a mobile floating action button with a slide-up chat drawer; collapsible hamburger navigation on small screens.
- **Educational guide page** — ECG wave anatomy (P/QRS/T), HRV explanation, and AD8232↔ESP8266 wiring reference.
- **Serverless-first architecture** — no persistent backend process; live updates flow through Firestore realtime listeners instead of a custom WebSocket server, since Vercel serverless functions can't hold long-lived connections.

---

## Architecture

```text
┌────────────┐   analog ECG    ┌──────────────┐   HTTPS POST (batched JSON)   ┌───────────────────────┐
│  AD8232    │ ───────────────▶│  ESP8266     │ ─────────────────────────────▶│  FastAPI backend       │
│  sensor    │                 │  (NodeMCU)   │       /api/data                │  (Vercel serverless)   │
└────────────┘                 └──────────────┘                                └───────────┬────────────┘
                                                                                              │ Firebase Admin SDK
                                                                                              ▼
                                                                                  ┌───────────────────────┐
                                                                                  │  Firebase Firestore    │
                                                                                  │  (ring-buffer doc +    │
                                                                                  │   collections)         │
                                                                                  └───────────┬────────────┘
                                                                                              │ Firebase JS SDK
                                                                                              │ (onSnapshot, realtime)
                                                                                              ▼
                                                                                  ┌───────────────────────┐
                                                                                  │  Next.js frontend      │
                                                                                  │  (Vercel)              │
                                                                                  │  + REST calls to the   │
                                                                                  │    FastAPI backend     │
                                                                                  │    for analysis/chat/  │
                                                                                  │    reports             │
                                                                                  └───────────────────────┘
```

Two independent pieces talk to Firestore:
1. The **backend** writes raw readings and analysis results using the **Firebase Admin SDK** (server-side, full trust, bypasses security rules).
2. The **frontend** reads the live waveform buffer directly using the **Firebase client SDK** (`onSnapshot`), with Firestore security rules restricting it to read-only access.

This split is what replaces the old custom WebSocket server — Vercel's serverless functions cannot keep a socket open across requests, so real-time delivery is delegated to Firestore's own realtime listener infrastructure instead.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Hardware** | AD8232 single-lead ECG sensor module, ESP8266 (NodeMCU), Arduino (C++) |
| **Firmware libraries** | `ESP8266WiFi`, `WiFiClientSecure` (BearSSL, TLS session resumption), `ESP8266HTTPClient` |
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic / pydantic-settings, httpx (async Groq client), NumPy, SciPy (signal processing), Firebase Admin SDK |
| **Database** | Firebase Firestore (NoSQL, document-based) |
| **AI** | [Groq](https://groq.com) API — default model `llama-3.1-8b-instant` |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 + daisyUI |
| **Frontend libraries** | Recharts (trend charts), react-markdown (AI response rendering), lucide-react (icons), html2canvas + jsPDF (PDF export), Firebase JS SDK (realtime listener) |
| **Deployment** | Vercel (backend and frontend as two separate projects from the same repo), Firebase Firestore |

---

## Project Structure

```text
ecg-project/
├── backend/                      FastAPI backend (deployed as Vercel serverless functions)
│   ├── api/
│   │   └── index.py               Vercel ASGI entrypoint (imports app.main:app)
│   ├── app/
│   │   ├── main.py                FastAPI app, CORS, router registration, /health
│   │   ├── config.py              Pydantic settings (env vars)
│   │   ├── firebase_client.py     Firebase Admin SDK init + Firestore collection refs
│   │   ├── schemas.py             Pydantic request/response models
│   │   ├── routes/
│   │   │   ├── ingest.py          POST /api/data — ESP8266 ingestion → Firestore ring buffer
│   │   │   ├── readings.py        GET /api/readings/latest — debug/fallback fetch
│   │   │   ├── analysis.py        GET /api/analysis, /api/analysis/history
│   │   │   ├── chat.py            POST /api/chat — AI chatbot
│   │   │   └── reports.py         POST/GET /api/reports/... — shareable reports
│   │   └── services/
│   │       ├── filters.py         Bandpass (0.5–40Hz) + 50Hz notch filters
│   │       ├── signal_processing.py   R-peak detection, BPM, rhythm, HRV
│   │       ├── pattern_flags.py   Non-diagnostic descriptive flags
│   │       └── ai_client.py       Groq API wrapper + output sanitization
│   ├── requirements.txt
│   ├── vercel.json                Vercel function config (maxDuration)
│   └── .env.example
│
├── frontend/                      Next.js dashboard (deployed on Vercel)
│   ├── app/
│   │   ├── page.tsx                Main dashboard
│   │   ├── layout.tsx              Root layout, fonts, LanguageProvider
│   │   ├── education/page.tsx      Educational guide page
│   │   └── report/[id]/page.tsx    Public shared-report page
│   ├── components/
│   │   ├── Navbar.tsx               Responsive navbar (hamburger on mobile)
│   │   ├── EcgMonitor.tsx           Canvas-based live waveform renderer
│   │   ├── ChatPanel.tsx            Chat UI (message list + input)
│   │   ├── ChatDock.tsx             Desktop sidebar / mobile floating chat drawer wrapper
│   │   ├── AnalysisPanel.tsx        AI analysis card + share button
│   │   └── TrendChart.tsx           Historical BPM trend chart
│   ├── lib/
│   │   ├── api.ts                   REST client for the FastAPI backend
│   │   ├── firebase.ts              Firebase client SDK init
│   │   ├── useEcgSocket.ts          Firestore realtime listener hook (live readings)
│   │   ├── LanguageContext.tsx      EN/BN i18n context
│   │   └── pdfGenerator.ts          html2canvas + jsPDF export helper
│   └── .env.local.example
│
├── hardware/
│   ├── ecg_sender/
│   │   ├── ecg_sender.ino           Main firmware — reads AD8232, batches, HTTPS POST
│   │   ├── secrets.h                WiFi + server credentials (gitignored)
│   │   └── secrets_example.h        Template for secrets.h
│   └── debug_ad8232/
│       └── debug_ad8232.ino         Minimal raw-sensor Serial Monitor debug sketch
│
├── figures/                        Diagrams / screenshots used in documentation
├── SETUP_GUIDE.md                  Full step-by-step Firebase + Vercel deployment guide
└── README.md                       This file
```

---

## How It Works — Data Flow

1. **Sampling** — The ESP8266 reads the AD8232's analog output on pin `A0` at roughly **125Hz** (`SAMPLE_DELAY_MS = 8`).
2. **Batching** — Samples are buffered in groups of 150 (~1.2 seconds) to balance HTTPS/TLS overhead on the ESP8266 against Firestore's write quota.
3. **Ingestion** — Each batch is POSTed over **HTTPS** (TLS, certificate validation skipped via `setInsecure()`, with BearSSL **session resumption** for faster reconnects) to the backend's `POST /api/data`.
4. **Ring buffer** — The backend appends the new samples to a single Firestore document, `readings_buffer/current`, inside a transaction, trimming it to the most recent 3000 samples.
5. **Live view** — The frontend dashboard subscribes to that same document via Firestore's `onSnapshot` listener (`lib/useEcgSocket.ts`) and redraws the waveform canvas whenever it updates — no polling, no custom WebSocket.
6. **Analysis** — Clicking **Analyze** calls `GET /api/analysis`, which pulls the latest window of samples, applies the bandpass/notch filters, runs R-peak detection to compute BPM/rhythm/HRV, asks Groq for a plain-language explanation, and saves the result as a new document in `analysis_records` (the data source for the trend chart).
7. **Chat** — Messages sent from the chat panel go to `POST /api/chat` along with the current live ECG context (BPM, rhythm, HRV); Groq replies in the same language the user wrote in, and both messages are logged to `chat_history`.
8. **Sharing** — "Share Report" calls `POST /api/reports/share`, creating a `shared_reports/{report_id}` document; the resulting link (`/report/{report_id}`) is publicly viewable and exportable to PDF.

---

## Signal Processing

All numeric signal analysis happens in pure Python/SciPy (`backend/app/services/`) — **the AI never computes numbers, it only explains numbers that have already been computed.**

- **Filtering** (`filters.py`):
  - Bandpass filter, 0.5–40Hz, 2nd-order Butterworth — removes baseline wander and high-frequency noise, keeping only the ECG-relevant band.
  - Notch filter at 50Hz — removes mains power-line hum (Bangladesh grid frequency).
- **R-peak detection & BPM** (`signal_processing.py`):
  - Baseline removed via moving-average detrending.
  - Dynamic threshold based on the signal's standard deviation.
  - Peaks detected with `scipy.signal.find_peaks`, using a **350ms minimum peak distance** and a prominence filter — tuned specifically to avoid mistaking T-waves for QRS spikes (an earlier 270ms distance caused BPM to read roughly double).
  - RR intervals outside the physiologically plausible range (25–240 BPM) are discarded, followed by median-based outlier rejection.
  - Fewer than 4 valid beats → the result is honestly reported as `insufficient_data` rather than guessing.
- **HRV** (`calculate_hrv`): SDNN (standard deviation of RR intervals) and RMSSD (root-mean-square of successive RR differences) — both require at least 3 valid RR intervals, otherwise `None` is returned rather than a fabricated number.
- **Rhythm regularity**: classified `regular` vs `irregular` based on the coefficient of variation of RR intervals (threshold 0.18).
- **Pattern flags** (`pattern_flags.py`): simple, descriptive, non-diagnostic observations only — e.g. "rate above typical resting range" — the code deliberately never names a disease or condition.

---

## AI Integration

`backend/app/services/ai_client.py` is a thin wrapper around the Groq chat-completions API, used in two places:

1. **`explain_signal_metrics()`** — takes the already-computed BPM/rhythm/HRV and produces a brief 1–2 sentence plain-English summary. The system prompt explicitly forbids the model from inventing numbers or mentioning signal-quality/electrode issues.
2. **`chat_reply()`** — a general medical-information chatbot. It matches the user's language (English or Bengali), keeps answers short (2–4 sentences), allows light markdown, never gives a personal diagnosis, and is explicitly told to mention this is a student educational project when relevant. The current live ECG context (BPM/rhythm/HRV) is injected into the system prompt when available.

Because small/free-tier and reasoning-style LLMs sometimes leak stray tokens or foreign-script fragments from internal reasoning into the final answer, `sanitize_output()` provides a model-independent regex safety net that strips anything outside the allowed character set (Latin, Bengali, common punctuation/markdown) without depending on prompting alone.

---

## Firestore Data Model

| Firestore Path | Type | Purpose |
|---|---|---|
| `readings_buffer/current` | single document | Ring buffer of the most recent ~3000 raw ECG samples — source for both the live waveform and the analysis window |
| `analysis_records/{autoId}` | collection | One document per "Analyze" run — source for the historical BPM trend chart |
| `chat_history/{autoId}` | collection | Chatbot conversation log |
| `shared_reports/{report_id}` | collection, custom string ID | Publicly viewable ECG report snapshots |

Firestore security rules allow public **read** access to `readings_buffer`, `analysis_records`, and `shared_reports` (needed for the frontend's realtime listener and the public report page), while **all writes** are denied at the rules level — every write happens server-side through the Firebase Admin SDK, which bypasses client security rules entirely.

---

## Backend API Reference

All routes are prefixed with `/api` except `/health`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness check — returns `{"status": "ok"}` |
| `POST` | `/api/data` | ESP8266 ingestion endpoint — accepts a batch of `{value, millis}` readings |
| `GET` | `/api/readings/latest?limit=200` | Returns the most recent N samples from the ring buffer (debug/fallback) |
| `GET` | `/api/analysis?window=500` | Runs the full filter → signal-processing → AI pipeline on the last N samples |
| `GET` | `/api/analysis/history?range=day\|week\|month` | Historical analysis records for the trend chart |
| `POST` | `/api/chat` | Sends a message (with optional live ECG context) to the AI chatbot |
| `POST` | `/api/reports/share` | Creates a publicly shareable report snapshot, returns its ID |
| `GET` | `/api/reports/{report_id}` | Fetches a previously shared report |

---

## Screenshots

| | |
|---|---|
| ![Hardware implementation](figures/Figure%201.%20Hardware%20implementation%20of%20the%20ECG%20monitoring%20system%20using%20ESP32%20and%20AD8232..png) | ![Electrode placement](figures/Figure%202.%20Three-electrode%20placement%20used%20for%20ECG%20signal%20acquisition..png) |
| *Hardware implementation (AD8232 + ESP8266)* | *Three-electrode placement for signal acquisition* |
| ![Dashboard](figures/Figure%203.%20Real-time%20ECG%20monitoring%20interface%20displaying%20ECG%20waveform%20and%20heart%20rate%20analysis.%20with%20chat.png) | ![Block diagram](figures/Figure%204.%20Block%20diagram%20of%20the%20proposed%20IoT-based%20ECG%20monitoring%20system.png) |
| *Real-time dashboard: waveform, heart-rate analysis, and AI chat* | *System block diagram* |

---

## Getting Started (Local Development)

### Prerequisites

- Node.js 20+ and npm
- Python 3.12
- A Firebase project with Firestore enabled (see [SETUP_GUIDE.md](SETUP_GUIDE.md) for step-by-step console instructions)
- A [Groq](https://groq.com) API key
- Arduino IDE with the ESP8266 board package, if you're wiring up real hardware

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows; use `source venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
cp .env.example .env         # fill in GROQ_API_KEY and FIREBASE_SERVICE_ACCOUNT_B64
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local   # fill in the backend URL and Firebase web config
npm run dev
```

Open `http://localhost:3000`.

### Hardware

1. Wire the AD8232 to the ESP8266 (see [Hardware Wiring](#hardware-wiring) below).
2. Copy `hardware/ecg_sender/secrets_example.h` to `hardware/ecg_sender/secrets.h` and fill in your WiFi credentials and backend host.
3. Flash `hardware/ecg_sender/ecg_sender.ino` via the Arduino IDE.
4. For raw-signal debugging without WiFi/backend involved, flash `hardware/debug_ad8232/debug_ad8232.ino` instead and watch the Serial Monitor (115200 baud).

---

## Environment Variables

### Backend (`backend/.env` locally, or Vercel project env vars)

| Key | Description |
|---|---|
| `GROQ_API_KEY` | API key from [console.groq.com](https://console.groq.com) |
| `GROQ_MODEL` | Groq model name (default: `llama-3.1-8b-instant`) |
| `FRONTEND_ORIGIN` | The deployed frontend's URL, for CORS |
| `FIREBASE_SERVICE_ACCOUNT_B64` | Base64-encoded Firebase service-account JSON key (Admin SDK credentials) |

### Frontend (`frontend/.env.local` locally, or Vercel project env vars)

| Key | Description |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | The deployed backend's URL |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web app config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase web app config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase web app config |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase web app config |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase web app config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app config |

### Hardware (`hardware/ecg_sender/secrets.h`)

| Key | Description |
|---|---|
| `WIFI_SSID` / `WIFI_PASSWORD` | WiFi credentials the ESP8266 connects to on power-up |
| `SERVER_HOST` | Backend's domain (no `https://` prefix, no trailing slash) |

---

## Deployment (Vercel + Firestore)

The backend and frontend deploy as **two separate Vercel projects** from the same repository (Root Directory set to `backend` and `frontend` respectively). The backend is a Python ASGI serverless function (`backend/api/index.py` re-exports the FastAPI `app`); Vercel auto-detects it as a FastAPI project. The frontend is a standard Next.js deployment.

For the complete, step-by-step walkthrough — Firebase project creation, Firestore security rules, base64-encoding the service account key, setting every environment variable in the Vercel dashboard, wiring up CORS between the two projects, and flashing the ESP8266 with the production backend URL — see **[SETUP_GUIDE.md](SETUP_GUIDE.md)**.

Key architectural notes baked into this design:
- **No custom WebSocket server** — Vercel serverless functions can't hold persistent connections, so live updates flow through Firestore's realtime listener instead (see [Architecture](#architecture)).
- **Firestore write-quota awareness** — the ESP8266 batches ~150 samples (~1.2s) per HTTPS POST rather than sending every sample individually, keeping daily Firestore writes in a reasonable range on the free (Spark) tier.
- **ESP8266 TLS constraints** — HTTPS on an ESP8266 is memory- and CPU-intensive; the firmware uses reduced BearSSL buffer sizes (`setBufferSizes`) and TLS session resumption (`BearSSL::Session`) to fit within the chip's limited RAM and speed up repeated connections.

---

## Hardware Wiring

| AD8232 Pin | ESP8266 (NodeMCU) Pin | Purpose |
|---|---|---|
| `OUTPUT` | `A0` | Analog ECG signal input |
| `3.3V` | `3.3V` | Power supply |
| `GND` | `GND` | Ground |
| `SDN` | `D7` (GPIO13) | Shutdown control — held `HIGH` to keep the chip active and avoid shutdown glitches |

**Electrode placement (3-lead):** Red — right arm/chest, Yellow — left arm/chest, Green — right leg/lower abdomen (ground reference).

> Note: the AD8232's `LO+`/`LO-` (leads-off detection) pins are intentionally **not used** in this firmware — extensive testing found their readings unreliable and inconsistent with the board's own LED indicator, so only the raw `OUTPUT` signal is used, which is reliable with good electrode contact.

---

## Multi-language Support

The entire UI (navbar, dashboard, education page, shared reports) is available in **English** and **Bengali (বাংলা)**, toggled from the navbar and persisted to `localStorage`. Translations live in `frontend/lib/LanguageContext.tsx`. The AI chatbot also detects and responds in whichever language the user writes in.

---

## Mobile & Desktop Responsiveness

- **Desktop (`≥ 1024px`)**: full navbar with inline links, language switch, and PDF export; chat is a permanent left sidebar.
- **Mobile (`< 1024px`)**: navbar collapses to a hamburger dropdown; the ECG monitor is the first thing visible below the navbar (no chat panel pushing it down); chat becomes a floating action button that opens a slide-up bottom-sheet drawer, with an explicit minimize control and tap-outside-to-close.
- The ECG waveform canvas uses a `ResizeObserver` so it stays correctly scaled across orientation changes and layout reflows, not just when new data arrives.

---

## Known Limitations & Trade-offs

- **Not a medical device.** BPM/HRV/rhythm values and AI commentary are for educational purposes only.
- **Not truly instantaneous.** Moving off a custom WebSocket to Firestore listeners means the live waveform updates roughly once per ESP8266 batch interval (~1–2 seconds) plus network/Firestore latency, rather than sub-second push updates.
- **Vercel cold starts.** Serverless functions may need a moment to spin up on infrequent requests, adding latency to the first request after idle periods.
- **Firestore free-tier quota.** The batching interval was chosen to stay close to Firestore's free daily write quota (20,000 writes/day); exceeding it requires the Blaze (pay-as-you-go) plan, though the resulting cost at this scale is on the order of cents per day.
- **ESP8266 HTTPS overhead.** TLS on an 8-bit-era microcontroller class chip is inherently slow and memory-constrained compared to a modern CPU; certificate validation is skipped (`setInsecure()`) as a practical trade-off for a hobby/educational device.

---

## License

No license has been specified for this project yet. All rights reserved by the author unless stated otherwise.
