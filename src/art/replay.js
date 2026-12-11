import { palette, cssColor, nodeMark, line } from './style.js';

export function replayData(scene) {
  const rooms = scene.level.rooms.slice().sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x).map(room => room.id);
  const route = [scene.level.spawn.room];
  for (const event of scene.eventsLog) {
    const room = event.room ?? event.node;
    if (event.type === 'room-entered' && route.at(-1) !== room) route.push(room);
  }
  const edges = scene.nodes.flatMap(node => node.deps.map(dep => [dep, node.id]));
  return { rooms, route, order: [...scene.activatedOrder], edges };
}

export function showReplay(scene) {
  hideReplay(scene);
  const data = replayData(scene), objects = [];
  const g = scene.add.graphics().setScrollFactor(0).setDepth(50);
  objects.push(g);
  g.fillStyle(palette.background, 0.97).fillRoundedRect(130, 35, 860, 560, 12);
  const label = (x, y, text, color = palette.text, size = 18) => {
    objects.push(scene.add.text(x, y, text, { color: cssColor(color), fontSize: `${size}px`,
      fontFamily: 'system-ui, sans-serif', wordWrap: { width: 770 } }).setScrollFactor(0).setDepth(51));
  };
  label(166, 55, '片段归位 · 空间与因果', palette.text, 25);
  label(166, 102, '空间中的房间', palette.muted, 15);
  const positions = new Map();
  const rows = [...new Set(scene.level.rooms.map(room => room.rect.y))].sort((a, b) => a - b);
  rows.forEach((y, row) => {
    const rooms = scene.level.rooms.filter(room => room.rect.y === y).sort((a, b) => a.rect.x - b.rect.x);
    rooms.forEach((room, index) => positions.set(room.id, { x: 230 + index * (660 / Math.max(rooms.length - 1, 1)), y: 148 + row * 53 }));
  });
  for (const [id, point] of positions) {
    g.lineStyle(line.outline, nodeMark(id).color).strokeCircle(point.x, point.y, 17);
    label(point.x - 6, point.y - 12, id, nodeMark(id).color);
  }
  const chunks = [];
  for (let i = 0; i < data.route.length; i += 18) chunks.push(data.route.slice(i, i + 18).join(' → '));
  const pageSize = 2, pages = Math.max(1, Math.ceil(chunks.length / pageSize));
  let page = Math.min(scene.replayPage ?? 0, pages - 1);
  const routeText = scene.add.text(166, 240, '', { color: cssColor(palette.muted), fontSize: '13px', wordWrap: { width: 770 } }).setScrollFactor(0).setDepth(51);
  objects.push(routeText);
  const updateRoute = () => routeText.setText(`实际路线 ${page + 1}/${pages}：\n${chunks.slice(page * pageSize, page * pageSize + pageSize).join('\n')}`);
  updateRoute();
  if (pages > 1) {
    const pager = scene.add.text(800, 295, '下一页路线 →', { color: cssColor(palette.surface), fontSize: '14px' }).setScrollFactor(0).setDepth(51);
    pager.setInteractive({ useHandCursor: true }).on('pointerdown', () => { page = (page + 1) % pages; scene.replayPage = page; updateRoute(); });
    objects.push(pager);
  }
  label(166, 330, '已发生的因果与激活顺序', palette.text, 17);
  const causal = new Map(data.order.map((id, index) => [id, { x: 210 + index * Math.min(96, 720 / Math.max(1, data.order.length - 1)), y: 385 }]));
  for (const [index, [from, to]] of data.edges.entries()) {
    if (!causal.has(from) || !causal.has(to)) continue;
    const start = causal.get(from), end = causal.get(to), y = 424 + index * 12;
    g.lineStyle(line.grid, nodeMark(from).color, 0.7).lineBetween(start.x, start.y + 15, start.x, y);
    g.lineBetween(start.x, y, end.x, y).lineBetween(end.x, y, end.x, end.y + 15);
  }
  for (const [id, point] of causal) {
    const spatial = positions.get(scene.nodeById.get(id).roomId);
    label(point.x - 6, point.y - 12, id, nodeMark(id).color, 20);
    if (spatial) g.lineStyle(line.grid, nodeMark(id).color, 0.2).lineBetween(spatial.x, spatial.y + 18, point.x, point.y - 18);
  }
  label(166, 556, '按 V 收起，再按 V 重看 · 不同合法顺序都能让世界继续', palette.muted, 14);
  scene.replayObjects = objects;
  scene.replayVisible = true;
}

export function hideReplay(scene) {
  scene.replayObjects?.forEach(object => object.destroy());
  scene.replayObjects = [];
  scene.replayVisible = false;
}
