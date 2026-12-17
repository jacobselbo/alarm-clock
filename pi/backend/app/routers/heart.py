from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter
from pydantic import BaseModel

from app.mqtt_client import publish_heart_message

router = APIRouter(prefix="/api/heart", tags=["heart"])

_latest_heart: Optional[dict] = None


class HeartRequest(BaseModel):
    time: Optional[str] = None


@router.get("")
def get_latest_heart():
    return _latest_heart or {"message": None, "sent_at": None}


@router.post("")
def send_heart(body: Optional[HeartRequest] = None):
    global _latest_heart
    now = datetime.now()
    time_str = (body.time if body and body.time else now.strftime("%I:%M %p").lstrip("0")).strip()
    message = f"Mackenzie sent you a heart! At {time_str}"
    sent_at = datetime.now(timezone.utc).isoformat()
    _latest_heart = {"message": message, "sent_at": sent_at}
    published = publish_heart_message(message, sent_at)
    return {"ok": True, "published": published, **_latest_heart}
