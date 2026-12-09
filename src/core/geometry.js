export function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

export function contains(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.width &&
    y >= rect.y && y <= rect.y + rect.height;
}

// Test the entire footprint, including seams between adjacent floor rectangles.
export function coveredBy(rect, surfaces) {
  const edges = [rect.x, rect.x + rect.width];
  for (const surface of surfaces) {
    edges.push(Math.max(rect.x, Math.min(rect.x + rect.width, surface.x)));
    edges.push(Math.max(rect.x, Math.min(rect.x + rect.width, surface.x + surface.width)));
  }
  edges.sort((a, b) => a - b);
  for (let index = 1; index < edges.length; index++) {
    if (edges[index] === edges[index - 1]) continue;
    const x = (edges[index] + edges[index - 1]) / 2;
    const intervals = surfaces.filter(surface => x >= surface.x && x <= surface.x + surface.width)
      .map(surface => [surface.y, surface.y + surface.height]).sort((a, b) => a[0] - b[0]);
    let end = rect.y;
    for (const [start, finish] of intervals) {
      if (start > end) break;
      end = Math.max(end, finish);
    }
    if (end < rect.y + rect.height) return false;
  }
  return true;
}

export function footprint(x, y, size) {
  return { x: x - size / 2, y: y - size / 2, width: size, height: size };
}
