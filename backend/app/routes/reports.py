import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from app.firebase_client import REPORTS_COLLECTION
from app.schemas import ShareReportCreate, ShareReportOut

router = APIRouter()


@router.post("/reports/share", response_model=ShareReportOut)
def create_shared_report(payload: ShareReportCreate):
    report_id = f"report_{uuid.uuid4().hex[:10]}"
    data = {
        "id": report_id,
        "created_at": datetime.now(timezone.utc),
        "bpm": payload.bpm,
        "sdnn_ms": payload.sdnn_ms,
        "rmssd_ms": payload.rmssd_ms,
        "rhythm_note": payload.rhythm_note or "Rhythm Normal",
        "ai_summary": payload.ai_summary or "Heart rate and rhythm monitored.",
        "sample_count": payload.sample_count,
    }
    REPORTS_COLLECTION.document(report_id).set(data)
    return data


@router.get("/reports/{report_id}", response_model=ShareReportOut)
def get_shared_report(report_id: str):
    doc = REPORTS_COLLECTION.document(report_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="Report not found")
    return doc.to_dict()
