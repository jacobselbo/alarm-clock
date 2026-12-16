import json
from typing import Any
from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.database import get_session
from app.models.setting import AppSetting

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _decode_settings(rows: list[AppSetting]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for row in rows:
        try:
            result[row.key] = json.loads(row.value)
        except json.JSONDecodeError:
            result[row.key] = row.value
    return result


@router.get("")
def get_settings(session: Session = Depends(get_session)) -> dict[str, Any]:
    rows = session.exec(select(AppSetting)).all()
    return _decode_settings(list(rows))


@router.put("")
def update_settings(
    payload: dict[str, Any],
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    for key, value in payload.items():
        encoded = json.dumps(value)
        existing = session.get(AppSetting, key)
        if existing:
            existing.value = encoded
            session.add(existing)
        else:
            session.add(AppSetting(key=key, value=encoded))
    session.commit()
    rows = session.exec(select(AppSetting)).all()
    return _decode_settings(list(rows))
