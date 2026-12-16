import shutil
import subprocess
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/wifi", tags=["wifi"])


class WifiConnectRequest(BaseModel):
    ssid: str
    password: Optional[str] = None


def _get_local_ip() -> Optional[str]:
    try:
        res = subprocess.run(
            ["hostname", "-I"],
            capture_output=True,
            text=True,
            timeout=3,
        )
        if res.returncode == 0:
            ips = [ip.strip() for ip in res.stdout.split() if ip.strip()]
            if ips:
                return ips[0]
    except Exception:
        pass
    return None


def _split_nmcli_escaped(line: str) -> list[str]:
    """Split an `nmcli -t` colon-delimited line respecting `\\:` escapes."""
    parts: list[str] = []
    buf: list[str] = []
    escaped = False
    for ch in line:
        if escaped:
            buf.append(ch)
            escaped = False
        elif ch == "\\":
            escaped = True
        elif ch == ":":
            parts.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
    parts.append("".join(buf))
    return parts


@router.get("")
def list_wifi_networks(rescan: bool = False):
    nmcli = shutil.which("nmcli")
    ip_address = _get_local_ip()
    if not nmcli:
        return {
            "available": False,
            "connected_ssid": None,
            "ip_address": ip_address,
            "networks": [],
        }

    args = [nmcli, "-t", "-f", "ACTIVE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list"]
    if rescan:
        args.extend(["--rescan", "yes"])

    try:
        res = subprocess.run(args, capture_output=True, text=True, timeout=12)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to scan Wi-Fi: {exc}") from exc

    if res.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail=(res.stderr or res.stdout or "nmcli failed").strip(),
        )

    connected_ssid: Optional[str] = None
    by_ssid: dict[str, dict] = {}

    for raw_line in res.stdout.splitlines():
        if not raw_line.strip():
            continue
        fields = _split_nmcli_escaped(raw_line)
        if len(fields) < 4:
            continue
        active_flag, ssid, signal_raw, security = fields[0], fields[1], fields[2], fields[3]
        if not ssid:
            continue
        is_active = active_flag.strip().lower() in ("yes", "*")
        try:
            signal = int(signal_raw)
        except ValueError:
            signal = 0

        if is_active:
            connected_ssid = ssid

        existing = by_ssid.get(ssid)
        if existing is None or is_active or signal > existing["signal"]:
            by_ssid[ssid] = {
                "ssid": ssid,
                "signal": signal,
                "secured": bool(security.strip() and security.strip() != "--"),
                "active": is_active,
            }

    networks = sorted(
        by_ssid.values(),
        key=lambda n: (not n["active"], -n["signal"], n["ssid"].lower()),
    )

    return {
        "available": True,
        "connected_ssid": connected_ssid,
        "ip_address": ip_address,
        "networks": networks,
    }


@router.post("/connect")
def connect_wifi(payload: WifiConnectRequest):
    nmcli = shutil.which("nmcli")
    if not nmcli:
        raise HTTPException(status_code=501, detail="nmcli is not available on this device")

    ssid = payload.ssid.strip()
    if not ssid:
        raise HTTPException(status_code=400, detail="SSID is required")

    cmd = [nmcli, "dev", "wifi", "connect", ssid]
    if payload.password:
        cmd.extend(["password", payload.password])

    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=25)
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail="Timed out connecting to Wi-Fi") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to connect: {exc}") from exc

    if res.returncode != 0:
        err = (res.stderr or res.stdout or "Failed to connect to Wi-Fi").strip()
        raise HTTPException(status_code=400, detail=err)

    return {
        "connected": True,
        "ssid": ssid,
        "ip_address": _get_local_ip(),
    }
