# jev-chat/jev-chat-windows

jev-chat-windows · Scoring & ranking · 913 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> A Windows companion reply assistant that captures WeChat Windows 4.x windows with local offline OCR, uses Jev to judge intent and generate three candidate replies.

From the catalog entry in `data/entries.json`.

## Use case

A Windows user chats in WeChat and wants help replying. The tool reads the window with local OCR, Jev judges intent and mood, and the user inserts one of three replies and sends it manually.

Decision shape: ranking.

Source: https://github.com/jev-chat/jev-chat-windows/blob/main/README.md

## Screenshots

![回复建议](https://raw.githubusercontent.com/jev-chat/jev-chat-windows/main/docs/ui_home.png)

![设置](https://raw.githubusercontent.com/jev-chat/jev-chat-windows/main/docs/ui_settings.png)

![采集暂停](https://raw.githubusercontent.com/jev-chat/jev-chat-windows/main/docs/ui_toggle_off.png)

Source: https://github.com/jev-chat/jev-chat-windows/blob/main/README.md

## For coding agents

Clones the repository, sets up a virtual environment, and starts the app.

```bash
git clone https://github.com/jev-chat/jev-chat-windows.git
cd jev-chat-windows
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Source: https://github.com/jev-chat/jev-chat-windows/blob/main/README.md

## Links

- Repository: https://github.com/jev-chat/jev-chat-windows
- Catalog entry: https://github.com/jev-chat/jev-chat-windows
- Fetched: 2026-12-10

[Back to the showcase](README.md)
