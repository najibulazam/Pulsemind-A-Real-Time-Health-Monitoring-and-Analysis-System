"""
routes/ingest.py
------------------------------------------------------------
ESP8266 থেকে ব্যাচ আকারে আসা raw ECG reading রিসিভ করে
readings_buffer/current ডকুমেন্টে (ring buffer) ট্রান্স্যাকশনের
মাধ্যমে append + trim করে।
"""

from datetime import datetime, timezone

from fastapi import APIRouter
from firebase_admin import firestore

from app.firebase_client import db, READINGS_BUFFER_DOC, MAX_BUFFER_SAMPLES
from app.schemas import IngestPayload, IngestResponse

router = APIRouter()


@firestore.transactional
def _update_buffer(transaction, new_samples):
    snapshot = READINGS_BUFFER_DOC.get(transaction=transaction)
    existing = snapshot.get("samples") if snapshot.exists else []
    combined = (existing or []) + new_samples
    trimmed = combined[-MAX_BUFFER_SAMPLES:]
    transaction.set(
        READINGS_BUFFER_DOC,
        {"samples": trimmed, "updated_at": datetime.now(timezone.utc).isoformat()},
    )


@router.post("/data", response_model=IngestResponse)
async def receive_data(payload: IngestPayload):
    now_iso = datetime.now(timezone.utc).isoformat()
    new_samples = [
        {"value": r.value, "esp_millis": r.millis, "received_at": now_iso}
        for r in payload.readings
    ]

    transaction = db.transaction()
    _update_buffer(transaction, new_samples)

    return IngestResponse(status="ok", count=len(payload.readings))
