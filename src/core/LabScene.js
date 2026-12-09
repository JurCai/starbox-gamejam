import { coveredBy, footprint, overlaps } from './geometry.js';

export class LabScene extends Phaser.Scene {
  constructor(key) {
    super(key);
  }

  create() {
    this.world = { width: 1400, height: 800 };
    this.floors = [{ x: 32, y: 32, width: 1336, height: 736 }];
    this.walls = [];
    this.surfaces = [];
    this.completed = false;
    this.freezeMovement = false;
    this.focused = !document.hidden;
    this.debugVisible = this.registry.get('debugVisible') ?? true;
    this.graphics = this.add.graphics();
    this.player = this.add.rectangle(160, 400, 24, 24, 0xf2ce79).setDepth(20);
    this.cameras.main.setBounds(0, 0, this.world.width, this.world.height);
    this.cameras.main.startFollow(this.player, true, 1, 1);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R,E,F,TAB,ESC,ONE,TWO,THREE');
    this.input.keyboard.addCapture(['SPACE', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'TAB']);
    this.input.on('pointerdown', () => document.activeElement?.blur());
    this.handleWindowBlur = () => {
      this.focused = false;
      this.input.keyboard.resetKeys();
      if (this.mode === 'selecting') {
        this.mode = 'framing';
        this.setStatus('窗口失焦，取景框已取消。');
      }
    };
    this.handleWindowFocus = () => { this.focused = !document.hidden; };
    this.handleVisibilityChange = () => {
      this.focused = !document.hidden;
      if (!this.focused) this.input.keyboard.resetKeys();
    };
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('focus', this.handleWindowFocus);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.game.canvas.addEventListener('contextmenu', this.preventMenu = event => event.preventDefault());
    this.events.once('shutdown', () => {
      this.game.canvas.removeEventListener('contextmenu', this.preventMenu);
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('focus', this.handleWindowFocus);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    });
    this.setup();
    document.querySelectorAll('[data-scene]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.scene === this.scene.key));
    });
    this.updateDebug(0);
  }

  setup() {
    this.setInstructions('WASD / 方向键八向移动。1 / 2 / 3 选择原型。');
    this.setStatus('骨架就绪');
  }

  setInstructions(text) {
    document.getElementById('instructions').textContent = text;
  }

  setStatus(text) {
    this.status = text;
    document.getElementById('status').textContent = text;
  }

  label(x, y, text, color = '#bdced8') {
    return this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '17px', color }).setDepth(10);
  }

  walkable(x, y) {
    const player = footprint(x, y, 24);
    return coveredBy(player, [...this.floors, ...this.surfaces]) &&
      !this.walls.some(wall => overlaps(player, wall));
  }

  movePlayer(dx, dy) {
    // Small substeps prevent crossing thin walls after a delayed frame.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let step = 0; step < steps; step++) {
      if (this.walkable(this.player.x + dx / steps, this.player.y)) this.player.x += dx / steps;
      if (this.walkable(this.player.x, this.player.y + dy / steps)) this.player.y += dy / steps;
    }
  }

  update(time, delta) {
    if (!this.focused) return;
    const justDown = Phaser.Input.Keyboard.JustDown;
    for (const [key, scene] of [['ONE', 'Photo'], ['TWO', 'Scale'], ['THREE', 'Topology']]) {
      if (justDown(this.keys[key])) { this.scene.start(scene); return; }
    }
    if (justDown(this.keys.ESC)) { this.scene.start('Menu'); return; }
    if (justDown(this.keys.R)) { this.reset(); return; }
    if (justDown(this.keys.TAB)) {
      this.debugVisible = !this.debugVisible;
      this.registry.set('debugVisible', this.debugVisible);
    }
    let dx = Number(this.keys.D.isDown || this.keys.RIGHT.isDown) - Number(this.keys.A.isDown || this.keys.LEFT.isDown);
    let dy = Number(this.keys.S.isDown || this.keys.DOWN.isDown) - Number(this.keys.W.isDown || this.keys.UP.isDown);
    const length = Math.hypot(dx, dy);
    if (length && !this.freezeMovement) {
      const distance = 240 * Math.min(delta, 50) / 1000;
      this.movePlayer(dx / length * distance, dy / length * distance);
    }
    this.tick(time, delta);
    this.draw();
    if (time > (this.nextDebugTime ?? 0)) {
      this.updateDebug(time);
      this.nextDebugTime = time + 250;
    }
  }

  tick() {}

  reset() { this.scene.restart(); }

  mechanismState() { return this.status; }

  updateDebug() {
    const debug = document.getElementById('debug');
    debug.hidden = !this.debugVisible;
    debug.textContent = `FPS ${this.game.loop.actualFps.toFixed(1)} | ${this.scene.key} | 玩家 (${this.player.x.toFixed(1)}, ${this.player.y.toFixed(1)})\n${this.mechanismState()}`;
  }

  draw() {
    const graphics = this.graphics.clear();
    graphics.fillStyle(0x10151b).fillRect(0, 0, this.world.width, this.world.height);
    graphics.fillStyle(0x2d3b47);
    for (const rect of this.floors) graphics.fillRect(rect.x, rect.y, rect.width, rect.height);
    graphics.lineStyle(1, 0x3c4b58, 0.55);
    for (let x = 32; x < this.world.width; x += 40) graphics.lineBetween(x, 32, x, 768);
    for (let y = 32; y < this.world.height; y += 40) graphics.lineBetween(32, y, 1368, y);
    graphics.fillStyle(0x71818f);
    for (const rect of this.walls) graphics.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
}
