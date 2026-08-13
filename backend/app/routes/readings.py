"""
routes/readings.py
------------------------------------------------------------
সাম্প্রতিক readings ফেরত দেয় (fallback/debug endpoint হিসেবে) —
লাইভ ড্যাশবোর্ড এখন সরাসরি ফ্রন্টএন্ড থেকে Firestore-এর
readings_buffer/current ডকুমেন্ট onSnapshot দিয়ে শোনে, তাই আগের
কাস্টম WebSocket (/ws/ecg) এখানে আর নেই।
"""

from fastapi import APIRouter, Query

from app.firebase_client import READINGS_BUFFER_DOC

router = APIRouter()


@router.get("/readings/latest")
def get_latest_readings(limit: int = Query(default=200, le=3000)):
    snapshot = READINGS_BUFFER_DOC.get()
    samples = (snapshot.get("samples") if snapshot.exists else []) or []
    return samples[-limit:]
