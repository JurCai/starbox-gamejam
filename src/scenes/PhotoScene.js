import { LabScene } from '../core/LabScene.js';
import { coveredBy, footprint, overlaps } from '../core/geometry.js';

export class PhotoScene extends LabScene {
  constructor() { super('Photo'); }

  setup() {
    this.floors = [
      { x: 32, y: 32, width: 588, height: 736 },
      { x: 780, y: 32, width: 588, height: 736 },
    ];
    this.source = { x: 300, y: 460, width: 240, height: 120 };
    this.mode = 'idle';
    this.photo = null;
    this.placed = null;
    this.cursor = { x: 420, y: 400 };
    this.label(110, 140, '实体表面 → 照片 → 桥', '#e1e8ee');
    this.label(305, 590, '可截取表面');
    this.label(640, 230, '虚空');
    this.label(1040, 330, '抵达终点');
    this.goal = { x: 1050, y: 390, width: 100, height: 100 };
    this.setInstructions('① F 取景  ② 按住左键框选绿色表面并松手  ③ 移动预览、点击放到沟壑上。金色玩家走过桥抵达终点。');
    this.setStatus('按 F 开始取景。青绿色表面可以实体化。');
    this.input.on('pointerdown', pointer => this.pointerDown(this.worldPoint(pointer)));
    this.input.on('pointermove', pointer => this.pointerMove(this.worldPoint(pointer)));
    this.input.on('pointerup', pointer => this.pointerUp(this.worldPoint(pointer)));
    this.input.on('gameout', () => {
      if (this.mode === 'selecting') {
        this.mode = 'framing';
        this.setStatus('框选已取消，请在画布内松手完成框选。');
      }
    });
    this.events.once('shutdown', () => this.photo?.texture.destroy());
  }

  worldPoint(pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: Phaser.Math.Clamp(point.x, 32, 1368), y: Phaser.Math.Clamp(point.y, 32, 768) };
  }

  beginCapture() {
    this.mode = 'framing';
    this.setStatus('拖拽框选青绿色表面，松手生成一张照片。');
  }

  pointerDown(point) {
    this.cursor = point;
    if (this.mode === 'framing') {
      this.startPoint = point;
      this.mode = 'selecting';
    } else if (this.mode === 'preview') {
      this.placePhoto(point);
    }
  }

  pointerMove(point) { this.cursor = point; }

  selection(point) {
    const endX = Phaser.Math.Clamp(point.x, this.startPoint.x - 360, this.startPoint.x + 360);
    const endY = Phaser.Math.Clamp(point.y, this.startPoint.y - 260, this.startPoint.y + 260);
    return { x: Math.min(this.startPoint.x, endX), y: Math.min(this.startPoint.y, endY),
      width: Math.abs(endX - this.startPoint.x), height: Math.abs(endY - this.startPoint.y) };
  }

  pointerUp(point) {
    if (this.mode !== 'selecting') return;
    const frame = this.selection(point);
    const x = Math.max(frame.x, this.source.x);
    const y = Math.max(frame.y, this.source.y);
    const width = Math.min(frame.x + frame.width, this.source.x + this.source.width) - x;
    const height = Math.min(frame.y + frame.height, this.source.y + this.source.height) - y;
    if (width < 24 || height < 24) {
      this.mode = 'framing';
      this.setStatus('框选区域需要包含至少 24 × 24 的青绿色表面。');
      return;
    }
    const surface = { x: x - frame.x, y: y - frame.y, width, height };
    // Only the surface layer enters the RenderTexture. Players and devices are excluded.
    const graphic = this.make.graphics({ x: 0, y: 0 }, false);
    graphic.fillStyle(0x8fd8bb).fillRect(surface.x, surface.y, width, height);
    graphic.lineStyle(2, 0xd5f5de).strokeRect(surface.x + 2, surface.y + 2, width - 4, height - 4);
    this.photo?.texture.destroy();
    const texture = this.add.renderTexture(0, 0, Math.ceil(frame.width), Math.ceil(frame.height)).setOrigin(0).setDepth(5);
    // Phaser 4 queues draws. Flush while the source graphics still exists.
    texture.draw(graphic).render();
    graphic.destroy();
    this.photo = { texture, width: frame.width, height: frame.height, surface };
    this.cursor = point;
    this.mode = 'preview';
    this.setStatus('照片已生成。移动半透明预览，点击放置。F 可重新取景。');
  }

  photoSurface(point) {
    const photo = this.photo;
    return { x: point.x - photo.width / 2 + photo.surface.x,
      y: point.y - photo.height / 2 + photo.surface.y,
      width: photo.surface.width, height: photo.surface.height };
  }

  placePhoto(point) {
    const surface = this.photoSurface(point);
    const inBounds = surface.x >= 32 && surface.y >= 32 &&
      surface.x + surface.width <= 1368 && surface.y + surface.height <= 768;
    const safe = coveredBy(footprint(this.player.x, this.player.y, 24), [...this.floors, surface]);
    if (!inBounds || !safe) {
      this.setStatus('此处无法放置。请保持照片在地图内，并为脚下保留支撑。');
      return false;
    }
    this.placed = surface;
    this.surfaces = [surface];
    this.mode = 'idle';
    this.setStatus('照片表面已实体化。尝试走过沟壑。F 可替换照片，R 重置。');
    return true;
  }

  tick() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.beginCapture();
    this.freezeMovement = this.mode === 'framing' || this.mode === 'selecting';
    if (!this.completed && overlaps(footprint(this.player.x, this.player.y, 24), this.goal)) {
      this.completed = true;
      this.setStatus('完成 · 照片成为了可通行的桥。R 可再次验证。');
    }
    if (this.photo) {
      const point = this.mode === 'preview' ? this.cursor : null;
      this.photo.texture.setVisible(this.mode === 'preview');
      if (point) this.photo.texture.setPosition(point.x - this.photo.width / 2, point.y - this.photo.height / 2).setAlpha(0.55);
    }
  }

  draw() {
    super.draw();
    const graphics = this.graphics;
    graphics.fillStyle(0x8fd8bb).fillRect(this.source.x, this.source.y, this.source.width, this.source.height);
    graphics.lineStyle(2, 0xd5f5de).strokeRect(this.source.x + 2, this.source.y + 2, this.source.width - 4, this.source.height - 4);
    if (this.placed) graphics.fillStyle(0x8fd8bb).fillRect(this.placed.x, this.placed.y, this.placed.width, this.placed.height);
    graphics.lineStyle(3, this.completed ? 0x8fd8bb : 0xe9c776).strokeRect(this.goal.x, this.goal.y, this.goal.width, this.goal.height);
    if (this.mode === 'selecting') {
      const frame = this.selection(this.cursor);
      graphics.lineStyle(2, 0xffffff).strokeRect(frame.x, frame.y, frame.width, frame.height);
    }
  }

  mechanismState() {
    return `取景 ${this.mode} | 照片 ${this.photo ? `${Math.round(this.photo.width)}×${Math.round(this.photo.height)}` : '无'} | 实体表面 ${this.surfaces.length} | 完成 ${this.completed}`;
  }
}
