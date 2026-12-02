#!/usr/bin/env python3
"""Minimal WorkoutSadu home backup receiver for Raspberry Pi."""

from __future__ import annotations

import hmac
import json
import os
import shutil
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

DATA_DIR = Path(os.environ.get("BACKUP_DATA_DIR", "/data"))
ARCHIVE_DIR = DATA_DIR / "archive"
TOKEN = os.environ.get("BACKUP_TOKEN", "").strip()
PORT = int(os.environ.get("BACKUP_PORT", "8787"))
RETENTION_DAYS = int(os.environ.get("BACKUP_RETENTION_DAYS", "30"))
MAX_BODY = 20 * 1024 * 1024
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "BACKUP_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://saduwka.github.io",
    ).split(",")
    if o.strip()
]


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)


DATA_SECTIONS = (
    "exercises",
    "workouts",
    "templates",
    "financeAccounts",
    "financeTransactions",
    "habits",
    "habitEntries",
    "todos",
    "weeklyGoals",
    "bodyProfiles",
    "mealEntries",
)


def is_effectively_empty(payload: dict) -> bool:
    return not any(isinstance(payload.get(k), list) and payload.get(k) for k in DATA_SECTIONS)


def prune_archives() -> None:
    cutoff = date.today().toordinal() - RETENTION_DAYS
    for path in ARCHIVE_DIR.glob("backup-*.json"):
        stem = path.stem
        try:
            # backup-YYYY-MM-DD.json (старый формат) и backup-YYYY-MM-DDTHH-MM-SS.json
            d = date.fromisoformat(stem.removeprefix("backup-")[:10])
        except ValueError:
            continue
        if d.toordinal() < cutoff:
            path.unlink(missing_ok=True)


def authorize(handler: BaseHTTPRequestHandler) -> bool:
    if not TOKEN:
        send_json(handler, 500, {"ok": False, "error": "BACKUP_TOKEN is not configured"})
        return False
    header = handler.headers.get("Authorization", "")
    if not hmac.compare_digest(header.encode(), f"Bearer {TOKEN}".encode()):
        send_json(handler, 401, {"ok": False, "error": "Unauthorized"})
        return False
    return True


def origin_allowed(origin: str) -> bool:
    if not origin:
        return False
    if "*" in CORS_ORIGINS or origin in CORS_ORIGINS:
        return True
    return origin.endswith(".github.io")


def cors_headers(handler: BaseHTTPRequestHandler) -> dict[str, str]:
    origin = handler.headers.get("Origin", "")
    headers: dict[str, str] = {
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Max-Age": "86400",
    }
    if origin_allowed(origin):
        headers["Access-Control-Allow-Origin"] = origin if origin else "*"
        headers["Vary"] = "Origin"
    return headers


def send_bytes(
    handler: BaseHTTPRequestHandler,
    code: int,
    body: bytes,
    content_type: str,
    extra: dict[str, str] | None = None,
) -> None:
    handler.send_response(code)
    handler.send_header("Content-Type", content_type)
    handler.send_header("Content-Length", str(len(body)))
    for key, value in cors_headers(handler).items():
        handler.send_header(key, value)
    if extra:
        for key, value in extra.items():
            handler.send_header(key, value)
    handler.end_headers()
    handler.wfile.write(body)


def send_json(handler: BaseHTTPRequestHandler, code: int, payload: dict) -> None:
    body = json.dumps(payload).encode("utf-8")
    send_bytes(handler, code, body, "application/json")


class BackupHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        print(f"[backup] {self.address_string()} - {fmt % args}")

    def do_OPTIONS(self) -> None:
        send_bytes(self, 204, b"", "text/plain")

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/health":
            send_json(self, 200, {"ok": True, "service": "workout-sadu-backup"})
            return
        if path == "/latest":
            if not authorize(self):
                return
            latest = DATA_DIR / "latest.json"
            if not latest.exists():
                send_json(self, 404, {"ok": False, "error": "No backup yet"})
                return
            raw = latest.read_bytes()
            send_bytes(self, 200, raw, "application/json")
            return
        send_json(self, 404, {"ok": False, "error": "Not found"})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path != "/backup":
            send_json(self, 404, {"ok": False, "error": "Not found"})
            return
        if not authorize(self):
            return

        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY:
            send_json(self, 400, {"ok": False, "error": "Invalid Content-Length"})
            return

        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            send_json(self, 400, {"ok": False, "error": "Body must be valid JSON"})
            return

        if not isinstance(payload, dict):
            send_json(self, 400, {"ok": False, "error": "JSON root must be an object"})
            return

        if is_effectively_empty(payload):
            # Не даём пустому клиенту (новый браузер, сброшенное приложение) затереть бэкап.
            send_json(self, 400, {"ok": False, "error": "Empty backup rejected"})
            return

        ensure_dirs()
        latest = DATA_DIR / "latest.json"
        tmp = DATA_DIR / "latest.json.tmp"
        tmp.write_bytes(raw)
        tmp.replace(latest)

        stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
        archive = ARCHIVE_DIR / f"backup-{stamp}.json"
        shutil.copy2(latest, archive)
        prune_archives()

        send_json(
            self,
            200,
            {
                "ok": True,
                "saved": "latest.json",
                "archive": archive.name,
                "bytes": length,
                "receivedAt": datetime.now(timezone.utc).isoformat(),
            },
        )


def main() -> None:
    if not TOKEN:
        raise SystemExit("BACKUP_TOKEN env var is required")
    ensure_dirs()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), BackupHandler)
    print(f"[backup] listening on 0.0.0.0:{PORT}, data={DATA_DIR}")
    server.serve_forever()


if __name__ == "__main__":
    main()
