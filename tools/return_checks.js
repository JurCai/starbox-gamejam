import { makeWorldScene } from './logic_checks.js';
import { walkTo, solveTarget } from './expansion_checks.js';
import { capture, rotate, match, placement } from '../src/mechanics/photo/PhotoRules.js';
import { SaveStore } from '../src/world/SaveStore.js';
import { WorldScene } from '../src/scenes/WorldScene.js';
import { validateLevel } from '../src/world/LevelValidator.js';
import { selectedLevel } from '../src/world/LevelLoader.js';

export function runReturnChecks(level, solutions, stable) {
  const passed = [], check = (name, ok) => { if (!ok) throw new Error(name); passed.push(name); };
  check('回溯候选结构有效，八房九节点', validateLevel(level) && level.rooms.length === 8 && level.nodes.length === 9);
  check('开发入口隔离且默认仍为八房', selectedLevel('?level=return') === 'return' && selectedLevel() === 'expansion');
  const scene = makeWorldScene(level), target = level.targets.find(t => t.id === 'I.restore');
  const solution = solutions.placements['I.restore'], a = scene.state.roomById.get('A');
  check('I 复用 A 锚点与房间', scene.nodeById.get('I').roomId === 'A' &&
    JSON.stringify(scene.nodeById.get('I').anchor) === JSON.stringify(scene.nodeById.get('A').anchor));
  check('开局 I 不可见且终局片段隐藏', !scene.state.presentNodes.some(n => n.id === 'I') &&
    level.sources.filter(s => s.id.startsWith('I.')).every(s => !scene.state.visible(s)));
  check('新裂隙开局不阻挡原 A 路线', scene.walkable(184, 185));
  const fake = { pieces: level.patterns[target.accepts[0].pattern].pieces, quarterTurns: 1 };
  check('隐藏目标无法远程提前放置', !placement(fake, solution.point, 'A', level, scene.state).ok);
  check('纯状态不能提前放置隐藏裂隙', !scene.state.place('I.restore'));
  check('纯状态不能绕过 H 激活 I', !scene.state.activate('I'));
  for (const id of 'ABCDEFGH') {
    const node = scene.nodeById.get(id);
    for (const target of node.requiredTargets) solveTarget(scene, solutions.placements[target]);
    walkTo(scene, node.anchor);
    check('回溯前实体路线 ' + id, scene.activateNearby());
  }
  check('H 后不终局，显示返回 A 的引导', !scene.completed && !scene.completedAt && !scene.replayVisible && scene.status.includes('A 房'));
  check('H 后 I 接替原 A，锚点锁存保留', scene.nodeById.get('A').active &&
    scene.state.presentNodes.some(n => n.id === 'I') && !scene.state.presentNodes.some(n => n.id === 'A'));
  check('新裂隙 H 后具有碰撞', !scene.walkable(184, 185));
  check('条件显影仅记录三次', scene.eventsLog.filter(e => e.type === 'source-revealed' && e.sourceId.startsWith('I.')).length === 3);
  const memory = new Map(), storage = {getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value)};
  scene.store = new SaveStore(level, storage);
  WorldScene.prototype.saveCheckpoint.call(scene);
  const checkpoint = memory.get(scene.store.key);
  const resumed = makeWorldScene(level); resumed.store = new SaveStore(level, storage);
  WorldScene.prototype.loadSave.call(resumed); resumed.syncWalls();
  check('H 检查点读档仍未通关且 I 已显影', resumed.saveLoaded && !resumed.completed && resumed.state.visible(target));
  check('候选存档不覆盖八房存档', scene.store.key !== new SaveStore(stable, storage).key);
  const forged = JSON.parse(checkpoint); forged.activated = ['A']; forged.placed.push('I.restore');
  memory.set(scene.store.key, JSON.stringify(forged));
  check('拒绝 H 前伪造终局放置存档', new SaveStore(level, storage).load().reason === 'invalid');
  memory.set(scene.store.key, checkpoint);
  walkTo(resumed, solution.fromPoint);
  check('可从 H 实际走回 A，叙事进入 I 初始态', resumed.roomStory === a.phases[0].story.join(' ') && resumed.currentNode().id === 'I');
  const pieces = level.sources.filter(s => s.id.startsWith('I.'));
  const alpha = pieces.find(s => s.id === 'I.first').rect, beta = pieces.find(s => s.id === 'I.second').rect;
  const take = frame => capture(frame, 'A', level.sources, resumed.state);
  for (const margin of [0, 8, 12]) {
    const result = take({x: alpha.x - margin, y: alpha.y - margin,
      width: beta.x + beta.width - alpha.x + 2 * margin, height: beta.y + beta.height - alpha.y + 2 * margin});
    check('初始轮廓留边 ' + margin + 'px 取景、旋转正确', result.ok && result.photo.pieces.length === 2 && match(rotate(result.photo), target, level.patterns).ok);
  }
  const single = take(alpha);
  check('单片不匹配终局', single.ok && !match(rotate(single.photo), target, level.patterns).ok);
  const unturned = take(solution.frame);
  check('正确双片不旋转仍拒绝', unturned.ok && !match(unturned.photo, target, level.patterns).ok);
  const wrong = take({x: alpha.x, y: alpha.y, width: 40, height: 120});
  check('诱饵组合可拍但旋转后仍不匹配', wrong.ok && !match(rotate(wrong.photo), target, level.patterns).ok);
  const triple = take({x: alpha.x, y: alpha.y, width: 136, height: 120});
  check('完整三片仍拒绝', !triple.ok && triple.reason === 'count');
  resumed.photoController.photo = rotate(wrong.photo); resumed.photoController.mode = 'preview';
  const held = resumed.photoController.photo, before = resumed.placedTargets.size;
  check('错误终局放置保留照片与世界', !resumed.photoController.place(solution.point, 'A').ok &&
    resumed.photoController.photo === held && resumed.placedTargets.size === before);
  resumed.disposePhoto();
  const anchorCount = resumed.activatedOrder.length;
  resumed.resetCurrentRoom();
  check('回溯 A 重置不撤销锚点和条件显影', resumed.activatedOrder.length === anchorCount && resumed.state.visible(pieces[0]) && !resumed.completed);
  solveTarget(resumed, solutions.placements['A.bridge']);
  solveTarget(resumed, solution);
  check('终局放置后仍须 E 激活', !resumed.completed && resumed.placedTargets.has('I.restore') && resumed.roomStory === a.phases[0].storyRepaired);
  walkTo(resumed, resumed.nodeById.get('I').anchor);
  check('同一锚点 E 激活 I 不被旧 A 拦截', resumed.activateNearby() && resumed.completed && resumed.activatedOrder.join('') === 'ABCDEFGHI');
  check('只触发一次真正终局与回放', resumed.eventsLog.filter(e => e.type === 'world-completed').length === 1 && resumed.replayVisible);
  check('回放包含返回 A 的实体路线与 I 节点', resumed.eventsLog.filter(e => e.type === 'room-entered' && e.room === 'A').length >= 2 && resumed.activatedOrder.at(-1) === 'I');
  resumed.store = new SaveStore(level, storage); WorldScene.prototype.saveCheckpoint.call(resumed);
  const finished = makeWorldScene(level); finished.store = new SaveStore(level, storage);
  WorldScene.prototype.loadSave.call(finished); finished.syncWalls();
  check('真正终局读档保留 I 和最终叙事', finished.completed && finished.roomStory === a.phases[0].storyActive);
  return passed;
}
