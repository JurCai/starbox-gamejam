import { WorldState } from './WorldState.js';
import { CollisionWorld } from './CollisionWorld.js';
import { overlaps } from '../core/geometry.js';

// Synchronous, browser-safe guard before creating any world objects.
// The offline validator additionally proves source production and all prefixes.
export function validateLevel(level) {
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const unique = (items, name) => {
    assert(Array.isArray(items), name + ' must be an array');
    const ids = items.map(item => item.id);
    assert(ids.every(id => typeof id === 'string' && id.length) && new Set(ids).size === ids.length, name + ' IDs invalid');
    return new Map(items.map(item => [item.id, item]));
  };
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  assert(level.schemaVersion === 2 && typeof level.id === 'string' && Number.isInteger(level.contentVersion) && level.contentVersion > 0, 'level version invalid');
  assert(finite(level.world?.width) && finite(level.world?.height) && level.world.width > 0 && level.world.height > 0, 'world invalid');
  const rect = (r, name) => assert(r && ['x', 'y', 'width', 'height'].every(key => finite(r[key])) && r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x + r.width <= level.world.width && r.y + r.height <= level.world.height, name + ' rectangle invalid');
  const rooms = unique(level.rooms, 'rooms'), nodes = unique(level.nodes, 'nodes');
  const sources = unique(level.sources, 'sources'), targets = unique(level.targets, 'targets');
  unique(level.doors, 'doors');
  assert(rooms.size && nodes.size && nodes.has(level.completionNode), 'completion invalid');
  assert(rooms.has(level.spawn?.room) && finite(level.spawn.x) && finite(level.spawn.y), 'spawn invalid');
  assert(level.patterns && typeof level.patterns === 'object', 'patterns invalid');
  assert([1, 2].includes(level.photo?.maxPieces ?? 2), 'photo capacity invalid');
  for (const room of rooms.values()) {
    rect(room.rect, room.id);
    assert(finite(room.entry?.x) && finite(room.entry?.y) && Array.isArray(room.story) && room.story.every(text => typeof text === 'string'), room.id + ' entry/story invalid');
    for (const region of room.regions ?? []) rect(region, room.id + ' region');
  }
  assert(Array.isArray(level.floors) && level.floors.length, 'floors invalid');
  for (const r of [...level.floors, ...(level.walls ?? []), ...(level.corridors ?? [])]) rect(r, 'geometry');
  const refs = (ids, map, name) => assert(Array.isArray(ids) && new Set(ids).size === ids.length && ids.every(id => map.has(id)), name + ' reference invalid');
  const when = (condition = {}, name) => {
    refs(condition.anchors ?? [], nodes, name);
    refs(condition.notAnchors ?? [], nodes, name);
    refs(condition.targets ?? [], targets, name);
  };
  const owners = new Map();
  for (const node of nodes.values()) {
    assert(rooms.has(node.room) && finite(node.anchor?.x) && finite(node.anchor?.y), node.id + ' room/anchor invalid');
    refs(node.deps, nodes, node.id); refs(node.requiredTargets, targets, node.id);
    when(node.when, node.id);
    assert(!node.replaces || (nodes.has(node.replaces) && node.replaces !== node.id && nodes.get(node.replaces).room === node.room), node.id + ' replacement invalid');
    for (const id of node.requiredTargets) { assert(targets.get(id).room === node.room && !owners.has(id), id + ' ownership invalid'); owners.set(id, node.id); }
    assert(!(level.walls ?? []).some(wall => overlaps({ x: node.anchor.x - 12, y: node.anchor.y - 12, width: 24, height: 24 }, wall)), node.id + ' anchor in wall');
  }
  assert(owners.size === targets.size, 'unowned target');
  for (const item of [...sources.values(), ...targets.values()]) { assert(rooms.has(item.room), item.id + ' room invalid'); rect(item.rect, item.id); }
  for (const source of sources.values()) {
    assert(typeof source.kind === 'string' && source.kind.length, source.id + ' kind invalid'); when(source.when, source.id);
    assert((source.when?.targets ?? []).every(id => targets.get(id).room === source.room), source.id + ' cross-room reset dependency');
  }
  const geometry = pieces => pieces.map(piece => [piece.x, piece.y, piece.width, piece.height].join(',')).sort().join(';');
  for (const [id, pattern] of Object.entries(level.patterns)) {
    assert(Array.isArray(pattern.pieces) && pattern.pieces.length >= 1 && pattern.pieces.length <= (level.photo?.maxPieces ?? 2), id + ' piece count invalid');
    for (const piece of pattern.pieces) { rect(piece, id); assert(typeof piece.kind === 'string' && piece.kind.length, id + ' kind invalid'); }
    assert(Math.min(...pattern.pieces.map(p => p.x)) === 0 && Math.min(...pattern.pieces.map(p => p.y)) === 0, id + ' not normalized');
  }
  for (const target of targets.values()) {
    when(target.when, target.id);
    assert((target.when?.targets ?? []).every(id => targets.get(id).room === target.room), target.id + ' cross-room reset dependency');
    assert(Array.isArray(target.accepts) && target.accepts.length, target.id + ' accepts empty');
    let shape;
    for (const option of target.accepts) {
      assert(Object.hasOwn(level.patterns, option.pattern) && Number.isInteger(option.quarterTurns) && option.quarterTurns >= 0 && option.quarterTurns <= 3, target.id + ' pattern invalid');
      const pieces = level.patterns[option.pattern].pieces;
      assert(Math.max(...pieces.map(p => p.x + p.width)) === target.rect.width && Math.max(...pieces.map(p => p.y + p.height)) === target.rect.height, target.id + ' bounds mismatch');
      assert(shape === undefined || geometry(pieces) === shape, target.id + ' collision geometry differs'); shape = geometry(pieces);
    }
  }
  for (const door of level.doors) {
    rect(door.rect, door.id); refs(door.requires, nodes, door.id);
    assert(rooms.has(door.to ?? door.id) || typeof door.connection === 'string', door.id + ' destination invalid');
    assert(!(level.walls ?? []).some(wall => overlaps(door.rect, wall)), door.id + ' door in wall');
  }
  const visiting = new Set(), visited = new Set();
  const visit = id => {
    assert(!visiting.has(id), 'dependency cycle'); if (visited.has(id)) return;
    visiting.add(id); nodes.get(id).deps.forEach(visit); visiting.delete(id); visited.add(id);
  };
  nodes.forEach(node => visit(node.id));
  for (const beat of level.beats ?? []) { when(beat.when, beat.id); refs(beat.anchors ?? [], nodes, beat.id); refs(beat.anyAnchors ?? [], nodes, beat.id); assert(!beat.room || rooms.has(beat.room), 'beat room invalid'); }
  if (level.tutorial) { assert(rooms.has(level.tutorial.room) && nodes.has(level.tutorial.node), 'tutorial invalid'); refs(level.tutorial.targets, targets, 'tutorial'); }
  const state = new WorldState(level), world = new CollisionWorld(level, state);
  for (const room of rooms.values()) for (const phase of room.phases ?? []) {
    when(phase.when, room.id);
    assert(Array.isArray(phase.story) && phase.story.every(text => typeof text === 'string'), room.id + ' phase story invalid');
  }
  assert(world.safe(level.spawn), 'spawn not walkable');
  return level;
}
