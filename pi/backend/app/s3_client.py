import json
import logging
import os
import ssl
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional
from urllib.parse import unquote

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

logger = logging.getLogger("app.s3")

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
_BOTO_CONFIG = Config(retries={"mode": "standard"}, signature_version="s3v4")

_cached_creds: Optional[dict[str, Any]] = None
_cached_expiry: Optional[datetime] = None
_cached_s3_client: Any = None


def _parse_expiration(raw_exp: str) -> datetime:
    normalized = raw_exp.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _fetch_iot_credentials() -> dict[str, Any]:
    """Exchange the Pi's IoT X.509 certificate for temporary IAM role credentials."""
    endpoint = os.getenv("AWS_IOT_CREDENTIALS_ENDPOINT", "").strip()
    role_alias = os.getenv("AWS_IOT_ROLE_ALIAS", "").strip()
    thing_name = os.getenv("AWS_MQTT_CLIENT_ID", "pi-alarm-clock").strip()
    ca_cert = os.getenv("AWS_MQTT_CA_CERT", "").strip()
    cert_file = os.getenv("AWS_MQTT_CERT_FILE", "").strip()
    key_file = os.getenv("AWS_MQTT_KEY_FILE", "").strip()

    if not all([endpoint, role_alias, ca_cert, cert_file, key_file]):
        raise RuntimeError(
            "IoT Credential Provider is not fully configured; set "
            "AWS_IOT_CREDENTIALS_ENDPOINT, AWS_IOT_ROLE_ALIAS, AWS_MQTT_CA_CERT, "
            "AWS_MQTT_CERT_FILE, and AWS_MQTT_KEY_FILE."
        )

    ssl_ctx = ssl.create_default_context(cafile=ca_cert)
    ssl_ctx.load_cert_chain(certfile=cert_file, keyfile=key_file)

    url = f"https://{endpoint}/role-aliases/{role_alias}/credentials"
    req = urllib.request.Request(url, headers={"x-amzn-iot-thingname": thing_name})
    with urllib.request.urlopen(req, context=ssl_ctx, timeout=10) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    creds = payload.get("credentials")
    if not creds:
        raise RuntimeError("IoT Credential Provider response did not include credentials")
    return creds


def get_s3_client():
    """Return a cached boto3 S3 client backed by temporary IoT Role Alias credentials."""
    global _cached_creds, _cached_expiry, _cached_s3_client

    region = os.getenv("AWS_REGION", "us-east-2").strip() or "us-east-2"
    creds_endpoint = os.getenv("AWS_IOT_CREDENTIALS_ENDPOINT", "").strip()

    endpoint_url = f"https://s3.{region}.amazonaws.com"

    if not creds_endpoint:
        if _cached_s3_client is None:
            _cached_s3_client = boto3.client(
                "s3",
                region_name=region,
                endpoint_url=endpoint_url,
                config=_BOTO_CONFIG,
            )
        return _cached_s3_client

    now = datetime.now(timezone.utc)
    if (
        _cached_s3_client is not None
        and _cached_expiry is not None
        and now < (_cached_expiry - timedelta(minutes=5))
    ):
        return _cached_s3_client

    creds = _fetch_iot_credentials()
    _cached_creds = creds
    _cached_expiry = _parse_expiration(creds["expiration"])
    _cached_s3_client = boto3.client(
        "s3",
        region_name=region,
        endpoint_url=endpoint_url,
        aws_access_key_id=creds["accessKeyId"],
        aws_secret_access_key=creds["secretAccessKey"],
        aws_session_token=creds["sessionToken"],
        config=_BOTO_CONFIG,
    )
    return _cached_s3_client


def get_s3_bucket() -> str:
    bucket = os.getenv("AWS_S3_BUCKET", "").strip()
    if not bucket:
        raise RuntimeError("AWS_S3_BUCKET is not set")
    return bucket


def list_media_objects(prefix: str = "") -> list[dict[str, Any]]:
    """List objects in the configured S3 media bucket under an optional prefix."""
    client = get_s3_client()
    bucket = get_s3_bucket()
    paginator = client.get_paginator("list_objects_v2")
    items: list[dict[str, Any]] = []
    for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
        for obj in page.get("Contents", []):
            key = obj["Key"]
            if key.endswith("/"):
                continue
            items.append(
                {
                    "key": key,
                    "size": obj["Size"],
                    "last_modified": obj["LastModified"].isoformat(),
                }
            )
    return items


def _background_dir() -> Path:
    path = (DATA_DIR / "background").resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path


def _background_manifest_path() -> Path:
    return _background_dir() / "metadata.json"


def get_cached_background_photos() -> list[dict[str, Any]]:
    """Return locally cached background photos from data/background/metadata.json."""
    manifest_path = _background_manifest_path()
    if not manifest_path.is_file():
        return []
    try:
        items = json.loads(manifest_path.read_text(encoding="utf-8"))
        bg_dir = _background_dir()
        valid: list[dict[str, Any]] = []
        for item in items:
            filename = item.get("filename")
            if filename and (bg_dir / filename).is_file():
                valid.append(item)
        return valid
    except Exception as exc:
        logger.warning("Failed to read background cache manifest: %s", exc)
        return []


def sync_background_photos(allowed_extensions: set[str] | None = None) -> list[dict[str, Any]]:
    """Sync S3 background/ images and metadata to local data/background/ cache."""
    if not os.getenv("AWS_S3_BUCKET", "").strip():
        return []

    exts = allowed_extensions or {".jpg", ".jpeg", ".png", ".webp", ".gif"}
    client = get_s3_client()
    bucket = get_s3_bucket()
    bg_dir = _background_dir()

    existing_by_key = {
        item["id"]: item
        for item in get_cached_background_photos()
        if item.get("id")
    }

    paginator = client.get_paginator("list_objects_v2")
    synced: list[dict[str, Any]] = []
    seen_filenames: set[str] = set()

    for page in paginator.paginate(Bucket=bucket, Prefix="background/"):
        for obj in page.get("Contents", []):
            key = obj["Key"]
            if key.endswith("/"):
                continue
            path = Path(key)
            if path.suffix.lower() not in exts:
                continue

            filename = path.name
            if not filename or filename in {".", "..", "metadata.json"}:
                continue

            etag = (obj.get("ETag") or "").strip('"')
            last_modified_dt = obj.get("LastModified")
            last_modified = last_modified_dt.isoformat() if last_modified_dt else ""
            dest_path = (bg_dir / filename).resolve()
            if not dest_path.is_relative_to(bg_dir):
                continue

            prev = existing_by_key.get(key)
            needs_download = (
                not dest_path.is_file()
                or prev is None
                or prev.get("etag") != etag
            )
            needs_metadata = (
                needs_download
                or prev is None
                or prev.get("last_modified") != last_modified
            )

            if needs_metadata:
                head = client.head_object(Bucket=bucket, Key=key)
                raw_meta = head.get("Metadata", {})
                metadata = {k: unquote(v) for k, v in raw_meta.items() if v}
            else:
                metadata = {
                    k: prev[k]
                    for k in ("caption", "location", "message", "crop_x", "crop_y", "fit")
                    if prev.get(k) is not None
                }

            if needs_download:
                client.download_file(bucket, key, str(dest_path))

            seen_filenames.add(filename)
            version_q = f"?v={etag}" if etag else ""
            try:
                crop_x = int(metadata["crop_x"]) if metadata.get("crop_x") is not None else None
            except (TypeError, ValueError):
                crop_x = None
            try:
                crop_y = int(metadata["crop_y"]) if metadata.get("crop_y") is not None else None
            except (TypeError, ValueError):
                crop_y = None
            fit = metadata.get("fit") if metadata.get("fit") in ("cover", "contain") else None

            synced.append(
                {
                    "id": key,
                    "filename": filename,
                    "etag": etag,
                    "last_modified": last_modified,
                    "url": f"/api/photos/background/{filename}{version_q}",
                    "caption": metadata.get("caption") or None,
                    "location": metadata.get("location") or None,
                    "message": metadata.get("message") or None,
                    "crop_x": crop_x,
                    "crop_y": crop_y,
                    "fit": fit,
                }
            )

    # Remove cached files that were deleted from S3 background/
    for entry in bg_dir.iterdir():
        if entry.is_file() and entry.name != "metadata.json" and entry.name not in seen_filenames:
            try:
                entry.unlink()
            except OSError:
                pass

    _background_manifest_path().write_text(
        json.dumps(synced, indent=2),
        encoding="utf-8",
    )
    return synced


def download_media_object(key: str, target_subdir: str = "photos") -> Path:
    """Download an object from S3 into data/<target_subdir>/<filename> safely."""
    clean_key = key.lstrip("/")
    filename = Path(clean_key).name
    if not filename or filename in {".", ".."}:
        raise ValueError(f"Invalid S3 object key: {key}")

    dest_dir = (DATA_DIR / target_subdir).resolve()
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = (dest_dir / filename).resolve()
    if not dest_path.is_relative_to(dest_dir):
        raise ValueError(f"Unsafe destination path for key: {key}")

    client = get_s3_client()
    bucket = get_s3_bucket()
    try:
        client.download_file(bucket, clean_key, str(dest_path))
    except ClientError:
        logger.exception("Failed to download s3://%s/%s", bucket, clean_key)
        raise
    return dest_path
