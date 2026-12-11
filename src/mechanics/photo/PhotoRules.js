import { overlaps } from '../../core/geometry.js';
import { requirementsMet } from '../../world/Requirements.js';

// The visible source outline is stroked on its edge, while pointer coordinates
// are quantized by the scaled canvas. Treat a tiny edge miss as an intentional
// full capture so tracing the visible border does not reject the whole drag.
const FRAME_EDGE_TOLERANCE = 12;

export function bounds(pieces) {
  const x = Math.min(...pieces.map(piece => piece.x)), y = Math.min(...pieces.map(piece => piece.y));
  return { x, y, width: Math.max(...pieces.map(piece => piece.x + piece.width)) - x,
    height: Math.max(...pieces.map(piece => piece.y + piece.height)) - y };
}
export function normalize(pieces) {
  const box = bounds(pieces);
  return { pieces: pieces.map(piece => ({ ...piece, x: piece.x - box.x, y: piece.y - box.y })), width: box.width, height: box.height };
}
export function rotate(photo) {
  const pieces = photo.pieces.map(piece => ({ ...piece, x: photo.height - piece.y - piece.height,
    y: piece.x, width: piece.height, height: piece.width }));
  return { ...photo, ...normalize(pieces), quarterTurns: (photo.quarterTurns + 1) % 4 };
}
export function capture(frame, room, sources, state, maxPieces = 2) {
  const available = sources.filter(source => source.room === room && requirementsMet(source.when, state));
  const touched = available.filter(source => overlaps(frame, source.rect));
  if (!touched.length) return { ok: false, reason: 'empty' };
  const partial = touched.filter(source => source.rect.x < frame.x - FRAME_EDGE_TOLERANCE ||
    source.rect.y < frame.y - FRAME_EDGE_TOLERANCE ||
    source.rect.x + source.rect.width > frame.x + frame.width + FRAME_EDGE_TOLERANCE ||
    source.rect.y + source.rect.height > frame.y + frame.height + FRAME_EDGE_TOLERANCE);
  if (partial.length) return { ok: false, reason: 'partial', rects: partial.map(source => source.rect) };
  if (touched.length > maxPieces) return { ok: false, reason: 'count', pieceCount: touched.length };
  const shape = normalize(touched.map(source => ({ kind: source.kind, mark: source.mark, ...source.rect })));
  return { ok: true, photo: { ...shape, quarterTurns: 0, originRoom: room, directional: touched.some(source => source.directional), sourceIds: touched.map(source => source.id) } };
}
const close = (a, b) => Math.abs(a - b) <= 2;
export function samePattern(left, right) {
  if (left.length !== right.length) return false;
  const remaining = [...right];
  return left.every(piece => {
    const index = remaining.findIndex(other => other.kind === piece.kind &&
      ['x', 'y', 'width', 'height'].every(key => close(piece[key], other[key])));
    if (index < 0) return false;
    remaining.splice(index, 1);
    return true;
  });
}
export function match(photo, target, patterns) {
  for (const option of target.accepts) {
    const expected = patterns[option.pattern].pieces;
    if (samePattern(photo.pieces, expected) && photo.quarterTurns === option.quarterTurns) return { ok: true, pattern: option.pattern };
  }
  const options = target.accepts.map(option => ({ ...option, pieces: patterns[option.pattern].pieces }));
  if (options.every(option => option.pieces.length !== photo.pieces.length)) return { ok: false, reason: 'count' };
  if (options.some(option => option.quarterTurns !== photo.quarterTurns)) return { ok: false, reason: 'direction' };
  return { ok: false, reason: 'pattern' };
}
export function placement(photo, point, room, level, state) {
  const candidates = level.targets.filter(target => target.room === room && state.visible(target) && !state.placedTargets.has(target.id) &&
    Math.abs(point.x - (target.rect.x + target.rect.width / 2)) < 90 &&
    Math.abs(point.y - (target.rect.y + target.rect.height / 2)) < 90);
  const distance = target => Math.hypot(point.x - target.rect.x - target.rect.width / 2, point.y - target.rect.y - target.rect.height / 2);
  const target = candidates.sort((a, b) => distance(a) - distance(b))[0];
  if (!target) return { ok: false, reason: 'location' };
  return { ...match(photo, target, level.patterns), target };
}
