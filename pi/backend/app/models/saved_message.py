from datetime import datetime
from typing import Literal, Optional
from uuid import uuid4
from sqlmodel import Field, SQLModel


class SavedMessage(SQLModel, table=True):
    id: str = Field(default_factory=lambda: uuid4().hex, primary_key=True)
    text: Optional[str] = Field(default=None)
    sender: Optional[str] = Field(default=None)
    media_url: Optional[str] = Field(default=None)
    media_type: Optional[str] = Field(default=None)
    after_dismiss_audio_url: Optional[str] = Field(default=None)
    saved_at: str = Field(default_factory=lambda: datetime.now().isoformat())


class SavedMessageCreate(SQLModel):
    text: Optional[str] = None
    sender: Optional[str] = None
    media_url: Optional[str] = None
    media_type: Optional[Literal["image", "gif"]] = None
    after_dismiss_audio_url: Optional[str] = None
