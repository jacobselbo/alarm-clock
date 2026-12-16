from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, desc, select

from app.database import get_session
from app.models.command import ActiveDisplayState, MessageCommand
from app.models.saved_message import SavedMessage, SavedMessageCreate
from app.state import set_active_display

router = APIRouter(prefix="/api/messages", tags=["messages"])


@router.get("/saved")
def list_saved_messages(session: Session = Depends(get_session)) -> list[SavedMessage]:
    rows = session.exec(select(SavedMessage).order_by(desc(SavedMessage.saved_at))).all()
    return list(rows)


@router.post("/saved", status_code=201)
def save_message(
    payload: SavedMessageCreate,
    session: Session = Depends(get_session),
) -> SavedMessage:
    if not payload.text and not payload.media_url:
        raise HTTPException(status_code=400, detail="Message has no text or media to save")

    # Avoid duplicate saves if user taps heart twice on the same message
    existing = session.exec(
        select(SavedMessage).where(
            SavedMessage.text == payload.text,
            SavedMessage.sender == payload.sender,
            SavedMessage.media_url == payload.media_url,
        )
    ).first()
    if existing:
        return existing

    msg = SavedMessage(
        text=payload.text,
        sender=payload.sender,
        media_url=payload.media_url,
        media_type=payload.media_type,
        after_dismiss_audio_url=payload.after_dismiss_audio_url,
    )
    session.add(msg)
    session.commit()
    session.refresh(msg)
    return msg


@router.delete("/saved/{message_id}")
def delete_saved_message(message_id: str, session: Session = Depends(get_session)):
    msg = session.get(SavedMessage, message_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Saved message not found")
    session.delete(msg)
    session.commit()
    return {"deleted": message_id}


@router.post("/saved/{message_id}/replay")
def replay_saved_message(message_id: str, session: Session = Depends(get_session)):
    msg = session.get(SavedMessage, message_id)
    if not msg:
        raise HTTPException(status_code=404, detail="Saved message not found")

    media_type = msg.media_type if msg.media_type in ("image", "gif") else None
    cmd = MessageCommand(
        text=msg.text,
        sender=msg.sender,
        media_url=msg.media_url,
        media_type=media_type,
        after_dismiss_audio_url=msg.after_dismiss_audio_url,
    )
    set_active_display(ActiveDisplayState(type="message", message=cmd))
    return {"replayed": message_id}
