#!/usr/bin/env python3
"""Check dependency reachability and every activation order against room gates."""
from __future__ import annotations

import argparse
import json
from pathlib import Path


class InvalidLevel(ValueError):
    pass


def identifiers(value: object, label: str) -> list[str]:
    if not isinstance(value, list) or any(not isinstance(item, str) or not item for item in value):
        raise InvalidLevel(f"{label} 必须是非空字符串组成的数组")
    if len(set(value)) != len(value):
        raise InvalidLevel(f"{label} 含重复 ID")
    return value


def validate(data: object) -> dict:
    if not isinstance(data, dict):
        raise InvalidLevel("关卡顶层必须是对象")
    nodes = data.get("nodes")
    doors = data.get("doors")
    if not isinstance(nodes, list) or not nodes or any(not isinstance(node, dict) for node in nodes):
        raise InvalidLevel("nodes 必须是非空对象数组")
    if not isinstance(doors, list) or any(not isinstance(door, dict) for door in doors):
        raise InvalidLevel("doors 必须是对象数组")
    ids = identifiers([node.get("id") for node in nodes], "节点 ID")
    known = set(ids)
    spawn = data.get("spawn")
    if not isinstance(spawn, str) or spawn not in known:
        raise InvalidLevel("spawn 必须引用已有节点")
    dependencies = {}
    for node in nodes:
        required = identifiers(node.get("deps"), f"{node['id']}.deps")
        if not set(required) <= known:
            raise InvalidLevel(f"{node['id']} 引用了未知依赖")
        dependencies[node["id"]] = set(required)
    identifiers([door.get("id") for door in doors], "门 ID")
    gates = {node_id: set() for node_id in ids}
    for door in doors:
        required = set(identifiers(door.get("requires"), f"{door['id']}.requires"))
        if not required <= known:
            raise InvalidLevel(f"门 {door['id']} 引用了未知依赖")
        # Minimal handoff files may use a node ID as the gate ID. Explicit `to`
        # associates a gate with its room when the door has an independent ID.
        target = door.get("to", door["id"])
        if not isinstance(target, str) or target not in known:
            raise InvalidLevel(f"门 {door['id']} 需要有效的 to 房间引用")
        gates[target].update(required)

    visiting = set()
    visited = set()

    def visit(node_id: str) -> None:
        if node_id in visiting:
            raise InvalidLevel(f"检测到依赖环，涉及节点 {node_id}")
        if node_id in visited:
            return
        visiting.add(node_id)
        for parent in dependencies[node_id]:
            visit(parent)
        visiting.remove(node_id)
        visited.add(node_id)

    for node_id in ids:
        visit(node_id)

    reachable = {spawn}
    pending = [spawn]
    while pending:
        parent = pending.pop()
        for node_id, required in dependencies.items():
            if parent in required and node_id not in reachable:
                reachable.add(node_id)
                pending.append(node_id)
    if reachable != known:
        raise InvalidLevel(f"从 spawn={spawn} 沿依赖边不可达 {sorted(known - reachable)}")

    orders = []
    deadlocks = []

    def enumerate_orders(prefix: tuple[str, ...], done: set[str]) -> None:
        if len(done) == len(ids):
            orders.append(prefix)
            return
        available = [node_id for node_id in ids if node_id not in done
                     and dependencies[node_id] <= done
                     and (node_id == spawn or gates[node_id] <= done)]
        if not available:
            deadlocks.append(prefix)
        for node_id in available:
            enumerate_orders(prefix + (node_id,), done | {node_id})

    enumerate_orders((), set())
    if not orders:
        raise InvalidLevel("不存在与门约束一致的合法激活序，存在自锁或门依赖死锁")
    if deadlocks:
        raise InvalidLevel(f"存在不能推进的合法前缀 {deadlocks[0]}")
    return {"orders": orders, "node_count": len(nodes), "door_count": len(doors)}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("paths", nargs="*", type=Path, help="JSON 文件，默认读取 levels/*.json")
    args = parser.parse_args()
    paths = args.paths or sorted(Path("levels").glob("*.json"))
    if not paths:
        parser.error("没有找到关卡 JSON")
    failed = False
    for path in paths:
        print(f"关卡 {path}")
        try:
            with path.open(encoding="utf-8-sig") as source:
                result = validate(json.load(source))
            print(f"[PASS] 无环 / spawn 可达 / 门约束 / 全部合法前缀可推进")
            print(f"节点 {result['node_count']} / 门 {result['door_count']} / 合法激活序 {len(result['orders'])}")
            for order in result["orders"]:
                print("  " + " -> ".join(order))
        except (OSError, ValueError) as error:
            print(f"[FAIL] {error}")
            failed = True
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
