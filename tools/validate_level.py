#!/usr/bin/env python3
"""Validate v2 structure, pattern production, DAG and every dependency prefix.
Geometric completion is independently tested by expansion_checks.js BFS/movePlayer.
"""
import argparse
import itertools
import json
import math
from pathlib import Path
from validate_dag import validate as validate_v1


class InvalidLevel(ValueError):
    pass


def require(ok, message):
    if not ok:
        raise InvalidLevel(message)


def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def box(pieces):
    x, y = min(p['x'] for p in pieces), min(p['y'] for p in pieces)
    return x, y, max(p['x'] + p['width'] for p in pieces) - x, max(p['y'] + p['height'] for p in pieces) - y


def normalize(pieces):
    x, y, _, _ = box(pieces)
    return [dict(p, x=p['x'] - x, y=p['y'] - y) for p in pieces]


def rotate(pieces):
    height = box(pieces)[3]
    return normalize([dict(p, x=height - p['y'] - p['height'], y=p['x'], width=p['height'], height=p['width']) for p in pieces])


def signature(pieces):
    return sorted((p['kind'], p['x'], p['y'], p['width'], p['height']) for p in pieces)


def overlap(a, b):
    return a['x'] < b['x'] + b['width'] and a['x'] + a['width'] > b['x'] and a['y'] < b['y'] + b['height'] and a['y'] + a['height'] > b['y']


def validate(d):
    require(isinstance(d, dict), 'level must be an object')
    if d.get('schemaVersion') != 2:
        return validate_v1(d)
    require(isinstance(d.get('id'), str) and d['id'], 'id missing')
    require(type(d.get('contentVersion')) is int and d['contentVersion'] > 0, 'contentVersion invalid')
    w = d.get('world', {})
    require(all(number(w.get(k)) and w[k] > 0 for k in ('width', 'height')), 'world invalid')

    def rect(r, name):
        require(isinstance(r, dict) and all(number(r.get(k)) for k in ('x', 'y', 'width', 'height')), name + ' rectangle invalid')
        require(r['x'] >= 0 and r['y'] >= 0 and r['width'] > 0 and r['height'] > 0 and r['x'] + r['width'] <= w['width'] and r['y'] + r['height'] <= w['height'], name + ' bounds invalid')

    def table(key):
        items = d.get(key)
        require(isinstance(items, list) and all(isinstance(v, dict) and isinstance(v.get('id'), str) and v['id'] for v in items), key + ' IDs invalid')
        require(len({v['id'] for v in items}) == len(items), key + ' duplicate IDs')
        return {v['id']: v for v in items}

    rooms, nodes, sources, targets, doors = (table(k) for k in ('rooms', 'nodes', 'sources', 'targets', 'doors'))
    require(rooms and nodes and d.get('completionNode') in nodes, 'rooms/nodes/completion invalid')
    patterns = d.get('patterns')
    require(isinstance(patterns, dict), 'patterns invalid')
    capacity = d.get('photo', {}).get('maxPieces', 2)
    require(type(capacity) is int and capacity in (1, 2), 'capacity invalid')

    def refs(ids, known, name):
        require(isinstance(ids, list) and all(isinstance(v, str) for v in ids) and len(set(ids)) == len(ids) and set(ids) <= set(known), name + ' references invalid')

    def when(condition, name):
        require(isinstance(condition, dict), name + ' condition invalid')
        refs(condition.get('anchors', []), nodes, name)
        refs(condition.get('notAnchors', []), nodes, name)
        refs(condition.get('targets', []), targets, name)

    def point(p, name):
        require(isinstance(p, dict) and all(number(p.get(k)) for k in ('x', 'y')) and 0 <= p['x'] <= w['width'] and 0 <= p['y'] <= w['height'], name + ' point invalid')

    for room in rooms.values():
        rect(room.get('rect'), room['id']); point(room.get('entry'), room['id'])
        require(isinstance(room.get('story'), list) and all(isinstance(t, str) for t in room['story']), room['id'] + ' story invalid')
        for r in room.get('regions', []): rect(r, room['id'])
    require(isinstance(d.get('floors'), list) and d['floors'], 'floors empty')
    for r in d['floors'] + d.get('walls', []) + d.get('corridors', []): rect(r, 'geometry')
    owners = {}
    for node in nodes.values():
        require(node.get('room') in rooms, node['id'] + ' room invalid')
        point(node.get('anchor'), node['id'])
        refs(node.get('deps'), nodes, node['id']); refs(node.get('requiredTargets'), targets, node['id'])
        when(node.get('when', {}), node['id'])
        require(not node.get('replaces') or (node['replaces'] in nodes and node['replaces'] != node['id'] and nodes[node['replaces']]['room'] == node['room']), node['id'] + ' replacement invalid')
        for target in node['requiredTargets']:
            require(target not in owners and targets[target].get('room') == node['room'], target + ' ownership invalid')
            owners[target] = node['id']
        footprint = dict(x=node['anchor']['x'] - 12, y=node['anchor']['y'] - 12, width=24, height=24)
        require(not any(overlap(footprint, wall) for wall in d.get('walls', [])), node['id'] + ' anchor in wall')
    require(set(owners) == set(targets), 'unowned targets')
    for item in list(sources.values()) + list(targets.values()):
        require(item.get('room') in rooms, item['id'] + ' room invalid'); rect(item.get('rect'), item['id'])
    for source in sources.values():
        require(isinstance(source.get('kind'), str) and source['kind'], source['id'] + ' kind invalid')
        when(source.get('when', {}), source['id'])
        require(all(targets[t]['room'] == source['room'] for t in source.get('when', {}).get('targets', [])), source['id'] + ' cross-room reset dependency')
    for name, pattern in patterns.items():
        require(isinstance(pattern, dict) and isinstance(pattern.get('pieces'), list) and 1 <= len(pattern['pieces']) <= capacity, name + ' piece count invalid')
        for p in pattern['pieces']:
            rect(p, name); require(isinstance(p.get('kind'), str) and p['kind'], name + ' kind invalid')
        require(box(pattern['pieces'])[:2] == (0, 0), name + ' not normalized')
    for target in targets.values():
        options = target.get('accepts')
        when(target.get('when', {}), target['id'])
        require(all(targets[t]['room'] == target['room'] for t in target.get('when', {}).get('targets', [])), target['id'] + ' cross-room reset dependency')
        require(isinstance(options, list) and options, target['id'] + ' accepts empty')
        shapes = []
        for option in options:
            require(isinstance(option, dict) and option.get('pattern') in patterns and type(option.get('quarterTurns')) is int and 0 <= option['quarterTurns'] <= 3, target['id'] + ' accepts invalid')
            require(d.get('photo', {}).get('rotation', False) or option['quarterTurns'] == 0, 'rotation disabled')
            pieces = patterns[option['pattern']]['pieces']
            require(box(pieces)[2:] == (target['rect']['width'], target['rect']['height']), target['id'] + ' bounds mismatch')
            shapes.append(sorted((p['x'], p['y'], p['width'], p['height']) for p in pieces))
        require(all(s == shapes[0] for s in shapes), target['id'] + ' differing collision shapes')
    gates = {room: set() for room in rooms}
    for door in doors.values():
        rect(door.get('rect'), door['id']); refs(door.get('requires'), nodes, door['id'])
        destination = door.get('to', door['id'])
        require(destination in rooms or isinstance(door.get('connection'), str), door['id'] + ' destination invalid')
        if destination in rooms: gates[destination].update(door['requires'])
        require(not any(overlap(door['rect'], wall) for wall in d.get('walls', [])), door['id'] + ' in wall')
    spawn = d.get('spawn'); point(spawn, 'spawn'); require(spawn.get('room') in rooms, 'spawn room invalid')
    footprint = dict(x=spawn['x'] - 12, y=spawn['y'] - 12, width=24, height=24)
    # Rectangle union coverage includes connector/floor seams, just like coveredBy.
    xs = sorted({footprint['x'], footprint['x'] + 24} | {max(footprint['x'], min(footprint['x'] + 24, r['x'] + offset)) for r in d['floors'] for offset in (0, r['width'])})
    ys = sorted({footprint['y'], footprint['y'] + 24} | {max(footprint['y'], min(footprint['y'] + 24, r['y'] + offset)) for r in d['floors'] for offset in (0, r['height'])})
    require(all(any(r['x'] <= (x1+x2)/2 <= r['x']+r['width'] and r['y'] <= (y1+y2)/2 <= r['y']+r['height'] for r in d['floors']) for x1,x2 in zip(xs,xs[1:]) for y1,y2 in zip(ys,ys[1:]) if x2>x1 and y2>y1), 'spawn outside floors')
    blocked = d.get('walls', []) + [door['rect'] for door in doors.values() if door['requires']]
    for target in targets.values():
        if not target.get('when', {}).get('anchors') and not target.get('when', {}).get('targets'):
            blocked += [dict(x=target['rect']['x']+p['x'], y=target['rect']['y']+p['y'], width=p['width'], height=p['height']) for p in patterns[target['accepts'][0]['pattern']]['pieces']]
    require(not any(overlap(footprint, wall) for wall in blocked), 'spawn blocked')
    for beat in d.get('beats', []):
        when(beat.get('when', {}), 'beat'); refs(beat.get('anchors', []), nodes, 'beat'); refs(beat.get('anyAnchors', []), nodes, 'beat')
        require(not beat.get('room') or beat['room'] in rooms, 'beat room invalid')
    if d.get('tutorial'):
        t=d['tutorial']; require(t.get('room') in rooms and t.get('node') in nodes, 'tutorial invalid'); refs(t.get('targets'), targets, 'tutorial')
    visiting, visited = set(), set()
    for room in rooms.values():
        for phase in room.get('phases', []):
            when(phase.get('when', {}), room['id'])
            require(isinstance(phase.get('story'), list) and all(isinstance(t, str) for t in phase['story']), room['id'] + ' phase story invalid')
    def visit(n):
        require(n not in visiting, 'dependency cycle at ' + n)
        if n in visited: return
        visiting.add(n)
        for dep in nodes[n]['deps']: visit(dep)
        visiting.remove(n); visited.add(n)
    for n in nodes: visit(n)
    closure = set()
    def ancestors(n):
        if n in closure: return
        closure.add(n)
        for dep in nodes[n]['deps']: ancestors(dep)
    ancestors(d['completionNode'])
    require(closure == set(nodes), 'terminal does not depend on every node')

    def enabled(source, done, placed):
        cond = source.get('when', {})
        return gates[source['room']] <= done and set(cond.get('anchors', [])) <= done and not (set(cond.get('notAnchors', [])) & done) and set(cond.get('targets', [])) <= placed

    def producible(target, done, placed):
        for room in rooms:
            available = [s for s in sources.values() if s['room'] == room and enabled(s, done, placed)]
            for count in range(1, capacity + 1):
                for group in itertools.combinations(available, count):
                    pieces = [dict(s['rect'], kind=s['kind']) for s in group]
                    x,y,width,height=box(pieces); frame=dict(x=x,y=y,width=width,height=height)
                    if any(s not in group and overlap(s['rect'],frame) for s in available): continue
                    pieces=normalize(pieces)
                    for turn in range(4 if d.get('photo', {}).get('rotation') else 1):
                        if any(turn == opt['quarterTurns'] and signature(pieces) == signature(patterns[opt['pattern']]['pieces']) for opt in target['accepts']): return True
                        pieces=rotate(pieces)
        return False

    for target in targets.values():
        for option in target['accepts']:
            require(producible(dict(target, accepts=[option]), set(nodes), set(targets)), target['id'] + ' unproducible accepted pattern')
    orders, prefixes = [], set()
    def enumerate_prefix(prefix, done):
        prefixes.add(prefix)
        if len(done)==len(nodes): orders.append(prefix); return
        # Every DAG-legal choice must remain solvable; do not silently prune locks.
        available=[n for n in nodes if n not in done and set(nodes[n]['deps']) <= done]
        require(available, 'deadlocked prefix: ' + ''.join(prefix))
        placed={t for n in done for t in nodes[n]['requiredTargets']}
        # Compute all currently reachable targets, preserving local chain order.
        changed=True
        while changed:
            changed=False
            for tid,target in targets.items():
                if tid not in placed and enabled(target, done, placed) and producible(target,done,placed):
                    placed.add(tid); changed=True
        for n in available:
            require(enabled(nodes[n], done, placed) and set(nodes[n]['requiredTargets']) <= placed, 'unsolvable legal prefix: ' + ''.join(prefix+(n,)))
            enumerate_prefix(prefix+(n,),done|{n})
    enumerate_prefix((),set())
    if d['id']=='expansion':
        expected={'ABCDEFGH','ABCDEGFH','ABDCEFGH','ABDCEGFH','ADBCEFGH','ADBCEGFH'}
        require({''.join(o) for o in orders}==expected and d['completionNode']=='H' and len(targets)==10, 'expansion must have exactly six orders, H terminal and ten targets')
        require(all(nodes[n]['requiredTargets'] for n in ('C','E','F','G','H')), 'expansion empty puzzle')
    if d['id']=='return':
        expected={order+'I' for order in ('ABCDEFGH','ABCDEGFH','ABDCEFGH','ABDCEGFH','ADBCEFGH','ADBCEGFH')}
        require({''.join(o) for o in orders}==expected and d['completionNode']=='I' and len(targets)==13 and len(rooms)==8 and nodes['I']['room']=='A', 'return must end in I at A with six orders and thirteen targets')
    return dict(orders=orders,node_count=len(nodes),door_count=len(doors),prefix_count=len(prefixes))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths',nargs='*',type=Path)
    args=parser.parse_args(); failed=False
    for path in args.paths or [Path('levels/main.json'),Path('levels/expansion.json'),Path('levels/return.json')]:
        try:
            result=validate(json.loads(path.read_text(encoding='utf-8-sig')))
            print(f"[PASS] {path}: {result['node_count']} nodes, {len(result['orders'])} orders, {result.get('prefix_count','legacy')} prefixes")
            for order in result['orders']: print('  '+''.join(order))
        except (OSError,ValueError,KeyError,TypeError) as error:
            print(f'[FAIL] {path}: {error}'); failed=True
    return int(failed)


if __name__=='__main__':
    raise SystemExit(main())
