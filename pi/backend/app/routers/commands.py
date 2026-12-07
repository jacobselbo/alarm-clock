from fastapi import APIRouter

from app.models.command import ActiveDisplayState, MediaCommand, MessageCommand
from app.state import set_active_display

router = APIRouter(prefix="/api/commands", tags=["commands"])


@router.post("/message")
def post_message(cmd: MessageCommand):
    display_state = ActiveDisplayState(
        type="message",
        message=cmd,
    )
    set_active_display(display_state)
    return {"message": "Message sent to Pi display"}


@router.post("/media")
def post_media(cmd: MediaCommand):
    display_state = ActiveDisplayState(
        type="media",
        media=cmd,
    )
    set_active_display(display_state)
    return {"message": "Media sent to Pi display"}


@router.post("/dismiss")
def dismiss_display():
    set_active_display(ActiveDisplayState(type="clock"))
    return {"message": "Display cleared to clock"}
