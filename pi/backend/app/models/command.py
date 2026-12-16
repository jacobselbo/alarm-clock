from typing import Literal, Optional
from pydantic import BaseModel, model_validator
from .alarm import AlarmRead


class MessageCommand(BaseModel):
    text: Optional[str] = None
    sender: Optional[str] = "Server"
    media_url: Optional[str] = None
    media_type: Literal["image", "gif"] = "image"
    after_dismiss_audio_url: Optional[str] = None
    mode: Literal["show_now", "after_next_alarm"] = "show_now"
    audio_timing: Literal["during_message", "after_dismiss"] = "after_dismiss"

    @model_validator(mode="after")
    def check_content_present(self):
        if not (self.text and self.text.strip()) and not (self.media_url and self.media_url.strip()):
            raise ValueError("Provide text, media_url, or both")
        return self


class MediaCommand(BaseModel):
    url: str
    caption: Optional[str] = None
    media_type: Literal["image", "gif"] = "image"
    after_dismiss_audio_url: Optional[str] = None


class SoundCommand(BaseModel):
    id: Optional[str] = None
    url: str
    title: Optional[str] = None
    mode: Literal["play_now", "after_next_alarm"] = "play_now"


class ActiveDisplayState(BaseModel):
    type: Literal["clock", "alarm", "message", "media"] = "clock"
    alarm: Optional[AlarmRead] = None
    message: Optional[MessageCommand] = None
    media: Optional[MediaCommand] = None
    expires_at: Optional[str] = None
