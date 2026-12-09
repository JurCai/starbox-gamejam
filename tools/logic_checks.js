import { coveredBy, footprint } from '../src/core/geometry.js';
import { PhotoScene } from '../src/scenes/PhotoScene.js';
import { ScaleScene } from '../src/scenes/ScaleScene.js';
import { TopologyScene } from '../src/scenes/TopologyScene.js';

function drawable(x = 0, y = 0) {
  const object = { x, y };
  for (const method of ['setDepth', 'setOrigin', 'setAlpha', 'setVisible', 'draw', 'render',
    'fillStyle', 'lineStyle', 'fillRect', 'strokeRect', 'fillCircle', 'strokeCircle', 'lineBetween', 'clear']) {
    object[method] = () => object;
  }
  object.setPosition = (nextX, nextY) => { object.x = nextX; object.y = nextY; return object; };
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
