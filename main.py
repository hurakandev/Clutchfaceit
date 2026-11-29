"""CLUTCH.GG Telegram bot.

Два режима работы:

* integrated (задан ``BACKEND_INTERNAL_URL``) — бот работает транспортом платформы:
  апдейты Telegram уходят в закрытый внутренний API (``/api/v1/bot/update``),
  а исходящие сообщения забираются из outbox (``/api/v1/bot/outbox``) и отправляются в Telegram.
* standalone (без ``BACKEND_INTERNAL_URL``) — минимальная транспортная версия из архива:
  только ``/start``, ``/help``, ``/contact`` и проверки состояния.

Переменные окружения:

* ``TELEGRAM_BOT_TOKEN`` — токен от @BotFather (обязательно)
* ``BACKEND_INTERNAL_URL`` — адрес платформы, например ``http://127.0.0.1:8787``
* ``BOT_SERVICE_KEY`` — сервисный ключ внутреннего API (``BOT_SERVICE_KEY`` на стороне API)
* ``BOT_WEBAPP_URL`` — ссылка на мини-приложение для кнопки «Открыть CLUTCH.GG»
  (Telegram запускает мини-приложения только по HTTPS)
* ``SUPPORT_URL``, ``BOT_NAME``, ``LOG_LEVEL``, ``PORT``/``SERVER_PORT``
* ``BOT_PORT`` — порт HTTP-проверок бота (приоритетнее ``PORT``, чтобы не занять порт API)

Локальные команды (``/app``, ``/help``, ``/diag``, ``/contact``) бот обрабатывает сам,
остальные апдейты уходят в платформу.
"""

from __future__ import annotations

import asyncio
import logging
import os
import signal
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI

# .env из корня проекта или рядом с main.py (не перезаписывает переменные окружения хостинга).
try:
    from dotenv import load_dotenv

    for _candidate in (
        Path(__file__).resolve().parent / ".env",
        Path(__file__).resolve().parent.parent / ".env",
    ):
        if _candidate.exists():
            load_dotenv(_candidate, override=False)
except Exception:  # pragma: no cover - python-dotenv может отсутствовать
    pass

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
BACKEND_URL = os.getenv("BACKEND_INTERNAL_URL", "").strip().rstrip("/")
SERVICE_KEY = os.getenv("BOT_SERVICE_KEY", "").strip()
WEBAPP_URL = os.getenv("BOT_WEBAPP_URL", "").strip()
SUPPORT_URL = os.getenv("SUPPORT_URL", "").strip()
BOT_NAME = os.getenv("BOT_NAME", "CLUTCH.GG").strip() or "CLUTCH.GG"
LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
PORT = int(os.getenv("BOT_PORT", os.getenv("SERVER_PORT", os.getenv("PORT", "8000"))))
OUTBOX_INTERVAL_SECONDS = float(os.getenv("BOT_OUTBOX_INTERVAL", "1.0"))

INTEGRATED = bool(BACKEND_URL)

# Команды бота: публикуются в меню Telegram при старте.
COMMANDS: list[tuple[str, str]] = [
    ("app", "Открыть CLUTCH.GG"),
    ("start", "Начать работу"),
    ("help", "Список команд"),
    ("diag", "Состояние связи"),
    ("myid", "Ваш Telegram ID"),
    ("contact", "Связаться с поддержкой"),
]
# Команды, которые транспорт обрабатывает сам и не отдаёт платформе.
LOCAL_COMMANDS = {"app", "help", "diag", "myid", "contact"}

logging.basicConfig(level=LOG_LEVEL, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("clutch.telegram.bot")
# httpx логирует полный URL запроса, а в нём токен бота — секрет в логи не пишем.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

_http: httpx.AsyncClient | None = None
_tasks: list[asyncio.Task[None]] = []


def command_name(text: str) -> str | None:
    """Извлекает slash-команду, игнорируя суффикс @botname."""
    first = text.strip().split(maxsplit=1)[0] if text.strip() else ""
    if not first.startswith("/"):
        return None
    return first[1:].split("@", maxsplit=1)[0].lower()


def command_reply(command: str, chat_id: int | None = None) -> str:
    if command == "start":
        return (
            f"Добро пожаловать в {BOT_NAME}!\n\n"
            "Бот подключён к платформе: сюда приходят приглашения матчей, veto, коды комнат и результаты.\n"
            "Приложение открывается кнопкой ниже или командой /app.\n"
            "Используйте /help, чтобы посмотреть команды."
        )
    if command == "help":
        return (
            "Доступные команды:\n"
            "/app — открыть приложение CLUTCH.GG\n"
            "/start — начать работу и подключить аккаунт\n"
            "/help — список команд\n"
            "/diag — состояние связи с платформой\n"
            "/myid — ваш Telegram ID (нужен для ADMIN_IDS/OWNER_IDS)\n"
            "/contact — контакты поддержки"
        )
    if command == "myid":
        if chat_id is None:
            return "Telegram ID недоступен."
        return (
            f"Ваш Telegram ID: <code>{chat_id}</code>\n\n"
            "Этот ID используйте в переменных ADMIN_IDS / OWNER_IDS на стороне API."
        )
    if command == "contact":
        if SUPPORT_URL:
            return f"Связаться с поддержкой: {SUPPORT_URL}"
        return "Контакты поддержки пока не настроены."
    if command == "diag":
        return diagnostics()
    if command == "app":
        if not WEBAPP_URL:
            return (
                "Приложение ещё не подключено: на хостинге не задана переменная "
                "BOT_WEBAPP_URL (нужен адрес вида https://…)."
            )
        if not WEBAPP_URL.lower().startswith("https://"):
            return (
                "Приложение не откроется: BOT_WEBAPP_URL должен начинаться с https:// "
                "(Telegram не запускает мини-приложения по http)."
            )
        return "🚀 CLUTCH.GG — матчмейкинг, рейтинг, турниры и профиль. Открыть приложение:"
    return "Неизвестная команда. Используйте /help."


def diagnostics() -> str:
    backend = BACKEND_URL or "не задан (standalone-режим)"
    webapp = WEBAPP_URL or "не задан"
    return (
        f"{BOT_NAME} · диагностика\n"
        f"режим: {'integrated' if INTEGRATED else 'standalone'}\n"
        f"backend: {backend}\n"
        f"Mini App: {webapp}\n"
        f"токен: {'задан' if BOT_TOKEN else 'НЕ задан'}\n"
        f"команды: {', '.join('/' + name for name, _ in COMMANDS)}"
    )


async def telegram_api(method: str, payload: dict[str, Any]) -> Any:
    if _http is None:
        raise RuntimeError("Telegram HTTP client is not initialized")
    response = await _http.post(f"https://api.telegram.org/bot{BOT_TOKEN}/{method}", json=payload)
    response.raise_for_status()
    body = response.json()
    if not body.get("ok"):
        description = str(body.get("description", "Telegram API error"))[:200]
        raise RuntimeError(f"Telegram API {method} failed: {description}")
    return body.get("result")


async def backend_api(method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
    if _http is None:
        raise RuntimeError("HTTP client is not initialized")
    headers = {"x-service-key": SERVICE_KEY} if SERVICE_KEY else {}
    response = await _http.request(
        method,
        f"{BACKEND_URL}/api/v1{path}",
        json=payload,
        headers=headers,
    )
    response.raise_for_status()
    return response.json() if response.content else {}


def webapp_button(text: str, url: str) -> dict[str, Any]:
    """Кнопка запуска Mini App. Telegram принимает web_app только для HTTPS."""
    if url.lower().startswith("https://"):
        return {"text": text, "web_app": {"url": url}}
    return {"text": text, "url": url}


def menu_button_payload(url: str) -> dict[str, Any] | None:
    """Кнопка Mini App рядом с полем ввода (setChatMenuButton)."""
    if not url:
        return None
    if url.lower().startswith("https://"):
        return {"type": "web_app", "text": BOT_NAME[:16] or "CLUTCH.GG", "web_app": {"url": url}}
    return {"type": "default"}


def keyboard_for(buttons: list[list[dict[str, str]]]) -> dict[str, Any] | None:
    rows: list[list[dict[str, Any]]] = []
    for row in buttons or []:
        keyboard_row: list[dict[str, Any]] = []
        for button in row:
            action = str(button.get("action", ""))
            text = str(button.get("text", "—"))
            if action.startswith("web_app:"):
                keyboard_row.append(webapp_button(text, action[len("web_app:") :]))
            elif action.startswith("url:"):
                keyboard_row.append({"text": text, "url": action[4:]})
            elif action == "open" and WEBAPP_URL:
                keyboard_row.append(webapp_button(text, WEBAPP_URL))
            else:
                keyboard_row.append({"text": text, "callback_data": action[:64]})
        if keyboard_row:
            rows.append(keyboard_row)
    return {"inline_keyboard": rows} if rows else None


async def reply_locally(chat_id: int, text: str) -> None:
    payload: dict[str, Any] = {"chat_id": chat_id, "text": text, "disable_web_page_preview": True}
    if WEBAPP_URL:
        payload["reply_markup"] = {"inline_keyboard": [[webapp_button("Открыть CLUTCH.GG", WEBAPP_URL)]]}
    await telegram_api("sendMessage", payload)


async def handle_update(update: dict[str, Any]) -> None:
    message = update.get("message") or update.get("edited_message")
    text = message.get("text") if isinstance(message, dict) else None
    chat = message.get("chat") if isinstance(message, dict) else None

    # Локальные команды бота (в том числе /app): отвечаем сами, платформу не дёргаем.
    if isinstance(text, str) and isinstance(chat, dict) and isinstance(chat.get("id"), int):
        command = command_name(text)
        if command in LOCAL_COMMANDS:
            await reply_locally(chat["id"], command_reply(command, chat["id"]))
            return

    if INTEGRATED:
        try:
            await backend_api("POST", "/bot/update", {"update": update})
            return
        except (httpx.HTTPError, ValueError):
            logger.exception("Backend did not accept update; falling back to local reply")

    if not isinstance(chat, dict) or not isinstance(chat.get("id"), int) or not isinstance(text, str):
        return
    command = command_name(text)
    if command is None:
        return
    await reply_locally(chat["id"], command_reply(command, chat["id"]))


async def polling_loop() -> None:
    offset: int | None = None
    backoff = 2
    initialized = False
    while True:
        try:
            if not initialized:
                # Авторизация и настройка делаются здесь, чтобы HTTP-проверки / и /healthz
                # отвечали сразу, даже если Telegram пока недоступен.
                me = await telegram_api("getMe", {})
                username = me.get("username", "unknown") if isinstance(me, dict) else "unknown"
                logger.info("Authenticated Telegram bot: @%s", username)
                await telegram_api("deleteWebhook", {"drop_pending_updates": False})
                await telegram_api(
                    "setMyCommands",
                    {
                        "commands": [
                            {"command": name, "description": description}
                            for name, description in COMMANDS
                        ]
                    },
                )
                initialized = True
                logger.info("Telegram polling started (integrated=%s)", INTEGRATED)

                # Кнопка запуска Mini App рядом с полем ввода (ТЗ: запуск приложения из бота).
                menu = menu_button_payload(WEBAPP_URL)
                if menu:
                    await telegram_api("setChatMenuButton", {"menu_button": menu})
                    logger.info("Кнопка Mini App настроена: %s", WEBAPP_URL)
                elif WEBAPP_URL:
                    logger.warning(
                        "BOT_WEBAPP_URL=%s не начинается с https:// — Telegram не открывает Mini App по http",
                        WEBAPP_URL,
                    )
                else:
                    logger.info("BOT_WEBAPP_URL не задан: кнопка Mini App не настраивается")

            payload: dict[str, Any] = {"timeout": 30, "allowed_updates": ["message", "callback_query"]}
            if offset is not None:
                payload["offset"] = offset

            updates = await telegram_api("getUpdates", payload)
            backoff = 2
            if not isinstance(updates, list):
                continue

            for update in updates:
                if not isinstance(update, dict):
                    continue
                update_id = update.get("update_id")
                if isinstance(update_id, int):
                    offset = update_id + 1
                try:
                    await handle_update(update)
                except (httpx.HTTPError, RuntimeError, ValueError):
                    logger.exception("Could not process Telegram update id=%s", update_id)
        except asyncio.CancelledError:
            raise
        except (httpx.HTTPError, RuntimeError, ValueError):
            logger.exception("Telegram polling request failed; retrying")
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 30)


async def outbox_loop() -> None:
    """Забирает сообщения платформы и доставляет их в Telegram."""
    while True:
        try:
            payload = await backend_api("GET", "/bot/outbox?limit=20")
            messages = payload.get("messages", []) if isinstance(payload, dict) else []
            for message in messages:
                chat_id = message.get("telegramId")
                if not chat_id:
                    continue
                body: dict[str, Any] = {
                    "chat_id": chat_id,
                    "text": message.get("text", ""),
                    "disable_web_page_preview": True,
                }
                markup = keyboard_for(message.get("buttons") or [])
                if markup:
                    body["reply_markup"] = markup
                try:
                    await telegram_api("sendMessage", body)
                except RuntimeError:
                    # Сообщение не отправилось (например, бот заблокирован) — помечаем, чтобы не зацикливаться.
                    logger.warning("Could not deliver bot message %s", message.get("id"))
                await backend_api("POST", f"/bot/outbox/{message.get('id')}/sent")
        except asyncio.CancelledError:
            raise
        except (httpx.HTTPError, ValueError, RuntimeError):
            logger.warning("Outbox polling failed; backend may be unavailable")
        await asyncio.sleep(OUTBOX_INTERVAL_SECONDS)


async def authenticate(attempts: int = 3, delay: float = 2.0) -> bool:
    """Разовая проверка токена (используется диагностикой; старт сервиса её не ждёт)."""
    for attempt in range(1, attempts + 1):
        try:
            me = await telegram_api("getMe", {})
            username = me.get("username", "unknown") if isinstance(me, dict) else "unknown"
            logger.info("Authenticated Telegram bot: @%s", username)
            return True
        except (httpx.HTTPError, RuntimeError) as error:
            logger.warning("Telegram недоступен (попытка %s/%s): %s", attempt, attempts, str(error)[:150])
            if attempt < attempts:
                await asyncio.sleep(delay)
    return False


@asynccontextmanager
async def lifespan(_: FastAPI):
    global _http
    if not BOT_TOKEN:
        raise RuntimeError("Missing required environment variable: TELEGRAM_BOT_TOKEN")

    _http = httpx.AsyncClient(
        timeout=httpx.Timeout(40.0, connect=10.0),
        limits=httpx.Limits(max_connections=10, max_keepalive_connections=5),
    )
    try:
        # Сервис стартует сразу; авторизация и настройка — внутри polling-цикла.
        _tasks.append(asyncio.create_task(polling_loop(), name="telegram-polling"))
        if INTEGRATED:
            _tasks.append(asyncio.create_task(outbox_loop(), name="backend-outbox"))
            logger.info("Integrated with backend: %s", BACKEND_URL)
        yield
    finally:
        for task in _tasks:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        _tasks.clear()
        if _http is not None:
            await _http.aclose()
            _http = None
        logger.info("Telegram bot stopped")


app = FastAPI(
    title="CLUTCH.GG Telegram Bot",
    version="1.1.0",
    docs_url=None,
    redoc_url=None,
    lifespan=lifespan,
)


@app.get("/")
async def root() -> dict[str, str]:
    return {
        "service": "clutch-telegram-bot",
        "status": "running",
        "mode": "integrated" if INTEGRATED else "standalone",
    }


@app.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


def main() -> None:
    import uvicorn

    # Передаём объект приложения: не зависит от имени модуля (main.py или server.py).
    uvicorn.run(app, host="0.0.0.0", port=PORT, proxy_headers=True)


if __name__ == "__main__":
    for _signal in (signal.SIGINT, signal.SIGTERM):
        with suppress(NotImplementedError):
            signal.signal(_signal, signal.default_int_handler)
    main()
