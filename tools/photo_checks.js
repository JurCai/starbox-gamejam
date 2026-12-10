import { capture, match, rotate } from '../src/mechanics/photo/PhotoRules.js';
import { PhotoController } from '../src/mechanics/photo/PhotoController.js';
import { WorldState } from '../src/world/WorldState.js';
import { SaveStore } from '../src/world/SaveStore.js';
import { selectedLevel } from '../src/world/LevelLoader.js';

export function runPhotoChecks() {
  const passed = [];
  const check = (name, value) => { if (!value) throw new Error(name); passed.push(name); };
  const level = { id: 'fixture', schemaVersion: 2, contentVersion: 1, completionNode: 'end',
    rooms: ['origin', 'destination'].map(id => ({ id, rect: { x: 0, y: 0, width: 300, height: 300 }, story: [] })),
    nodes: [{ id: 'start', room: 'origin', deps: [], requiredTargets: [] }, { id: 'end', room: 'destination', deps: ['start'], requiredTargets: ['bridge'] }],
    sources: [{ id: 'source', room: 'origin', kind: 'echo', rect: { x: 0, y: 0, width: 60, height: 30 }, when: { anchors: ['start'] } }],
    patterns: { echo: { pieces: [{ kind: 'echo', x: 0, y: 0, width: 60, height: 30 }] } },
    targets: [{ id: 'bridge', room: 'destination', rect: { x: 200, y: 150, width: 60, height: 30 }, accepts: [{ pattern: 'echo', quarterTurns: 0 }] }] };
  const state = new WorldState(level), controller = new PhotoController(level, state);
  const frame = { x: 0, y: 0, width: 60, height: 30 };
  check('白名单拒绝任意路径且保留 main 回退', selectedLevel('?level=../../evil') === 'main' && selectedLevel('?level=expansion') === 'expansion');
  check('未显影源不可捕获', !capture(frame, 'origin', level.sources, state).ok);
  state.activate('start');
  check('锚点条件显影允许捕获', capture(frame, 'origin', level.sources, state).ok);
  check('不可跨房一次取景', !capture(frame, 'destination', level.sources, state).ok);
  check('部分片段拒绝并返回高亮区域', capture({ ...frame, width: 30 }, 'origin', level.sources, state).reason === 'partial');
  controller.begin('origin'); controller.down({ x: 0, y: 0 }); controller.up({ x: 60, y: 30 }, 'origin');
  const held = controller.photo;
  check('preview 可移动并携带来源签名', controller.mode === 'preview' && !controller.frozen && held.originRoom === 'origin');
  check('玩家不在目标房不能远程放置且照片不消耗', !controller.place({ x: 230, y: 165 }, 'origin').ok && controller.photo === held && state.placedTargets.size === 0);
  check('错误类型不匹配', !match({ ...held, pieces: held.pieces.map(piece => ({ ...piece, kind: 'wrong' })) }, level.targets[0], level.patterns).ok);
  check('跨房合法放置并清空手持状态', controller.place({ x: 230, y: 165 }, 'destination').ok && state.placedTargets.has('bridge') && !controller.photo);
  state.activate('end'); state.resetRoom('destination');
  check('本房重置不撤销锚点、不清理跨房源显影', !state.placedTargets.size && state.completed && state.visible(level.sources[0]));
  const memory = new Map(), storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  storage.setItem('starbox-world-save', JSON.stringify({ activated: ['start'], placed: [], player: { x: 0, y: 0 } }));
  const store = new SaveStore(level, storage);
  check('v2 不加载五房旧存档', !store.load().value);
  store.save({ activated: ['start'], placed: [], player: { x: 10, y: 10 } });
  check('v2 保存版本与关卡，不携带 Phaser 对象', store.load().value.levelId === 'fixture' && !('photo' in store.load().value));
  const other = new SaveStore({ ...level, contentVersion: 2 }, storage);
  check('不兼容存档保留原始数据并返回原因', other.load().reason === 'incompatible' && store.load().value.contentVersion === 1);
  controller.cancel();
  check('preview 外 Q 无效', !controller.rotate() && controller.mode === 'idle');
  const turned = rotate(held);
  check('旋转同步交换宽高与签名', turned.width === 30 && turned.height === 60 && turned.quarterTurns === 1 && turned.pieces[0].width === 30);
  check('四次旋转回到原始签名', JSON.stringify(rotate(rotate(rotate(turned)))) === JSON.stringify(held));
  check('错误旋转拒绝', !match(turned, level.targets[0], level.patterns).ok);
  controller.begin('origin'); controller.down({ x: 0, y: 0 }); controller.up({ x: 60, y: 30 }, 'origin');
  controller.rotate();
  const wrongDirection = controller.photo;
  check('方向错误照片保持 preview 且不改目标', !controller.place({ x: 230, y: 165 }, 'destination').ok && controller.photo === wrongDirection && !state.placedTargets.size);
  return passed;
}
