#!/usr/bin/env python3
"""Summarize exported Starbox playtest runs using the standard library."""
from __future__ import annotations

import argparse
import json
from pathlib import Path


LEGAL_ORDERS = (
    ("A", "B", "C", "D", "E"),
    ("A", "B", "D", "C", "E"),
    ("A", "D", "B", "C", "E"),
)


def order_distance(order: list[str], legal: tuple[str, ...]) -> float:
    positions = {node: index for index, node in enumerate(order)}
    pairs = [(left, right) for index, left in enumerate(legal) for right in legal[index + 1:]
             if left in positions and right in positions]
    if not pairs:
        return 0.0
    disagreements = sum(positions[left] > positions[right] for left, right in pairs
                        if left in positions and right in positions)
    return disagreements / len(pairs)


def summarize(run: object) -> dict:
    if not isinstance(run, dict):
        raise ValueError("每局记录必须是对象")
    order = run.get("activatedOrder", [])
    if not isinstance(order, list) or any(not isinstance(node, str) for node in order):
        raise ValueError("activatedOrder 必须是字符串数组")
    completed = run.get("completedAt") is not None
    duration = run.get("elapsedMs") if completed else None
    if duration is not None and not isinstance(duration, (int, float)):
        raise ValueError("elapsedMs 必须是毫秒数")
    legal = len(order) == 5 and tuple(order) in LEGAL_ORDERS
    first_impact = run.get("firstImpactMs")
    return {
        "completed": completed,
        "legal": legal,
        "invalid_attempts": run.get("invalidAttempts", 0),
        "first_impact_ms": first_impact if isinstance(first_impact, (int, float)) else None,
        "duration_ms": duration,
        "deviation": min((order_distance(order, candidate) for candidate in LEGAL_ORDERS), default=0.0),
        "order": order,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, help="页面按钮导出的 starbox-playtest.json")
    args = parser.parse_args()
    try:
        payload = json.loads(args.file.read_text(encoding="utf-8-sig"))
        if not isinstance(payload, list):
            raise ValueError("导出文件顶层必须是数组")
        runs = [summarize(run) for run in payload]
    except (OSError, json.JSONDecodeError, ValueError) as error:
        parser.error(str(error))
    if not runs:
        print("没有试玩记录")
        return 0
    print(f"试玩局数：{len(runs)}")
    print(f"完整通关：{sum(run['completed'] for run in runs)}")
    print(f"合法激活序：{sum(run['legal'] for run in runs)}")
    for index, run in enumerate(runs, start=1):
        duration = "未通关" if run["duration_ms"] is None else f"{run['duration_ms'] / 60000:.1f} 分钟"
        impact = "未记录" if run["first_impact_ms"] is None else f"{run['first_impact_ms'] / 60000:.1f} 分钟"
        print(f"第 {index} 局：{duration}；首次碰壁/取景拒绝 {impact}；非法激活 {run['invalid_attempts']}；"
              f"序列偏离度 {run['deviation']:.2f}；激活序 {''.join(run['order']) or '无'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
