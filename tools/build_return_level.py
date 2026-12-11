"""Build the isolated A-to-I candidate from the released eight-room data."""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1]
level = json.loads((root / 'levels/expansion.json').read_text(encoding='utf-8'))
level.update(id='return', contentVersion=1, completionNode='I',
             completionText='起点才是终点。最初的轮廓已经复原，世界重新学会了继续。')
a = next(room for room in level['rooms'] if room['id'] == 'A')
a['phases'] = [{'when': {'anchors': ['H']}, 'label': 'A / I', 'labelOffsetY': -28,
    'story': ['熟悉的起点显出了另一组初始轮廓。两片之间的关系，需要转过一个方向。'],
    'storyRepaired': '初始轮廓回到了刻印中。起点的锚点正在等待最后一次回应。',
    'storyActive': '起点才是终点。这里一直是 A，也是最后的 I。'}]
next(room for room in level['rooms'] if room['id'] == 'H')['storyActive'] = '组合完成，但世界还没有闭合。起点 A 的刻印正在回应。'
level['nodes'].append({'id': 'I', 'room': 'A', 'deps': ['H'], 'when': {'anchors': ['H']},
    'replaces': 'A', 'anchor': {'x': 220, 'y': 210}, 'requiredTargets': ['I.restore'], 'mark': 'I'})
for sid, x, y in [('first', 84, 180), ('second', 180, 228), ('decoy', 84, 276)]:
    level['sources'].append({'id': 'I.' + sid, 'room': 'A', 'kind': 'initial-echo',
        'rect': {'x': x, 'y': y, 'width': 40, 'height': 24}, 'mark': 'A', 'directional': True,
        'concealed': True, 'when': {'anchors': ['H']}})
level['targets'].append({'id': 'I.restore', 'room': 'A',
    'rect': {'x': 124, 'y': 166, 'width': 72, 'height': 136},
    'mark': 'I', 'directional': True, 'when': {'anchors': ['H']},
    'accepts': [{'pattern': 'I.restore.pattern', 'quarterTurns': 1}]})
level['patterns']['I.restore.pattern'] = {'pieces': [
    {'kind': 'initial-echo', 'mark': 'A', 'x': 48, 'y': 0, 'width': 24, 'height': 40},
    {'kind': 'initial-echo', 'mark': 'A', 'x': 0, 'y': 96, 'width': 24, 'height': 40}]}
level['beats'].append({'id': 'return-to-origin', 'event': 'activation', 'anchors': ['H'],
    'text': '世界看起来完整了。但起点的刻印仍在回应：回到上层最左侧的 A 房。'})
level['beats'].append({'id': 'origin-revealed', 'event': 'enter', 'room': 'A',
    'when': {'anchors': ['H']}, 'text': 'A 的锚点显出 I 的刻印。拍下完整的两片初始轮廓，转向后对照新的裂隙。'})
(root / 'levels/return.json').write_text(json.dumps(level, ensure_ascii=False, indent=2) + chr(10), encoding='utf-8')
solutions = json.loads((root / 'tools/fixtures/expansion_solutions.json').read_text(encoding='utf-8'))
solutions['orders'] = [order + 'I' for order in solutions['orders']]
solutions['placements']['I.restore'] = {'originRoom': 'A', 'fromPoint': {'x': 160, 'y': 260},
    'frame': {'x': 76, 'y': 172, 'width': 152, 'height': 88}, 'target': 'I.restore',
    'placeFrom': {'x': 160, 'y': 260}, 'point': {'x': 160, 'y': 234}, 'quarterTurns': 1}
(root / 'tools/fixtures/return_solutions.json').write_text(json.dumps(solutions, ensure_ascii=False, indent=2) + chr(10), encoding='utf-8')
print('Built isolated return candidate: 8 rooms, 9 nodes, I in A, 11 placements.')
