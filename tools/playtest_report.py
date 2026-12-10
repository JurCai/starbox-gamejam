#!/usr/bin/env python3
"""Summarize both legacy and expansion playtests, including failed runs."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
from statistics import median

LEGAL_V1 = {'ABCDE', 'ABDCE', 'ADBCE'}
LEGAL_V2 = {'ABCDEFGH', 'ABCDEGFH', 'ABDCEFGH', 'ABDCEGFH', 'ADBCEFGH', 'ADBCEGFH'}


def summarize(run):
    if not isinstance(run, dict): raise ValueError('每局必须是对象')
    order = run.get('activatedOrder', [])
    if not isinstance(order, list) or any(not isinstance(n, str) for n in order): raise ValueError('activatedOrder 必须是字符串数组')
    events = run.get('events', [])
    if not isinstance(events, list) or any(not isinstance(e, dict) for e in events): raise ValueError('events 必须是对象数组')
    elapsed = run.get('elapsedMs', 0)
    if not isinstance(elapsed, (int, float)) or elapsed < 0: raise ValueError('elapsedMs 非法')
    events = sorted((e for e in events if isinstance(e.get('elapsedMs'), (int, float)) and e['elapsedMs'] >= 0), key=lambda e: e['elapsedMs'])
    complete = run.get('completedAt') is not None
    placements = {}
    for e in events:
        if e.get('type') in ('bridge-placed', 'target-placed'):
            # One target represented by old and new events counts only once.
            placements.setdefault(e.get('targetId', e.get('target', ('time',e['elapsedMs']))), e)
    core = [e['elapsedMs'] for e in events if e.get('type') in ('photo-captured','bridge-placed','target-placed','anchor-activated')]
    cross = [e['elapsedMs'] for e in placements.values() if e.get('originRoom') and e.get('room') and e['originRoom'] != e['room']]
    durations = defaultdict(float)
    room, entered = None, 0
    for e in events:
        if e.get('type') != 'room-entered': continue
        if room is not None: durations[room] += max(0,e['elapsedMs']-entered)
        room, entered = e.get('room',e.get('node')), e['elapsedMs']
    if room is not None: durations[room] += max(0,elapsed-entered)
    rejects = Counter(e.get('reason','unspecified') for e in events if e.get('type')=='photo-place-rejected')
    legal = LEGAL_V2 if run.get('levelId')=='expansion' or len(order)>5 else LEGAL_V1
    return dict(completed=complete, legal=''.join(order) in legal, duration_ms=elapsed if complete else None,
        order=''.join(order), level=run.get('levelId','main'), first_core_ms=min(core, default=None),
        first_cross_ms=min(cross,default=None), first_impact_ms=run.get('firstImpactMs'),
        room_ms=dict(durations), rejects=dict(rejects), resets=sum(e.get('type')=='room-reset' for e in events), placements=len(placements))


def report(payload):
    if not isinstance(payload,list): raise ValueError('导出文件顶层必须是数组')
    runs=[summarize(r) for r in payload]
    result={}
    for level in sorted({r['level'] for r in runs}):
        group=[r for r in runs if r['level']==level]
        completed=[r['duration_ms'] for r in group if r['completed']]
        rejects=Counter(); rooms=defaultdict(list)
        for r in group:
            rejects.update(r['rejects'])
            for room,ms in r['room_ms'].items(): rooms[room].append(ms)
        values=lambda key:[r[key] for r in group if r[key] is not None]
        result[level]=dict(runs=len(group), completed=len(completed), completion_rate=len(completed)/len(group),
            median_duration_ms=median(completed) if completed else None,
            first_core_ms=values('first_core_ms'), first_cross_ms=values('first_cross_ms'),
            median_room_ms={room:median(times) for room,times in rooms.items()},
            rejected_reasons=dict(rejects), resets=sum(r['resets'] for r in group),
            order_distribution=dict(Counter(r['order'] or '(未激活)' for r in group)),
            legal_completed=sum(r['completed'] and r['legal'] for r in group))
    return dict(summary=result, runs=runs)


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('file',type=Path)
    args=parser.parse_args()
    try: result=report(json.loads(args.file.read_text(encoding='utf-8-sig')))
    except (OSError,ValueError) as error: parser.error(str(error))
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return 0


if __name__=='__main__': raise SystemExit(main())
