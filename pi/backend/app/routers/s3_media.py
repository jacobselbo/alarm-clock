from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.s3_client import download_media_object, list_media_objects

router = APIRouter(prefix="/api/s3", tags=["s3"])


class S3DownloadRequest(BaseModel):
    key: str
    target_subdir: str = "photos"


@router.get("/objects")
def list_s3_objects(
    prefix: str = Query(default="", description="Optional S3 prefix such as photos/, sounds/, or background/")
):
    try:
        objects = list_media_objects(prefix=prefix)
        return {"objects": objects}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/download")
def download_s3_object(req: S3DownloadRequest):
    if req.target_subdir not in {"photos", "sounds", "background"}:
        raise HTTPException(status_code=400, detail="target_subdir must be 'photos', 'sounds', or 'background'")
    try:
        dest_path = download_media_object(key=req.key, target_subdir=req.target_subdir)
        return {"downloaded_to": str(dest_path), "filename": dest_path.name}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
