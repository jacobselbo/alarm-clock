from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.state import clear_active_timer, get_active_timer, start_active_timer

router = APIRouter(prefix="/api/timers", tags=["timers"])


class TimerCreate(BaseModel):
    minutes: int = Field(ge=1, le=240)
    label: str = "Nap Timer"


@router.get("/active")
def read_active_timer():
    return {"active_timer": get_active_timer()}


@router.post("", status_code=201)
def create_timer(payload: TimerCreate):
    label = payload.label.strip() or "Nap Timer"
    timer = start_active_timer(payload.minutes, label)
    if timer is None:
        raise HTTPException(status_code=400, detail="Invalid timer duration")
    return timer


@router.delete("/active")
def cancel_timer():
    clear_active_timer()
    return {"cancelled": True}
