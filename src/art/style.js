export const palette = {
  background: 0x10151b, floor: 0x2d3b47, corridor: 0x263640, grid: 0x3c4b58,
  wall: 0x71818f, edge: 0x667d8c, source: 0x4c9a82, sourceEdge: 0x9fe3c5,
  surface: 0x8fd8bb, surfaceEdge: 0xd5f5de, gap: 0x122027, gapEdge: 0x65a994,
  anchorIdle: 0x617783, doorOpen: 0x31564d, doorLocked: 0x9b636a,
  text: 0xe1e8ee, muted: 0x91a3b1, player: 0xf2ce79, reject: 0xef8994,
  selection: 0xffffff, button: 0x25323f, buttonEdge: 0x526576,
};

export const line = { grid: 1, outline: 2, emphasis: 3 };
export const opacity = { grid: 0.3, preview: 0.55, overlay: 0.95 };
export const nodeMarks = {
  A: { color: 0xe9c776, sides: 3 }, B: { color: 0x8fd8bb, sides: 4 },
  C: { color: 0x87b7e8, sides: 5 }, D: { color: 0xe6a97d, sides: 6 },
  E: { color: 0xc4a6e8, sides: 7 },
  F: { color: 0x75c7d6, sides: 4 }, G: { color: 0xdba5bc, sides: 6 },
  H: { color: 0xcbdc83, sides: 8 },
  I: { color: 0xe9c776, sides: 8 },
};

export function nodeMark(id) {
  if (nodeMarks[id]) return nodeMarks[id];
  const seed = [...String(id)].reduce((value, char) => value + char.codePointAt(0), 0);
  return Object.values(nodeMarks)[seed % Object.values(nodeMarks).length];
}

export function cssColor(color) { return `#${color.toString(16).padStart(6, '0')}`; }

export function applyPageStyle() {
  for (const [key, color] of Object.entries(palette)) {
    document.documentElement.style.setProperty(`--${key}`, cssColor(color));
  }
}
