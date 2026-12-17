import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

load_dotenv()

from app.bed_shaker import cleanup_bed_shaker
from app.database import init_db
from app.mqtt_client import publish_pi_status, start_mqtt_client, stop_mqtt_client
from app.routers import alarms, commands, heart, messages, photos, s3_media, settings, status, timers, weather, wifi
from app.s3_client import sync_background_photos
from app.state import alarm_checker_loop

logger = logging.getLogger("app.main")


async def _background_photo_sync_loop():
    while True:
        try:
            await asyncio.to_thread(sync_background_photos, photos.ALLOWED_EXTENSIONS)
        except Exception as exc:
            logger.warning("Background S3 photo sync failed: %s", exc)
        await asyncio.sleep(300)


async def _status_heartbeat_loop():
    while True:
        try:
            await asyncio.to_thread(publish_pi_status)
        except Exception as exc:
            logger.debug("Status heartbeat publish failed: %s", exc)
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite database and create tables
    init_db()
    # Start AWS MQTT client (if configured), alarm checker, and S3 background photo sync
    start_mqtt_client()
    checker_task = asyncio.create_task(alarm_checker_loop())
    photo_sync_task = asyncio.create_task(_background_photo_sync_loop())
    heartbeat_task = asyncio.create_task(_status_heartbeat_loop())
    yield
    # Cleanup on shutdown
    checker_task.cancel()
    photo_sync_task.cancel()
    heartbeat_task.cancel()
    stop_mqtt_client()
    cleanup_bed_shaker()


app = FastAPI(
    title="Raspberry Pi Alarm Clock API",
    version="0.2.0",
    description="FastAPI backend powered by SQLModel and SQLite for Raspberry Pi alarm clock",
    lifespan=lifespan,
)

# Enable CORS for local development and Pi kiosk browser
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register route modules
app.include_router(status.router)
app.include_router(heart.router)
app.include_router(alarms.router)
app.include_router(commands.router)
app.include_router(messages.router)
app.include_router(photos.router)
app.include_router(s3_media.router)
app.include_router(settings.router)
app.include_router(timers.router)
app.include_router(weather.router)
app.include_router(wifi.router)

# Serve bundled React frontend in production if static/ directory is present
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
if STATIC_DIR.is_dir():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found")

        requested_file = (STATIC_DIR / full_path).resolve()
        if (
            full_path
            and full_path != "index.html"
            and requested_file.is_file()
            and requested_file.is_relative_to(STATIC_DIR.resolve())
        ):
            return FileResponse(requested_file)

        index_file = STATIC_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(
                index_file,
                headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
            )
        raise HTTPException(status_code=404, detail="Frontend not found")
