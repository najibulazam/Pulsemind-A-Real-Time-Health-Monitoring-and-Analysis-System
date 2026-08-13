from datetime import datetime, timezone

from fastapi import APIRouter

from app.firebase_client import CHAT_COLLECTION
from app.schemas import ChatRequest, ChatResponse
from app.services.ai_client import chat_reply, AIClientError

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest):
    CHAT_COLLECTION.add({
        "role": "user",
        "content": payload.message,
        "created_at": datetime.now(timezone.utc),
    })

    try:
        reply_text = await chat_reply(payload.message, ecg_context=payload.ecg_context)
    except AIClientError as e:
        reply_text = f"দুঃখিত, এই মুহূর্তে উত্তর দিতে সমস্যা হচ্ছে ({e})"

    CHAT_COLLECTION.add({
        "role": "assistant",
        "content": reply_text,
        "created_at": datetime.now(timezone.utc),
    })

    return ChatResponse(reply=reply_text)
