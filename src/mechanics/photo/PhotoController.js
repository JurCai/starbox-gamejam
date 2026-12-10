import { capture, placement, rotate } from './PhotoRules.js';

export class PhotoController {
  constructor(level, state) { this.level = level; this.state = state; this.cancel(); }
  get frozen() { return this.mode === 'framing' || this.mode === 'selecting'; }
  cancel() { this.mode = 'idle'; this.photo = null; this.start = null; }
  begin(room) {
    if (this.mode !== 'idle') { this.cancel(); return { ok: false, reason: 'cancel' }; }
    if (!this.level.sources.some(source => source.room === room && this.state.visible(source))) return { ok: false, reason: 'unavailable' };
    this.mode = 'framing';
    return { ok: true };
  }
  down(point) {
    if (this.mode !== 'framing') return false;
    this.start = point; this.mode = 'selecting'; return true;
  }
  up(point, room) {
    if (this.mode !== 'selecting') return { ok: false, reason: 'inactive' };
    const frame = { x: Math.min(this.start.x, point.x), y: Math.min(this.start.y, point.y),
      width: Math.abs(this.start.x - point.x), height: Math.abs(this.start.y - point.y) };
    const result = capture(frame, room, this.level.sources, this.state, this.level.photo?.maxPieces ?? 2);
    if (!result.ok) this.cancel();
    else { this.photo = result.photo; this.mode = 'preview'; }
    return result;
  }
  place(point, room) {
    if (!this.photo || this.mode !== 'preview') return { ok: false, reason: 'inactive' };
    const result = placement(this.photo, point, room, this.level, this.state);
    if (result.ok) { this.state.place(result.target.id); this.cancel(); }
    return result;
  }
  rotate() {
    if (this.mode !== 'preview' || !this.photo) return false;
    this.photo = rotate(this.photo);
    return true;
  }
}
