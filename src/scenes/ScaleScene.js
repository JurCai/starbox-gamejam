import { LabScene } from '../core/LabScene.js';
import { contains, coveredBy, footprint, overlaps } from '../core/geometry.js';

export class ScaleScene extends LabScene {
  constructor() { super('Scale'); }

  setup() {
    this.floors = [
      { x: 32, y: 32, width: 868, height: 736 },
      { x: 1000, y: 32, width: 368, height: 736 },
    ];
    this.walls = [
      { x: 600, y: 32, width: 40, height: 348 },
      { x: 600, y: 420, width: 40, height: 348 },
    ];
    this.block = { x: 400, y: 400, layer: 1 };
    this.factors = [0.5, 1, 2];
    this.held = false;
    this.passedSlit = false;
    this.cursor = { x: 400, y: 400 };
    this.goal = { x: 1120, y: 350, width: 100, height: 100 };
    this.label(100, 150, '同一块表面，三种深度', '#e1e8ee');
    this.label(490, 300, '40px 窄缝');
    this.label(830, 230, '100px 虚空');
    this.label(1100, 290, '终点');
    this.layerLabel = this.label(100, 200, '');
    this.setInstructions('靠近方块。① 按住左键抓取  ② 滚轮切换 0.5 / 1 / 2 倍  ③ 松手定格。先缩小带过窄缝，再放大铺桥并走向终点。');
    this.setStatus('方块是可站立的平面。先靠近它，按住左键，滚轮向下缩到 0.5 倍。');
    this.input.on('pointerdown', pointer => this.grab(this.worldPoint(pointer)));
    this.input.on('pointermove', pointer => this.dragTo(this.worldPoint(pointer)));
    this.input.on('pointerup', () => this.release());
    this.input.on('gameout', () => this.release());
    this.input.on('wheel', (pointer, objects, dx, dy) => this.changeLayer(Math.sign(-dy)));
    this.game.canvas.addEventListener('wheel', this.preventWheel = event => event.preventDefault(), { passive: false });
    this.events.once('shutdown', () => this.game.canvas.removeEventListener('wheel', this.preventWheel));
    this.updateSurface();
  }

  worldPoint(pointer) {
    return this.cameras.main.getWorldPoint(pointer.x, pointer.y);
  }

  blockRect(x = this.block.x, y = this.block.y, layer = this.block.layer) {
    return footprint(x, y, 64 * this.factors[layer]);
  }

  validBlock(rect) {
    return rect.x >= 32 && rect.y >= 32 && rect.x + rect.width <= 1368 &&
      rect.y + rect.height <= 768 && !this.walls.some(wall => overlaps(rect, wall));
  }

  grab(point) {
    if (!contains(this.blockRect(), point.x, point.y)) return false;
    if (Math.hypot(this.block.x - this.player.x, this.block.y - this.player.y) > 160) {
      this.setStatus('先走近方块，抓取距离为 160px。');
      return false;
    }
    if (!coveredBy(footprint(this.player.x, this.player.y, 24), this.floors)) {
      this.setStatus('请先走到岸上，再移动脚下的桥。');
      return false;
    }
    this.held = true;
    this.cursor = point;
    this.setStatus('已抓取。滚轮向下缩小，向上放大。保持按住左键，移动玩家和鼠标将方块带过窄缝。');
    return true;
  }

  dragTo(point) {
    this.cursor = point;
    if (!this.held) return;
    const dx = point.x - this.player.x;
    const dy = point.y - this.player.y;
    const reach = Math.min(1, 160 / (Math.hypot(dx, dy) || 1));
    const targetX = this.player.x + dx * reach;
    const targetY = this.player.y + dy * reach;
    const distanceX = targetX - this.block.x;
    const distanceY = targetY - this.block.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(distanceX, distanceY) / 4));
    for (let step = 0; step < steps; step++) {
      const x = this.block.x + distanceX / steps;
      const y = this.block.y + distanceY / steps;
      if (!this.validBlock(this.blockRect(x, y))) break;
      this.block.x = x;
      this.block.y = y;
    }
    this.updateSurface();
  }

  changeLayer(direction) {
    if (!this.held || !direction) return false;
    const layer = Phaser.Math.Clamp(this.block.layer + direction, 0, 2);
    if (!this.validBlock(this.blockRect(this.block.x, this.block.y, layer))) {
      this.setStatus('空间不足，当前尺寸保持。把方块移出窄缝后再放大。');
      return false;
    }
    this.block.layer = layer;
    this.updateSurface();
    this.setStatus(`深度层 ${this.factors[layer]} 倍 · 松手后尺寸定格。`);
    return true;
  }

  release() {
    if (!this.held) return;
    this.held = false;
    if (this.block.layer === 0 && this.blockRect().x >= 640) this.passedSlit = true;
    this.setStatus(this.passedSlit ? '已验证缩小穿缝。靠近沟壑，重新抓取并放大到 2 倍铺桥。' : '尺寸已定格。将 0.5 倍方块完整带过窄缝并松手。');
  }

  updateSurface() {
    // This top-down block is a walkable slab. Its footprint also collides with walls while held.
    this.surfaces = [this.blockRect()];
  }

  tick() {
    if (this.held && !this.input.activePointer.isDown) this.release();
    if (this.held) this.dragTo(this.cursor);
    if (!this.completed && this.passedSlit && !this.held && this.block.layer === 2 &&
      overlaps(footprint(this.player.x, this.player.y, 24), this.goal)) {
      this.completed = true;
      this.setStatus('完成 · 缩小穿缝、放大铺桥均已验证。R 可再次实验。');
    }
    this.layerLabel.setText(`深度层 ${this.factors[this.block.layer]} 倍 · ${this.held ? '抓取中' : '已定格'}`);
  }

  draw() {
    super.draw();
    const graphics = this.graphics;
    const factor = this.factors[this.block.layer];
    const parallaxX = (this.cursor.x - this.player.x) * (factor - 1) * 0.08;
    const parallaxY = (this.cursor.y - this.player.y) * (factor - 1) * 0.08;
    graphics.lineStyle(2, 0x78a5b5, 0.3);
    for (let index = 0; index < 4; index++) {
      const offset = (index + 1) * 12 * factor;
      graphics.strokeRect(260 - offset + parallaxX, 270 - offset + parallaxY, 180 + offset * 2, 230 + offset * 2);
    }
    const rect = this.blockRect();
    graphics.fillStyle(0x81b8cd, this.held ? 0.65 : 1).fillRect(rect.x, rect.y, rect.width, rect.height);
    graphics.lineStyle(2, this.held ? 0xffffff : 0xbddde6).strokeRect(rect.x, rect.y, rect.width, rect.height);
    graphics.lineStyle(3, this.completed ? 0x8fd8bb : 0xe9c776).strokeRect(this.goal.x, this.goal.y, this.goal.width, this.goal.height);
  }

  mechanismState() {
    const rect = this.blockRect();
    return `抓取 ${this.held} | 深度 ${this.factors[this.block.layer]} | 碰撞体 ${rect.width}×${rect.height} | 穿缝 ${this.passedSlit} | 完成 ${this.completed}`;
  }
}
