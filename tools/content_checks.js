import { capture, match } from '../src/mechanics/photo/PhotoRules.js';
import { WorldState } from '../src/world/WorldState.js';
import { makeWorldScene } from './logic_checks.js';
import { solveTarget, walkTo } from './expansion_checks.js';

export function runContentChecks(level, solutions) {
  const passed = [];
  const check = (name, ok) => { if (!ok) throw new Error(name); passed.push(name); };
  const state = new WorldState(level), target = level.targets.find(t => t.id === 'G.pair');
  const source = id => level.sources.find(s => s.id === id).rect;
  const alpha = source('G.alpha'), beta = source('G.beta'), decoy = source('G.decoy');
  const take = rect => capture(rect, 'G', level.sources, state);
  const wrong = take({ x: decoy.x, y: decoy.y, width: alpha.x + alpha.width - decoy.x, height: alpha.height });
  check('邻近诱饵与 alpha 可拍成两片但不匹配', wrong.ok && wrong.photo.pieces.length === 2 && !match(wrong.photo, target, level.patterns).ok);
  for (const margin of [0, 1, 4, 8, 12]) {
    const result = take({ x: alpha.x - margin, y: alpha.y - margin,
      width: beta.x + beta.width - alpha.x + margin * 2, height: beta.y + beta.height - alpha.y + margin * 2 });
    check(`G 正确双片外留 ${margin}px 仍只选中正确图案`, result.ok && result.photo.sourceIds.length === 2 &&
      !result.photo.sourceIds.includes('G.decoy') && match(result.photo, target, level.patterns).ok);
  }
  check('完整框住三片仍按数量拒绝', take({ x: decoy.x, y: decoy.y,
    width: beta.x + beta.width - decoy.x, height: beta.y + beta.height - decoy.y }).reason === 'count');
  check('明显切断正确片段仍拒绝', take({ x: alpha.x + 20, y: alpha.y,
    width: beta.x + beta.width - alpha.x - 20, height: beta.y + beta.height - alpha.y }).reason === 'partial');
  check('G 无提前答案提示，F/H 教学保留', !level.tutorial.hints.some(h => h.key === 'group') &&
    ['rotate', 'combine'].every(key => level.tutorial.hints.some(h => h.key === key)));

  const scene = makeWorldScene(level);
  walkTo(scene, solutions.placements['A.bridge'].fromPoint);
  const roomA = level.rooms.find(r => r.id === 'A');
  check('进房显示初始叙事', scene.roomStory === roomA.story.join(' '));
  scene.beginCapture();
  check('取景操作提示与初始叙事同时保留', scene.status.includes('拖拽') && scene.roomStory === roomA.story.join(' '));
  scene.beginCapture();
  solveTarget(scene, solutions.placements['A.bridge']);
  check('放置成功提示不覆盖修复叙事', scene.status.includes('片段已归位') && scene.roomStory === roomA.storyRepaired);
  scene.resetCurrentRoom();
  check('未激活房间重置恢复初始叙事', scene.roomStory === roomA.story.join(' ') && !scene.placedTargets.size);
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
    const node = scene.nodeById.get(id), room = level.rooms.find(r => r.id === node.roomId);
    for (const target of node.requiredTargets) solveTarget(scene, solutions.placements[target]);
    walkTo(scene, node.anchor);
    check(`${id} 到锚点时保留修复叙事`, scene.roomStory === room.storyRepaired);
    check(`${id} 激活后无需重进即可看到新叙事`, scene.activateNearby() && scene.roomStory === room.storyActive);
    if (id === 'E') {
      check('E 反转与激活叙事同时显示且只开启下层', scene.status === level.beats.find(b => b.id === 'relay').text &&
        !scene.completed && scene.openDoor(level.doors.find(d => d.id === 'lower-connection')));
      walkTo(scene, { x: 660, y: 550 });
      check('离开房间时清空叙事', scene.roomStory === '');
      walkTo(scene, node.anchor);
      check('重进房间恢复已激活叙事', scene.roomStory === room.storyActive);
    }
  }
  check('H 终局文案和激活叙事同时保留', scene.completed && scene.status === level.completionText &&
    scene.roomStory === level.rooms.find(r => r.id === 'H').storyActive);
  return passed;
}
