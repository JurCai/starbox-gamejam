import { validateLevel } from '../world/LevelValidator.js';
import { queueArtAssets } from '../art/assets.js';
import { LEVEL_PATHS, selectedLevel, normalizeLevel } from '../world/LevelLoader.js';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.levelId = selectedLevel(location.search);
    this.load.on('filecomplete-json-art-manifest', (key, type, data) => queueArtAssets(this.load, data));
    this.load.json('art-manifest', 'assets/manifest.json');
    this.load.json('graybox', 'levels/graybox.json');
    this.load.json('main-level', LEVEL_PATHS[this.levelId]);
    this.load.on('loaderror', file => {
      if (file.key === 'art-manifest' || file.key.startsWith('art-')) return;
      document.getElementById('status').textContent = '关卡加载失败。请检查网络连接后刷新页面。';
    });
  }
  create() {
    if (!this.cache.json.exists('graybox') || !this.cache.json.exists('main-level')) return;
    try {
      validateLevel(normalizeLevel(this.cache.json.get('main-level')));
      this.scene.start('World');
    } catch (error) { document.getElementById('status').textContent = `关卡数据不可用：${error.message}`; }
  }
}
