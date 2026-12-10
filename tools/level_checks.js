import { validateLevel } from '../src/world/LevelValidator.js';
import { normalizeLevel } from '../src/world/LevelLoader.js';
import { makeWorldScene } from './logic_checks.js';

export function runValidationChecks(main, expansion) {
  const passed = [];
  const check = (name, ok) => { if (!ok) throw new Error(name); passed.push(name); };
  check('浏览器结构校验：五房适配', Boolean(validateLevel(normalizeLevel(main))));
  check('浏览器结构校验：扩展关卡', Boolean(validateLevel(expansion)));
  const reject = (name, change) => {
    const level = structuredClone(expansion); change(level);
    let rejected = false;
    try { validateLevel(level); } catch { rejected = true; }
    check(name, rejected);
  };
  reject('拒绝重复节点', l => l.nodes.push(l.nodes[0]));
  reject('拒绝依赖环', l => l.nodes[0].deps.push('H'));
  reject('拒绝跨房可重置条件', l => l.sources[0].when = { targets: ['G.pair'] });
  reject('拒绝未知图案', l => l.targets[0].accepts[0].pattern = 'missing');
  reject('拒绝错误图案边界', l => l.targets[0].rect.width--);
  reject('拒绝世界外出生点', l => l.spawn.x = -100);
  reject('拒绝无主目标', l => l.nodes[0].requiredTargets = []);
  reject('拒绝非法朝向', l => l.targets[0].accepts[0].quarterTurns = 4);
  const scene = makeWorldScene(expansion);
  scene.completed = true;
  scene.activatedOrder = Array.from('ABCDEFGH');
  scene.eventsLog = Array.from({ length: 150 }, (_, i) => ({ type: 'room-entered', room: i % 2 ? 'B' : 'C' }));
  scene.showCompletionOverlay();
  check('超长实际路线分页且八节点回放不溢出', scene.replayVisible && scene.replayObjects.length > 0);
  scene.setScreenshotMode(true); scene.setScreenshotMode(false); scene.toggleReplay();
  check('分页回放可隐藏并销毁', !scene.replayVisible && scene.replayObjects.length === 0);
  return passed;
}
