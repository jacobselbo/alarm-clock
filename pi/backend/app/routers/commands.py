from fastapi import APIRouter

from app.models.command import ActiveDisplayState, MediaCommand, MessageCommand, SoundCommand
from app.state import apply_sound_command, clear_active_sound, get_active_display, set_active_display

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


@router.post("/sound")
def post_sound(cmd: SoundCommand):
    saved = apply_sound_command(cmd)
    return {"message": "Sound command accepted", "sound": saved}


@router.post("/sound/clear")
def clear_sound():
    clear_active_sound()
    return {"message": "Active sound cleared"}


@router.post("/dismiss")
def dismiss_display():
    current = get_active_display()
    audio_url = None
    if current.type == "message" and current.message:
        audio_url = current.message.after_dismiss_audio_url
    elif current.type == "media" and current.media:
        audio_url = current.media.after_dismiss_audio_url

    set_active_display(ActiveDisplayState(type="clock"))
    triggered_sound = {"url": audio_url} if audio_url else None
    return {"message": "Display cleared to clock", "triggered_sound": triggered_sound}
