#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

ENV_PATH = Path("/opt/mcp-servers/steamdt-mcp/.env")
API_PATH = "/open/cs2/broad/v1/index"


def load_env(path: Path) -> dict[str, str]:
    data: dict[str, str] = {}
    if not path.exists():
        return data
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip().strip('"').strip("'")
        data[key.strip()] = value
    return data


def pick(obj: dict, *keys: str):
    for key in keys:
        if key in obj and obj[key] not in (None, ""):
            return obj[key]
    return None


def flatten_data(payload):
    data = payload.get("data", payload) if isinstance(payload, dict) else payload
    if isinstance(data, dict) and isinstance(data.get("data"), dict):
        data = data["data"]
    return data if isinstance(data, dict) else {}


def fmt_num(value):
    if value is None:
        return "-"
    try:
        number = float(value)
        if abs(number) >= 100:
            return f"{number:.2f}"
        return f"{number:.4g}"
    except Exception:
        return str(value)


def fmt_pct(value):
    if value is None:
        return "-"
    try:
        number = float(value)
        if abs(number) <= 1:
            number *= 100
        sign = "+" if number > 0 else ""
        return f"{sign}{number:.2f}%"
    except Exception:
        return str(value)


def main() -> int:
    env = load_env(ENV_PATH)
    api_key = os.environ.get("STEAMDT_API_KEY") or env.get("STEAMDT_API_KEY")
    base = os.environ.get("STEAMDT_API_BASE") or env.get("STEAMDT_API_BASE") or "https://open.steamdt.com"
    timeout = int(os.environ.get("STEAMDT_TIMEOUT_MS") or env.get("STEAMDT_TIMEOUT_MS") or "20000") / 1000
    if not api_key:
        print("大盘查询失败：STEAMDT_API_KEY 未配置")
        return 2

    req = urllib.request.Request(
        base.rstrip("/") + API_PATH,
        method="GET",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:240]
        print(f"大盘查询失败：HTTP {exc.code} {body}")
        return 1
    except Exception as exc:
        print(f"大盘查询失败：{exc}")
        return 1

    if isinstance(payload, dict) and payload.get("success") is False:
        print("大盘查询失败：" + str(payload.get("errorMsg") or payload.get("message") or payload))
        return 1

    data = flatten_data(payload)
    current = pick(data, "broadMarketIndex", "broad_market_index", "index", "current", "value")
    change = pick(data, "diffYesterday", "diff_yesterday", "change", "diff")
    ratio = pick(data, "diffYesterdayRatio", "diff_yesterday_ratio", "changePercent", "change_percent", "ratio")
    history = pick(data, "history", "historyList", "list", "records")

    print("CS2 大盘")
    print(f"当前指数：{fmt_num(current)}")
    if change is not None:
        print(f"涨跌：{fmt_num(change)}")
    if ratio is not None:
        print(f"涨跌幅：{fmt_pct(ratio)}")
    if isinstance(history, list) and history:
        latest = history[-1] if isinstance(history[-1], dict) else None
        if latest:
            t = pick(latest, "time", "date", "timestamp")
            v = pick(latest, "value", "index", "close")
            if t or v:
                print(f"最近记录：{t or '-'} / {fmt_num(v)}")
    print("更新时间：" + datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
