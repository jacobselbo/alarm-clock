from datetime import datetime, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.database import get_session
from app.models.alarm import Alarm, AlarmCreate, AlarmRead, AlarmUpdate
from app.models.command import ActiveDisplayState, SoundCommand
from app.state import (
    apply_sound_command,
    get_active_display,
    promote_queued_message,
    promote_queued_sound,
    set_active_display,
)

router = APIRouter(prefix="/api/alarms", tags=["alarms"])


@router.get("", response_model=List[AlarmRead])
def list_alarms(session: Session = Depends(get_session)):
    statement = select(Alarm)
    alarms = session.exec(statement).all()
    return alarms


@router.post("", response_model=AlarmRead)
def create_alarm(alarm_in: AlarmCreate, session: Session = Depends(get_session)):
    alarm = Alarm.model_validate(alarm_in)
    session.add(alarm)
    session.commit()
    session.refresh(alarm)
    return alarm


@router.get("/{alarm_id}", response_model=AlarmRead)
def get_alarm(alarm_id: str, session: Session = Depends(get_session)):
    alarm = session.get(Alarm, alarm_id)
    if not alarm:
        raise HTTPException(status_code=404, detail="Alarm not found")
    return alarm


@router.put("/{alarm_id}", response_model=AlarmRead)
def update_alarm(alarm_id: str, updated_in: AlarmUpdate, session: Session = Depends(get_session)):
    alarm = session.get(Alarm, alarm_id)
    if not alarm:
        raise HTTPException(status_code=404, detail="Alarm not found")

    update_data = updated_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(alarm, key, value)

    session.add(alarm)
    session.commit()
    session.refresh(alarm)
    return alarm


@router.delete("/{alarm_id}")
def delete_alarm(alarm_id: str, session: Session = Depends(get_session)):
    alarm = session.get(Alarm, alarm_id)
    if not alarm:
        raise HTTPException(status_code=404, detail="Alarm not found")
    session.delete(alarm)
    session.commit()
    return {"message": "Alarm deleted", "id": alarm_id}


@router.post("/{alarm_id}/toggle", response_model=AlarmRead)
def toggle_alarm(alarm_id: str, session: Session = Depends(get_session)):
    alarm = session.get(Alarm, alarm_id)
    if not alarm:
        raise HTTPException(status_code=404, detail="Alarm not found")
    alarm.enabled = not alarm.enabled
    session.add(alarm)
    session.commit()
    session.refresh(alarm)
    return alarm


def _compute_next_occurrence_date(alarm: Alarm, now: datetime) -> str | None:
    if not alarm.days:
        return None
    day_map = {0: "mon", 1: "tue", 2: "wed", 3: "thu", 4: "fri", 5: "sat", 6: "sun"}
    try:
        hour_str, minute_str = alarm.time.split(":")
        alarm_minutes = int(hour_str) * 60 + int(minute_str)
    except ValueError:
        return None

    now_minutes = now.hour * 60 + now.minute
    for offset in range(0, 8):
        candidate = now + timedelta(days=offset)
        if day_map[candidate.weekday()] not in alarm.days:
            continue
        if offset == 0 and alarm_minutes <= now_minutes:
            continue
        return candidate.strftime("%Y-%m-%d")
    return None


@router.post("/{alarm_id}/skip-next", response_model=AlarmRead)
def toggle_skip_next_alarm(alarm_id: str, session: Session = Depends(get_session)):
    alarm = session.get(Alarm, alarm_id)
    if not alarm:
        raise HTTPException(status_code=404, detail="Alarm not found")

    if alarm.skip_date:
        alarm.skip_date = None
    else:
        next_date = _compute_next_occurrence_date(alarm, datetime.now())
        if not next_date:
            raise HTTPException(status_code=400, detail="Alarm has no repeating days")
        alarm.skip_date = next_date

    session.add(alarm)
    session.commit()
    session.refresh(alarm)
    return alarm


@router.post("/active/dismiss")
def dismiss_active_alarm():
    current_display = get_active_display()
    triggered_sound = None
    promoted_message = None
    if current_display.type == "alarm":
        promoted_message = promote_queued_message()
        if promoted_message is not None:
            set_active_display(ActiveDisplayState(type="message", message=promoted_message))
            if (
                promoted_message.after_dismiss_audio_url
                and promoted_message.audio_timing == "during_message"
            ):
                triggered_sound = apply_sound_command(
                    SoundCommand(
                        url=promoted_message.after_dismiss_audio_url,
                        mode="play_now",
                    )
                )
        else:
            set_active_display(ActiveDisplayState(type="clock"))
        if triggered_sound is None:
            triggered_sound = promote_queued_sound()
    return {
        "message": "Alarm dismissed",
        "triggered_sound": triggered_sound,
        "promoted_message": promoted_message,
    }


@router.post("/active/trigger")
def trigger_debug_alarm(
    label: str = "Debug Alarm",
    bed_shaker: bool = False,
    require_puzzle: bool = False,
):
    now = datetime.now()
    debug_alarm = AlarmRead(
        id="debug-alarm",
        time=now.strftime("%H:%M"),
        label=label,
        days=[],
        enabled=True,
        sound="chime",
        bed_shaker=bed_shaker,
        require_puzzle=require_puzzle,
    )
    set_active_display(
        ActiveDisplayState(
            type="alarm",
            alarm=debug_alarm,
            expires_at=(now + timedelta(minutes=5)).isoformat(),
        )
    )
    return {"message": "Debug alarm triggered", "alarm": debug_alarm}


@router.post("/active/snooze")
def snooze_active_alarm(minutes: int = 9, session: Session = Depends(get_session)):
    current_display = get_active_display()
    snooze_until = datetime.now() + timedelta(minutes=minutes)
    snooze_time = snooze_until.strftime("%H:%M")

    if current_display.alarm:
        label = (
            current_display.alarm.label
            if current_display.alarm.is_snooze
            else f"Snoozed ({current_display.alarm.label})"
        )
    else:
        label = "Snoozed (Alarm)"

    snoozed_alarm = Alarm(
        time=snooze_time,
        label=label,
        days=[],
        enabled=True,
        bed_shaker=current_display.alarm.bed_shaker if current_display.alarm else False,
        require_puzzle=current_display.alarm.require_puzzle if current_display.alarm else False,
        is_snooze=True,
    )
    session.add(snoozed_alarm)
    session.commit()
    session.refresh(snoozed_alarm)

    set_active_display(ActiveDisplayState(type="clock"))
    return {
        "message": f"Snoozed for {minutes} minutes",
        "snoozed_until": snooze_time,
    }
