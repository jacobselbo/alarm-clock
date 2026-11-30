from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

router = APIRouter(prefix="/api/photos", tags=["photos"])

PHOTOS_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "photos"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


class BackgroundPhoto(BaseModel):
    id: str
    url: str
    caption: str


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
    if PHOTOS_DIR.is_dir():
        local_photos: list[BackgroundPhoto] = []
        for entry in sorted(PHOTOS_DIR.iterdir()):
            if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS:
                caption = entry.stem.replace("-", " ").replace("_", " ").title()
                local_photos.append(
                    BackgroundPhoto(
                        id=entry.name,
                        url=f"/api/photos/file/{entry.name}",
                        caption=caption,
                    )
                )
        if local_photos:
            return local_photos

    return DEFAULT_PHOTOS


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
