import { Menu } from './scenes/Menu.js';
import { PhotoScene } from './scenes/PhotoScene.js';
import { ScaleScene } from './scenes/ScaleScene.js';
import { TopologyScene } from './scenes/TopologyScene.js';

class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    this.load.json('graybox', 'levels/graybox.json');
    this.load.on('loaderror', () => {
      document.getElementById('status').textContent = '关卡加载失败。请使用本地 HTTP 服务器打开 game.html。';
    });
  }
  create() { this.scene.start('Menu'); }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1120,
  height: 630,
  backgroundColor: '#10151b',
  render: { antialias: false, pixelArt: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Boot, Menu, PhotoScene, ScaleScene, TopologyScene],
  callbacks: {
    postBoot() {
      document.querySelectorAll('[data-scene]').forEach(button => {
        button.addEventListener('click', () => {
          for (const scene of game.scene.getScenes(true)) scene.scene.start(button.dataset.scene);
          button.blur();
        });
      });
    },
  },
});

// The verification page uses the same scene instances as interactive play.
window.graybox = game;
