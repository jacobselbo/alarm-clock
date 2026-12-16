import asyncio
import logging
import os
import shutil
import subprocess
import time
from pathlib import Path
from typing import Optional

from app.models.command import ActiveDisplayState

logger = logging.getLogger("app.bed_shaker")

# Pin 32 on the Raspberry Pi 4 40-pin header corresponds to BCM GPIO 12 (PWM0).
DEFAULT_GPIO_PIN = 12
PWM_PERIOD_NS = 1_000_000  # 1 kHz hardware PWM
PULSE_ON_SECONDS = 0.8
PULSE_OFF_SECONDS = 0.4
RAMP_SECONDS = 15.0


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        return max(0.0, min(1.0, float(raw)))
    except ValueError:
        return default


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        return int(raw)
    except ValueError:
        return default


class BedShakerController:
    """Controls the bed shaker on Raspberry Pi GPIO 12 (Pin 32).

    Prefers Linux sysfs hardware PWM (when `dtoverlay=pwm,pin=12,func=4` is enabled),
    falls back to `pinctrl` (standard on Raspberry Pi OS Bookworm+), and degrades
    gracefully to a no-op logger on non-Pi environments (macOS/CI).
    """

    def __init__(self) -> None:
        self.gpio_pin = _env_int("BED_SHAKER_GPIO_PIN", DEFAULT_GPIO_PIN)
        self.duty_cycle = _env_float("BED_SHAKER_DUTY_CYCLE", 1.0)
        self.pulse_enabled = os.getenv("BED_SHAKER_PULSE", "true").strip().lower() != "false"

        self._pwm_dir: Optional[Path] = self._init_sysfs_pwm()
        self._pinctrl_bin: Optional[str] = None if self._pwm_dir else shutil.which("pinctrl")
        self._task: Optional[asyncio.Task] = None
        self._active = False

        if self._pwm_dir:
            logger.info("Bed shaker initialized using hardware PWM (%s) for GPIO %d", self._pwm_dir, self.gpio_pin)
        elif self._pinctrl_bin:
            logger.info("Bed shaker initialized using pinctrl on GPIO %d (Pin 32)", self.gpio_pin)
            self._write_output(False)
        else:
            logger.info("Bed shaker running in no-op mode (no Pi GPIO hardware detected)")

    def _init_sysfs_pwm(self) -> Optional[Path]:
        """Try to initialize channel 0 on the Pi's hardware PWM chip (GPIO 12 = PWM0)."""
        pwm_root = Path("/sys/class/pwm")
        if not pwm_root.is_dir():
            return None

        for chip in sorted(pwm_root.glob("pwmchip*")):
            pwm0 = chip / "pwm0"
            try:
                if not pwm0.exists():
                    (chip / "export").write_text("0")
                if not pwm0.exists():
                    continue
                (pwm0 / "duty_cycle").write_text("0")
                (pwm0 / "period").write_text(str(PWM_PERIOD_NS))
                (pwm0 / "enable").write_text("1")
                return pwm0
            except OSError:
                continue
        return None

    def _write_output(self, on: bool, scale: float = 1.0) -> None:
        duty = (self.duty_cycle * max(0.0, min(1.0, scale))) if on else 0.0
        if self._pwm_dir is not None:
            try:
                duty_ns = int(PWM_PERIOD_NS * duty)
                (self._pwm_dir / "duty_cycle").write_text(str(duty_ns))
                return
            except OSError as exc:
                logger.warning("Failed to write sysfs PWM duty cycle: %s", exc)

        if self._pinctrl_bin is not None:
            level = "dh" if on else "dl"
            try:
                subprocess.run(
                    [self._pinctrl_bin, "set", str(self.gpio_pin), "op", level],
                    check=True,
                    capture_output=True,
                    timeout=2,
                )
            except Exception as exc:
                logger.warning("Failed to set GPIO %d via pinctrl: %s", self.gpio_pin, exc)

    async def _pulse_loop(self) -> None:
        started_at = time.monotonic()
        try:
            # Brief 2s head start for gentle audio ramp before shaking begins
            await asyncio.sleep(2.0)
            while self._active:
                elapsed = max(0.0, time.monotonic() - started_at - 2.0)
                progress = min(1.0, elapsed / RAMP_SECONDS)
                # Ramp PWM intensity from 35% -> 100%, and digital pulse duty from gentle -> full
                pwm_scale = 0.35 + 0.65 * progress
                on_time = 0.25 + (PULSE_ON_SECONDS - 0.25) * progress
                off_time = 0.9 - (0.9 - PULSE_OFF_SECONDS) * progress

                self._write_output(True, scale=pwm_scale)
                await asyncio.sleep(on_time)
                if not self._active:
                    break
                if self.pulse_enabled:
                    self._write_output(False)
                    await asyncio.sleep(off_time)
        except asyncio.CancelledError:
            pass
        finally:
            self._write_output(False)

    def start(self) -> None:
        if self._active:
            return
        self._active = True
        logger.info("Bed shaker ON (GPIO %d)", self.gpio_pin)
        try:
            loop = asyncio.get_running_loop()
            self._task = loop.create_task(self._pulse_loop())
        except RuntimeError:
            # Fallback if called outside a running event loop
            self._write_output(True)

    def stop(self) -> None:
        if not self._active and self._task is None:
            return
        self._active = False
        if self._task is not None:
            self._task.cancel()
            self._task = None
        self._write_output(False)
        logger.info("Bed shaker OFF (GPIO %d)", self.gpio_pin)

    def cleanup(self) -> None:
        self.stop()
        if self._pwm_dir is not None:
            try:
                (self._pwm_dir / "enable").write_text("0")
            except OSError:
                pass


_controller: Optional[BedShakerController] = None


def get_bed_shaker() -> BedShakerController:
    global _controller
    if _controller is None:
        _controller = BedShakerController()
    return _controller


def sync_bed_shaker_for_display(state: ActiveDisplayState) -> None:
    """Turn the bed shaker on when an alarm with bed_shaker=True is active, else off."""
    should_shake = bool(
        state.type == "alarm" and state.alarm is not None and state.alarm.bed_shaker
    )
    controller = get_bed_shaker()
    if should_shake:
        controller.start()
    else:
        controller.stop()


def cleanup_bed_shaker() -> None:
    if _controller is not None:
        _controller.cleanup()
