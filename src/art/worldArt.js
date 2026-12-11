import { palette as p, line, nodeMark, opacity } from './style.js';
import { artImage, hideArtImages } from './assets.js';

export function drawMark(graphics, id, x, y, radius, active) {
  const mark = nodeMark(id);
  const points = Array.from({ length: mark.sides }, (_, index) => {
    const angle = Math.PI * 2 * index / mark.sides - Math.PI / 2;
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
  });
  graphics.fillStyle(active ? mark.color : p.background).fillPoints(points, true);
  graphics.lineStyle(line.outline, mark.color).strokePoints(points, true);
}

export function drawDirection(g, rect, turns = 0) {
  const angle = turns * Math.PI / 2, x = rect.x + 16, y = rect.y + 16;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  g.lineStyle(line.outline, p.selection).lineBetween(x - dx * 6, y - dy * 6, x + dx * 6, y + dy * 6);
  g.lineBetween(x + dx * 6, y + dy * 6, x + dx * 2 - dy * 4, y + dy * 2 + dx * 4);
}

export function drawWorld(scene) {
  if (!scene.worldDirty) return;
  scene.worldDirty = false;
  const g = scene.graphics.clear();
  const marks = scene.markGraphics.clear();
  hideArtImages(scene);
  g.fillStyle(p.background).fillRect(0, 0, scene.world.width, scene.world.height);
  for (const [index, floor] of scene.floors.entries()) {
    g.fillStyle(floor === scene.corridor ? p.corridor : p.floor).fillRect(floor.x, floor.y, floor.width, floor.height);
    artImage(scene, 'floor', index, floor);
  }
  g.lineStyle(line.grid, p.grid, opacity.grid);
  for (let x = 32; x < scene.world.width; x += 40) g.lineBetween(x, 32, x, scene.world.height - 32);
  for (let y = 32; y < scene.world.height; y += 40) g.lineBetween(32, y, scene.world.width - 32, y);
  for (const room of scene.level.rooms) {
    const r = room.rect;
    g.lineStyle(line.outline, p.edge).strokeRect(r.x, r.y, r.width, r.height);
    artImage(scene, 'wall', room.id, r);
  }
  for (const [index, wall] of (scene.level.walls ?? []).entries()) {
    g.fillStyle(p.edge).fillRect(wall.x, wall.y, wall.width, wall.height);
    g.lineStyle(line.outline, p.muted).strokeRect(wall.x, wall.y, wall.width, wall.height);
    artImage(scene, 'wall', 'permanent-' + index, wall);
  }
  for (const source of scene.level.sources) {
    const r = source.rect, visible = scene.state.visible(source);
    if (source.concealed && !visible) continue;
    g.fillStyle(visible ? p.source : p.background).fillRect(r.x, r.y, r.width, r.height);
    g.lineStyle(visible ? line.outline : line.grid, visible ? p.sourceEdge : p.muted, visible ? 1 : 0.45).strokeRect(r.x, r.y, r.width, r.height);
    if (visible) artImage(scene, 'source', source.id, r, 2);
    drawMark(marks, source.mark ?? source.kind, r.x + r.width / 2, r.y + r.height / 2, 7, visible);
    if (source.directional && visible) drawDirection(marks, r);
  }
  for (const target of scene.level.targets) {
    if (!scene.state.visible(target)) continue;
    const placed = scene.placedTargets.has(target.id);
    const pieces = scene.level.patterns[target.accepts[0].pattern].pieces;
    for (const [index, piece] of pieces.entries()) {
      const r = { x: target.rect.x + piece.x, y: target.rect.y + piece.y, width: piece.width, height: piece.height };
      g.fillStyle(placed ? p.surface : p.gap).fillRect(r.x, r.y, r.width, r.height);
      g.lineStyle(line.outline, placed ? p.surfaceEdge : p.gapEdge).strokeRect(r.x, r.y, r.width, r.height);
      if (!placed) g.lineBetween(r.x, r.y, r.x + r.width, r.y + r.height);
      artImage(scene, placed ? 'surface' : 'gap', `${target.id}/${index}`, r, 2);
      drawMark(marks, piece.mark ?? target.mark ?? piece.kind, r.x + r.width / 2, r.y + r.height / 2, 7, placed);
      // A corner arrow distinguishes the orientation even for symmetric rectangles.
      if (target.directional) drawDirection(marks, r, target.accepts[0].quarterTurns);
    }
  }
  for (const node of scene.state.presentNodes) {
    drawMark(marks, node.mark ?? node.id, node.anchor.x, node.anchor.y, 16, node.active);
    marks.lineStyle(line.outline, nodeMark(node.mark ?? node.id).color).strokeCircle(node.anchor.x, node.anchor.y, 23);
    artImage(scene, node.active ? 'anchorActive' : 'anchor', node.id,
      { x: node.anchor.x - 23, y: node.anchor.y - 23, width: 46, height: 46 }, 3);
  }
  for (const door of scene.doors) {
    const r = door.rect;
    const open = scene.openDoor(door);
    g.fillStyle(open ? p.doorOpen : p.doorLocked).fillRect(r.x, r.y, r.width, r.height);
    artImage(scene, open ? 'doorOpen' : 'doorLocked', door.id, r, 2);
    door.requires.forEach((id, index) => {
      const x = r.x + r.width / 2 + (index - (door.requires.length - 1) / 2) * 20;
      drawMark(marks, id, x, r.y + r.height / 2, 7, scene.nodeById.get(id).active);
    });
  }
}

export function drawWorldFeedback(scene) {
  const g = scene.feedbackGraphics.clear();
  if (scene.mode === 'selecting') {
    g.lineStyle(line.outline, p.selection).strokeRect(Math.min(scene.startPoint.x, scene.cursor.x),
      Math.min(scene.startPoint.y, scene.cursor.y), Math.abs(scene.cursor.x - scene.startPoint.x),
      Math.abs(scene.cursor.y - scene.startPoint.y));
  }
  if (scene.rejection && scene.rejection.until > scene.elapsedMs) {
    const r = scene.rejection;
    for (const rect of r.rects ?? []) g.lineStyle(line.emphasis, p.reject).strokeRect(rect.x, rect.y, rect.width, rect.height);
    g.lineStyle(line.emphasis, p.reject).strokeCircle(r.x, r.y, 30);
    g.lineBetween(r.x - 8, r.y - 8, r.x + 8, r.y + 8).lineBetween(r.x + 8, r.y - 8, r.x - 8, r.y + 8);
  }
}
