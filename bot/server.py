"""Точка входа для хостингов, которые по умолчанию запускают `python server.py`.

BotHost (и часть других платформ) стартует именно `server.py`, поэтому здесь лежит
тонкая обёртка над ``main.py``: логика бота живёт в одном файле, а имя точки входа
подходит и платформе, и локальному запуску.

Запуск: python server.py
"""

from __future__ import annotations

from main import app, main as run_server

__all__ = ["app"]


if __name__ == "__main__":
    run_server()
