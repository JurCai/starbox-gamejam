export const LEVEL_PATHS = Object.freeze({ main: 'levels/main.json', expansion: 'levels/expansion.json', return: 'levels/return.json' });
export function selectedLevel(search = '') {
  const id = new URLSearchParams(search).get('level');
  return Object.hasOwn(LEVEL_PATHS, id) ? id : 'expansion';
}

// Legacy adaptation is isolated here; rules only see the canonical data model.
export function normalizeLevel(data) {
  if (data.schemaVersion === 2) return structuredClone(data);
  const rooms = data.nodes.map(node => ({ id: node.id, rect: node.room, story: [node.story],
    entry: { x: node.room.x + node.room.width / 2, y: data.corridor.y - 22 },
    regions: [{ x: node.room.x + node.room.width / 2 - 30, y: node.room.y + node.room.height,
      width: 60, height: data.corridor.y - node.room.y - node.room.height }] }));
  const floors = [data.corridor, ...rooms.flatMap(room => [room.rect,
    { x: room.rect.x + room.rect.width / 2 - 30, y: room.rect.y + room.rect.height,
      width: 60, height: data.corridor.y - room.rect.y - room.rect.height }])];
  const patterns = {}, sources = [], targets = [];
  for (const puzzle of data.puzzles) {
    puzzle.sources.forEach((rect, index) => sources.push({ id: `${puzzle.node}.source-${index}`, room: puzzle.node,
      kind: `${puzzle.node}:${rect.width}x${rect.height}`, mark: puzzle.node, rect }));
    puzzle.targets.forEach(rect => {
      const kind = `${puzzle.node}:${rect.width}x${rect.height}`;
      const pattern = `${kind}:pattern`;
      patterns[pattern] = { pieces: [{ kind, x: 0, y: 0, width: rect.width, height: rect.height }] };
      targets.push({ id: rect.id, room: puzzle.node, rect, mark: puzzle.node, accepts: [{ pattern, quarterTurns: 0 }] });
    });
  }
  const spawn = rooms.find(room => room.id === data.spawn);
  return { schemaVersion: 2, id: 'main', contentVersion: 1, legacy: true,
    world: { width: 1400, height: 800 }, spawn: { room: spawn.id, ...spawn.entry },
    // v1's terminal node is defined by the graph, not its display position.
    completionNode: data.nodes.find(node => !data.nodes.some(other => other.deps.includes(node.id))).id,
    photo: { maxPieces: 1, rotation: false },
    rooms, floors, walls: [], corridors: [data.corridor], doors: data.doors,
    nodes: data.nodes.map(node => ({ ...node, room: node.id,
      requiredTargets: targets.filter(target => target.room === node.id).map(target => target.id) })),
    sources, targets, patterns,
    tutorial: { room: data.spawn, node: data.spawn, targets: targets.filter(target => target.room === data.spawn).map(target => target.id) },
    beats: [{ id: 'first-branch', event: 'activation', anchors: data.nodes.filter(node => node.deps.includes(data.spawn)).map(node => node.id), effect: 'footprints' },
      { id: 'echo', event: 'enter', room: data.nodes[1].id, anyAnchors: data.nodes.filter(node => node.deps.includes(data.spawn)).map(node => node.id), text: data.nodes[1].story }],
    completionText: '五个锚点重新连成两条序列。错位的片段，终于接回了世界。' };
}
