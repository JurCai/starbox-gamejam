import { coveredBy, footprint } from '../src/core/geometry.js';
import { PhotoScene } from '../src/scenes/PhotoScene.js';
import { ScaleScene } from '../src/scenes/ScaleScene.js';
import { TopologyScene } from '../src/scenes/TopologyScene.js';
import { WorldScene } from '../src/scenes/WorldScene.js';

function drawable(x = 0, y = 0) {
  const object = { x, y };
  for (const method of ['setInteractive', 'on', 'setDepth', 'setOrigin', 'setAlpha', 'setVisible', 'setScrollFactor', 'setFontSize', 'draw', 'render',
    'setWordWrapWidth', 'fillStyle', 'lineStyle', 'fillRect', 'fillRoundedRect', 'fillPoints', 'strokePoints', 'strokeRect', 'fillCircle', 'strokeCircle', 'lineBetween', 'clear']) {
    object[method] = () => object;
  }
  object.setPosition = (nextX, nextY) => { object.x = nextX; object.y = nextY; return object; };
  object.setVisible = visible => { object.visible = visible; return object; };
  object.setText = () => object;
  object.destroy = () => { object.destroyed = true; };
  return object;
}

function makeScene(Type, level) {
  const scene = new Type();
  scene.world = { width: 1400, height: 800 };
  scene.floors = [];
  scene.walls = [];
  scene.surfaces = [];
  scene.completed = false;
  scene.player = drawable(160, 400);
  scene.keys = { F: {}, E: {} };
  scene.label = () => drawable();
  scene.input = { on() {}, activePointer: { isDown: true } };
  scene.game = { canvas: { addEventListener() {}, removeEventListener() {} } };
  scene.events = { once() {} };
  scene.add = { renderTexture: () => drawable() };
  scene.make = { graphics: () => drawable() };
  scene.cache = { json: { get: () => level } };
  scene.setStatus = text => { scene.status = text; };
  scene.setInstructions = () => {};
  scene.setup();
  return scene;
}

export function runLogicChecks(level) {
  const passed = [];
  function check(name, condition) {
    if (!condition) throw new Error(`${name}，此前通过 ${passed.length} 项`);
    passed.push(name);
  }

  const photo = makeScene(PhotoScene, level);
  check('照片放置前虚空不可通行', !photo.walkable(700, 450));
  photo.beginCapture();
  photo.pointerDown({ x: 300, y: 460 });
  photo.pointerUp({ x: 540, y: 580 });
  check('框选表面生成 240×120 照片预览', photo.mode === 'preview' && photo.photo.surface.width === 240);
  check('照片实体化放置成功', photo.placePhoto({ x: 700, y: 450 }));
  photo.movePlayer(380, 50);
  photo.movePlayer(580, 0);
  photo.tick();
  check('玩家可通过照片桥到达终点', photo.player.x > 1050 && photo.completed);
  photo.player.setPosition(700, 450);
  photo.beginCapture();
  photo.pointerDown({ x: 300, y: 460 });
  photo.pointerUp({ x: 540, y: 580 });
  check('替换桥不会移除玩家脚下支撑', !photo.placePhoto({ x: 400, y: 400 }) && photo.walkable(700, 450));
  const empty = makeScene(PhotoScene, level);
  empty.beginCapture();
  empty.pointerDown({ x: 40, y: 40 });
  empty.pointerUp({ x: 90, y: 90 });
  check('无表面的框选被拒绝', empty.mode === 'framing' && !empty.photo);

  const scale = makeScene(ScaleScene, level);
  check('1 倍方块无法通过 40px 窄缝', !scale.validBlock(scale.blockRect(620, 400, 1)));
  check('0.5 倍方块能够通过窄缝', scale.validBlock(scale.blockRect(620, 400, 0)));
  check('1 倍方块无法连接沟壑岸边', !coveredBy(footprint(904, 400, 24), [...scale.floors, scale.blockRect(950, 400, 1)]));
  scale.player.setPosition(400, 400);
  scale.grab({ x: 400, y: 400 });
  scale.changeLayer(-1);
  scale.dragTo({ x: 550, y: 400 });
  scale.movePlayer(180, 0);
  scale.dragTo({ x: 700, y: 400 });
  scale.release();
  check('缩小穿缝后尺寸定格', scale.passedSlit && scale.blockRect().width === 32);
  scale.movePlayer(140, 0);
  scale.grab({ x: scale.block.x, y: 400 });
  scale.dragTo({ x: 780, y: 400 });
  scale.changeLayer(1);
  scale.changeLayer(1);
  scale.movePlayer(160, 0);
  scale.dragTo({ x: 950, y: 400 });
  scale.release();
  scale.movePlayer(310, 0);
  scale.tick();
  check('放大铺桥可真实过沟通关', scale.completed && scale.blockRect().width === 128);
  check('重抓缩放基于 64px 基础尺寸', scale.blockRect().width === 64 * 2);
  scale.player.setPosition(950, 400);
  check('脚下桥无法被抓走', !scale.grab({ x: 950, y: 400 }));

  const blocked = makeScene(ScaleScene, level);
  blocked.player.setPosition(550, 400);
  blocked.grab({ x: 400, y: 400 });
  blocked.dragTo({ x: 700, y: 400 });
  check('快速拖动无法穿墙', blocked.block.x <= 568);
  blocked.changeLayer(-1);
  blocked.player.setPosition(600, 400);
  blocked.dragTo({ x: 620, y: 400 });
  check('缝内放大会因碰撞被拒绝', !blocked.changeLayer(1) && blocked.block.layer === 0);

  for (const order of [['A', 'B', 'C', 'D', 'E'], ['A', 'B', 'D', 'C', 'E'], ['A', 'D', 'B', 'C', 'E']]) {
    const topology = makeScene(TopologyScene, level);
    check(`初始 C 门物理阻挡 ${order.join('')}`, !topology.walkable(410, 470));
    for (const id of order) {
      const anchor = topology.nodeById.get(id).anchor;
      topology.movePlayer(0, 550 - topology.player.y);
      topology.movePlayer(anchor.x - topology.player.x, 0);
      topology.movePlayer(0, anchor.y - topology.player.y);
      if (!topology.activateNearby()) throw new Error(`路径未能抵达锚点 ${id}`);
    }
    check(`实体路径与锚点可按 ${order.join('')} 通关`, topology.completed && topology.walls.length === 0);
  }
  const locked = makeScene(TopologyScene, level);
  locked.movePlayer(0, 175);
  locked.movePlayer(250, 0);
  locked.movePlayer(0, -230);
  check('非法探索被门挡住且无法远程激活', locked.player.y >= 492 && !locked.activateNearby());
  return passed;
}

export function makeWorldScene(level, saved = null) {
  const scene = new WorldScene();
  scene.testTextures = new Set();
  scene.world = { width: 1400, height: 800 };
  scene.floors = [];
  scene.walls = [];
  scene.surfaces = [];
  scene.completed = false;
  scene.player = drawable(160, 478);
  scene.label = () => drawable();
  scene.input = { on() {} };
  scene.events = { once() {} };
  scene.add = {
    graphics: () => drawable(),
    circle: (x, y) => drawable(x, y),
    text: (x, y) => drawable(x, y),
    rectangle: (x, y) => drawable(x, y),
    renderTexture: () => {
      const texture = drawable();
      scene.testTextures.add(texture);
      texture.destroy = () => { texture.destroyed = true; scene.testTextures.delete(texture); };
      return texture;
    },
  };
  scene.make = { graphics: () => drawable() };
  scene.tweens = { add() {}, chain() {} };
  scene.time = { delayedCall() {} };
  scene.cache = { json: { get: () => level } };
  scene.setStatus = text => { scene.status = text; };
  scene.setInstructions = () => {};
  scene.testSave = saved;
  scene.loadSave = function () {
    if (!this.testSave) { this.saveLoaded = false; return; }
    this.activatedOrder = [...this.testSave.activated];
    this.activatedOrder.forEach(id => { this.nodeById.get(id).active = true; });
    this.placedTargets = new Set(this.testSave.placed);
    this.player.setPosition(this.testSave.player.x, this.testSave.player.y);
    this.saveLoaded = true;
  };
  scene.saveCheckpoint = function () {
    this.testSave = { activated: [...this.activatedOrder], placed: [...this.placedTargets],
      player: { x: this.player.x, y: this.player.y } };
  };
  scene.persistLog = () => {};
  scene.setup();
  return scene;
}

function placeWorldPhoto(scene, source, target) {
  scene.mode = 'framing';
  scene.pointerDown({ x: source.x, y: source.y });
  scene.pointerUp({ x: source.x + source.width, y: source.y + source.height });
  return scene.mode === 'preview' && scene.placePhoto({ x: target.x + target.width / 2, y: target.y + target.height / 2 });
}

export function runWorldLogicChecks(level) {
  const passed = [];
  function check(name, condition) {
    if (!condition) throw new Error(`${name}，此前通过 ${passed.length} 项`);
    passed.push(name);
  }

  check('正式世界按 A、C、E、B、D 空间顺序组织', level.nodes.map(node => node.id).join('') === 'ACEBD');
  check('A/B 各一处照片裂隙，D 两段且 C/E 无独立照片题',
    level.puzzles.map(puzzle => `${puzzle.node}:${puzzle.targets.length}`).join(',') === 'A:1,B:1,D:2');
  const scene = makeWorldScene(level);
  check('A 初始裂隙阻断到锚点的路径', !scene.walkable(160, 300));
  const puzzleA = scene.puzzles.get('A');
  check('A 的取景照片可修复第一道裂隙', placeWorldPhoto(scene, puzzleA.sources[0], puzzleA.targets[0]));
  scene.player.setPosition(scene.nodeById.get('A').anchor.x, scene.nodeById.get('A').anchor.y);
  check('A 激活后 B/D 门开放而 C/E 仍锁定', scene.activateNearby() && scene.openDoor(scene.doors.find(door => door.to === 'B')) &&
    !scene.openDoor(scene.doors.find(door => door.to === 'C')));
  const invalid = makeWorldScene(level);
  invalid.nodeById.get('A').active = true;
  invalid.activatedOrder.push('A');
  invalid.player.setPosition(invalid.nodeById.get('C').anchor.x, invalid.nodeById.get('C').anchor.y);
  check('未满足 B 时 C 锚点被拒绝并记录非法尝试', !invalid.activateNearby() && invalid.invalidAttempts === 1);
  const resumed = makeWorldScene(level, scene.testSave);
  check('检查点往返保留照片实体与激活锚点', resumed.nodeById.get('A').active && resumed.placedTargets.has('A-bridge'));

  const branch = makeWorldScene(level);
  branch.activatedOrder = ['A'];
  branch.nodeById.get('A').active = true;
  branch.syncWalls();
  const puzzleD = branch.puzzles.get('D');
  // 取景按“玩家当前房间”取源表面（与实机一致），故放置前须先站进 D 房对应源表面带。
  const standOn = (scene, surface) => scene.player.setPosition(surface.x + surface.width / 2, surface.y + surface.height / 2);
  standOn(branch, puzzleD.sources[0]);
  check('D 第一道照片裂隙可修复', placeWorldPhoto(branch, puzzleD.sources[0], puzzleD.targets[0]));
  standOn(branch, puzzleD.sources[1]);
  check('D 第二道照片裂隙修复后无剩余', placeWorldPhoto(branch, puzzleD.sources[1], puzzleD.targets[1]) &&
    branch.unmetTargets('D').length === 0);
  branch.player.setPosition(branch.nodeById.get('D').anchor.x, branch.nodeById.get('D').anchor.y);
  check('D 完成两段照片后允许激活', branch.activateNearby());

  const final = makeWorldScene(level);
  for (const id of ['A', 'B', 'D', 'C']) {
    final.nodeById.get(id).active = true;
    final.activatedOrder.push(id);
  }
  final.player.setPosition(final.nodeById.get('E').anchor.x, final.nodeById.get('E').anchor.y);
  check('E 只有 C 与 D 均激活后才能完成汇合', final.activateNearby() && final.completed);

  const capture = makeWorldScene(level);
  capture.player.setPosition(660, 550);
  check('门外取景被拒后仍可移动', !capture.beginCapture() && capture.mode === 'idle' && !capture.freezeMovement);
  capture.player.setPosition(160, 420);
  check('F 进入取景后再次按 F 可取消', capture.beginCapture() && !capture.beginCapture() && capture.mode === 'idle');
  capture.beginCapture();
  capture.pointerDown({ x: 50, y: 50 });
  capture.pointerUp({ x: 80, y: 80 });
  check('空白框选退出取景并给出重试反馈', capture.mode === 'idle' && !capture.freezeMovement && !!capture.rejection);

  const lifecycle = makeWorldScene(level);
  lifecycle.player.setPosition(160, 420);
  const source = lifecycle.puzzles.get('A').sources[0];
  const take = () => {
    lifecycle.mode = 'framing';
    lifecycle.pointerDown(source);
    lifecycle.pointerUp({ x: source.x + source.width, y: source.y + source.height });
  };
  for (let index = 0; index < 20; index++) {
    lifecycle.player.setPosition(160, 420);
    take();
    const old = lifecycle.photo.texture;
    take();
    if (!old.destroyed || lifecycle.testTextures.size !== 1) throw new Error('替换路径泄漏照片对象');
    lifecycle.beginCapture();
    if (lifecycle.testTextures.size) throw new Error('取消路径泄漏照片对象');
    take();
    if (!lifecycle.placePhoto({ x: 160, y: 340 }) || lifecycle.testTextures.size) throw new Error('放置路径泄漏照片对象');
    lifecycle.resetCurrentRoom();
    lifecycle.player.setPosition(160, 420);
    take();
    lifecycle.resetCurrentRoom();
    if (lifecycle.testTextures.size) throw new Error('重置路径泄漏照片对象');
  }
  check('连续 20 轮替换/取消/放置/重置均销毁照片对象（桩验证）', lifecycle.testTextures.size === 0);

  const impact = makeWorldScene(level);
  impact.elapsedMs = 1234;
  impact.player.setPosition(410, 550);
  impact.movePlayer(0, -180);
  check('真实移动撞锁门时记录首次时间且不穿门', impact.player.y >= 512 && impact.firstImpactMs === 1234 && impact.firstImpactKind === 'locked-door');
  impact.elapsedMs = 5000;
  impact.beginCapture();
  impact.movePlayer(0, -20);
  check('再次撞门或取景被拒均不覆盖首次事件', impact.firstImpactMs === 1234 && impact.eventsLog.filter(event => event.type === 'first-impact').length === 1);
  const rejected = makeWorldScene(level);
  rejected.player.setPosition(660, 550);
  rejected.beginCapture();
  rejected.elapsedMs = 100;
  rejected.beginCapture();
  check('零毫秒取景拒绝事件有效且只记一次', rejected.firstImpactMs === 0 && rejected.firstImpactKind === 'rejected-capture' && rejected.eventsLog.filter(event => event.type === 'first-impact').length === 1);
  impact.setScreenshotMode(true);
  check('截图模式隐藏画布 HUD 与反馈', !impact.corridorHud.visible && !impact.feedbackGraphics.visible);
  impact.setScreenshotMode(false);
  check('退出截图模式恢复画布 HUD 与反馈', impact.corridorHud.visible && impact.feedbackGraphics.visible);

  // Real localStorage roundtrip, preserving the user's existing records.
  const store = globalThis.localStorage ?? (() => {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  })();
  const previousStore = globalThis.localStorage;
  if (!previousStore) globalThis.localStorage = store;
  const keys = ['starbox-world-save', 'starbox-playtest-history'];
  const oldValues = keys.map(key => store.getItem(key));
  try {
    WorldScene.prototype.saveCheckpoint.call(impact);
    const restored = makeWorldScene(level);
    WorldScene.prototype.loadSave.call(restored);
    WorldScene.prototype.persistLog.call(restored);
    const run = JSON.parse(store.getItem(keys[1])).find(item => item.startedAt === restored.startedAt);
    check('首次事件时间/来源经真实存储与导出数据保留', restored.firstImpactMs === 1234 && restored.firstImpactKind === 'locked-door' && run.firstImpactMs === 1234 && run.firstImpactKind === 'locked-door');
  } finally {
    keys.forEach((key, index) => oldValues[index] === null ? store.removeItem(key) : store.setItem(key, oldValues[index]));
    if (!previousStore) delete globalThis.localStorage;
  }

  for (const order of ['ABCDE', 'ABDCE', 'ADBCE']) {
    const world = makeWorldScene(level);
    let previous = world.nodeById.get('A');
    for (const id of order) {
      world.movePlayer(previous.room.x + previous.room.width / 2 - world.player.x, 0);
      world.movePlayer(0, 550 - world.player.y);
      const node = world.nodeById.get(id);
      world.movePlayer(node.room.x + node.room.width / 2 - world.player.x, 0);
      world.movePlayer(0, 435 - world.player.y);
      const puzzle = world.puzzles.get(id);
      if (puzzle) {
        for (let index = 0; index < puzzle.targets.length; index++) {
          const source = puzzle.sources[index];
          world.movePlayer(0, source.y + source.height / 2 - world.player.y);
          if (!placeWorldPhoto(world, source, puzzle.targets[index])) throw new Error(`${order} 的 ${id} 照片无法放置`);
        }
      }
      world.movePlayer(0, node.anchor.y - world.player.y);
      world.movePlayer(node.anchor.x - world.player.x, 0);
      if (!world.activateNearby()) throw new Error(`${order} 无法抵达并激活 ${id}`);
      previous = node;
    }
    check(`正式世界实体移动与照片路径按 ${order} 通关`, world.completed && world.activatedOrder.join('') === order);
    world.toggleReplay();
    world.toggleReplay();
    check(`终局 ${order} 可收起并重看双序回放`, world.replayVisible && world.replayObjects.length > 0);
  }

  return passed;
}
