import logging
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.s3_client import DATA_DIR, get_cached_background_photos, sync_background_photos

logger = logging.getLogger("app.photos")

router = APIRouter(prefix="/api/photos", tags=["photos"])

PHOTOS_DIR = DATA_DIR / "photos"
BACKGROUND_DIR = DATA_DIR / "background"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


class BackgroundPhoto(BaseModel):
    id: str
    url: str
    caption: Optional[str] = None
    location: Optional[str] = None
    message: Optional[str] = None
    crop_x: Optional[int] = None
    crop_y: Optional[int] = None
    fit: Optional[str] = None


DEFAULT_PHOTOS: list[BackgroundPhoto] = [
    BackgroundPhoto(
        id="yosemite-valley",
        url="https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1600&auto=format&fit=crop&q=80",
        caption="Yosemite Valley",
    ),
    BackgroundPhoto(
        id="misty-highlands",
        url="https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1600&auto=format&fit=crop&q=80",
        caption="Misty Highlands",
    ),
    BackgroundPhoto(
        id="golden-coastline",
        url="https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&auto=format&fit=crop&q=80",
        caption="Golden Coastline",
    ),
    BackgroundPhoto(
        id="starlit-peaks",
        url="https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1600&auto=format&fit=crop&q=80",
        caption="Starlit Peaks",
    ),
]


@router.get("", response_model=list[BackgroundPhoto])
def get_background_photos():
    cached = get_cached_background_photos()
    if cached:
        return [BackgroundPhoto(**item) for item in cached]

    try:
        synced = sync_background_photos(allowed_extensions=ALLOWED_EXTENSIONS)
        if synced:
            return [BackgroundPhoto(**item) for item in synced]
    except Exception as exc:
        logger.warning("Failed to sync S3 background/ photos, falling back to local: %s", exc)

    if PHOTOS_DIR.is_dir():
        local_photos: list[BackgroundPhoto] = []
        for entry in sorted(PHOTOS_DIR.iterdir()):
            if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS:
                local_photos.append(
                    BackgroundPhoto(
                        id=entry.name,
                        url=f"/api/photos/file/{entry.name}",
                    )
                )
        if local_photos:
            return local_photos

    return DEFAULT_PHOTOS


@router.post("/sync", response_model=list[BackgroundPhoto])
def sync_photos():
    try:
        synced = sync_background_photos(allowed_extensions=ALLOWED_EXTENSIONS)
        return [BackgroundPhoto(**item) for item in synced]
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to sync background photos: {exc}")


@router.get("/background/{filename}", include_in_schema=False)
def get_cached_background_file(filename: str):
    if not BACKGROUND_DIR.is_dir():
        raise HTTPException(status_code=404, detail="Photo not found")

    bg_root = BACKGROUND_DIR.resolve()
    target = (bg_root / filename).resolve()
    if (
        not target.is_relative_to(bg_root)
        or not target.is_file()
        or target.suffix.lower() not in ALLOWED_EXTENSIONS
    ):
        raise HTTPException(status_code=404, detail="Photo not found")

    return FileResponse(
        target,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.get("/file/{filename}", include_in_schema=False)
def get_photo_file(filename: str):
    if not PHOTOS_DIR.is_dir():
        raise HTTPException(status_code=404, detail="Photo not found")

    photos_root = PHOTOS_DIR.resolve()
    target = (photos_root / filename).resolve()
    if (
        not target.is_relative_to(photos_root)
        or not target.is_file()
        or target.suffix.lower() not in ALLOWED_EXTENSIONS
    ):
        raise HTTPException(status_code=404, detail="Photo not found")

    return FileResponse(target)
