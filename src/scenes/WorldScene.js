import { LabScene } from '../core/LabScene.js';
import { contains, footprint, overlaps } from '../core/geometry.js';

import { palette, nodeMark, cssColor } from '../art/style.js';
import { drawWorld, drawWorldFeedback } from '../art/worldArt.js';
import { sound } from '../core/sound.js';
import { showReplay, hideReplay } from '../art/replay.js';
import { artImage } from '../art/assets.js';
import { normalizeLevel } from '../world/LevelLoader.js';
import { WorldState } from '../world/WorldState.js';
import { CollisionWorld } from '../world/CollisionWorld.js';
import { SaveStore } from '../world/SaveStore.js';
import { requirementsMet } from '../world/Requirements.js';
import { recordEvent, runSnapshot, runFields } from '../world/PlaytestRecorder.js';
import { updateTutorial, showHint } from '../ui/Tutorial.js';
import { PhotoController } from '../mechanics/photo/PhotoController.js';
import { PhotoView } from '../mechanics/photo/PhotoView.js';




export class WorldScene extends LabScene {
  constructor() { super('World'); }

  setup() {
    this.level = normalizeLevel(this.cache.json.get('main-level'));
    const level = this.level;
    this.world = level.world;
    this.cameras?.main.setBounds(0, 0, this.world.width, this.world.height);
    this.state = new WorldState(level);
    for (const key of ['nodes', 'nodeById', 'targetById', 'placedTargets', 'activatedOrder']) {
      Object.defineProperty(this, key, { configurable: true, get: () => this.state[key], set: value => { this.state[key] = value; } });
    }
    this.geometry = new CollisionWorld(level, this.state);
    this.store = new SaveStore(level, globalThis.localStorage);
    this.doors = level.doors;
    this.corridor = level.corridors[0];
    this.puzzles = new Map(level.nodes.map(node => [node.id, { node: node.id,
      sources: level.sources.filter(source => source.room === node.room).map(source => ({ ...source.rect })),
      targets: level.targets.filter(target => node.requiredTargets.includes(target.id)).map(target => ({ ...target.rect, id: target.id })) }]));
    this.eventsLog = [];
    this.invalidAttempts = 0;
    this.firstImpactMs = null;
    this.firstImpactKind = null;
    this.lastLockedDoor = null;
    this.screenshotMode = this.registry?.get('screenshotMode') ?? false;
    this.startedAt = Date.now();
    this.elapsedMs = 0;
    this.completedAt = null;
    this.mode = 'idle';
    this.cursor = { x: this.player.x, y: this.player.y };
    this.photo = null;
    this.photoController = new PhotoController(level, this.state);
    this.photoView = new PhotoView(this);
    this.artSprites = new Map();
    this.markGraphics = this.add.graphics().setDepth(4);
    this.feedbackGraphics = this.add.graphics().setDepth(7);
    this.worldDirty = true;
    this.storyShown = false;
    this.tutorialProgress = 0;
    this.lastTutorialProgress = null;
    this.replayObjects = [];
    this.replayVisible = false;
    this.footprintReordered = false;
    this.lastRoomId = null;
    this.beatsShown = new Set();
    this.hintsShown = new Set();
    this.rotationLearned = false;
    this.lastCheckpointAt = 0;
    this.rejection = null;

    this.floors = level.floors;
    for (const room of level.rooms) {
      this.label(room.rect.x + 12, room.rect.y + 12, room.id, cssColor(palette.text)).setFontSize(19);
      this.label(room.rect.x + 12, room.rect.y + 45, room.story.join(' '), cssColor(palette.muted))
        .setFontSize(12).setWordWrapWidth(room.rect.width - 24);
    }
    this.gapTargets = [...this.targetById.values()];
    this.loadSave();
    if (!this.saveLoaded) this.player.setPosition(level.spawn.x, level.spawn.y);
    this.syncWalls();
    this.player.setFillStyle?.(palette.player);
    this.corridorHud = this.label(42, 620, '共享走廊   ' + level.rooms.map(room => room.id).join(' · '), cssColor(palette.muted)).setScrollFactor(0);
    this.setScreenshotMode(this.screenshotMode);
    this.setInstructions(`从 ${level.spawn.room} 开始。走近锚点按 E 激活；F 取景，拖拽框住青绿色片段，松手后把半透明照片放到对应裂隙。`);
    this.setStatus(this.saveIssue === 'incompatible' ? '存档版本不兼容，旧数据已保留。本局从新内容开始。' : this.saveLoaded ? '已恢复上次的世界检查点。' : `世界尚未闭合。先找到 ${level.spawn.room} 房的锚点。`);
    if (this.completed) {
      this.setInstructions('探索完成。点击“导出试玩记录”保存本局数据，或“新游戏”重新开始。');
      this.showCompletionOverlay();
    }
    this.worldKeys = this.input.keyboard?.addKeys('V,Q') ?? { V: {}, Q: {} };
    this.updateTutorial();
    this.input.on('pointerdown', pointer => this.pointerDown(this.worldPoint(pointer)));
    this.input.on('pointermove', pointer => this.pointerMove(this.worldPoint(pointer)));
    this.input.on('pointerup', pointer => this.pointerUp(this.worldPoint(pointer)));
    this.input.on('gameout', () => {
      if (this.mode === 'selecting') {
        this.rejectCapture('已离开画布，框选已取消。按 F 重新取景。', this.cursor);
      }
    });
    const cancelOnBlur = () => { if (this.mode !== 'idle') this.rejectCapture('窗口失焦，取景与照片已取消。按 F 重试。', this.cursor); };
    globalThis.window?.addEventListener('blur', cancelOnBlur);
    this.events.once('shutdown', () => {
      globalThis.window?.removeEventListener('blur', cancelOnBlur);
      this.disposePhoto();
      this.artSprites.clear();
      hideReplay(this);
      const tutorial = globalThis.document?.getElementById('tutorial');
      if (tutorial) tutorial.hidden = true;
      const replay = globalThis.document?.querySelector('[data-action="replay"]');
      if (replay) replay.hidden = true;
    });
  }

  worldPoint(pointer) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { x: Phaser.Math.Clamp(point.x, 0, this.world.width), y: Phaser.Math.Clamp(point.y, 0, this.world.height) };
  }

  openDoor(door) {
    return this.geometry.open(door);
  }

  // Observe the same <=6px collision probes used by LabScene; blocked players
  // never overlap a door at their final position, so tick-time overlap misses it.
  movePlayer(dx, dy) {
    this.checkingMovement = true;
    this.bumpedDoor = null;
    try { super.movePlayer(dx, dy); } finally { this.checkingMovement = false; }
    this.lastLockedDoor = this.bumpedDoor;
  }

  walkable(x, y) {
    if (this.checkingMovement) {
      const door = this.doors.find(item => !this.openDoor(item) && overlaps(footprint(x, y, 24), item.rect));
      if (door) {
        this.bumpedDoor = door.id;
        this.recordFirstImpact('locked-door', { door: door.id });
        if (this.lastLockedDoor !== door.id) {
          this.setStatus('门被挡住了。门上的刻印会告诉你还缺几段因果。');
          this.lastLockedDoor = door.id;
        }
      }
    }
    return super.walkable(x, y);
  }

  recordFirstImpact(kind, data = {}) {
    if (this.firstImpactMs !== null || this.completed) return;
    this.firstImpactMs = this.elapsedMs;
    this.firstImpactKind = kind;
    this.log('first-impact', { kind, firstImpactMs: this.firstImpactMs, ...data });
    this.saveCheckpoint();
  }

  setScreenshotMode(enabled) {
    this.screenshotMode = enabled;
    this.corridorHud?.setVisible(!enabled);
    this.feedbackGraphics?.setVisible(!enabled);
    for (const object of this.replayObjects ?? []) object.setVisible(!enabled);
  }

  syncWalls() {
    Object.assign(this, this.geometry.snapshot());
    this.worldDirty = true;
  }

  disposePhoto() {
    this.photoView.destroy();
    this.photo = null;
    this.photoController.cancel();
    this.mode = 'idle';
    this.freezeMovement = false;
  }

  currentNode() {
    const room = this.geometry.roomAt(this.player);
    return this.nodes.find(node => node.roomId === room?.id) ?? null;
  }

  unmetTargets(nodeId) { return this.state.unmet(nodeId); }

  pointerDown(point) {
    this.cursor = point;
    if (this.mode === 'framing') {
      this.photoController.mode = this.mode;
      this.photoController.down(point);
      this.startPoint = point;
      this.mode = 'selecting';
    } else if (this.mode === 'preview') this.placePhoto(point);
  }
  pointerMove(point) { this.cursor = point; }
  pointerUp(point) {
    if (this.mode !== 'selecting') return;
    const result = this.photoController.up(point, this.geometry.roomAt(this.player)?.id);
    if (!result.ok) { this.rejectCapture(this.captureMessage(result), point); this.rejection.rects = result.rects; return; }
    this.photoView.destroy();
    const texture = this.photoView.show(result.photo);
    this.photo = { ...result.photo, texture };
    this.mode = 'preview';
    this.freezeMovement = false;
    this.tutorialProgress = Math.max(this.tutorialProgress, 3);
    this.log('photo-captured', { originRoom: this.photo.originRoom, sourceIds: this.photo.sourceIds, pieceCount: this.photo.pieces.length });
    if (this.photo.pieces.length > 1) sound.play('group');
    this.setStatus('照片已生成，可携带离开房间。观察同源刻印与裂隙轮廓，点击放置；F 取消。');
    showHint(this, 'preview', this.geometry.roomAt(this.player)?.id);
  }
  captureMessage(result) {
    return { empty: '没有完整框住可用片段。按 F 重试。', partial: '片段边缘被截断。按 F 重试，将高亮片段完整纳入取景框。',
      count: `已框住 ${result.pieceCount} 片，取景器最多承载 ${this.level.photo?.maxPieces ?? 1} 片。`, unavailable: '这里没有已显影的可用片段。观察轮廓与刻印。' }[result.reason] ?? '取景已取消。';
  }
  placePhoto(point) {
    if (!this.photo) return false;
    const originRoom = this.photo.originRoom;
    const result = this.photoController.place(point, this.geometry.roomAt(this.player)?.id);
    if (!result.ok) {
      this.log('photo-place-rejected', { targetId: result.target?.id, reason: result.reason, pieceCount: this.photo.pieces.length, quarterTurns: this.photo.quarterTurns });
      this.feedback({ direction: '↻ 轮廓方向不一致。照片仍在手中。', pattern: '片段类型或相对位置不一致。照片仍在手中。',
        count: '片段数量与目标不一致。照片仍在手中。', location: '这里无法放置。走入目标房间并点击对应裂隙；F 取消。' }[result.reason], 'reject', point);
      this.rejection.rects = result.target ? this.geometry.regions(result.target) : [];
      return false;
    }
    this.syncWalls();
    this.ensureSafePlayer();
    this.disposePhoto();
    this.feedback('片段已归位。观察通路，前往锚点按 E。', 'place', point);
    this.tutorialProgress = Math.max(this.tutorialProgress, 4);
    this.log(this.level.legacy ? 'bridge-placed' : 'target-placed', { node: this.targetById.get(result.target.id).node,
      target: result.target.id, targetId: result.target.id, room: result.target.room, originRoom, sourcePattern: result.pattern });
    this.saveCheckpoint();
    return true;
  }
  ensureSafePlayer() {
    const safe = this.geometry.safePosition(this.player, this.geometry.roomAt(this.player)?.id ?? this.level.spawn.room);
    this.player.setPosition(safe.x, safe.y);
  }
  rotatePhoto() {
    if (!this.level.photo?.rotation || !this.photoController.rotate()) return false;
    const photo = this.photoController.photo;
    this.photo = { ...photo, texture: this.photoView.show(photo) };
    this.photoView.update(this.photo, this.cursor, true);
    sound.play('rotate');
    this.rotationLearned = true;
    this.log('photo-rotated', { quarterTurns: photo.quarterTurns });
    this.setStatus(`↻ 已转向 ${photo.quarterTurns * 90}°。观察箭头方向与目标轮廓；Q 再转，F 取消。`);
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
      this.feedback('锚点没有回应。观察本房间尚未闭合的青色裂隙。', 'reject', node.anchor);
      return false;
    }
    if (!node.deps.every(id => this.nodeById.get(id).active)) {
      this.invalidAttempts++;
      this.log('invalid-activation', { node: node.id });
      this.feedback('锚点没有回应。沿走廊观察门上的刻印与暗点。', 'reject', node.anchor);
      return false;
    }
    this.state.activate(node.id);
    sound.play('activate');
    this.log('anchor-activated', { node: node.id, order: [...this.activatedOrder] });
    this.syncWalls();
    this.showCausalPulse(node);
    this.setStatus(`${node.id} 房锚点已响应，光沿新开启的因果边流向远处。`);
    this.triggerBeats('activation', node.roomId, node.id);
    if (this.state.completed) this.completeWorld();
    this.saveCheckpoint();
    return true;
  }

  showCausalPulse(node) {
    const unlocked = this.doors.filter(door => door.requires.includes(node.id));
    for (const door of unlocked) {
      const marker = this.add.circle(node.anchor.x, node.anchor.y, 7, nodeMark(node.mark ?? node.id).color).setDepth(30);
      const doorX = door.rect.x + door.rect.width / 2;
      this.tweens.chain({ targets: marker, tweens: [
        { x: node.anchor.x, y: door.rect.y + door.rect.height / 2, duration: 350, ease: 'Sine.easeInOut' },
        { x: doorX, y: door.rect.y + door.rect.height / 2, duration: 450, ease: 'Sine.easeInOut' },
        { y: door.rect.y + door.rect.height / 2, duration: 250, alpha: 0.2, onComplete: () => marker.destroy() },
      ] });
    }
  }

  showFootprintReorder() {
    this.footprintReordered = true;
    const marks = this.activatedOrder.map((id, index) => {
      const mark = this.add.circle(this.player.x, this.player.y, 13, nodeMark(id).color).setDepth(40);
      const label = this.add.text(this.player.x - 5, this.player.y - 7, id, { color: cssColor(palette.background), fontSize: '14px' }).setDepth(41);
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
    this.log('world-completed', { completionNode: this.level.completionNode, durationMs: this.elapsedMs });
    this.setStatus(this.level.completionText);
    this.setInstructions('探索完成。点击“导出试玩记录”保存本局数据，或“新游戏”重新开始。');
    this.showCompletionOverlay();
  }

  showCompletionOverlay() {
    showReplay(this);
    this.setScreenshotMode(this.screenshotMode);
    const button = globalThis.document?.querySelector('[data-action="replay"]');
    if (button) button.hidden = false;
  }

  toggleReplay() {
    if (!this.completed) return;
    if (this.replayVisible) hideReplay(this); else this.showCompletionOverlay();
  }

  feedback(text, kind, point = this.player) {
    this.setStatus(text);
    sound.play(kind);
    if (kind === 'reject') this.rejection = { x: point.x, y: point.y, until: this.elapsedMs + 850 };
  }

  rejectCapture(text, point) {
    this.recordFirstImpact('rejected-capture');
    this.disposePhoto();
    this.feedback(text, 'reject', point);
  }

  beginCapture() {
    if (this.mode !== 'idle') {
      this.disposePhoto();
      this.setStatus('取景已取消，可以继续移动。按 F 重新取景。');
      return false;
    }
    const result = this.photoController.begin(this.geometry.roomAt(this.player)?.id);
    if (!result.ok) { this.rejectCapture(this.captureMessage(result), this.player); return false; }
    this.mode = this.photoController.mode;
    this.freezeMovement = this.photoController.frozen;
    this.tutorialProgress = Math.max(this.tutorialProgress, 2);
    this.setStatus('拖拽完整框住已显影片段，松手生成照片。按 F 取消。');
    return true;
  }

  updateTutorial() { updateTutorial(this); }

  triggerBeats(event, room, anchor) {
    this.beatsShown ??= new Set();
    for (const beat of this.level.beats ?? []) {
      if (this.beatsShown.has(beat.id) || beat.event !== event || (beat.room && beat.room !== room)) continue;
      if (beat.anchors && !beat.anchors.includes(anchor)) continue;
      if (beat.anyAnchors && !beat.anyAnchors.some(id => this.nodeById.get(id)?.active)) continue;
      if (!requirementsMet(beat.when, this.state)) continue;
      this.beatsShown.add(beat.id);
      if (beat.effect === 'footprints') this.showFootprintReorder();
      if (beat.text) this.setStatus(beat.text);
    }
  }

  log(type, data = {}) {
    this.eventsLog.push(recordEvent(this, type, data));
    this.persistLog();
  }
  persistLog() { this.store.persist(runSnapshot(this)); }
  saveCheckpoint() {
    this.store.save({ ...runSnapshot(this), activated: [...this.activatedOrder], placed: [...this.placedTargets],
      player: { x: this.player.x, y: this.player.y }, room: this.geometry.roomAt(this.player)?.id ?? this.level.spawn.room });
  }
  loadSave() {
    const result = this.store.load();
    this.saveLoaded = Boolean(result.value);
    this.saveIssue = result.reason;
    if (!result.value) return;
    const save = result.value;
    this.activatedOrder = [...save.activated];
    this.activatedOrder.forEach(id => { this.nodeById.get(id).active = true; });
    this.placedTargets = new Set(save.placed);
    for (const key of runFields) this[key] = save[key] ?? this[key];
    this.eventsLog = Array.isArray(save.events) ? save.events : [];
    this.completed = this.state.completed;
    const safe = this.geometry.safePosition(save.player, save.room);
    this.player.setPosition(safe.x, safe.y);
  }

  resetCurrentRoom() {
    const node = this.currentNode() ?? this.nodes.find(item => !item.active) ?? this.nodes[0];
    const puzzle = this.puzzles.get(node.id);
    this.state.resetRoom(node.roomId);
    this.surfaces = [];
    this.disposePhoto();
    this.mode = 'idle';
    this.syncWalls();
    const entry = this.state.roomById.get(node.roomId).entry;
    this.player.setPosition(entry.x, entry.y);
    this.log('room-reset', { node: node.id });
    this.saveCheckpoint();
    this.setStatus(`${node.id} 房的照片与裂隙已重置，已激活的锚点保留。`);
    this.tutorialProgress = 0;
    this.updateTutorial();
  }

  reset() { this.resetCurrentRoom(); }

  exportLogs() {
    this.persistLog();
    const runs = this.store.history();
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
    if (!this.completed) this.elapsedMs += Math.min(delta, 50);
    this.updateTutorial();
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.activateNearby();
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.beginCapture();
    if (Phaser.Input.Keyboard.JustDown(this.worldKeys.V)) this.toggleReplay();
    if (Phaser.Input.Keyboard.JustDown(this.worldKeys.Q)) this.rotatePhoto();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.scene.start('Menu');
    this.freezeMovement = this.mode === 'framing' || this.mode === 'selecting';
    const node = this.currentNode();
    if (node && node.id !== this.lastRoomId) {
      this.lastRoomId = node.id;
      this.log('room-entered', { node: node.id, room: node.roomId });
      this.triggerBeats('enter', node.roomId);
      showHint(this, 'enter', node.roomId);
      this.saveCheckpoint();
    }
    this.photoView.update(this.photo, this.cursor, this.mode === 'preview');
    if (Date.now() - (this.lastCheckpointAt ?? 0) > 2000) {
      this.lastCheckpointAt = Date.now();
      this.saveCheckpoint();
    }
  }

  draw() {
    drawWorld(this);
    drawWorldFeedback(this);
  }

  mechanismState() {
    return `锚点 ${this.activatedOrder.join(' → ') || '无'} | 裂隙 ${this.placedTargets.size}/${this.targetById.size} | 非法尝试 ${this.invalidAttempts} | 已用 ${Math.floor(this.elapsedMs / 60000)} 分钟`;
  }
}
