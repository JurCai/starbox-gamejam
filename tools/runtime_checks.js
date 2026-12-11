const output = document.getElementById('result');
const runtimeLevel = new URLSearchParams(location.search).get('level') === 'return' ? 'return' : 'expansion';
const saved = new Map(['starbox-world-save', 'starbox-playtest-history', 'starbox-save:v2:expansion', 'starbox-save:v2:return', 'starbox-playtest-history:v2'].map(key => [key, localStorage.getItem(key)]));
let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  for (const [key, value] of saved) {
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  }
}
window.addEventListener('pagehide', restore);
localStorage.removeItem('starbox-world-save');
localStorage.removeItem('starbox-playtest-history');
localStorage.removeItem('starbox-save:v2:expansion');
localStorage.removeItem('starbox-save:v2:return');
localStorage.removeItem('starbox-playtest-history:v2');
const frame = document.createElement('iframe');
const errors = [];
const nextFrame = game => new Promise(resolve => game.events.once('postrender', resolve));
const waitWorld = async game => {
  while (!game.scene.isActive('World')) await nextFrame(game);
  await nextFrame(game);
  return game.scene.getScene('World');
};
const check = (name, ok) => { if (!ok) throw new Error(name); };

window.startRuntimeChecks = async game => {
  try {
    let scene = await waitWorld(game);
    const firstFrameMs = frame.contentWindow.performance.getEntriesByName('starbox-cold-start')[0]?.duration;
    const solutions = await fetch('./fixtures/' + (runtimeLevel === 'return' ? 'return' : 'expansion') + '_solutions.json').then(r => r.json());
    const textureCount = () => game.textures.getTextureKeys().length;
    const baseline = textureCount();
    const categories = [];
    let peak = baseline;
    // These positions isolate engine lifecycle behavior. Full completion is proved
    // separately using BFS + actual movePlayer in expansion_checks.js.
    const prepare = targetId => {
      scene.disposePhoto();
      scene.placedTargets.clear();
      scene.activatedOrder = [];
      for (const node of scene.nodes) node.active = false;
      scene.completed = false; scene.completedAt = null;
      if (targetId === 'I.restore' || targetId === 'I.seed') {
        scene.activatedOrder = Array.from('ABCDEFGH');
        for (const id of scene.activatedOrder) scene.nodeById.get(id).active = true;
        scene.placedTargets = new Set(scene.level.targets.filter(t => t.id !== 'I.restore' && (targetId !== 'I.seed' || t.id !== 'I.seed')).map(t => t.id));
      }
      if (targetId === 'F.turn-ccw') scene.placedTargets.add('F.turn-cw');
      scene.syncWalls();
    };
    const scenarios = [['single', 'A.bridge'], ['rotation', runtimeLevel === 'return' ? 'B.bridge' : 'F.turn'], ['pair', 'G.pair']];
    if (runtimeLevel === 'return') scenarios.push(['rotation270', 'F.turn-ccw'], ['seed', 'I.seed'], ['return', 'I.restore']);
    for (const [name, targetId] of scenarios) {
      const solution = solutions.placements[targetId];
      const afterRounds = [];
      const capture = () => {
        scene.player.setPosition(solution.fromPoint.x, solution.fromPoint.y);
        scene.observeRoom();
        scene.mode = 'framing';
        const margin = name === 'pair' ? 12 : 0;
        scene.pointerDown({ x: solution.frame.x - margin, y: solution.frame.y - margin });
        scene.pointerUp({ x: solution.frame.x + solution.frame.width + margin, y: solution.frame.y + solution.frame.height + margin });
        check('real RenderTexture ' + name, scene.photo?.texture.type === 'RenderTexture');
        const story = frame.contentDocument.getElementById('room-story');
        check('story survives capture feedback ' + name, story && !story.hidden && story.textContent === scene.roomStory);
        for (let i = 0; i < solution.quarterTurns; i++) check('rotate', scene.rotatePhoto());
        peak = Math.max(peak, textureCount());
      };
      for (let index = 0; index < 20; index++) {
        prepare(targetId); capture();
        const previous = scene.photo.texture.texture.key;
        capture();
        check('replacement disposed', !game.textures.exists(previous));
        scene.beginCapture();
        check('F cancellation', !scene.photo && !scene.freezeMovement && textureCount() === baseline);
        capture();
        scene.player.setPosition(solution.placeFrom.x, solution.placeFrom.y);
        check('placement ' + name, scene.placePhoto(solution.point));
        await nextFrame(game);
        const room = scene.level.rooms.find(r => r.id === scene.geometry.roomAt(scene.player)?.id);
        const repairedStory = name === 'return' ? room.phases[1].storyRepaired : name === 'seed' ? room.phases[1].story.join(' ') : room.storyRepaired;
        check('repaired story visible with placement feedback', scene.roomStory === repairedStory &&
          frame.contentDocument.getElementById('room-story').textContent === repairedStory);
        check('placement disposal', textureCount() === baseline);
        scene.resetCurrentRoom(); prepare(targetId); capture(); scene.resetCurrentRoom();
        await nextFrame(game);
        afterRounds.push(textureCount());
        check('reset disposal ' + name + index, !scene.freezeMovement && textureCount() === baseline);
      }
      prepare(targetId); capture();
      frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('blur'));
      check('blur disposal', !scene.photo && !scene.freezeMovement && textureCount() === baseline);
      scene.player.setPosition(solution.fromPoint.x, solution.fromPoint.y);
      scene.beginCapture(); scene.pointerDown(solution.frame);
      scene.input.emit('gameout');
      check('canvas exit unfreezes', !scene.photo && !scene.freezeMovement);
      capture();
      game.scene.start('World');
      scene = await waitWorld(game);
      check('shutdown/new scene disposal', !scene.photo && !scene.freezeMovement && textureCount() === baseline);
      categories.push({ name, rounds: 20, afterRounds, afterRestart: textureCount() });
    }
    scene.scene.start('Photo');
    await nextFrame(game);
    check('story hidden outside World', frame.contentDocument.getElementById('room-story').hidden);
    game.scene.getScene('Photo').scene.start('World');
    scene = await waitWorld(game);
    check('story restored on World reentry', !frame.contentDocument.getElementById('room-story').hidden);
    const intervals = [];
    let previous;
    for (let index = 0; index < 600; index++) {
      await nextFrame(game);
      const now = performance.now();
      if (previous !== undefined) intervals.push(now - previous);
      previous = now;
    }
    const resources = frame.contentWindow.performance.getEntriesByType('resource');
    const result = {
      levelId: runtimeLevel,
      checkedAt: new Date().toISOString(), userAgent: navigator.userAgent,
      renderer: game.renderer.type, firstFrameMs: Math.round(firstFrameMs),
      fps: +(1000 * intervals.length / intervals.reduce((a, b) => a + b, 0)).toFixed(1),
      p95FrameMs: +intervals.slice().sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)].toFixed(2),
      textures: { baseline, peak, categories, final: textureCount() },
      resources: resources.map(entry => ({ name: entry.name, transferSize: entry.transferSize, durationMs: Math.round(entry.duration) })),
      errors,
    };
    check('no captured console errors', errors.length === 0);
    check('finite first frame', Number.isFinite(firstFrameMs));
    game.loop.stop(); // Stop test checkpoint writes before restoring the original run.
    restore();
    output.textContent = `PASS · 三类各 20 轮纹理生命周期 + 场景重启\n${JSON.stringify(result, null, 2)}`;
    output.textContent = output.textContent.replace('三类', categories.length + ' 类');
  } catch (error) {
    game.loop.stop();
    restore();
    output.textContent = `FAIL · ${error.stack}\n${errors.join('\n')}`;
  }
};
frame.addEventListener('load', () => {
  frame.contentWindow.addEventListener('error', event => errors.push(event.message));
  frame.contentWindow.addEventListener('unhandledrejection', event => errors.push(String(event.reason)));
  const script = frame.contentDocument.createElement('script');
  script.type = 'module';
  script.textContent = `import { game } from ${JSON.stringify(new URL('../src/main.js', location.href).href)}; parent.startRuntimeChecks(game);`;
  frame.contentDocument.body.append(script);
});
frame.src = '../index.html?level=' + runtimeLevel;
document.body.append(frame);
