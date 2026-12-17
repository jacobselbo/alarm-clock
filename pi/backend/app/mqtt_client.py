import json
import logging
import os
from datetime import datetime
from typing import Literal, Optional

from paho.mqtt.client import Client
import paho.mqtt.client as mqtt
from pydantic import BaseModel
from sqlmodel import Session

from app.database import engine
from app.models.command import ActiveDisplayState, MediaCommand, MessageCommand, SoundCommand
from app.models.setting import AppSetting
from app.state import apply_sound_command, queue_message_command, set_active_display

logger = logging.getLogger("app.mqtt")


class MqttStatus(BaseModel):
    connected: bool = False
    status: Literal["unconfigured", "connecting", "connected", "disconnected", "error"] = "unconfigured"
    endpoint: Optional[str] = None
    last_error: Optional[str] = None
    last_message_at: Optional[str] = None


_mqtt_status = MqttStatus()
_mqtt_client: Optional[mqtt.Client] = None


def get_mqtt_status() -> MqttStatus:
    return _mqtt_status


def _handle_command_payload(topic: str, payload_bytes: bytes) -> None:
    global _mqtt_status
    try:
        data = json.loads(payload_bytes.decode("utf-8"))
    except Exception as exc:
        logger.warning("Invalid JSON on MQTT topic %s: %s", topic, exc)
        return

    if not isinstance(data, dict):
        return

    _mqtt_status = _mqtt_status.model_copy(
        update={"last_message_at": datetime.now().isoformat()}
    )

    action = data.get("type")
    if topic.endswith("/message") or action == "message":
        cmd = MessageCommand.model_validate(data)
        if cmd.mode == "after_next_alarm":
            queue_message_command(cmd)
        else:
            set_active_display(
                ActiveDisplayState(
                    type="message",
                    message=cmd,
                )
            )
            if cmd.after_dismiss_audio_url and cmd.audio_timing == "during_message":
                apply_sound_command(
                    SoundCommand(url=cmd.after_dismiss_audio_url, mode="play_now")
                )
    elif topic.endswith("/media") or action == "media":
        cmd = MediaCommand.model_validate(data)
        set_active_display(
            ActiveDisplayState(
                type="media",
                media=cmd,
            )
        )
    elif topic.endswith("/sound") or action == "sound":
        cmd = SoundCommand.model_validate(data)
        apply_sound_command(cmd)
    elif topic.endswith("/dismiss") or action == "dismiss":
        set_active_display(ActiveDisplayState(type="clock"))
    elif topic.endswith("/reunion-dates") or action == "reunion_dates":
        raw_dates = data.get("dates")
        if isinstance(raw_dates, list):
            cleaned = [str(d).strip() for d in raw_dates if isinstance(d, str) and d.strip()]
            with Session(engine) as session:
                encoded = json.dumps(cleaned)
                existing = session.get(AppSetting, "reunionDates")
                if existing:
                    existing.value = encoded
                    session.add(existing)
                else:
                    session.add(AppSetting(key="reunionDates", value=encoded))
                session.commit()
            logger.info("Updated reunionDates via MQTT: %s", cleaned)


def start_mqtt_client() -> None:
    global _mqtt_client, _mqtt_status

    endpoint = os.getenv("AWS_MQTT_ENDPOINT", "").strip()
    if not endpoint:
        _mqtt_status = MqttStatus(connected=False, status="unconfigured")
        logger.info("AWS_MQTT_ENDPOINT not set; skipping MQTT connection.")
        return

    port = int(os.getenv("AWS_MQTT_PORT", "8883"))
    client_id = os.getenv("AWS_MQTT_CLIENT_ID", "pi-alarm-clock").strip() or "pi-alarm-clock"
    topic_prefix = os.getenv("AWS_MQTT_TOPIC_PREFIX", "alarm-clock").strip().strip("/")
    ca_cert = os.getenv("AWS_MQTT_CA_CERT", "").strip() or None
    cert_file = os.getenv("AWS_MQTT_CERT_FILE", "").strip() or None
    key_file = os.getenv("AWS_MQTT_KEY_FILE", "").strip() or None
    username = os.getenv("AWS_MQTT_USERNAME", "").strip() or None
    password = os.getenv("AWS_MQTT_PASSWORD", "").strip() or None

    command_topic = f"{topic_prefix}/commands/#"
    base_command_topic = f"{topic_prefix}/commands"

    _mqtt_status = MqttStatus(
        connected=False,
        status="connecting",
        endpoint=endpoint,
    )

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=client_id,
    )
    client.reconnect_delay_set(min_delay=2, max_delay=60)

    if username:
        client.username_pw_set(username, password)

    if port == 8883 or ca_cert or cert_file or key_file:
        client.tls_set(ca_certs=ca_cert, certfile=cert_file, keyfile=key_file)

    def on_connect(client_obj, userdata, flags, reason_code, properties):
        global _mqtt_status
        if reason_code == 0 or not getattr(reason_code, "is_failure", False):
            _mqtt_status = _mqtt_status.model_copy(
                update={"connected": True, "status": "connected", "last_error": None}
            )
            client_obj.subscribe(command_topic, qos=1)
            client_obj.subscribe(base_command_topic, qos=1)
            logger.info("Connected to AWS MQTT at %s:%s", endpoint, port)
            publish_pi_status()
        else:
            _mqtt_status = _mqtt_status.model_copy(
                update={
                    "connected": False,
                    "status": "error",
                    "last_error": str(reason_code),
                }
            )
            logger.warning("AWS MQTT connection failed: %s", reason_code)

    def on_disconnect(client_obj, userdata, disconnect_flags, reason_code, properties):
        global _mqtt_status
        _mqtt_status = _mqtt_status.model_copy(
            update={
                "connected": False,
                "status": "disconnected",
                "last_error": None if reason_code == 0 else str(reason_code),
            }
        )
        logger.info("Disconnected from AWS MQTT: %s", reason_code)

    def on_message(client_obj, userdata, msg):
        try:
            _handle_command_payload(msg.topic, msg.payload)
        except Exception as exc:
            logger.warning("Failed to handle MQTT message on %s: %s", msg.topic, exc)

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message

    try:
        client.connect_async(endpoint, port=port, keepalive=60)
        client.loop_start()
        _mqtt_client = client
    except Exception as exc:
        _mqtt_status = MqttStatus(
            connected=False,
            status="error",
            endpoint=endpoint,
            last_error=str(exc),
        )
        logger.error("Failed to start AWS MQTT client: %s", exc)


def stop_mqtt_client() -> None:
    global _mqtt_client
    if _mqtt_client is not None:
        try:
            _mqtt_client.loop_stop()
            _mqtt_client.disconnect()
        except Exception:
            pass
        _mqtt_client = None


def publish_pi_status() -> None:
    """Publish a retained Pi status snapshot to `{topic_prefix}/status` for server/."""
    if _mqtt_client is None or not _mqtt_status.connected:
        return
    try:
        from app.routers.status import get_status

        topic_prefix = os.getenv("AWS_MQTT_TOPIC_PREFIX", "alarm-clock").strip().strip("/")
        status_payload = get_status()
        serialized = json.dumps(
            status_payload,
            default=lambda o: o.model_dump() if hasattr(o, "model_dump") else str(o),
        )
        _mqtt_client.publish(f"{topic_prefix}/status", serialized, qos=1, retain=True)
    except Exception as exc:
        logger.debug("Failed to publish Pi status to MQTT: %s", exc)


def publish_heart_message(message: str, sent_at: str) -> bool:
    """Publish a heart message to `{topic_prefix}/heart` for server/."""
    if _mqtt_client is None or not _mqtt_status.connected:
        return False
    try:
        topic_prefix = os.getenv("AWS_MQTT_TOPIC_PREFIX", "alarm-clock").strip().strip("/")
        payload = json.dumps({"message": message, "sent_at": sent_at})
        info = _mqtt_client.publish(f"{topic_prefix}/heart", payload, qos=1, retain=True)
        return info.rc == mqtt.MQTT_ERR_SUCCESS
    except Exception as exc:
        logger.warning("Failed to publish heart message to MQTT: %s", exc)
        return False
