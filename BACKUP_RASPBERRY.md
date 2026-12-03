# Бэкап на Raspberry Pi

JSON-бэкап уходит на домашний сервер в Docker (`raspberry-backup/`). Веб-версия
ходит на него через **Tailscale Funnel** — с любого интернета, VPN на телефоне не нужен.

## На Pi

```bash
cd raspberry-backup
cp .env.example .env
# BACKUP_TOKEN: только длинный случайный — сервер виден из интернета
openssl rand -hex 32
docker compose up -d --build
curl http://127.0.0.1:8787/health
```

- Порт контейнера: **8787**
- Файлы: `data/latest.json` и `data/archive/backup-YYYY-MM-DDTHH-MM-SS.json` (копия на каждую выгрузку, хранятся 30 дней; пустой бэкап сервер отклоняет с 400)
- В роутере закрепи постоянный IP малинки

### Funnel (доступ без VPN)

Нужны MagicDNS, HTTPS-сертификаты и атрибут `funnel` в tailnet (Tailscale попросит подтвердить при первом запуске).

```bash
sudo tailscale funnel --bg --https=8443 --set-path=/wsbackup http://127.0.0.1:8787
tailscale funnel status          # должно быть :8443/wsbackup → 127.0.0.1:8787
```

- Публичный адрес: `https://dietpi.tail73af56.ts.net:8443/wsbackup`
- Отдельный порт **8443**: Funnel открывает в интернет весь порт, поэтому остальные сервисы на `:443` (`tailscale serve`) остаются только внутри tailnet.
- Наружу виден только путь `/wsbackup`, остальное на 8443 — 404.
- Выключить: `sudo tailscale funnel --https=8443 off`
- Конфиг `--bg` переживает перезагрузку; после обновления Pi проверь `tailscale funnel status`.

### Защита сервера

- Bearer-токен (сравнение `hmac.compare_digest`); при токене короче 32 символов сервер пишет предупреждение в лог.
- CORS только для `https://saduwka.github.io` и localhost (`BACKUP_CORS_ORIGINS`).
- Лимит **60 запросов/мин** с одного IP, после **10 неверных токенов** за 15 мин — блокировка IP на **15 мин** (ответ 429 с `Retry-After`). Настраивается в `.env`.
- IP клиента берётся из `X-Forwarded-For`, только если запрос пришёл от локального прокси (Funnel/Docker).
- `/health` открыт без токена и ничего не раскрывает.

Смена токена: новый `BACKUP_TOKEN` в `.env` → `docker compose up -d` → тот же токен в веб-приложении (Настройки → Бэкап) и в iOS-приложении.

## Веб-версия (Настройки → Бэкап)

| Поле | Значение |
|------|----------|
| URL | `https://dietpi.tail73af56.ts.net:8443/wsbackup` (по умолчанию) |
| Токен | тот же, что `BACKUP_TOKEN` |

Старые адреса (`http://100.99.85.87:8787`, `https://dietpi.tail73af56.ts.net/wsbackup`) автоматически заменяются на Funnel-адрес.

## iOS-приложение (Профиль → RASPBERRY PI)

| Поле | Пример |
|------|--------|
| LAN URL | `http://192.168.10.30:8787` |
| Tailscale URL | `http://100.99.85.87:8787` или `https://dietpi.tail73af56.ts.net:8443/wsbackup` |
| Токен | тот же, что `BACKUP_TOKEN` |

1. **Авто (~03:00)** — сначала LAN, при ошибке второй URL. Есть догон при открытии приложения, если прошло >24 ч.
2. **Кнопка «Сохранить на Raspberry Pi»** — сначала LAN, при ошибке второй URL.
3. Firebase-бэкап не отключается.

## Проверка

```bash
curl https://dietpi.tail73af56.ts.net:8443/wsbackup/health
curl -H "Authorization: Bearer ТВОЙ_ТОКЕН" -o /dev/null -w "%{http_code}\n" \
  https://dietpi.tail73af56.ts.net:8443/wsbackup/latest     # 200
```

## Apple Watch

Пульс и калории приходят через команду iOS на `POST /watch` того же сервера — см. [APPLE_WATCH_SHORTCUT.md](APPLE_WATCH_SHORTCUT.md). Хранятся в `data/watch.json`.

## Откат

```bash
sudo tailscale funnel --https=8443 off
```
В веб-приложении вписать адрес `https://dietpi.tail73af56.ts.net/wsbackup` (работает только с включённым Tailscale).
