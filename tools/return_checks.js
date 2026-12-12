import { makeWorldScene } from './logic_checks.js';
import { walkTo, solveTarget } from './expansion_checks.js';
import { capture, rotate, match, placement } from '../src/mechanics/photo/PhotoRules.js';
import { SaveStore } from '../src/world/SaveStore.js';
import { WorldScene } from '../src/scenes/WorldScene.js';
import { validateLevel } from '../src/world/LevelValidator.js';
import { selectedLevel } from '../src/world/LevelLoader.js';

export function runReturnChecks(level, solutions, stable) {
  const passed = [], check = (name, ok) => { if (!ok) throw new Error(name); passed.push(name); };
  const scene = makeWorldScene(level), target = id => level.targets.find(t => t.id === id);
  const source = id => level.sources.find(s => s.id === id), room = id => level.rooms.find(r => r.id === id);
  const take = id => capture(source(id).rect, source(id).room, level.sources, scene.state);
  const checkpoint = current => {
    const memory = new Map(), storage = { getItem: key => memory.get(key) ?? null, setItem: (key,value) => memory.set(key,value) };
    current.store = new SaveStore(level,storage); WorldScene.prototype.saveCheckpoint.call(current);
    const loaded = makeWorldScene(level); loaded.store = new SaveStore(level,storage);
    WorldScene.prototype.loadSave.call(loaded); loaded.syncWalls();
    return { loaded, memory, storage };
  };
  check('I02 八房九阶段十三次放置结构有效', validateLevel(level) && level.rooms.length === 8 && level.nodes.length === 9 && level.targets.length === 13);
  check('I02 默认入口且保留八房回退', selectedLevel('?level=return') === 'return' && selectedLevel() === 'return' && selectedLevel('?level=expansion') === 'expansion');
  check('I 复用 A 原锚点而非重叠房间或门', scene.nodeById.get('I').roomId === 'A' &&
    JSON.stringify(scene.nodeById.get('I').anchor) === JSON.stringify(scene.nodeById.get('A').anchor) && !level.rooms.some(r => r.id === 'I'));
  check('开局种子和最终轮廓均隐藏', !scene.state.visible(source('H.seed')) && !scene.state.visible(source('I.first')) && !scene.state.visible(target('I.seed')) && !scene.state.visible(target('I.restore')));
  const fake = { pieces: level.patterns['I.restore.pattern'].pieces, quarterTurns: 1 };
  check('隐藏终局不能提前放置或激活', !placement(fake,solutions.placements['I.restore'].point,'A',level,scene.state).ok && !scene.state.place('I.restore') && !scene.state.activate('I'));
  check('B 专用答案删除，C 直接复用 b-surface', !source('B.echo') && source('B.source').kind === 'b-surface' && level.patterns['C.bridge.pattern'].pieces[0].kind === 'b-surface');
  check('Q 教学前移 B，G 仅教操作，H 不给组合提示', level.tutorial.hints.some(h => h.key === 'rotate' && h.room === 'B') &&
    level.tutorial.hints.some(h => h.key === 'group' && h.room === 'G') && !level.tutorial.hints.some(h => h.key === 'combine'));
  const activate = id => { walkTo(scene,scene.nodeById.get(id).anchor); check('实体到达并激活 '+id,scene.activateNearby()); };
  solveTarget(scene,solutions.placements['A.bridge']); activate('A');
  check('A 教学源120×40且未消耗', take('A.source').ok && source('A.source').rect.width === 120 && source('A.source').rect.height === 40);
  walkTo(scene,{x:660,y:420});
  check('A 后可提前进入 E，但不能提前激活', scene.geometry.roomAt(scene.player)?.id === 'E' && scene.openDoor(level.doors.find(d => d.to === 'E')) && !scene.state.activate('E'));
  const b = take('B.source');
  check('B 零度失败、90度成功、270度失败', b.ok && !match(b.photo,target('B.bridge'),level.patterns).ok && match(rotate(b.photo),target('B.bridge'),level.patterns).ok && !match(rotate(rotate(rotate(b.photo))),target('B.bridge'),level.patterns).ok);
  walkTo(scene,solutions.placements['B.bridge'].fromPoint);
  scene.beginCapture(); scene.pointerDown(source('B.source').rect); scene.pointerUp({x:970,y:420});
  const heldB = scene.photoController.photo;
  check('B 方向错误不消耗照片或改目标', !scene.placePhoto(solutions.placements['B.bridge'].point) && scene.photoController.photo === heldB && !scene.placedTargets.has('B.bridge'));
  scene.disposePhoto(); solveTarget(scene,solutions.placements['B.bridge']); activate('B');
  check('同一 B 源在 C 用零度，在 B 用90度', match(b.photo,target('C.bridge'),level.patterns).ok && !match(rotate(b.photo),target('C.bridge'),level.patterns).ok);
  solveTarget(scene,solutions.placements['C.bridge']); activate('C');
  solveTarget(scene,solutions.placements['E.target-C']);
  check('C 分支可先交付 E 右侧，D 未完成仍不能激活 E', scene.placedTargets.has('E.target-C') && !scene.nodeById.get('D').active && !scene.state.activate('E') && target('E.target-C').rect.x > target('E.target-D').rect.x);
  let saved = checkpoint(scene).loaded;
  check('逐步交付 E 可保存读档而不丢材料', saved.saveLoaded && saved.placedTargets.has('E.target-C') && !saved.placedTargets.has('E.target-D'));
  check('D 第二源修第一段前不可拍', !take('D.source-2').ok);
  solveTarget(scene,solutions.placements['D.bridge-1']);
  const d = take('D.source-2');
  check('D 首段显影后第二段仍必须90度', d.ok && !match(d.photo,target('D.bridge-2'),level.patterns).ok && match(rotate(d.photo),target('D.bridge-2'),level.patterns).ok);
  solveTarget(scene,solutions.placements['D.bridge-2']); activate('D');
  solveTarget(scene,solutions.placements['E.target-D']); activate('E');
  check('E 汇合后仅开下层不终局', !scene.completed && scene.openDoor(level.doors.find(d => d.id === 'lower-connection')));
  for (const [sid,tid,turns] of [['F.bar-cw','F.turn-cw',1],['F.bar-ccw','F.turn-ccw',3]]) {
    const photo = take(sid).photo;
    for (const angle of [1,3]) {
      let rotated = photo; for (let i=0;i<angle;i++) rotated=rotate(rotated);
      check(tid+' '+angle*90+'度匹配结果', match(rotated,target(tid),level.patterns).ok === (angle===turns));
    }
  }
  check('F 同尺寸材料不能交换类型', !match(rotate(take('F.bar-ccw').photo),target('F.turn-cw'),level.patterns).ok);
  solveTarget(scene,solutions.placements['F.turn-cw']);
  check('F 只修一段不能激活', !scene.state.activate('F'));
  solveTarget(scene,solutions.placements['F.turn-ccw']); activate('F');
  const alpha=source('G.alpha').rect,beta=source('G.beta').rect,decoy=source('G.decoy').rect;
  for (const margin of [0,4,8,12]) {
    const result=capture({x:alpha.x-margin,y:alpha.y-margin,width:beta.x+beta.width-alpha.x+2*margin,height:beta.y+beta.height-alpha.y+2*margin},'G',level.sources,scene.state);
    check('G 正确双片留边 '+margin+'px', result.ok && match(result.photo,target('G.pair'),level.patterns).ok);
  }
  const wrong=capture({x:decoy.x,y:decoy.y,width:alpha.x+alpha.width-decoy.x,height:40},'G',level.sources,scene.state);
  check('G 邻近错对可拍但不匹配，完整三片拒绝', wrong.ok && !match(wrong.photo,target('G.pair'),level.patterns).ok && capture({x:decoy.x,y:decoy.y,width:beta.x+beta.width-decoy.x,height:120},'G',level.sources,scene.state).reason==='count');
  solveTarget(scene,solutions.placements['G.pair']); activate('G');
  check('H 未激活时种子仍不可拍', !take('H.seed').ok);
  solveTarget(scene,solutions.placements['H.stitch']); activate('H');
  check('H 后只显影种子，最终轮廓与裂隙仍隐藏', take('H.seed').ok && !scene.state.visible(source('I.first')) && !scene.state.visible(target('I.restore')) && scene.state.visible(target('I.seed')) && !scene.completed && scene.status.includes('A'));
  check('H 后 A 原材料仍在', take('A.source').ok && source('A.source').kind==='a-surface');
  saved=checkpoint(scene).loaded;
  check('H 检查点读档恢复未交种子阶段', saved.saveLoaded && !saved.completed && saved.state.visible(source('H.seed')) && !saved.state.visible(source('I.first')));
  const stores=checkpoint(scene);
  check('I02 候选存档隔离八房', scene.store.key !== new SaveStore(stable,stores.storage).key);
  const old=JSON.parse(stores.memory.get(scene.store.key)); old.contentVersion=1;
  stores.memory.set(scene.store.key,JSON.stringify(old));
  const store=new SaveStore(level,stores.storage);
  check('I01 旧版存档拒绝串入 I02', store.load().reason==='incompatible');
  const prior=stores.memory.get(store.key); store.save({activated:[],placed:[],player:level.spawn});
  check('重开前备份 I01 原始存档', [...stores.memory].some(([key,value])=>key.startsWith(store.key+':preserved:') && value===prior));
  walkTo(scene,solutions.placements['I.seed'].placeFrom);
  check('实际走回 A，I 接替旧 A 锚点', scene.currentNode().id==='I' && scene.roomStory===room('A').phases[0].story.join(' '));
  check('I.seed 拒绝非种子材料', !match(take('A.source').photo,target('I.seed'),level.patterns).ok);
  solveTarget(scene,solutions.placements['I.seed']);
  check('交种子后源与裂隙同时显影，保持线索文案', scene.state.visible(source('I.first')) && scene.state.visible(target('I.restore')) && scene.status.includes('最初见过的材料') && scene.roomStory===room('A').phases[1].story.join(' '));
  const seeded=checkpoint(scene); saved=seeded.loaded;
  check('交种子后读档恢复局部显影与安全位置', saved.saveLoaded && saved.state.visible(source('I.first')) && saved.geometry.safe(saved.player));
  const forged=JSON.parse(seeded.memory.get(scene.store.key)); forged.placed=forged.placed.filter(id=>id!=='I.seed'); forged.placed.push('I.restore');
  seeded.memory.set(scene.store.key,JSON.stringify(forged));
  check('拒绝无种子却已放终局的伪造存档', new SaveStore(level,seeded.storage).load().reason==='invalid');
  const aSource=source('A.source').rect,first=source('I.first').rect;
  for (const margin of [0,4,8,12]) {
    const result=capture({x:aSource.x-margin,y:first.y-margin,width:first.x+first.width-aSource.x+2*margin,height:aSource.y+aSource.height-first.y+2*margin},'A',level.sources,scene.state);
    check('旧 A 源＋新轮廓留边 '+margin+'px 成图', result.ok && result.photo.sourceIds.includes('A.source') && result.photo.sourceIds.includes('I.first') && match(rotate(result.photo),target('I.restore'),level.patterns).ok);
  }
  const finalPhoto=capture(solutions.placements['I.restore'].frame,'A',level.sources,scene.state).photo;
  check('终局零度或单片均不能替代', !match(finalPhoto,target('I.restore'),level.patterns).ok && !match(rotate(take('I.first').photo),target('I.restore'),level.patterns).ok);
  const anchors=scene.activatedOrder.join(''); scene.resetCurrentRoom();
  check('R 清交付并隐藏最终源与碰撞，不撤销 H', scene.activatedOrder.join('')===anchors && !scene.state.visible(source('I.first')) && !scene.state.visible(target('I.restore')) && !scene.placedTargets.has('I.seed'));
  solveTarget(scene,solutions.placements['A.bridge']);
  solveTarget(scene,solutions.placements['I.seed']);
  solveTarget(scene,solutions.placements['I.restore']);
  check('放置13次后仍须原锚点 E', !scene.completed && scene.placedTargets.size===13 && scene.roomStory===room('A').phases[1].storyRepaired);
  activate('I');
  check('唯一终局包含十三目标与九阶段回放', scene.completed && scene.eventsLog.filter(e=>e.type==='world-completed').length===1 && scene.activatedOrder.join('')==='ABCDEFGHI' && scene.replayVisible);
  saved=checkpoint(scene).loaded;
  check('最终读档保留种子、原材料组合及叙事', saved.completed && saved.placedTargets.size===13 && saved.roomStory===room('A').phases[1].storyActive);
  const branch=makeWorldScene(level);
  for (const id of ['A','D']) {
    for (const tid of branch.nodeById.get(id).requiredTargets) solveTarget(branch,solutions.placements[tid]);
    walkTo(branch,branch.nodeById.get(id).anchor); if(!branch.activateNearby()) throw new Error('D-first activation');
  }
  solveTarget(branch,solutions.placements['E.target-D']);
  check('D 分支可独立先交 E 左侧，C 未完成', branch.placedTargets.has('E.target-D') && !branch.nodeById.get('C').active && !branch.state.activate('E'));
  return passed;
}
