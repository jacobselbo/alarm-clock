import json
import mimetypes
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Literal, Optional
from urllib.parse import quote, unquote

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv()

AWS_PROFILE = os.getenv("AWS_PROFILE", "jacob").strip() or None
AWS_REGION = os.getenv("AWS_REGION", "us-east-2").strip() or "us-east-2"
AWS_S3_BUCKET = os.getenv("AWS_S3_BUCKET", "").strip()
AWS_MQTT_ENDPOINT = os.getenv("AWS_MQTT_ENDPOINT", "").strip()
AWS_MQTT_TOPIC_PREFIX = os.getenv("AWS_MQTT_TOPIC_PREFIX", "alarm-clock").strip().strip("/")

_BOTO_CONFIG = Config(retries={"mode": "standard"})
_S3_BOTO_CONFIG = Config(retries={"mode": "standard"}, signature_version="s3v4")
_session: Optional[boto3.Session] = None
_s3_client = None
_iot_client = None
_sts_client = None


def _get_session() -> boto3.Session:
    global _session
    if _session is None:
        _session = boto3.Session(profile_name=AWS_PROFILE, region_name=AWS_REGION)
    return _session


def _get_s3():
    global _s3_client
    if _s3_client is None:
        _s3_client = _get_session().client(
            "s3",
            endpoint_url=f"https://s3.{AWS_REGION}.amazonaws.com",
            config=_S3_BOTO_CONFIG,
        )
    return _s3_client


def _get_iot():
    global _iot_client
    if _iot_client is None:
        if not AWS_MQTT_ENDPOINT:
            raise RuntimeError("AWS_MQTT_ENDPOINT is not configured")
        _iot_client = _get_session().client(
            "iot-data",
            endpoint_url=f"https://{AWS_MQTT_ENDPOINT}",
            config=_BOTO_CONFIG,
        )
    return _iot_client


def _get_sts():
    global _sts_client
    if _sts_client is None:
        _sts_client = _get_session().client("sts", config=_BOTO_CONFIG)
    return _sts_client


app = FastAPI(
    title="Alarm Clock AWS Controller",
    version="0.1.0",
    description="Local Mac controller for sending MQTT commands and managing S3 media",
)

STATIC_DIR = Path(__file__).resolve().parent / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


class MessagePayload(BaseModel):
    text: Optional[str] = None
    sender: str = "Mac Controller"
    url: Optional[str] = None
    photo_s3_key: Optional[str] = None
    audio_s3_key: Optional[str] = None
    media_type: Literal["image", "gif"] = "image"
    mode: Literal["show_now", "after_next_alarm"] = "show_now"
    audio_timing: Literal["during_message", "after_dismiss"] = "after_dismiss"


class MediaPayload(BaseModel):
    s3_key: Optional[str] = None
    url: Optional[str] = None
    caption: Optional[str] = None
    media_type: Literal["image", "gif"] = "image"


class SoundPayload(BaseModel):
    s3_key: Optional[str] = None
    url: Optional[str] = None
    title: Optional[str] = None
    mode: Literal["play_now", "after_next_alarm"] = "play_now"


class ReunionDatesPayload(BaseModel):
    dates: list[str]


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/status")
def get_status():
    auth_ok = False
    auth_error = None
    identity = None
    try:
        resp = _get_sts().get_caller_identity()
        auth_ok = True
        identity = resp.get("Arn")
    except (ClientError, BotoCoreError, Exception) as exc:
        auth_error = str(exc)

    return {
        "auth_ok": auth_ok,
        "auth_error": auth_error,
        "identity": identity,
        "profile": AWS_PROFILE,
        "region": AWS_REGION,
        "bucket": AWS_S3_BUCKET,
        "mqtt_endpoint": AWS_MQTT_ENDPOINT,
        "topic_prefix": AWS_MQTT_TOPIC_PREFIX,
    }


def _publish_command(subtopic: str, payload: dict) -> dict:
    topic = f"{AWS_MQTT_TOPIC_PREFIX}/commands/{subtopic}"
    try:
        _get_iot().publish(
            topic=topic,
            qos=1,
            payload=json.dumps(payload).encode("utf-8"),
        )
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"MQTT publish failed: {exc}")
    return {"status": "published", "topic": topic, "payload": payload}


def _presign_s3_url(s3_key: str, expires_in: int = 86400) -> str:
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")
    try:
        return _get_s3().generate_presigned_url(
            "get_object",
            Params={"Bucket": AWS_S3_BUCKET, "Key": s3_key},
            ExpiresIn=expires_in,
        )
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"Failed to presign S3 object: {exc}")


@app.get("/api/pi/status")
def get_pi_status():
    pi_url = os.getenv("PI_URL", "").strip().rstrip("/")
    if pi_url:
        try:
            import urllib.request

            with urllib.request.urlopen(f"{pi_url}/api/status", timeout=4) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return {"reachable": True, "source": "http", "status": data}
        except Exception as exc:
            return {"reachable": False, "source": "http", "error": str(exc)}

    topic = f"{AWS_MQTT_TOPIC_PREFIX}/status"
    try:
        resp = _get_iot().get_retained_message(topic=topic)
        raw_payload = resp.get("payload", b"")
        if isinstance(raw_payload, (bytes, bytearray)):
            raw_payload = raw_payload.decode("utf-8")
        data = json.loads(raw_payload) if raw_payload else None
        return {
            "reachable": data is not None,
            "source": "mqtt_retained",
            "topic": topic,
            "last_modified": resp.get("lastModifiedTime"),
            "status": data,
        }
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code == "ResourceNotFoundException":
            return {
                "reachable": False,
                "source": "mqtt_retained",
                "topic": topic,
                "error": "No status published by Pi yet",
            }
        return {"reachable": False, "source": "mqtt_retained", "error": str(exc)}
    except Exception as exc:
        return {"reachable": False, "source": "mqtt_retained", "error": str(exc)}


@app.get("/api/pi/heart")
def get_pi_heart():
    pi_url = os.getenv("PI_URL", "").strip().rstrip("/")
    if pi_url:
        try:
            import urllib.request

            with urllib.request.urlopen(f"{pi_url}/api/heart", timeout=4) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return {"reachable": True, "source": "http", "heart": data}
        except Exception as exc:
            return {"reachable": False, "source": "http", "error": str(exc)}

    topic = f"{AWS_MQTT_TOPIC_PREFIX}/heart"
    try:
        resp = _get_iot().get_retained_message(topic=topic)
        raw_payload = resp.get("payload", b"")
        if isinstance(raw_payload, (bytes, bytearray)):
            raw_payload = raw_payload.decode("utf-8")
        data = json.loads(raw_payload) if raw_payload else None
        return {
            "reachable": data is not None,
            "source": "mqtt_retained",
            "topic": topic,
            "last_modified": resp.get("lastModifiedTime"),
            "heart": data,
        }
    except ClientError as exc:
        code = exc.response.get("Error", {}).get("Code", "")
        if code == "ResourceNotFoundException":
            return {
                "reachable": False,
                "source": "mqtt_retained",
                "topic": topic,
                "heart": None,
            }
        return {"reachable": False, "source": "mqtt_retained", "error": str(exc)}
    except Exception as exc:
        return {"reachable": False, "source": "mqtt_retained", "error": str(exc)}


@app.post("/api/commands/message")
def send_message(body: MessagePayload):
    text = (body.text or "").strip() or None
    media_url = (body.url or "").strip() or None
    photo_s3_key = (body.photo_s3_key or "").strip() or None
    audio_s3_key = (body.audio_s3_key or "").strip() or None

    if photo_s3_key and not media_url:
        media_url = _presign_s3_url(photo_s3_key, expires_in=86400)

    if not text and not media_url:
        raise HTTPException(status_code=400, detail="Provide a message, a media URL/S3 photo, or both")

    media_type = body.media_type
    if media_url and media_url.lower().split("?")[0].endswith(".gif"):
        media_type = "gif"

    payload: dict = {
        "type": "message",
        "text": text,
        "sender": body.sender,
        "media_url": media_url,
        "media_type": media_type,
        "mode": body.mode,
        "audio_timing": body.audio_timing,
    }
    if audio_s3_key:
        payload["after_dismiss_audio_url"] = _presign_s3_url(audio_s3_key, expires_in=86400)

    return _publish_command("message", payload)


@app.post("/api/commands/media")
def send_media(body: MediaPayload):
    media_url = (body.url or "").strip()
    if body.s3_key:
        if not AWS_S3_BUCKET:
            raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")
        try:
            media_url = _get_s3().generate_presigned_url(
                "get_object",
                Params={"Bucket": AWS_S3_BUCKET, "Key": body.s3_key},
                ExpiresIn=86400,
            )
        except (ClientError, BotoCoreError, Exception) as exc:
            raise HTTPException(status_code=500, detail=f"Failed to presign S3 object: {exc}")

    if not media_url:
        raise HTTPException(status_code=400, detail="Provide either s3_key or url")

    media_type = body.media_type
    if body.s3_key and body.s3_key.lower().endswith(".gif"):
        media_type = "gif"

    return _publish_command(
        "media",
        {
            "type": "media",
            "url": media_url,
            "caption": body.caption,
            "media_type": media_type,
        },
    )


@app.post("/api/commands/sound")
def send_sound(body: SoundPayload):
    sound_url = (body.url or "").strip()
    if body.s3_key:
        if not AWS_S3_BUCKET:
            raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")
        try:
            sound_url = _get_s3().generate_presigned_url(
                "get_object",
                Params={"Bucket": AWS_S3_BUCKET, "Key": body.s3_key},
                ExpiresIn=86400,
            )
        except (ClientError, BotoCoreError, Exception) as exc:
            raise HTTPException(status_code=500, detail=f"Failed to presign S3 object: {exc}")

    if not sound_url:
        raise HTTPException(status_code=400, detail="Provide either s3_key or url")

    title = (body.title or "").strip() or (Path(body.s3_key).stem if body.s3_key else "Remote Sound")

    return _publish_command(
        "sound",
        {
            "type": "sound",
            "url": sound_url,
            "title": title,
            "mode": body.mode,
        },
    )


@app.post("/api/commands/dismiss")
def dismiss_display():
    return _publish_command("dismiss", {"type": "dismiss"})


@app.post("/api/commands/reunion-dates")
def set_reunion_dates(body: ReunionDatesPayload):
    cleaned = [d.strip() for d in body.dates if d.strip()]
    return _publish_command(
        "reunion-dates",
        {"type": "reunion_dates", "dates": cleaned},
    )


@app.get("/api/s3/objects")
def list_s3_objects(prefix: str = Query(default="")):
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")
    try:
        s3 = _get_s3()
        paginator = s3.get_paginator("list_objects_v2")
        items = []
        for page in paginator.paginate(Bucket=AWS_S3_BUCKET, Prefix=prefix):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                if key.endswith("/"):
                    continue
                preview_url = s3.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": AWS_S3_BUCKET, "Key": key},
                    ExpiresIn=3600,
                )
                head = s3.head_object(Bucket=AWS_S3_BUCKET, Key=key)
                raw_meta = head.get("Metadata", {})
                metadata = {k: unquote(v) for k, v in raw_meta.items() if v}
                items.append(
                    {
                        "key": key,
                        "size": obj["Size"],
                        "last_modified": obj["LastModified"].isoformat(),
                        "preview_url": preview_url,
                        "metadata": metadata,
                    }
                )
        return {"objects": items}
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list S3 objects: {exc}")


_STATIC_IMAGE_EXTS = {".heic", ".heif", ".jpg", ".jpeg", ".png", ".webp"}
_MAX_IMAGE_WIDTH = 1920
_MAX_IMAGE_HEIGHT = 1080


def _read_sips_dimensions(path: Path) -> tuple[int, int] | None:
    proc = subprocess.run(
        ["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        return None
    width = height = None
    for line in proc.stdout.splitlines():
        line = line.strip()
        if line.startswith("pixelWidth:"):
            width = int(line.split(":", 1)[1].strip())
        elif line.startswith("pixelHeight:"):
            height = int(line.split(":", 1)[1].strip())
    if width and height:
        return width, height
    return None


def _optimize_image_for_upload(
    filename: str, data: bytes, content_type: str
) -> tuple[str, bytes, str]:
    """Convert HEIC/HEIF to JPEG and downscale static images to fit within 1920x1080."""
    suffix = Path(filename).suffix.lower()
    if suffix not in _STATIC_IMAGE_EXTS:
        return filename, data, content_type

    is_heic = suffix in {".heic", ".heif"}

    with tempfile.TemporaryDirectory() as tmpdir:
        src = Path(tmpdir) / filename
        src.write_bytes(data)

        dims = _read_sips_dimensions(src)
        needs_resize = bool(dims and (dims[0] > _MAX_IMAGE_WIDTH or dims[1] > _MAX_IMAGE_HEIGHT))

        if not is_heic and not needs_resize:
            return filename, data, content_type

        out_name = f"{Path(filename).stem}.jpg" if is_heic else filename
        out_content_type = "image/jpeg" if is_heic else content_type
        dst = Path(tmpdir) / f"out_{out_name}"

        cmd = ["sips"]
        if needs_resize and dims:
            scale = min(_MAX_IMAGE_WIDTH / dims[0], _MAX_IMAGE_HEIGHT / dims[1])
            new_w = max(1, round(dims[0] * scale))
            new_h = max(1, round(dims[1] * scale))
            cmd.extend(["-z", str(new_h), str(new_w)])
        if is_heic or suffix in {".jpg", ".jpeg"}:
            cmd.extend(["-s", "format", "jpeg", "-s", "formatOptions", "85"])
        cmd.extend([str(src), "--out", str(dst)])

        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0 or not dst.is_file():
            if is_heic:
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to convert HEIC image: {proc.stderr.strip() or 'sips error'}",
                )
            return filename, data, content_type

        return out_name, dst.read_bytes(), out_content_type


def _encode_s3_metadata(
    caption: Optional[str] = None,
    location: Optional[str] = None,
    message: Optional[str] = None,
    crop_x: Optional[int] = None,
    crop_y: Optional[int] = None,
    fit: Optional[str] = None,
) -> dict[str, str]:
    s3_metadata: dict[str, str] = {}
    for meta_key, meta_val in (("caption", caption), ("location", location), ("message", message)):
        cleaned = (meta_val or "").strip()
        if cleaned:
            s3_metadata[meta_key] = quote(cleaned, safe="")
    if crop_x is not None:
        s3_metadata["crop_x"] = str(max(0, min(100, int(crop_x))))
    if crop_y is not None:
        s3_metadata["crop_y"] = str(max(0, min(100, int(crop_y))))
    if fit in ("cover", "contain"):
        s3_metadata["fit"] = fit
    return s3_metadata


def _resolve_target_filename(original_name: str, custom_name: Optional[str]) -> str:
    clean_orig = Path(original_name).name
    if not custom_name or not custom_name.strip():
        return clean_orig
    clean_custom = Path(custom_name.strip()).name
    if not clean_custom or clean_custom in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid custom filename")
    if not Path(clean_custom).suffix and Path(clean_orig).suffix:
        clean_custom = f"{clean_custom}{Path(clean_orig).suffix}"
    return clean_custom


def _upload_bytes_to_s3(
    filename: str,
    data: bytes,
    content_type: str,
    folder: Literal["photos", "sounds", "background"],
    caption: Optional[str] = None,
    location: Optional[str] = None,
    message: Optional[str] = None,
    crop_x: Optional[int] = None,
    crop_y: Optional[int] = None,
    fit: Optional[str] = None,
) -> dict:
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")

    clean_name = Path(filename).name
    if not clean_name or clean_name in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename")

    clean_name, data, content_type = _optimize_image_for_upload(clean_name, data, content_type)
    key = f"{folder}/{clean_name}"

    s3_metadata = (
        _encode_s3_metadata(caption, location, message, crop_x, crop_y, fit)
        if folder == "background"
        else {}
    )

    try:
        put_kwargs = {
            "Bucket": AWS_S3_BUCKET,
            "Key": key,
            "Body": data,
            "ContentType": content_type,
        }
        if s3_metadata:
            put_kwargs["Metadata"] = s3_metadata
        _get_s3().put_object(**put_kwargs)
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"S3 upload failed: {exc}")

    return {
        "key": key,
        "size": len(data),
        "content_type": content_type,
        "metadata": {k: unquote(v) for k, v in s3_metadata.items()},
    }


@app.post("/api/s3/upload")
async def upload_to_s3(
    file: UploadFile = File(...),
    folder: Literal["photos", "sounds", "background"] = Form(...),
    custom_name: Optional[str] = Form(default=None),
    caption: Optional[str] = Form(default=None),
    location: Optional[str] = Form(default=None),
    message: Optional[str] = Form(default=None),
    crop_x: Optional[int] = Form(default=None),
    crop_y: Optional[int] = Form(default=None),
    fit: Optional[Literal["cover", "contain"]] = Form(default=None),
):
    filename = _resolve_target_filename(file.filename or "", custom_name)
    if not filename or filename in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename")

    content_type = file.content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    data = await file.read()
    return _upload_bytes_to_s3(
        filename=filename,
        data=data,
        content_type=content_type,
        folder=folder,
        caption=caption,
        location=location,
        message=message,
        crop_x=crop_x,
        crop_y=crop_y,
        fit=fit,
    )


class S3ObjectUpdatePayload(BaseModel):
    key: str
    new_filename: Optional[str] = None
    caption: Optional[str] = None
    location: Optional[str] = None
    message: Optional[str] = None
    crop_x: Optional[int] = None
    crop_y: Optional[int] = None
    fit: Optional[Literal["cover", "contain"]] = None


@app.patch("/api/s3/objects")
def update_s3_object(body: S3ObjectUpdatePayload):
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")

    old_key = body.key.lstrip("/")
    if not old_key or "/" not in old_key:
        raise HTTPException(status_code=400, detail="Invalid S3 object key")

    folder, old_filename = old_key.rsplit("/", 1)
    target_filename = _resolve_target_filename(old_filename, body.new_filename)
    new_key = f"{folder}/{target_filename}"

    s3 = _get_s3()
    try:
        head = s3.head_object(Bucket=AWS_S3_BUCKET, Key=old_key)
        content_type = head.get("ContentType") or mimetypes.guess_type(target_filename)[0] or "application/octet-stream"
        s3_metadata = _encode_s3_metadata(
            body.caption,
            body.location,
            body.message,
            body.crop_x,
            body.crop_y,
            body.fit,
        )

        s3.copy_object(
            Bucket=AWS_S3_BUCKET,
            Key=new_key,
            CopySource={"Bucket": AWS_S3_BUCKET, "Key": old_key},
            ContentType=content_type,
            Metadata=s3_metadata,
            MetadataDirective="REPLACE",
        )
        if new_key != old_key:
            s3.delete_object(Bucket=AWS_S3_BUCKET, Key=old_key)
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"Failed to update S3 object: {exc}")

    return {
        "old_key": old_key,
        "key": new_key,
        "metadata": {k: unquote(v) for k, v in s3_metadata.items()},
    }


class PhotosImportRequest(BaseModel):
    folder: Literal["photos", "sounds", "background"] = "background"
    caption: Optional[str] = None
    location: Optional[str] = None
    message: Optional[str] = None


@app.post("/api/photos-app/import")
def import_from_photos_app(body: PhotosImportRequest):
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")

    with tempfile.TemporaryDirectory() as tmpdir:
        applescript = f'''
tell application "Photos"
    set sel to selection
    if (count of sel) is 0 then
        return "NO_SELECTION"
    end if
    set outFolder to POSIX file "{tmpdir}"
    export sel to outFolder
    set infoLines to {{}}
    repeat with itemRef in sel
        set itemName to name of itemRef
        if itemName is missing value then set itemName to ""
        set itemDesc to description of itemRef
        if itemDesc is missing value then set itemDesc to ""
        set itemFile to filename of itemRef
        set end of infoLines to (itemFile & "\t" & itemName & "\t" & itemDesc)
    end repeat
    set AppleScript's text item delimiters to "\n"
    return infoLines as text
end tell
'''
        try:
            proc = subprocess.run(
                ["osascript", "-e", applescript],
                capture_output=True,
                text=True,
                timeout=60,
            )
        except subprocess.TimeoutExpired:
            raise HTTPException(status_code=504, detail="Timed out waiting for Photos.app export")

        if proc.returncode != 0:
            err = proc.stderr.strip() or "AppleScript failed"
            raise HTTPException(status_code=500, detail=f"Photos.app error: {err}")

        stdout = proc.stdout.strip()
        if stdout == "NO_SELECTION":
            raise HTTPException(
                status_code=400,
                detail="No photos selected in Photos.app. Select one or more photos and try again.",
            )

        meta_by_stem: dict[str, tuple[str, str]] = {}
        for line in stdout.splitlines():
            parts = line.split("\t")
            if parts:
                stem = Path(parts[0]).stem
                item_name = parts[1].strip() if len(parts) > 1 else ""
                item_desc = parts[2].strip() if len(parts) > 2 else ""
                meta_by_stem[stem] = (item_name, item_desc)

        exported_files = sorted(p for p in Path(tmpdir).iterdir() if p.is_file())
        if not exported_files:
            raise HTTPException(status_code=500, detail="Photos.app did not export any files")

        uploaded = []
        for file_path in exported_files:
            item_name, item_desc = meta_by_stem.get(file_path.stem, ("", ""))
            effective_caption = (body.caption or "").strip() or item_name or None
            effective_message = (body.message or "").strip() or item_desc or None
            content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
            result = _upload_bytes_to_s3(
                filename=file_path.name,
                data=file_path.read_bytes(),
                content_type=content_type,
                folder=body.folder,
                caption=effective_caption,
                location=body.location,
                message=effective_message,
            )
            uploaded.append(result)

    return {"imported": uploaded, "count": len(uploaded)}


@app.delete("/api/s3/objects")
def delete_s3_object(key: str = Query(...)):
    if not AWS_S3_BUCKET:
        raise HTTPException(status_code=500, detail="AWS_S3_BUCKET is not configured")
    try:
        _get_s3().delete_object(Bucket=AWS_S3_BUCKET, Key=key)
    except (ClientError, BotoCoreError, Exception) as exc:
        raise HTTPException(status_code=500, detail=f"S3 delete failed: {exc}")
    return {"deleted": key}
