#!/usr/bin/env python3
"""Minimal WorkoutSadu home backup receiver for Raspberry Pi."""

from __future__ import annotations

import hmac
import ipaddress
import json
import os
import shutil
import threading
import time
from collections import deque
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
MIN_TOKEN_LEN = 32
# Лимиты: сервер открыт в интернет через Tailscale Funnel.
RATE_LIMIT_PER_MIN = int(os.environ.get("BACKUP_RATE_LIMIT_PER_MIN", "60"))
AUTH_FAIL_LIMIT = int(os.environ.get("BACKUP_AUTH_FAIL_LIMIT", "10"))
AUTH_FAIL_WINDOW = 15 * 60
LOCKOUT_SECONDS = int(os.environ.get("BACKUP_LOCKOUT_SECONDS", str(15 * 60)))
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


def client_key(handler: BaseHTTPRequestHandler) -> str:
    """IP клиента. За прокси (Funnel/serve → 127.0.0.1, Docker-бридж) берём
    последний адрес из X-Forwarded-For — его добавляет ближайший прокси."""
    peer = handler.client_address[0]
    try:
        trusted_peer = ipaddress.ip_address(peer).is_private or ipaddress.ip_address(peer).is_loopback
    except ValueError:
        trusted_peer = False
    forwarded = handler.headers.get("X-Forwarded-For", "")
    if trusted_peer and forwarded:
        last = forwarded.split(",")[-1].strip()
        if last:
            return last
    return peer


class Limiter:
    """Скользящее окно запросов и блокировка после неверных токенов (по IP)."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.requests: dict[str, deque[float]] = {}
        self.failures: dict[str, deque[float]] = {}
        self.locked_until: dict[str, float] = {}

    @staticmethod
    def _trim(q: deque[float], window: float, now: float) -> None:
        while q and now - q[0] > window:
            q.popleft()

    def check(self, key: str) -> int:
        """0 — можно; иначе сколько секунд ждать."""
        now = time.monotonic()
        with self.lock:
            until = self.locked_until.get(key, 0.0)
            if until > now:
                return int(until - now) + 1
            q = self.requests.setdefault(key, deque())
            self._trim(q, 60, now)
            if len(q) >= RATE_LIMIT_PER_MIN:
                return int(60 - (now - q[0])) + 1
            q.append(now)
            if len(self.requests) > 5000:  # защита памяти от перебора IP
                self.requests = {k: v for k, v in self.requests.items() if v and now - v[-1] < 60}
            return 0

    def fail(self, key: str) -> None:
        now = time.monotonic()
        with self.lock:
            q = self.failures.setdefault(key, deque())
            self._trim(q, AUTH_FAIL_WINDOW, now)
            q.append(now)
            if len(q) >= AUTH_FAIL_LIMIT:
                self.locked_until[key] = now + LOCKOUT_SECONDS
                q.clear()
                print(f"[backup] {key} locked for {LOCKOUT_SECONDS}s after {AUTH_FAIL_LIMIT} bad tokens")
            if len(self.failures) > 5000:
                self.failures = {k: v for k, v in self.failures.items() if v}
                self.locked_until = {k: t for k, t in self.locked_until.items() if t > now}

    def success(self, key: str) -> None:
        with self.lock:
            self.failures.pop(key, None)


LIMITER = Limiter()


def rate_limited(handler: BaseHTTPRequestHandler) -> bool:
    wait = LIMITER.check(client_key(handler))
    if wait:
        send_bytes(
            handler,
            429,
            json.dumps({"ok": False, "error": "Too many requests"}).encode("utf-8"),
            "application/json",
            {"Retry-After": str(wait)},
        )
        return True
    return False


def authorize(handler: BaseHTTPRequestHandler) -> bool:
    if not TOKEN:
        send_json(handler, 500, {"ok": False, "error": "BACKUP_TOKEN is not configured"})
        return False
    header = handler.headers.get("Authorization", "")
    key = client_key(handler)
    if not hmac.compare_digest(header.encode(), f"Bearer {TOKEN}".encode()):
        LIMITER.fail(key)
        send_json(handler, 401, {"ok": False, "error": "Unauthorized"})
        return False
    LIMITER.success(key)
    return True


def origin_allowed(origin: str) -> bool:
    if not origin:
        return False
    return "*" in CORS_ORIGINS or origin in CORS_ORIGINS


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
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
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
        print(f"[backup] {client_key(self)} - {fmt % args}")

    server_version = "workout-sadu-backup"
    sys_version = ""

    def do_OPTIONS(self) -> None:
        send_bytes(self, 204, b"", "text/plain")

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/health":
            send_json(self, 200, {"ok": True, "service": "workout-sadu-backup"})
            return
        if rate_limited(self):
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
        if rate_limited(self):
            return
        if not authorize(self):
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = -1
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
    if len(TOKEN) < MIN_TOKEN_LEN:
        print(
            f"[backup] WARNING: BACKUP_TOKEN короче {MIN_TOKEN_LEN} символов. "
            "Сервер доступен из интернета через Funnel — сгенерируй: openssl rand -hex 32"
        )
    ensure_dirs()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), BackupHandler)
    print(f"[backup] listening on 0.0.0.0:{PORT}, data={DATA_DIR}")
    server.serve_forever()


if __name__ == "__main__":
    main()
