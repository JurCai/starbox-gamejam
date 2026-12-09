import { LabScene } from '../core/LabScene.js';
import { contains, coveredBy, footprint, overlaps } from '../core/geometry.js';

const SAVE_KEY = 'starbox-world-save';
const NODE_MARKS = {
  A: { color: 0xe9c776, sides: 3 },
  B: { color: 0x8fd8bb, sides: 4 },
  C: { color: 0x87b7e8, sides: 5 },
  D: { color: 0xe6a97d, sides: 6 },
  E: { color: 0xc4a6e8, sides: 7 },
};

export class WorldScene extends LabScene {
  constructor() { super('World'); }

  setup() {
    const level = this.cache.json.get('main-level');
    this.nodes = level.nodes.map(node => ({ ...node, active: false }));
    this.nodeById = new Map(this.nodes.map(node => [node.id, node]));
    this.doors = level.doors;
    this.corridor = level.corridor;
    this.puzzles = new Map(level.puzzles.map(puzzle => [puzzle.node, puzzle]));
    this.placedTargets = new Set();
    this.activatedOrder = [];
    this.eventsLog = [];
    this.invalidAttempts = 0;
    this.firstImpactMs = null;
    this.startedAt = Date.now();
    this.elapsedMs = 0;
    this.completedAt = null;
    this.mode = 'idle';
    this.cursor = { x: this.player.x, y: this.player.y };
    this.photo = null;
    this.storyShown = false;

    this.floors = [this.corridor];
    for (const node of this.nodes) {
      const room = node.room;
      this.floors.push(room, { x: room.x + room.width / 2 - 30, y: room.y + room.height, width: 60,
        height: this.corridor.y - room.y - room.height });
      this.label(room.x + 12, room.y + 12, node.id, '#d7e3eb').setFontSize(19);
    }
    this.targetById = new Map();
    for (const puzzle of this.puzzles.values()) {
      for (const target of puzzle.targets) this.targetById.set(target.id, { ...target, node: puzzle.node });
    }
    this.gapTargets = [...this.targetById.values()];
    this.loadSave();
    if (!this.saveLoaded) {
      const spawn = this.nodeById.get(level.spawn);
      this.player.setPosition(spawn.room.x + spawn.room.width / 2, this.corridor.y - 22);
    }
    this.syncWalls();
    this.label(42, 620, '共享走廊   A · C · E · B · D', '#91a3b1').setScrollFactor(0);
    this.setInstructions('从 A 开始。走近锚点按 E 激活；F 取景，拖拽框住青绿色片段，松手后把半透明照片放到对应裂隙。');
    this.setStatus(this.saveLoaded ? '已恢复上次的世界检查点。' : '世界尚未闭合。先找到 A 房的锚点。');
    if (this.completed) {
      this.setInstructions('探索完成。点击“导出试玩记录”保存本局数据，或“新游戏”重新开始。');
      this.showCompletionOverlay();
    }
    this.input.on('pointerdown', pointer => this.pointerDown(this.worldPoint(pointer)));
    this.input.on('pointermove', pointer => this.pointerMove(this.worldPoint(pointer)));
    this.input.on('pointerup', pointer => this.pointerUp(this.worldPoint(pointer)));
    this.input.on('gameout', () => {
      if (this.mode === 'selecting') {
        this.mode = 'framing';
        this.setStatus('框选已取消，请在画布内松手完成取景。');
      }
    });
    this.events.once('shutdown', () => this.photo?.texture.destroy());
  }

  worldPoint(pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: Phaser.Math.Clamp(point.x, 32, 1368), y: Phaser.Math.Clamp(point.y, 32, 768) };
  }

  openDoor(door) {
    return door.requires.every(id => this.nodeById.get(id).active);
  }

  syncWalls() {
    const closedDoors = this.doors.filter(door => !this.openDoor(door)).map(door => door.rect);
    const openGaps = this.gapTargets.filter(target => this.placedTargets.has(target.id));
    this.walls = [...closedDoors, ...this.gapTargets.filter(target => !this.placedTargets.has(target.id))];
    this.surfaces = openGaps;
  }

  currentNode() {
    return this.nodes.find(node => contains(node.room, this.player.x, this.player.y)) ??
      this.nodes.find(node => Math.abs(this.player.x - node.anchor.x) < 90 && this.player.y < this.corridor.y) ?? null;
  }

  unmetTargets(nodeId) {
    const puzzle = this.puzzles.get(nodeId);
    return puzzle ? puzzle.targets.filter(target => !this.placedTargets.has(target.id)) : [];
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

  pointerUp(point) {
    if (this.mode !== 'selecting') return;
    const frame = { x: Math.min(this.startPoint.x, point.x), y: Math.min(this.startPoint.y, point.y),
      width: Math.abs(point.x - this.startPoint.x), height: Math.abs(point.y - this.startPoint.y) };
    const node = this.currentNode();
    const puzzle = node && this.puzzles.get(node.id);
    const source = puzzle?.sources.find(item => overlaps(frame, item));
    if (!source || frame.width < 24 || frame.height < 24) {
      this.mode = 'framing';
      this.setStatus('取景框需要覆盖本房间的青绿色片段。');
      return;
    }
    const captured = { x: Math.max(frame.x, source.x), y: Math.max(frame.y, source.y),
      width: Math.min(frame.x + frame.width, source.x + source.width) - Math.max(frame.x, source.x),
      height: Math.min(frame.y + frame.height, source.y + source.height) - Math.max(frame.y, source.y) };
    if (captured.width < source.width - 8 || captured.height < source.height - 8) {
      this.mode = 'framing';
      this.setStatus('需要完整框住这块表面，照片尺寸才能填合裂隙。');
      return;
    }
    const graphic = this.make.graphics({ x: 0, y: 0 }, false);
    graphic.fillStyle(0x8fd8bb).fillRect(0, 0, captured.width, captured.height);
    graphic.lineStyle(2, 0xd5f5de).strokeRect(2, 2, captured.width - 4, captured.height - 4);
    this.photo?.texture.destroy();
    const texture = this.add.renderTexture(0, 0, captured.width, captured.height).setOrigin(0).setDepth(5);
    texture.draw(graphic).render();
    graphic.destroy();
    this.photo = { texture, node: node.id, width: captured.width, height: captured.height };
    this.mode = 'preview';
    this.setStatus('照片已生成。移动到青色裂隙上点击放置。');
  }

  placePhoto(point) {
    if (!this.photo) return false;
    const target = this.unmetTargets(this.photo.node).find(item =>
      Math.abs(point.x - (item.x + item.width / 2)) < 90 &&
      Math.abs(point.y - (item.y + item.height / 2)) < 90 &&
      Math.abs(item.width - this.photo.width) < 12 && Math.abs(item.height - this.photo.height) < 12);
    if (!target) {
      this.setStatus('照片要放在本房间尚未修复的裂隙上。');
      return false;
    }
    this.placedTargets.add(target.id);
    this.surfaces = [];
    this.syncWalls();
    this.photo.texture.setVisible(false);
    this.photo.texture.destroy();
    this.photo = null;
    this.mode = 'idle';
    this.log('bridge-placed', { node: target.node, target: target.id });
    this.setStatus(`片段已归位。${this.unmetTargets(target.node).length ? '还有一道裂隙需要修复。' : '前往锚点按 E 激活。'}`);
    this.saveCheckpoint();
    return true;
  }

  activateNearby() {
    const node = this.nodes.find(item => Math.hypot(this.player.x - item.anchor.x, this.player.y - item.anchor.y) <= 58);
    if (!node) {
      this.setStatus('走近图形锚点后按 E。');
      return false;
    }
    if (node.active) return false;
    const unmet = this.unmetTargets(node.id);
    if (unmet.length) {
      this.invalidAttempts++;
      this.log('invalid-activation', { node: node.id });
      this.setStatus('锚点没有回应。观察本房间尚未闭合的青色裂隙。');
      return false;
    }
    if (!node.deps.every(id => this.nodeById.get(id).active)) {
      this.invalidAttempts++;
      this.log('invalid-activation', { node: node.id });
      this.setStatus('锚点没有回应。沿走廊观察门上的刻印与暗点。');
      return false;
    }
    node.active = true;
    this.activatedOrder.push(node.id);
    this.log('anchor-activated', { node: node.id, order: [...this.activatedOrder] });
    this.syncWalls();
    this.showCausalPulse(node);
    this.setStatus(`${node.id} 房锚点已响应，光沿新开启的因果边流向远处。`);
    if ((node.id === 'B' || node.id === 'D') && !this.footprintReordered) this.showFootprintReorder();
    if (node.id === 'E') this.completeWorld();
    this.saveCheckpoint();
    return true;
  }

  showCausalPulse(node) {
    const unlocked = this.doors.filter(door => door.requires.includes(node.id));
    for (const door of unlocked) {
      const marker = this.add.circle(node.anchor.x, node.anchor.y, 7, NODE_MARKS[node.id].color).setDepth(30);
      const doorX = door.rect.x + door.rect.width / 2;
      this.tweens.chain({ targets: marker, tweens: [
        { x: node.anchor.x, y: this.corridor.y - 20, duration: 350, ease: 'Sine.easeInOut' },
        { x: doorX, y: this.corridor.y - 20, duration: 450, ease: 'Sine.easeInOut' },
        { y: door.rect.y + door.rect.height / 2, duration: 250, alpha: 0.2, onComplete: () => marker.destroy() },
      ] });
    }
  }

  showFootprintReorder() {
    this.footprintReordered = true;
    const marks = this.activatedOrder.map((id, index) => {
      const mark = this.add.circle(this.player.x, this.player.y, 13, NODE_MARKS[id].color).setDepth(40);
      const label = this.add.text(this.player.x - 5, this.player.y - 7, id, { color: '#10151b', fontSize: '14px' }).setDepth(41);
      this.tweens.add({ targets: [mark, label], x: 170 + index * 54, y: 660, duration: 450, yoyo: true, hold: 900,
        onComplete: () => mark.destroy() });
      this.time.delayedCall(1900, () => label.destroy());
      return mark;
    });
    this.log('footprint-reordered', { order: [...this.activatedOrder], count: marks.length });
    this.setStatus('已经走过的锚点短暂排成一条足迹，然后回到原来的位置。');
  }

  completeWorld() {
    this.completed = true;
    this.completedAt = Date.now();
    this.log('world-completed', { durationMs: this.elapsedMs });
    this.setStatus('五个锚点重新连成两条序列。错位的片段，终于接回了世界。');
    this.setInstructions('探索完成。点击“导出试玩记录”保存本局数据，或“新游戏”重新开始。');
    this.showCompletionOverlay();
  }

  showCompletionOverlay() {
    const veil = this.add.rectangle(660, 300, 550, 132, 0x10151b, 0.92).setDepth(50);
    const title = this.add.text(430, 255, '空间顺序 · 因果顺序', { fontSize: '25px', color: '#e1e8ee' }).setDepth(51);
    const order = this.add.text(430, 300, this.activatedOrder.join('  →  '), { fontSize: '20px', color: '#8fd8bb' }).setDepth(51);
    this.events.once('shutdown', () => { veil.destroy(); title.destroy(); order.destroy(); });
  }

  log(type, data = {}) {
    const entry = { type, timestamp: Date.now(), elapsedMs: this.elapsedMs, ...data };
    this.eventsLog.push(entry);
    this.persistLog();
  }

  persistLog() {
    const history = JSON.parse(localStorage.getItem('starbox-playtest-history') || '[]');
    const run = { startedAt: this.startedAt, activatedOrder: [...this.activatedOrder], invalidAttempts: this.invalidAttempts,
      firstImpactMs: this.firstImpactMs, elapsedMs: this.elapsedMs, completedAt: this.completedAt, events: this.eventsLog };
    const existing = history.findIndex(item => item.startedAt === this.startedAt);
    if (existing < 0) history.push(run); else history[existing] = run;
    localStorage.setItem('starbox-playtest-history', JSON.stringify(history.slice(-30)));
  }

  saveCheckpoint() {
    const node = this.currentNode();
    const save = { activated: this.activatedOrder, placed: [...this.placedTargets], player: { x: this.player.x, y: this.player.y },
      room: node?.id ?? 'A', startedAt: this.startedAt, invalidAttempts: this.invalidAttempts,
      firstImpactMs: this.firstImpactMs, elapsedMs: this.elapsedMs, completedAt: this.completedAt, events: this.eventsLog };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }

  loadSave() {
    let save;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { save = null; }
    if (!save || !Array.isArray(save.activated) || !Array.isArray(save.placed) || !save.player) {
      this.saveLoaded = false;
      return;
    }
    this.activatedOrder = save.activated.filter(id => this.nodeById.has(id));
    this.activatedOrder.forEach(id => { this.nodeById.get(id).active = true; });
    this.placedTargets = new Set(save.placed.filter(id => this.targetById.has(id)));
    this.player.setPosition(save.player.x, save.player.y);
    this.startedAt = save.startedAt || this.startedAt;
    this.elapsedMs = save.elapsedMs || 0;
    this.completedAt = save.completedAt ?? null;
    this.completed = this.nodeById.get('E').active;
    this.invalidAttempts = save.invalidAttempts || 0;
    this.firstImpactMs = save.firstImpactMs ?? null;
    this.eventsLog = Array.isArray(save.events) ? save.events : [];
    this.saveLoaded = true;
  }

  resetCurrentRoom() {
    const node = this.currentNode() ?? this.nodes.find(item => !item.active) ?? this.nodes[0];
    const puzzle = this.puzzles.get(node.id);
    if (puzzle) for (const target of puzzle.targets) this.placedTargets.delete(target.id);
    this.surfaces = [];
    this.photo?.texture.destroy();
    this.photo = null;
    this.mode = 'idle';
    this.syncWalls();
    this.player.setPosition(node.room.x + node.room.width / 2, this.corridor.y - 22);
    this.log('room-reset', { node: node.id });
    this.saveCheckpoint();
    this.setStatus(`${node.id} 房的照片与裂隙已重置，已激活的锚点保留。`);
  }

  reset() { this.resetCurrentRoom(); }

  exportLogs() {
    this.persistLog();
    const runs = JSON.parse(localStorage.getItem('starbox-playtest-history') || '[]');
    const blob = new Blob([JSON.stringify(runs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'starbox-playtest.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    this.setStatus(`试玩记录已导出，共 ${runs.length} 局。`);
  }

  tick(time, delta) {
    this.elapsedMs += Math.min(delta, 50);
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.activateNearby();
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) {
      const node = this.currentNode();
      if (this.puzzles.has(node?.id) && this.unmetTargets(node.id).length) {
        this.mode = 'framing';
        this.setStatus('拖拽完整框住本房间的青绿色表面，松手生成照片。');
      }
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.scene.start('Menu');
    this.freezeMovement = this.mode === 'framing' || this.mode === 'selecting';
    this.syncWalls();
    const node = this.currentNode();
    if (node && node.id !== this.lastRoomId) {
      this.lastRoomId = node.id;
      this.log('room-entered', { node: node.id });
      this.saveCheckpoint();
    }
    const lockedDoor = this.doors.find(door => !this.openDoor(door) &&
      overlaps(footprint(this.player.x, this.player.y, 24), door.rect));
    if (lockedDoor) {
      if (this.firstImpactMs === null) {
        this.firstImpactMs = this.elapsedMs;
        this.log('first-locked-door', { door: lockedDoor.id, firstImpactMs: this.firstImpactMs });
      }
      if (this.lastLockedDoor !== lockedDoor.id) this.setStatus('门被挡住了。门上的刻印会告诉你还缺几段因果。');
    }
    this.lastLockedDoor = lockedDoor?.id;
    if (node?.id === 'C' && (this.nodeById.get('B').active || this.nodeById.get('D').active) && !this.storyShown) {
      this.storyShown = true;
      this.setStatus(node.story);
    }
    if (this.photo) {
      this.photo.texture.setVisible(this.mode === 'preview');
      if (this.mode === 'preview') this.photo.texture.setPosition(this.cursor.x - this.photo.width / 2,
        this.cursor.y - this.photo.height / 2).setAlpha(0.55);
    }
    if (Date.now() - (this.lastCheckpointAt ?? 0) > 2000) {
      this.lastCheckpointAt = Date.now();
      this.saveCheckpoint();
    }
  }

  draw() {
    super.draw();
    const graphics = this.graphics;
    graphics.fillStyle(0x263640);
    graphics.fillRect(this.corridor.x, this.corridor.y, this.corridor.width, this.corridor.height);
    graphics.lineStyle(1, 0x465b68, 0.5);
    for (const node of this.nodes) graphics.strokeRect(node.room.x, node.room.y, node.room.width, node.room.height);

    for (const puzzle of this.puzzles.values()) {
      for (const source of puzzle.sources) {
        graphics.fillStyle(0x4c9a82).fillRect(source.x, source.y, source.width, source.height);
        graphics.lineStyle(2, 0x9fe3c5).strokeRect(source.x + 2, source.y + 2, source.width - 4, source.height - 4);
      }
      for (const target of puzzle.targets) {
        if (!this.placedTargets.has(target.id)) {
          graphics.fillStyle(0x122027).fillRect(target.x, target.y, target.width, target.height);
          graphics.lineStyle(2, 0x65a994).strokeRect(target.x, target.y, target.width, target.height);
          graphics.lineStyle(1, 0x4c786e, 0.55);
          graphics.lineBetween(target.x, target.y, target.x + target.width, target.y + target.height);
        } else graphics.fillStyle(0x8fd8bb).fillRect(target.x, target.y, target.width, target.height);
      }
    }

    for (const node of this.nodes) {
      const mark = NODE_MARKS[node.id];
      graphics.fillStyle(node.active ? mark.color : 0x617783).fillCircle(node.anchor.x, node.anchor.y, 15);
      graphics.lineStyle(2, node.active ? 0xe1e8ee : mark.color).strokeCircle(node.anchor.x, node.anchor.y, 21);
      const points = Array.from({ length: mark.sides }, (_, index) => {
        const angle = Math.PI * 2 * index / mark.sides - Math.PI / 2;
        return new Phaser.Math.Vector2(node.anchor.x + Math.cos(angle) * 10, node.anchor.y + Math.sin(angle) * 10);
      });
      graphics.lineStyle(2, node.active ? 0xe1e8ee : mark.color).strokePoints(points, true);
    }
    for (const door of this.doors) {
      const open = this.openDoor(door);
      graphics.fillStyle(open ? 0x31564d : 0x9b636a).fillRect(door.rect.x, door.rect.y, door.rect.width, door.rect.height);
      door.requires.forEach((id, index) => {
        const mark = NODE_MARKS[id];
        const x = door.rect.x + door.rect.width / 2 + (index - (door.requires.length - 1) / 2) * 16;
        graphics.fillStyle(this.nodeById.get(id).active ? mark.color : 0x10151b).fillCircle(x, door.rect.y + 20, 5);
        graphics.lineStyle(1, mark.color).strokeCircle(x, door.rect.y + 20, 6);
      });
    }
    if (this.mode === 'selecting') {
      graphics.lineStyle(2, 0xffffff).strokeRect(Math.min(this.startPoint.x, this.cursor.x), Math.min(this.startPoint.y, this.cursor.y),
        Math.abs(this.cursor.x - this.startPoint.x), Math.abs(this.cursor.y - this.startPoint.y));
    }
  }

  mechanismState() {
    return `锚点 ${this.activatedOrder.join(' → ') || '无'} | 裂隙 ${this.placedTargets.size}/${this.targetById.size} | 非法尝试 ${this.invalidAttempts} | 已用 ${Math.floor(this.elapsedMs / 60000)} 分钟`;
  }
}
