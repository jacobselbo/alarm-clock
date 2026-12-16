import asyncio
import logging
from datetime import datetime, timedelta
from typing import Optional
from uuid import uuid4
from pydantic import BaseModel
from sqlmodel import Session, select

from app.bed_shaker import sync_bed_shaker_for_display
from app.database import engine
from app.models.alarm import Alarm, AlarmRead
from app.models.command import ActiveDisplayState, MessageCommand, SoundCommand

logger = logging.getLogger("app.state")


class ActiveTimer(BaseModel):
    id: str
    label: str
    ends_at: str
    total_seconds: int


active_display: ActiveDisplayState = ActiveDisplayState()
active_sound: Optional[SoundCommand] = None
queued_sound: Optional[SoundCommand] = None
queued_message: Optional[MessageCommand] = None
active_timer: Optional[ActiveTimer] = None
last_triggered_minute: str = ""


def get_active_display() -> ActiveDisplayState:
    return active_display


def set_active_display(state: ActiveDisplayState) -> None:
    global active_display
    active_display = state
    sync_bed_shaker_for_display(state)


def get_active_sound() -> Optional[SoundCommand]:
    return active_sound


def get_queued_sound() -> Optional[SoundCommand]:
    return queued_sound


def get_active_timer() -> Optional[ActiveTimer]:
    return active_timer


def start_active_timer(minutes: int, label: str = "Nap Timer") -> Optional[ActiveTimer]:
    global active_timer
    if minutes <= 0:
        return None
    total_seconds = minutes * 60
    ends_at = (datetime.now() + timedelta(seconds=total_seconds)).isoformat()
    active_timer = ActiveTimer(
        id=uuid4().hex,
        label=label,
        ends_at=ends_at,
        total_seconds=total_seconds,
    )
    return active_timer


def clear_active_timer() -> None:
    global active_timer
    active_timer = None


def apply_sound_command(cmd: SoundCommand) -> SoundCommand:
    global active_sound, queued_sound
    stamped = cmd.model_copy(update={"id": cmd.id or uuid4().hex})
    if stamped.mode == "after_next_alarm":
        queued_sound = stamped
    else:
        active_sound = stamped
    return stamped


def clear_active_sound() -> None:
    global active_sound
    active_sound = None


def promote_queued_sound() -> Optional[SoundCommand]:
    global active_sound, queued_sound
    if queued_sound is None:
        return None
    active_sound = queued_sound.model_copy(update={"id": uuid4().hex, "mode": "play_now"})
    queued_sound = None
    return active_sound


def get_queued_message() -> Optional[MessageCommand]:
    return queued_message


def queue_message_command(cmd: MessageCommand) -> MessageCommand:
    global queued_message
    queued_message = cmd
    return cmd


def promote_queued_message() -> Optional[MessageCommand]:
    global queued_message
    if queued_message is None:
        return None
    msg = queued_message.model_copy(update={"mode": "show_now"})
    queued_message = None
    return msg


async def alarm_checker_loop():
    global active_display, last_triggered_minute
    day_map = {0: "mon", 1: "tue", 2: "wed", 3: "thu", 4: "fri", 5: "sat", 6: "sun"}

    while True:
        now = datetime.now()
        current_time_str = now.strftime("%H:%M")
        current_day = day_map[now.weekday()]

        # Check if quick nap/countdown timer finished
        if active_timer is not None:
            try:
                timer_end = datetime.fromisoformat(active_timer.ends_at)
                if now >= timer_end:
                    finished_timer = active_timer
                    clear_active_timer()
                    timer_alarm = AlarmRead(
                        id=f"timer-{finished_timer.id}",
                        time=now.strftime("%H:%M"),
                        label=finished_timer.label,
                        days=[],
                        enabled=True,
                        bed_shaker=False,
                        require_puzzle=False,
                    )
                    set_active_display(
                        ActiveDisplayState(
                            type="alarm",
                            alarm=timer_alarm,
                            expires_at=(now + timedelta(minutes=5)).isoformat(),
                        )
                    )
            except Exception:
                pass

        # Expire temporary message/media commands (and 5-minute alarm timeout)
        if active_display.expires_at:
            try:
                exp = datetime.fromisoformat(active_display.expires_at)
                if now >= exp and active_display.type in ("message", "media", "alarm"):
                    set_active_display(ActiveDisplayState(type="clock"))
            except Exception:
                pass

        # Check if an alarm should trigger this minute
        if current_time_str != last_triggered_minute:
            try:
                with Session(engine) as session:
                    statement = select(Alarm).where(
                        Alarm.enabled == True,  # noqa: E712
                        Alarm.time == current_time_str,
                    )
                    matching_alarms = session.exec(statement).all()
                    today_str = now.strftime("%Y-%m-%d")
                    for alarm in matching_alarms:
                        is_one_time = len(alarm.days) == 0
                        if is_one_time or current_day in alarm.days:
                            if alarm.skip_date == today_str:
                                last_triggered_minute = current_time_str
                                alarm.skip_date = None
                                session.add(alarm)
                                session.commit()
                                continue
                            last_triggered_minute = current_time_str
                            alarm_read = AlarmRead.model_validate(alarm)
                            if is_one_time:
                                if alarm.is_snooze:
                                    session.delete(alarm)
                                else:
                                    alarm.enabled = False
                                    session.add(alarm)
                                session.commit()
                            set_active_display(
                                ActiveDisplayState(
                                    type="alarm",
                                    alarm=alarm_read,
                                    expires_at=(now + timedelta(minutes=5)).isoformat(),
                                )
                            )
                            break
            except Exception as exc:
                logger.warning("Error in alarm_checker_loop: %s", exc)

        await asyncio.sleep(1)
