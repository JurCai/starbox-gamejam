import { palette, cssColor, nodeMarks } from './style.js';

export function replayData(scene) {
  const rooms = scene.nodes.slice().sort((a, b) => a.room.x - b.room.x).map(node => node.id);
  const route = [scene.cache.json.get('main-level').spawn];
  for (const event of scene.eventsLog) {
    if (event.type === 'room-entered' && route.at(-1) !== event.node) route.push(event.node);
  }
  const edges = scene.nodes.flatMap(node => node.deps.map(dep => [dep, node.id]));
  return { rooms, route, order: [...scene.activatedOrder], edges };
}

export function showReplay(scene) {
  scene.replayObjects?.forEach(object => object.destroy());
  const data = replayData(scene);
  const g = scene.add.graphics().setScrollFactor(0).setDepth(50);
  g.fillStyle(palette.background, 0.97).fillRoundedRect(180, 92, 760, 446, 12);
  const objects = [g];
  const label = (x, y, text, color = palette.text, size = 18) => {
    const object = scene.add.text(x, y, text, { color: cssColor(color), fontSize: `${size}px`,
      fontFamily: 'system-ui, sans-serif', wordWrap: { width: 690 } }).setScrollFactor(0).setDepth(51);
    objects.push(object);
  };
  label(218, 120, '片段归位', palette.text, 28);
  label(218, 173, '空间中的房间');
  const spatialX = new Map(data.rooms.map((id, index) => [id, 290 + index * 132]));
  for (const id of data.rooms) {
    const x = spatialX.get(id);
    g.lineStyle(2, nodeMarks[id].color).strokeCircle(x, 224, 20);
    label(x - 6, 210, id, nodeMarks[id].color, 20);
  }
  // Replay only observed room visits. Long routes wrap as text below the spatial map.
  label(218, 265, data.route.join(' → '), palette.muted, 14);
  label(218, 330, '已发生的因果与激活顺序');
  const causalX = new Map(data.order.map((id, index) => [id, 290 + index * 132]));
  data.edges.forEach(([from, to], index) => {
    if (!causalX.has(from) || !causalX.has(to)) return;
    const start = causalX.get(from);
    const end = causalX.get(to);
    const y = 405 + index * 10;
    g.lineStyle(1, nodeMarks[from].color, 0.7).lineBetween(start, 385, start, y);
    g.lineBetween(start, y, end, y).lineBetween(end, y, end, 385);
  });
  for (const id of data.order) {
    const x = causalX.get(id);
    label(x - 6, 363, id, nodeMarks[id].color, 20);
    g.lineStyle(1, nodeMarks[id].color, 0.5).lineBetween(spatialX.get(id), 247, x, 356);
  }
  label(218, 494, '按 V 收起，再按 V 重看', palette.muted, 14);
  scene.replayObjects = objects;
  scene.replayVisible = true;
}

export function hideReplay(scene) {
  scene.replayObjects?.forEach(object => object.destroy());
  scene.replayObjects = [];
  scene.replayVisible = false;
}
