import { requirementsMet } from './Requirements.js';
import { contains, coveredBy, footprint, overlaps } from '../core/geometry.js';

export class CollisionWorld {
  constructor(level, state) { this.level = level; this.state = state; }
  open(door) { return requirementsMet({ anchors: door.requires }, this.state); }
  regions(target) {
    const pattern = this.level.patterns[target.accepts[0].pattern];
    return pattern.pieces.map(piece => ({ x: target.rect.x + piece.x, y: target.rect.y + piece.y,
      width: piece.width, height: piece.height }));
  }
  snapshot() {
    const surfaces = [], walls = [...(this.level.walls ?? []), ...this.level.doors.filter(door => !this.open(door)).map(door => door.rect)];
    for (const target of this.level.targets) {
      if (!this.state.visible(target)) continue;
      const regions = this.regions(target);
      (this.state.placedTargets.has(target.id) ? surfaces : walls).push(...regions);
    }
    return { floors: this.level.floors, walls, surfaces };
  }
  roomAt(point) { return this.level.rooms.find(room => [room.rect, ...(room.regions ?? [])].some(rect => contains(rect, point.x, point.y))) ?? null; }
  safe(point) {
    const areas = this.snapshot(), rect = footprint(point.x, point.y, 24);
    return coveredBy(rect, [...areas.floors, ...areas.surfaces]) && !areas.walls.some(wall => overlaps(rect, wall));
  }
  safePosition(point, roomId) {
    if (this.safe(point)) return point;
    const entry = this.level.rooms.find(room => room.id === roomId)?.entry ?? this.level.spawn;
    return this.safe(entry) ? entry : this.level.spawn;
  }
}
