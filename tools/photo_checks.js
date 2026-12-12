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
  check('默认 I02、白名单拒绝任意路径并保留旧版入口', selectedLevel() === 'return' && selectedLevel('?level=../../evil') === 'return' && selectedLevel('?level=return') === 'return' && selectedLevel('?level=expansion') === 'expansion' && selectedLevel('?level=main') === 'main');
  check('未显影源不可捕获', !capture(frame, 'origin', level.sources, state).ok);
  state.activate('start');
  check('锚点条件显影允许捕获', capture(frame, 'origin', level.sources, state).ok);
  check('不可跨房一次取景', !capture(frame, 'destination', level.sources, state).ok);
  check('部分片段拒绝并返回高亮区域', capture({ ...frame, width: 30 }, 'origin', level.sources, state).reason === 'partial');
  check('贴边取景允许缩放与像素取整误差', capture({ x: 4, y: 4, width: 52, height: 22 }, 'origin', level.sources, state).ok);
  check('明显漏框仍拒绝', capture({ x: 14, y: 14, width: 32, height: 12 }, 'origin', level.sources, state).reason === 'partial');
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
  const group = structuredClone(level);
  group.photo = { maxPieces: 2, rotation: true };
  group.sources = [
    { id: 'left', room: 'origin', kind: 'material', rect: { x: 40, y: 180, width: 40, height: 40 } },
    { id: 'right', room: 'origin', kind: 'material', rect: { x: 240, y: 260, width: 40, height: 40 } },
    { id: 'decoy', room: 'origin', kind: 'material', rect: { x: 40, y: 340, width: 40, height: 40 } },
  ];
  group.patterns.echo.pieces = [{ kind: 'material', x: 0, y: 0, width: 40, height: 40 }, { kind: 'material', x: 200, y: 80, width: 40, height: 40 }];
  group.targets[0].rect = { x: 0, y: 0, width: 240, height: 120 };
  const groupState = new WorldState(group), gc = new PhotoController(group, groupState);
  const good = capture({ x: 40, y: 180, width: 240, height: 120 }, 'origin', group.sources, groupState);
  check('两片取景排除框外诱饵并归一化位置', good.ok && good.photo.pieces.length === 2 && good.photo.pieces[1].x === 200 && good.photo.pieces[1].y === 80);
  check('图案匹配不依赖 source ID 与数组顺序', match({ ...good.photo, sourceIds: ['other', 'ids'], pieces: good.photo.pieces.slice().reverse() }, group.targets[0], group.patterns).ok);
  check('框入三片明确拒绝', capture({ x: 40, y: 180, width: 240, height: 200 }, 'origin', group.sources, groupState).reason === 'count');
  check('双片任一部分覆盖均拒绝', capture({ x: 40, y: 180, width: 220, height: 120 }, 'origin', group.sources, groupState).reason === 'partial');
  const wrong = capture({ x: 40, y: 180, width: 40, height: 200 }, 'origin', group.sources, groupState);
  gc.photo = wrong.photo; gc.mode = 'preview';
  check('错误两片组合拒绝且照片/目标不变', wrong.ok && !gc.place({ x: 120, y: 60 }, 'destination').ok && gc.photo === wrong.photo && !groupState.placedTargets.size);
  const rg = rotate(good.photo);
  check('双片旋转同时改变相对偏移', rg.width === 120 && rg.height === 240 && rg.pieces[0].x === 80 && rg.pieces[1].x === 0 && rg.pieces[1].y === 200);
  gc.photo = good.photo;
  check('合法双片放置成功', gc.place({ x: 120, y: 60 }, 'destination').ok);
  groupState.resetRoom('destination');
  gc.begin('origin'); gc.down({ x: 40, y: 180 }); gc.up({ x: 280, y: 300 }, 'origin');
  check('重置后双片源可重复拍摄', gc.photo?.pieces.length === 2 && !groupState.placedTargets.size);
  const saveGroup = new SaveStore(group, storage);
  saveGroup.save({ activated: [], placed: [], player: { x: 40, y: 180 } });
  const loaded = saveGroup.load().value;
  check('双片手持和旋转不写存档，读档可重新拍摄', !('photo' in loaded) && capture({ x: 40, y: 180, width: 240, height: 120 }, 'origin', group.sources, new WorldState(group)).ok);
  const preserved = memory.get(store.key);
  other.save({ activated: [], placed: [], player: { x: 10, y: 10 }, photo: { texture: 'must-not-save' } });
  check('自动保存前备份不兼容数据且白名单排除手持照片', [...memory].some(([key, value]) => key.startsWith(store.key + ':preserved:') && value === preserved) && !('photo' in other.load().value));
  const malformed = other.load().value;
  malformed.elapsedMs = -1;
  storage.setItem(other.key, JSON.stringify(malformed));
  check('拒绝非法计时存档', other.load().reason === 'invalid');
  gc.cancel();
  check('统一取消清空照片并解冻移动', gc.mode === 'idle' && !gc.photo && !gc.frozen);
  const badCount = { ...good.photo, pieces: [good.photo.pieces[0]] };
  gc.photo = badCount; gc.mode = 'preview';
  check('错误片数拒绝且世界状态不变', !gc.place({ x: 120, y: 60 }, 'destination').ok && gc.photo === badCount && !groupState.placedTargets.size);
  const displaced = { ...good.photo, pieces: good.photo.pieces.map((p, i) => ({ ...p, x: p.x + (i ? 10 : 0) })) };
  gc.photo = displaced;
  check('相对偏移错误拒绝且照片不变', !gc.place({ x: 120, y: 60 }, 'destination').ok && gc.photo === displaced && !groupState.placedTargets.size);
  return passed;
}
