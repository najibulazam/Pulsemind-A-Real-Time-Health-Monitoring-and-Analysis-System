"""
firebase_client.py
------------------------------------------------------------
Firebase Admin SDK ইনিশিয়ালাইজেশন ও Firestore কালেকশন রেফারেন্স।
এটাই database.py-র বদলে ব্যবহৃত হয়।

FIREBASE_SERVICE_ACCOUNT_B64 env var-এ পুরো service-account JSON
key ফাইলটাকে base64 এনকোড করে বসাতে হয় (কারণ private_key-র ভিতরের
\\n plain env var UI-তে প্রায়ই ভেঙে যায়)।
"""

import base64
import json

import firebase_admin
from firebase_admin import credentials, firestore

from app.config import settings

if not firebase_admin._apps:
    if not settings.firebase_service_account_b64:
        raise RuntimeError(
            "FIREBASE_SERVICE_ACCOUNT_B64 সেট করা নেই — .env ফাইল চেক করো।"
        )
    cred_json = json.loads(base64.b64decode(settings.firebase_service_account_b64))
    cred = credentials.Certificate(cred_json)
    firebase_admin.initialize_app(cred)

db = firestore.client()

READINGS_BUFFER_DOC = db.collection("readings_buffer").document("current")
ANALYSIS_COLLECTION = db.collection("analysis_records")
CHAT_COLLECTION = db.collection("chat_history")
REPORTS_COLLECTION = db.collection("shared_reports")

# ring buffer-এ সর্বোচ্চ কতগুলো raw sample রাখা হবে (এর বেশি হলে পুরনোগুলো trim হয়ে যায়)
MAX_BUFFER_SAMPLES = 3000
