const output = document.getElementById('result');
const saved = new Map(['starbox-world-save', 'starbox-playtest-history'].map(key => [key, localStorage.getItem(key)]));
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
    const scene = await waitWorld(game);
    const firstFrameMs = frame.contentWindow.performance.getEntriesByName('starbox-cold-start')[0]?.duration;
    const textureCount = () => game.textures.getTextureKeys().length;
    const baseline = textureCount();
    const afterRounds = [];
    let peak = baseline;
    const capture = () => {
      scene.player.setPosition(160, 420);
      const source = scene.puzzles.get('A').sources[0];
      scene.mode = 'framing';
      scene.pointerDown(source);
      scene.pointerUp({ x: source.x + source.width, y: source.y + source.height });
      check('生成真实 RenderTexture', scene.photo?.texture.type === 'RenderTexture');
      peak = Math.max(peak, textureCount());
    };
    for (let index = 0; index < 20; index++) {
      capture();
      const previous = scene.photo.texture.texture.key;
      capture(); // Exercise replacement even though ordinary F cancels a held photo first.
      check('替换释放旧纹理', !game.textures.exists(previous));
      scene.beginCapture();
      check('取消释放纹理', !scene.photo && textureCount() === baseline);
      capture();
      const target = scene.puzzles.get('A').targets[0];
      check('放置成功', scene.placePhoto({ x: target.x + target.width / 2, y: target.y + target.height / 2 }));
      await nextFrame(game);
      check('放置释放纹理', textureCount() === baseline);
      scene.resetCurrentRoom();
      capture();
      scene.resetCurrentRoom();
      await nextFrame(game);
      afterRounds.push(textureCount());
      check(`第 ${index + 1} 轮无纹理增长`, textureCount() === baseline);
    }
    capture();
    game.scene.start('World');
    await waitWorld(game);
    check('场景重启释放预览纹理', textureCount() === baseline);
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
      checkedAt: new Date().toISOString(), userAgent: navigator.userAgent,
      renderer: game.renderer.type, firstFrameMs: Math.round(firstFrameMs),
      fps: +(1000 * intervals.length / intervals.reduce((a, b) => a + b, 0)).toFixed(1),
      p95FrameMs: +intervals.slice().sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)].toFixed(2),
      textures: { baseline, peak, afterRounds, afterRestart: textureCount() },
      resources: resources.map(entry => ({ name: entry.name, transferSize: entry.transferSize, durationMs: Math.round(entry.duration) })),
      errors,
    };
    game.loop.stop(); // Stop test checkpoint writes before restoring the original run.
    restore();
    output.textContent = `PASS · 20 轮纹理生命周期 + 场景重启\n${JSON.stringify(result, null, 2)}`;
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
frame.src = '../index.html';
document.body.append(frame);
