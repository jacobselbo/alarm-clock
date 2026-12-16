import json
import logging
import os
import time
import urllib.request
from typing import Any, Literal, Optional
from fastapi import APIRouter

logger = logging.getLogger("app.weather")

router = APIRouter(prefix="/api", tags=["weather"])

WeatherCondition = Literal[
    "sunny",
    "partly-cloudy",
    "cloudy",
    "fog",
    "raining",
    "storm",
    "snowing",
]

_CACHE_TTL_SECONDS = 20 * 60
_cached_weather: Optional[dict[str, Any]] = None
_cached_at: float = 0.0


def _map_wmo_code(code: int) -> WeatherCondition:
    if code in (0, 1):
        return "sunny"
    if code == 2:
        return "partly-cloudy"
    if code == 3:
        return "cloudy"
    if code in (45, 48):
        return "fog"
    if code in (71, 73, 75, 77, 85, 86):
        return "snowing"
    if code in (95, 96, 99):
        return "storm"
    if code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82):
        return "raining"
    return "cloudy"


@router.get("/weather")
def get_weather() -> dict[str, Any]:
    global _cached_weather, _cached_at
    now = time.monotonic()
    if _cached_weather is not None and (now - _cached_at) < _CACHE_TTL_SECONDS:
        return _cached_weather

    lat = os.getenv("WEATHER_LAT", "40.4259").strip()
    lon = os.getenv("WEATHER_LON", "-86.9081").strip()
    unit = os.getenv("WEATHER_UNIT", "fahrenheit").strip().lower()
    temp_unit = "celsius" if unit == "celsius" else "fahrenheit"
    unit_symbol = "°C" if temp_unit == "celsius" else "°F"

    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        f"&current=temperature_2m,weather_code,is_day"
        f"&temperature_unit={temp_unit}"
    )

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "pi-alarm-clock/1.0"})
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        current = payload.get("current", {})
        temp = current.get("temperature_2m")
        code = int(current.get("weather_code", 3))
        is_day = bool(current.get("is_day", 1))

        result = {
            "available": temp is not None,
            "temperature": round(temp) if isinstance(temp, (int, float)) else None,
            "unit": unit_symbol,
            "condition": _map_wmo_code(code),
            "is_day": is_day,
            "weather_code": code,
        }
        _cached_weather = result
        _cached_at = now
        return result
    except Exception as exc:
        logger.warning("Failed to fetch weather from Open-Meteo: %s", exc)
        if _cached_weather is not None:
            return _cached_weather
        return {
            "available": False,
            "temperature": None,
            "unit": unit_symbol,
            "condition": "cloudy",
            "is_day": True,
            "weather_code": None,
        }
