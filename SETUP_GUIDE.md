# PulseMind — সেটআপ ও ডিপ্লয়মেন্ট গাইড

কোড মাইগ্রেশন (Firestore + Vercel-এর জন্য) ইতিমধ্যে সম্পন্ন হয়েছে। এখন থেকে যা যা বাকি, সেগুলো সব **তোমার Firebase/Vercel/GitHub অ্যাকাউন্ট দিয়ে করতে হবে** — এই গাইড সেটাই ধাপে ধাপে বলে দিচ্ছে।

## কোডে কী কী বদলেছে (সংক্ষেপে)

- Backend আর SQLite/SQLAlchemy ব্যবহার করে না — Firebase Admin SDK দিয়ে Firestore-এ ডেটা রাখে (`backend/app/firebase_client.py`)
- কাস্টম WebSocket (`/ws/ecg`) বাদ — ফ্রন্টএন্ড এখন সরাসরি Firestore-এর `readings_buffer/current` ডকুমেন্ট realtime শোনে (`frontend/lib/useEcgSocket.ts`)
- `backend/vercel.json` + `backend/api/index.py` — Vercel-এ FastAPI ডিপ্লয়ের জন্য
- `frontend/lib/firebase.ts` — ফ্রন্টএন্ডে Firebase client SDK init
- `hardware/ecg_sender/ecg_sender.ino` — এখন HTTPS-এ POST করে, ব্যাচ সাইজ ৬২৫ (Firestore ফ্রি quota-র জন্য)

---

## ধাপ ১ — Firebase প্রজেক্ট তৈরি

1. https://console.firebase.google.com খুলো → **Add project** → নাম দাও, যেমন `pulsemind-ecg`
2. বাম মেনু → **Build → Firestore Database → Create database**
   - Mode: **Production mode**
   - Location: কাছের region (যেমন `asia-south1`)
3. **Service Account key** বানাও (ব্যাকএন্ডের জন্য):
   - ⚙️ (Project settings আইকন) → **Project settings → Service accounts** ট্যাব
   - **Generate new private key** ক্লিক করো → একটা `.json` ফাইল ডাউনলোড হবে
   - ⚠️ এই ফাইল কখনো GitHub-এ কমিট করবে না
4. **Web App config** বানাও (ফ্রন্টএন্ডের জন্য):
   - Project settings → **General** ট্যাব → নিচে **Your apps** → Web (`</>`) আইকনে ক্লিক
   - অ্যাপের নাম দাও, যেমন `pulsemind-web`
   - এখানে যে `firebaseConfig` অবজেক্ট দেখাবে (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId) — এগুলো টুকে রাখো, ধাপ ৫-এ লাগবে

### Service account JSON-কে base64-এ কনভার্ট করো

Vercel-এর env var UI-তে JSON সরাসরি পেস্ট করলে `private_key`-র ভিতরের `\n` ভেঙে যায়, তাই পুরো ফাইলকে base64 করে এক লাইনে বসাতে হবে।

**PowerShell-এ (ডাউনলোড করা JSON ফাইলের পাথ বসাও):**
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\your-firebase-key.json")) | Set-Clipboard
```
এটা রান করলে base64 স্ট্রিং সরাসরি ক্লিপবোর্ডে চলে যাবে — টুকে রাখো বা পরে সরাসরি পেস্ট করো (ধাপ ৪-এ লাগবে)।

---

## ধাপ ২ — Firestore Security Rules বসাও

Firebase Console → Firestore Database → **Rules** ট্যাব → নিচের rules পেস্ট করে **Publish** করো:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /readings_buffer/{docId} {
      allow read: if true;
      allow write: if false;
    }
    match /analysis_records/{docId} {
      allow read: if true;
      allow write: if false;
    }
    match /shared_reports/{docId} {
      allow read: if true;
      allow write: if false;
    }
    match /chat_history/{docId} {
      allow read: if false;
      allow write: if false;
    }
  }
}
```

(লিখুন/write সবসময় ব্যাকএন্ডের Admin SDK দিয়ে হয়, যেটা rules বাইপাস করে — তাই সব write এখানে `false`।)

---

## ধাপ ৩ — GitHub-এ পুশ করো

তুমি নিজেই এটা করবে বলেছ, তাই সংক্ষেপে মনে করিয়ে দিচ্ছি:

```bash
git init
git add -A
git commit -m "Migrate to Firestore + prep Vercel deployment"
git remote add origin <তোমার GitHub repo URL>
git branch -M main
git push -u origin main
```

`.gitignore` ইতিমধ্যে আছে (রুটে) — `venv/`, `node_modules/`, `.env`, `secrets.h`, `ecg.db` সব বাদ পড়বে, চিন্তা নেই।

---

## ধাপ ৪ — Backend Vercel-এ ডিপ্লয় করো

1. https://vercel.com → **Add New → Project** → তোমার GitHub repo সিলেক্ট করো
2. **Root Directory** = `backend` সেট করো (এটা মিস করলে ডিপ্লয় ব্যর্থ হবে)
3. Framework preset: **Other**
4. **Environment Variables** সেকশনে এগুলো বসাও:

| Key | Value |
|---|---|
| `GROQ_API_KEY` | তোমার Groq API key (console.groq.com থেকে) |
| `GROQ_MODEL` | `llama-3.1-8b-instant` |
| `FRONTEND_ORIGIN` | আপাতত `http://localhost:3000` দাও — ধাপ ৭-এ আসল ভ্যালু বসাবে |
| `FIREBASE_SERVICE_ACCOUNT_B64` | ধাপ ১-এ বানানো base64 স্ট্রিং |

5. **Deploy** ক্লিক করো। শেষে একটা URL পাবে, যেমন `https://pulsemind-backend.vercel.app` — এটা টুকে রাখো
6. ব্রাউজারে `https://pulsemind-backend.vercel.app/health` খুলে `{"status":"ok"}` দেখো — কনফার্ম হলে ব্যাকএন্ড ঠিকমতো চলছে

---

## ধাপ ৫ — Frontend Vercel-এ ডিপ্লয় করো

1. Vercel-এ **আরেকটা নতুন প্রজেক্ট** বানাও (একই GitHub repo থেকে)
2. **Root Directory** = `frontend`
3. Framework preset: **Next.js** (auto-detect হবে)
4. **Environment Variables**:

| Key | Value |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | ধাপ ৪-এর ব্যাকএন্ড URL, যেমন `https://pulsemind-backend.vercel.app` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | ধাপ ১-এর `firebaseConfig.apiKey` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `firebaseConfig.authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `firebaseConfig.projectId` |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `firebaseConfig.storageBucket` |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | `firebaseConfig.messagingSenderId` |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `firebaseConfig.appId` |

5. **Deploy** ক্লিক করো। শেষে একটা URL পাবে, যেমন `https://pulsemind.vercel.app`

---

## ধাপ ৬ — দুই প্রজেক্টকে একে অপরের সাথে মেলাও (CORS)

1. Backend Vercel প্রজেক্ট → **Settings → Environment Variables** → `FRONTEND_ORIGIN` এডিট করো → ধাপ ৫-এর আসল ফ্রন্টএন্ড URL বসাও (যেমন `https://pulsemind.vercel.app`)
2. Backend প্রজেক্টের **Deployments** ট্যাবে গিয়ে সবশেষ deployment-এর `...` মেনু থেকে **Redeploy** করো (env var বদলালে automatic redeploy হয় না)
3. ফ্রন্টএন্ড খুলে ব্রাউজার DevTools → Console-এ CORS এরর আছে কিনা চেক করো

---

## ধাপ ৭ — ESP8266 ফার্মওয়্যার আপডেট ও ফ্ল্যাশ

1. `hardware/ecg_sender/secrets.h` ফাইল খুলে `SERVER_HOST` লাইনটা ধাপ ৪-এর আসল ব্যাকএন্ড ডোমেইন দিয়ে বদলাও (শুধু ডোমেইন, `https://` বা শেষে `/` ছাড়া):
   ```cpp
   #define SERVER_HOST   "pulsemind-backend.vercel.app"
   ```
   (WiFi SSID/পাসওয়ার্ড আগেরটাই থাকবে, বদলানোর দরকার নেই যদি একই WiFi ব্যবহার করো)
2. Arduino IDE-তে `hardware/ecg_sender/ecg_sender.ino` খুলো
3. Board হিসেবে তোমার ESP8266 (NodeMCU) বোর্ড সিলেক্ট করা আছে কিনা চেক করো
4. **Upload** করো
5. Serial Monitor (baud rate 115200) খুলে দেখো:
   - WiFi কানেক্ট হচ্ছে কিনা
   - প্রতি ~৫ সেকেন্ডে `Sent batch -> HTTP 200` আসছে কিনা

---

## ধাপ ৮ — এন্ড-টু-এন্ড টেস্ট

- [ ] Firebase Console → Firestore Database → `readings_buffer` কালেকশনে `current` ডকুমেন্টে `samples` array আপডেট হচ্ছে
- [ ] ফ্রন্টএন্ড (`https://pulsemind.vercel.app`) খুললে ECG waveform প্রতি ~৫ সেকেন্ডে আপডেট হচ্ছে
- [ ] "Analyze" বাটনে ক্লিক করলে BPM/HRV/AI summary দেখাচ্ছে
- [ ] "Share Report" কাজ করছে, `/report/[id]` পেজ খুলছে
- [ ] চ্যাটবট রেসপন্স দিচ্ছে
- [ ] PDF এক্সপোর্ট কাজ করছে
- [ ] Trend chart (Day/Week/Month) ডেটা দেখাচ্ছে
- [ ] বাংলা/ইংরেজি ভাষা টগল কাজ করছে

---

## সমস্যা হলে যেখানে দেখবে

- **ব্যাকএন্ড এরর:** Vercel Dashboard → ব্যাকএন্ড প্রজেক্ট → **Logs**
- **Firestore quota/write count:** Firebase Console → Firestore Database → **Usage** ট্যাব
- **ফ্রন্টএন্ড এরর:** ব্রাউজার DevTools → Console + Vercel frontend প্রজেক্টের Logs
- **ESP8266 এরর:** Arduino IDE Serial Monitor (115200 baud)
