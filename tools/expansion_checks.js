import { WorldScene } from '../src/scenes/WorldScene.js';
import { SaveStore } from '../src/world/SaveStore.js';
import { makeWorldScene } from './logic_checks.js';
import { capture } from '../src/mechanics/photo/PhotoRules.js';

// Route through actual collision geometry. Every waypoint goes through movePlayer.
export function walkTo(scene, destination) {
  const step = 10;
  const key = (x, y) => `${x},${y}`;
  const start = { x: Math.round(scene.player.x / step) * step, y: Math.round(scene.player.y / step) * step };
  const original = { x: scene.player.x, y: scene.player.y };
  scene.movePlayer(start.x - scene.player.x, start.y - scene.player.y);
  if (Math.hypot(scene.player.x - start.x, scene.player.y - start.y) > 1) throw new Error('无法接入导航网格');
  const queue = [start], previous = new Map([[key(start.x, start.y), null]]);
  let found;
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index];
    if (Math.hypot(point.x - destination.x, point.y - destination.y) <= 12) { found = point; break; }
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const next = { x: point.x + dx, y: point.y + dy }, id = key(next.x, next.y);
      if (previous.has(id) || next.x < 12 || next.y < 12 || next.x > scene.world.width - 12 || next.y > scene.world.height - 12) continue;
      if (![0.5, 1].every(ratio => scene.walkable(point.x + dx * ratio, point.y + dy * ratio))) continue;
      previous.set(id, point); queue.push(next);
    }
  }
  if (!found) throw new Error(`BFS 无路: ${JSON.stringify(original)} -> ${JSON.stringify(destination)}, placed=${[...scene.placedTargets]}`);
  const path = [];
  for (let point = found; previous.get(key(point.x, point.y)); point = previous.get(key(point.x, point.y))) path.push(point);
  for (const point of path.reverse()) {
    scene.movePlayer(point.x - scene.player.x, point.y - scene.player.y);
    scene.observeRoom();
    if (Math.hypot(point.x - scene.player.x, point.y - scene.player.y) > 0.1) throw new Error('真实移动被碰撞阻挡');
  }
  return path.length * step;
}

export function solveTarget(scene, solution) {
  walkTo(scene, solution.fromPoint);
  if (scene.mode !== 'idle') scene.beginCapture();
  if (!scene.beginCapture()) throw new Error(`无法取景 ${solution.target}`);
  const r = solution.frame;
  scene.pointerDown(r);
  scene.pointerUp({ x: r.x + r.width, y: r.y + r.height });
  if (scene.mode !== 'preview') throw new Error(`捕获失败 ${solution.target}: ${scene.status}`);
  for (let i = 0; i < solution.quarterTurns; i++) scene.rotatePhoto();
  walkTo(scene, solution.placeFrom);
  if (!scene.placePhoto(solution.point)) throw new Error(`放置失败 ${solution.target}: ${scene.status}`);
}

export function runExpansionChecks(level, solutions) {
  const passed = [];
  const check = (name, condition) => { if (!condition) throw new Error(name); passed.push(name); };
  for (const order of solutions.orders) {
    // Reverse E's target order in alternate routes to exercise either merge order.
    let scene = makeWorldScene(level);
    const memory = new Map();
    const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
    let resumedPrefixes = 0;
    let distance = 0;
    for (const id of order) {
      const node = scene.nodeById.get(id);
      const targets = [...node.requiredTargets];
      if (order.indexOf('D') < order.indexOf('B')) targets.reverse();
      // Target ordering is only reversed for independent targets, not local chains.
      if (targets.some(target => level.sources.some(source => source.when?.targets?.includes(target)))) targets.sort((a, b) => node.requiredTargets.indexOf(a) - node.requiredTargets.indexOf(b));
      for (const target of targets) solveTarget(scene, solutions.placements[target]);
      distance += walkTo(scene, node.anchor);
      if (!scene.activateNearby()) throw new Error(`无法激活 ${id} in ${order}: ${scene.status}`);
      if (id !== level.completionNode && scene.completed) throw new Error('提前终局');
      scene.store = new SaveStore(scene.level, storage);
      WorldScene.prototype.saveCheckpoint.call(scene);
      const resumed = makeWorldScene(level);
      resumed.store = new SaveStore(resumed.level, storage);
      WorldScene.prototype.loadSave.call(resumed);
      resumed.syncWalls();
      if (!resumed.saveLoaded || resumed.photo || resumed.activatedOrder.join('') !== scene.activatedOrder.join('')) throw new Error('v2 checkpoint mismatch');
      scene = resumed;
      resumedPrefixes++;
    }
    check(`BFS + 真实 movePlayer 完整路径 ${order}`, scene.completed && scene.activatedOrder.join('') === order && scene.placedTargets.size === level.targets.length);
    check('逐锚点版本化存档恢复并继续路径 ' + order, resumedPrefixes === level.nodes.length);
    check('实际房间路线日志 ' + order, scene.eventsLog.filter(event => event.type === 'room-entered' && event.room).length > 8);
    scene.showCompletionOverlay();
    scene.toggleReplay(); scene.toggleReplay();
    check(`回放重看 ${order}`, scene.replayVisible);
  }
  const scene = makeWorldScene(level);
  const conditional = level.sources.find(source => source.when?.targets?.length);
  const captureConditional = () => capture(conditional.rect, conditional.room, level.sources, scene.state, 2);
  check('本房条件片段初始不可捕获', !captureConditional().ok);
  const condition = conditional.when.targets[0];
  scene.state.place(condition);
  check('前一目标完成后条件显影', captureConditional().ok);
  scene.state.resetRoom(conditional.room);
  check('本房重置后显影条件回退', !captureConditional().ok);
  const reveals = scene.eventsLog.filter(event => event.type === 'source-revealed').length;
  scene.syncWalls(); scene.syncWalls();
  check('显影日志不按帧重复', scene.eventsLog.filter(event => event.type === 'source-revealed').length === reveals);
  return passed;
}
