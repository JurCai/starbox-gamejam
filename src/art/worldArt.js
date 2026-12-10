import { palette as p, line, nodeMarks, opacity } from './style.js';
import { artImage, hideArtImages } from './assets.js';

export function drawMark(graphics, id, x, y, radius, active) {
  const mark = nodeMarks[id];
  const points = Array.from({ length: mark.sides }, (_, index) => {
    const angle = Math.PI * 2 * index / mark.sides - Math.PI / 2;
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
  });
  graphics.fillStyle(active ? mark.color : p.background).fillPoints(points, true);
  graphics.lineStyle(line.outline, mark.color).strokePoints(points, true);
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
  for (let x = 32; x < scene.world.width; x += 40) g.lineBetween(x, 32, x, 768);
  for (let y = 32; y < scene.world.height; y += 40) g.lineBetween(32, y, 1368, y);
  for (const node of scene.nodes) {
    const r = node.room;
    g.lineStyle(line.outline, p.edge).strokeRect(r.x, r.y, r.width, r.height);
    artImage(scene, 'wall', node.id, r);
  }
  for (const puzzle of scene.puzzles.values()) {
    puzzle.sources.forEach((r, index) => {
      g.fillStyle(p.source).fillRect(r.x, r.y, r.width, r.height);
      g.lineStyle(line.outline, p.sourceEdge).strokeRect(r.x + 2, r.y + 2, r.width - 4, r.height - 4);
      artImage(scene, 'source', `${puzzle.node}-${index}`, r, 2);
    });
    for (const r of puzzle.targets) {
      const placed = scene.placedTargets.has(r.id);
      g.fillStyle(placed ? p.surface : p.gap).fillRect(r.x, r.y, r.width, r.height);
      g.lineStyle(line.outline, placed ? p.surfaceEdge : p.gapEdge).strokeRect(r.x, r.y, r.width, r.height);
      if (!placed) g.lineBetween(r.x, r.y, r.x + r.width, r.y + r.height);
      artImage(scene, placed ? 'surface' : 'gap', r.id, r, 2);
    }
  }
  for (const node of scene.nodes) {
    drawMark(marks, node.id, node.anchor.x, node.anchor.y, 16, node.active);
    marks.lineStyle(line.outline, nodeMarks[node.id].color).strokeCircle(node.anchor.x, node.anchor.y, 23);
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
    g.lineStyle(line.emphasis, p.reject).strokeCircle(r.x, r.y, 30);
    g.lineBetween(r.x - 8, r.y - 8, r.x + 8, r.y + 8).lineBetween(r.x + 8, r.y - 8, r.x - 8, r.y + 8);
  }
}
