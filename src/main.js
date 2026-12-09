import { Menu } from './scenes/Menu.js';
import { PhotoScene } from './scenes/PhotoScene.js';
import { ScaleScene } from './scenes/ScaleScene.js';
import { TopologyScene } from './scenes/TopologyScene.js';
import { WorldScene } from './scenes/WorldScene.js';

class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.load.json('graybox', 'levels/graybox.json');
    this.load.json('main-level', 'levels/main.json');
    this.load.on('loaderror', () => {
      document.getElementById('status').textContent = '关卡加载失败。请检查网络连接后刷新页面。';
    });
  }
  create() {
    if (this.cache.json.exists('graybox') && this.cache.json.exists('main-level')) this.scene.start('World');
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1120,
  height: 630,
  backgroundColor: '#10151b',
  render: { antialias: false, pixelArt: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Boot, Menu, WorldScene, PhotoScene, ScaleScene, TopologyScene],
  callbacks: {
    postBoot() {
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

