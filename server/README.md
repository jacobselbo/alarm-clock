# Alarm Clock AWS Controller (`server/`)

A lightweight local web app for your Mac to send MQTT commands to the Raspberry Pi via AWS IoT Core and upload/manage photos and sounds in Amazon S3.

## Running Locally

```bash
cd server
uv sync
uv run uvicorn main:app --host 127.0.0.1 --port 8080 --reload
```

Then open `http://127.0.0.1:8080` in your browser.

Make sure you have an active AWS CLI session first:

```bash
aws login --profile jacob
```

## Features

- **Send Message (MQTT):** Publishes a message command to `alarm-clock/commands/message` via AWS IoT Core.
- **Upload Photo or Sound to S3:** Uploads files into `photos/` or `sounds/` in your private S3 bucket (`pi-alarm-clock-media-130299713521-us-east-2`).
- **S3 Media Library:** Previews uploaded images and audio clips, lets you push an S3 photo/GIF to the Pi with one click (using a short-lived presigned URL over MQTT), or delete files from S3.
- **Dismiss Pi Display:** Publishes a dismiss command to `alarm-clock/commands/dismiss`.
