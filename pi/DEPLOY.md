# Raspberry Pi 4 Deployment Guide (Headless x64 + Minimal Kiosk)

This guide walks through deploying the **Raspberry Pi Alarm Clock** onto a **Raspberry Pi 4** running **Raspberry Pi OS Lite (64-bit / headless)** with:
- A **minimal fullscreen Chromium kiosk** on an attached HDMI display
- **HDMI display audio** for alarm sounds and remote sound commands
- **GitHub Releases** auto-deployment via [`pi/scripts/update.sh`](scripts/update.sh)
- **AWS IoT Core (MQTT) & S3** photo/command integration

---

## 1. Prerequisites & Initial Pi Setup

1. **Flash Raspberry Pi OS Lite (64-bit)** using Raspberry Pi Imager:
   - Enable **SSH** and configure **Wi-Fi** (or use Ethernet) in the Imager OS Customization settings.
   - Set a username (this guide assumes `pi`; adjust paths if you use another username) and hostname (e.g. `alarm-clock`).
2. **SSH into the Pi** and update the OS:
   ```bash
   ssh pi@alarm-clock.local
   sudo apt update && sudo apt full-upgrade -y
   sudo reboot
   ```
3. **Set your local timezone** (critical — the backend uses `datetime.now()` for alarm scheduling):
   ```bash
   sudo timedatectl set-timezone America/New_York   # replace with your timezone
   timedatectl status                               # verify NTP synchronized: yes
   ```

---

## 2. Install System Dependencies (Python, `uv`, Audio, Minimal Kiosk)

Because Raspberry Pi OS Lite is headless, it does not include a display server, browser, or audio stack by default.

### A. Core tools & `uv` (for the FastAPI backend)
```bash
sudo apt install -y curl git tar ca-certificates
curl -LsSf https://astral.sh/uv/install.sh | sh
source ~/.local/bin/env
```
Verify `uv` is available:
```bash
uv --version
```

### B. HDMI Audio Stack (PipeWire + ALSA)
```bash
sudo apt install -y pipewire pipewire-audio wireplumber pipewire-pulse alsa-utils
```
Configure audio output to **HDMI**:
1. Run `sudo raspi-config` → **System Options** → **Audio** → select **HDMI** (e.g. `vc4-hdmi-0` or `HDMI 1`).
2. If your HDMI monitor/TV doesn't receive audio, ensure `/boot/firmware/config.txt` has `hdmi_drive=2` (forces HDMI mode with audio instead of DVI).
3. Test HDMI audio from the CLI:
   ```bash
   speaker-test -t wav -c 2 -l 1
   ```
   If muted or quiet, run `alsamixer` (press `M` to unmute, arrow keys to raise volume) or `wpctl set-volume @DEFAULT_AUDIO_SINK@ 0.8`.

### C. Minimal Wayland Kiosk (`cage` + `chromium`)
Install `cage` (a single-application Wayland kiosk compositor) and Chromium without a full desktop environment:
```bash
sudo apt install -y --no-install-recommends cage chromium xwayland
```
*(Note: On older Raspberry Pi OS releases the package is `chromium-browser` instead of `chromium`.)*

---

## 3. Publish a Release on GitHub

The repository already includes [`.github/workflows/release.yml`](../.github/workflows/release.yml), which builds the React frontend (`pi/frontend`), bundles it into `backend/static/`, packages `backend/` + `scripts/`, and publishes `alarm-clock-pi.tar.gz` + `SHA256SUMS` to GitHub Releases.

Trigger a release from your dev machine (or via the GitHub Actions **Run workflow** button):
```bash
git tag v0.1.0
git push origin v0.1.0
```
Wait for the **Release Pi Bundle** GitHub Action to finish before running the installer on the Pi.

---

## 4. Install the App on the Raspberry Pi

1. **Create the install directory and download `update.sh`**:
   ```bash
   mkdir -p ~/alarm-clock-pi/scripts ~/alarm-clock-pi/backend/certs ~/alarm-clock-pi/backend/data
   curl -fsSL https://raw.githubusercontent.com/<owner>/<repo>/main/pi/scripts/update.sh \
     -o ~/alarm-clock-pi/scripts/update.sh
   chmod +x ~/alarm-clock-pi/scripts/update.sh
   ```
   *(If your GitHub repository is **private**, export `GITHUB_TOKEN=<your-pat>` before running `curl` and `update.sh`.)*

2. **Copy your AWS IoT Core certificates & `.env` to the Pi**:
   The release tarball intentionally excludes `.env` and `certs/`. From your Mac:
   ```bash
   scp pi/backend/.env pi@alarm-clock.local:~/alarm-clock-pi/backend/.env
   scp pi/backend/certs/* pi@alarm-clock.local:~/alarm-clock-pi/backend/certs/
   ```
   Verify `~/alarm-clock-pi/backend/.env` has your real values for:
   - `AWS_REGION`
   - `AWS_MQTT_ENDPOINT`, `AWS_MQTT_PORT=8883`, `AWS_MQTT_CLIENT_ID`, `AWS_MQTT_TOPIC_PREFIX`
   - `AWS_MQTT_CA_CERT=./certs/AmazonRootCA1.pem`
   - `AWS_MQTT_CERT_FILE=./certs/device-certificate.pem.crt`
   - `AWS_MQTT_KEY_FILE=./certs/device-private.pem.key`
   - `AWS_IOT_CREDENTIALS_ENDPOINT`, `AWS_IOT_ROLE_ALIAS`, `AWS_S3_BUCKET`

   Lock down certificate permissions on the Pi:
   ```bash
   chmod 600 ~/alarm-clock-pi/backend/.env ~/alarm-clock-pi/backend/certs/*.key
   ```

3. **Run `update.sh` for the initial install**:
   ```bash
   ~/alarm-clock-pi/scripts/update.sh -r <owner>/<repo>
   ```
   This downloads `alarm-clock-pi.tar.gz`, verifies `SHA256SUMS`, installs into `~/alarm-clock-pi`, runs `uv sync --frozen`, and starts the backend on port `8000`.
   Stop the temporary background process once you verify it works (`kill $(cat ~/alarm-clock-pi/alarm-clock.pid)`), so `systemd` can manage it cleanly in the next step.

---

## 5. Run the Backend as a `systemd` Service

Create `/etc/systemd/system/alarm-clock.service`:

```bash
sudo tee /etc/systemd/system/alarm-clock.service > /dev/null <<'EOF'
[Unit]
Description=Raspberry Pi Alarm Clock Backend
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=pi
WorkingDirectory=/home/pi/alarm-clock-pi/backend
Environment="PATH=/home/pi/.local/bin:/usr/local/bin:/usr/bin:/bin"
ExecStart=/home/pi/.local/bin/uv run uvicorn main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
```

> **Important:** `WorkingDirectory` MUST be `/home/pi/alarm-clock-pi/backend` so that relative paths in `.env` (`./certs/...`) and `database.py` (`data/alarm_clock.db`) resolve correctly.

Enable and start the service:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now alarm-clock
sudo systemctl status alarm-clock
```

Verify the API and AWS MQTT connection:
```bash
curl -s http://localhost:8000/api/health | python3 -m json.tool
```

---

## 6. Configure Auto-Login & Chromium Kiosk on Boot

1. **Enable console auto-login** on `tty1`:
   ```bash
   sudo raspi-config
   ```
   Go to **System Options** → **Boot / Auto Login** → **Console Autologin**.

2. **Disable screen blanking** (so the clock stays visible 24/7):
   In `sudo raspi-config` → **Display Options** → **Screen Blanking** → **No**.

3. **Verify the bundled kiosk launcher script** (`~/alarm-clock-pi/scripts/kiosk.sh`, included automatically in the release bundle from [`pi/scripts/kiosk.sh`](scripts/kiosk.sh)):
   - Waits up to 30 seconds for `http://127.0.0.1:8000/api/health` to respond.
   - Launches `cage -s -- chromium --kiosk ... --autoplay-policy=no-user-gesture-required http://127.0.0.1:8000`.
   > **Why `--autoplay-policy=no-user-gesture-required`?** The frontend plays alarm and remote sounds using `HTMLAudioElement` (`pi/frontend/src/utils/audio.ts`). Without this flag, Chromium blocks audio playback after boot until someone touches the screen.

4. **Auto-start the kiosk on `tty1` login** by adding this to `~/.bash_profile`:
   ```bash
   cat <<'EOF' >> ~/.bash_profile

   if [[ -z "${DISPLAY:-}" && -z "${WAYLAND_DISPLAY:-}" && "$(tty)" == "/dev/tty1" ]]; then
     exec ~/alarm-clock-pi/scripts/kiosk.sh
   fi
   EOF
   ```

5. **Reboot and verify**:
   ```bash
   sudo reboot
   ```
   The Pi should boot directly into the fullscreen alarm clock UI on your HDMI display.

---

## 7. Automatic Updates with `update.sh`

Because `update.sh -s alarm-clock` runs `sudo systemctl restart alarm-clock`, allow passwordless restart for just that service if running from cron as `pi`:

```bash
echo "pi ALL=(ALL) NOPASSWD: /bin/systemctl restart alarm-clock" | sudo tee /etc/sudoers.d/alarm-clock-restart
sudo chmod 440 /etc/sudoers.d/alarm-clock-restart
```

Add a cron job (`crontab -e`) to check for new GitHub Releases every hour:
```cron
0 * * * * /home/pi/.local/bin/uv --version >/dev/null 2>&1 && PATH="/home/pi/.local/bin:$PATH" /home/pi/alarm-clock-pi/scripts/update.sh -r <owner>/<repo> -s alarm-clock >> /home/pi/alarm-clock-pi/update.log 2>&1
```
*(If your repo is private, add `GITHUB_TOKEN=<your-pat>` before the command in crontab.)*

---

## 8. Bed Shaker Hardware Setup (GPIO 12 / Pin 32)

The backend (`pi/backend/app/bed_shaker.py`) automatically drives the bed shaker whenever an active alarm has `bed_shaker: true` (including Debug Area tests) and turns it off on dismiss, snooze, 5-minute timeout, or service shutdown.

1. **Wiring (3-pin JST-PH / Dupont to Pi 4 GPIO header):**
   - **Red (`V+`)** → **Pin 2** (`5V`)
   - **Black (`GND`)** → **Pin 6** (`GND`)
   - **White/Yellow (`In`)** → **Pin 32** (`GPIO 12`)

2. **Grant GPIO permissions to your user:**
   ```bash
   sudo usermod -aG gpio "$USER"
   ```
   *(Reboot or log out and back in for group membership to take effect.)*

3. **Optional — Enable 3.3V Hardware PWM on GPIO 12:**
   By default, the backend uses `pinctrl` (pre-installed on Raspberry Pi OS) to toggle GPIO 12. To use true hardware PWM (and allow duty-cycle dimming via `BED_SHAKER_DUTY_CYCLE=0.0..1.0` in `.env`), add this line to `/boot/firmware/config.txt` and reboot:
   ```ini
   dtoverlay=pwm,pin=12,func=4
   ```
   Optional `.env` overrides:
   - `BED_SHAKER_GPIO_PIN=12` (default `12`)
   - `BED_SHAKER_DUTY_CYCLE=1.0` (`0.0`–`1.0`, applies to hardware PWM)
   - `BED_SHAKER_PULSE=true` (`true` = 0.8s on / 0.4s off pulse, `false` = continuous)

---

## 9. Troubleshooting

| Symptom | Check / Fix |
| :--- | :--- |
| **No alarm sound on HDMI** | Run `speaker-test -t wav -c 2 -l 1`, check `raspi-config` Audio → HDMI, verify `--autoplay-policy=no-user-gesture-required` is in `kiosk.sh`. |
| **MQTT status is `unconfigured` or `error`** | Check `journalctl -u alarm-clock -n 50` and verify `WorkingDirectory` + `.env` + `certs/` permissions. |
| **Kiosk shows "Unable to connect"** | Check `sudo systemctl status alarm-clock` and `curl http://localhost:8000/api/health`. |
| **Wrong alarm trigger time** | Run `timedatectl status` and set the correct local timezone. |
