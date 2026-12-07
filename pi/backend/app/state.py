import asyncio
import logging
from datetime import datetime, timedelta
from sqlmodel import Session, select

from app.database import engine
from app.models.alarm import Alarm, AlarmRead
from app.models.command import ActiveDisplayState

logger = logging.getLogger("app.state")

active_display: ActiveDisplayState = ActiveDisplayState()
last_triggered_minute: str = ""


def get_active_display() -> ActiveDisplayState:
    return active_display


def set_active_display(state: ActiveDisplayState) -> None:
    global active_display
    active_display = state


async def alarm_checker_loop():
    global active_display, last_triggered_minute
    day_map = {0: "mon", 1: "tue", 2: "wed", 3: "thu", 4: "fri", 5: "sat", 6: "sun"}

    while True:
        now = datetime.now()
        current_time_str = now.strftime("%H:%M")
        current_day = day_map[now.weekday()]

        # Expire temporary message/media commands
        if active_display.expires_at:
            try:
                exp = datetime.fromisoformat(active_display.expires_at)
                if now >= exp and active_display.type in ("message", "media"):
                    active_display = ActiveDisplayState(type="clock")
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
                            active_display = ActiveDisplayState(
                                type="alarm",
                                alarm=alarm_read,
                                expires_at=(now + timedelta(minutes=5)).isoformat(),
                            )
                            break
            except Exception as exc:
                logger.warning("Error in alarm_checker_loop: %s", exc)

        await asyncio.sleep(1)
