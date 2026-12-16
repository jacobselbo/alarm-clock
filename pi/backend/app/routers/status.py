from datetime import datetime
import json
import os
from pathlib import Path
import subprocess
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, func, select

from app.database import engine, get_session
from app.models.alarm import Alarm
from app.models.setting import AppSetting
from app.mqtt_client import get_mqtt_status
from app.state import get_active_display, get_active_sound, get_active_timer, get_queued_sound

router = APIRouter(prefix="/api", tags=["status"])
_update_process: Optional[subprocess.Popen] = None


def _get_app_version() -> str:
    """Return the installed release tag from VERSION, or 'dev' locally."""
    backend_dir = Path(__file__).resolve().parent.parent.parent
    for candidate in (backend_dir.parent / "VERSION", backend_dir / "VERSION"):
        if candidate.is_file():
            text = candidate.read_text(encoding="utf-8").strip()
            if text:
                return text
    return "dev"


@router.get("/health")
def get_health(session: Session = Depends(get_session)):
    alarms_count = session.exec(select(func.count()).select_from(Alarm)).one()
    return {
        "status": "healthy",
        "version": _get_app_version(),
        "pi_time": datetime.now().isoformat(),
        "database": "sqlite",
        "alarms_count": alarms_count,
        "mqtt": get_mqtt_status(),
    }


def _get_reunion_dates() -> Optional[list[str]]:
    try:
        with Session(engine) as session:
            row = session.get(AppSetting, "reunionDates")
            if row:
                parsed = json.loads(row.value)
                if isinstance(parsed, list):
                    return [str(d) for d in parsed if isinstance(d, str)]
    except Exception:
        pass
    return None


@router.get("/status")
def get_status():
    now = datetime.now()
    return {
        "current_time": now.strftime("%H:%M:%S"),
        "current_date": now.strftime("%Y-%m-%d"),
        "version": _get_app_version(),
        "display": get_active_display(),
        "active_sound": get_active_sound(),
        "queued_sound": get_queued_sound(),
        "active_timer": get_active_timer(),
        "reunion_dates": _get_reunion_dates(),
        "mqtt": get_mqtt_status(),
    }


@router.post("/update", status_code=202)
def trigger_update():
    """Launch scripts/update.sh in the background to install a newer release if available."""
    global _update_process
    if _update_process is not None and _update_process.poll() is None:
        return {"status": "running", "message": "Update is already in progress"}

    backend_dir = Path(__file__).resolve().parent.parent.parent
    install_dir = backend_dir.parent
    update_script = install_dir / "scripts" / "update.sh"
    if not update_script.is_file():
        raise HTTPException(status_code=404, detail=f"Update script not found at {update_script}")

    repo = os.getenv("GITHUB_REPO", "jacobselbo/alarm-clock").strip()
    service_name = os.getenv("SYSTEMD_SERVICE", "alarm-clock").strip()
    log_path = install_dir / "update.log"

    env = os.environ.copy()
    local_bin = str(Path.home() / ".local" / "bin")
    current_path = env.get("PATH", "/usr/local/bin:/usr/bin:/bin")
    if local_bin not in current_path.split(":"):
        env["PATH"] = f"{local_bin}:{current_path}"

    cmd = [
        str(update_script),
        "-r",
        repo,
        "-d",
        str(install_dir),
    ]
    if service_name:
        cmd.extend(["-s", service_name])

    log_file = open(log_path, "ab")
    try:
        _update_process = subprocess.Popen(
            cmd,
            stdout=log_file,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            env=env,
        )
    finally:
        log_file.close()

    return {
        "status": "started",
        "message": "Update check started; backend will restart if a newer release is available.",
        "pid": _update_process.pid,
    }


@router.post("/reboot", status_code=202)
def trigger_reboot():
    """Reboot the Raspberry Pi."""
    try:
        subprocess.Popen(
            ["sudo", "reboot"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to initiate reboot: {exc}") from exc

    return {"status": "rebooting", "message": "Raspberry Pi is rebooting..."}


@router.post("/shutdown", status_code=202)
def trigger_shutdown():
    """Shut down the Raspberry Pi safely before unplugging."""
    try:
        subprocess.Popen(
            ["sudo", "shutdown", "-h", "now"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to initiate shutdown: {exc}") from exc

    return {"status": "shutting_down", "message": "Raspberry Pi is shutting down..."}
