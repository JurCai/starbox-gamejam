import { applyPageStyle, palette } from './art/style.js';
import { queueArtAssets } from './art/assets.js';
import { sound } from './core/sound.js';

applyPageStyle();
import { Menu } from './scenes/Menu.js';
import { PhotoScene } from './scenes/PhotoScene.js';
import { ScaleScene } from './scenes/ScaleScene.js';
import { TopologyScene } from './scenes/TopologyScene.js';
import { WorldScene } from './scenes/WorldScene.js';

class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.load.on('filecomplete-json-art-manifest', (key, type, data) => queueArtAssets(this.load, data));
    this.load.json('art-manifest', 'assets/manifest.json');
    this.load.json('graybox', 'levels/graybox.json');
    this.load.json('main-level', 'levels/main.json');
    this.load.on('loaderror', file => {
      if (file.key === 'art-manifest' || file.key.startsWith('art-')) return;
      document.getElementById('status').textContent = '关卡加载失败。请检查网络连接后刷新页面。';
    });
  }
  create() {
    if (this.cache.json.exists('graybox') && this.cache.json.exists('main-level')) this.scene.start('World');
  }
}

export const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1120,
  height: 630,
  backgroundColor: palette.background,
  render: { antialias: false, pixelArt: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Boot, Menu, WorldScene, PhotoScene, ScaleScene, TopologyScene],
  callbacks: {
    postBoot() {
      const muteButton = document.querySelector('[data-action="mute"]');
      const updateSoundButton = () => {
        muteButton.textContent = sound.muted ? '声音关闭 · M' : '声音开启 · M';
        muteButton.setAttribute('aria-pressed', String(sound.muted));
      };
      const toggleSound = () => { sound.toggle(); updateSoundButton(); };
      updateSoundButton();
      window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
      window.addEventListener('keydown', event => {
        if (event.target.matches('input, textarea, [contenteditable="true"]')) return;
        sound.unlock();
        if (event.code === 'KeyM' && !event.repeat) toggleSound();
        if (event.code === 'F9') {
          event.preventDefault();
          if (event.repeat) return;
          const enabled = !game.registry.get('screenshotMode');
          game.registry.set('screenshotMode', enabled);
          document.body.classList.toggle('screenshot-mode', enabled);
          if (game.scene.isActive('World')) game.scene.getScene('World').setScreenshotMode(enabled);
        }
      });
      muteButton.addEventListener('click', toggleSound);
      document.querySelector('[data-action="replay"]').addEventListener('click', () => {
        if (game.scene.isActive('World')) game.scene.getScene('World').toggleReplay();
      });
      document.querySelectorAll('[data-scene]').forEach(button => {
        button.addEventListener('click', () => {
          for (const scene of game.scene.getScenes(true)) scene.scene.start(button.dataset.scene);
          button.blur();
        });
      });
      document.querySelector('[data-action="new-game"]').addEventListener('click', () => {
        localStorage.removeItem('starbox-world-save');
        for (const scene of game.scene.getScenes(true)) scene.scene.start('World');
      });
      document.querySelector('[data-action="export-log"]').addEventListener('click', () => {
        const world = game.scene.getScene('World');
        if (game.scene.isActive('World')) world.exportLogs();
      });
    },
  },
});

// Includes engine/module/level loading, ending at the first rendered World frame.
game.events.on('postrender', function firstWorldFrame() {
  if (!game.scene.isActive('World')) return;
  performance.mark('starbox-first-frame');
  performance.measure('starbox-cold-start', { start: 0, end: 'starbox-first-frame' });
  game.events.off('postrender', firstWorldFrame);
});

