"""Проверка доступа к Telegram через тот же HTTP-клиент, что и бот (httpx).

Запуск: python scripts/telegram-check.py
Полезно, когда нужно понять, доходит ли процесс бота до api.telegram.org
(httpx учитывает переменные окружения HTTP_PROXY / HTTPS_PROXY).
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bot"))

import httpx  # noqa: E402

import main  # noqa: E402


async def run() -> int:
    if not main.BOT_TOKEN:
        print("TELEGRAM_BOT_TOKEN не задан (.env или окружение)")
        return 1

    main._http = httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=10.0))
    try:
        me = await main.telegram_api("getMe", {})
        print(f"ok: @{me.get('username')} (id {me.get('id')})")
        print(f"backend: {main.BACKEND_URL or '—'} · integrated: {main.INTEGRATED}")
        return 0
    except Exception as error:  # noqa: BLE001 - нужен любой текст ошибки для диагностики
        print(f"error: {type(error).__name__}: {str(error)[:200]}")
        return 1
    finally:
        await main._http.aclose()
        main._http = None


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
