from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, Depends
from sqlmodel import Session, func, select

from app.database import get_session
from app.models.alarm import Alarm
from app.mqtt_client import get_mqtt_status
from app.state import get_active_display, get_active_sound, get_queued_sound

router = APIRouter(prefix="/api", tags=["status"])


def _get_app_version() -> str:
    """Return the installed release tag from VERSION, or 'dev' locally."""
    backend_dir = Path(__file__).resolve().parent.parent.parent
    for candidate in (backend_dir.parent / "VERSION", backend_dir / "VERSION"):
        if candidate.is_file():
            text = candidate.read_text(encoding="utf-8").strip()
            if text:
                return text
    return "dev"


@router.get("/health")
def get_health(session: Session = Depends(get_session)):
    alarms_count = session.exec(select(func.count()).select_from(Alarm)).one()
    return {
        "status": "healthy",
        "version": _get_app_version(),
        "pi_time": datetime.now().isoformat(),
        "database": "sqlite",
        "alarms_count": alarms_count,
        "mqtt": get_mqtt_status(),
    }


@router.get("/status")
def get_status():
    now = datetime.now()
    return {
        "current_time": now.strftime("%H:%M:%S"),
        "current_date": now.strftime("%Y-%m-%d"),
        "version": _get_app_version(),
        "display": get_active_display(),
        "active_sound": get_active_sound(),
        "queued_sound": get_queued_sound(),
        "mqtt": get_mqtt_status(),
    }
