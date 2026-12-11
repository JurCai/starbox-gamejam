import { LabScene } from '../core/LabScene.js';
import { footprint, overlaps } from '../core/geometry.js';

import { palette, cssColor } from '../art/style.js';
import { drawWorld, drawWorldFeedback } from '../art/worldArt.js';
import { PhotoActions } from '../mechanics/photo/PhotoActions.js';
import { hideReplay } from '../art/replay.js';
import { WorldHud } from '../ui/WorldHud.js';
import { WorldSession } from '../world/WorldSession.js';
import { normalizeLevel } from '../world/LevelLoader.js';
import { WorldState } from '../world/WorldState.js';
import { CollisionWorld } from '../world/CollisionWorld.js';
import { SaveStore } from '../world/SaveStore.js';
import { updateTutorial } from '../ui/Tutorial.js';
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
    this.store = new SaveStore(level);
    WorldSession.initialize.call(this);
    this.doors = level.doors;
    this.corridor = level.corridors[0];
    this.puzzles = new Map(level.nodes.map(node => [node.id, { node: node.id,
      sources: level.sources.filter(source => source.room === node.room).map(source => ({ ...source.rect })),
      targets: level.targets.filter(target => node.requiredTargets.includes(target.id)).map(target => ({ ...target.rect, id: target.id })) }]));
    this.mode = 'idle';
    this.cursor = { x: this.player.x, y: this.player.y };
    this.photo = null;
    this.photoController = new PhotoController(level, this.state);
    this.photoView = new PhotoView(this);
    this.artSprites = new Map();
    this.markGraphics = this.add.graphics().setDepth(4);
    this.feedbackGraphics = this.add.graphics().setDepth(7);
    this.worldDirty = true;

    this.floors = level.floors;
    WorldHud.roomLabels.call(this);
    this.gapTargets = [...this.targetById.values()];
    this.loadSave();
    if (!this.saveLoaded) this.player.setPosition(level.spawn.x, level.spawn.y);
    this.syncWalls();
    this.player.setFillStyle?.(palette.player);
    this.corridorHud = this.label(42, (this.scale?.height ?? 630) - 30, '共享走廊   ' + level.rooms.map(room => room.id).join(' · '), cssColor(palette.muted)).setScrollFactor(0);
    this.setScreenshotMode(this.screenshotMode);
    this.setInstructions(`从 ${level.spawn.room} 开始。走近锚点按 E 激活；F 取景，拖拽框住青绿色片段，松手后把半透明照片放到对应裂隙。`);
    this.setStatus(['incompatible', 'invalid'].includes(this.saveIssue) ? '存档版本不兼容，旧数据已保留。本局从新内容开始。' : this.saveLoaded ? '已恢复上次的世界检查点。' : `世界尚未闭合。先找到 ${level.spawn.room} 房的锚点。`);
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
    const cancelOnHidden = () => { if (globalThis.document?.hidden) cancelOnBlur(); };
    globalThis.window?.addEventListener('blur', cancelOnBlur);
    globalThis.document?.addEventListener('visibilitychange', cancelOnHidden);
    this.events.once('shutdown', () => {
      globalThis.window?.removeEventListener('blur', cancelOnBlur);
      globalThis.document?.removeEventListener('visibilitychange', cancelOnHidden);
      this.disposePhoto();
      this.artSprites.clear();
      hideReplay(this);
      const tutorial = globalThis.document?.getElementById('tutorial');
      if (tutorial) tutorial.hidden = true;
      const story = globalThis.document?.getElementById('room-story');
      if (story) { story.textContent = ''; story.hidden = true; }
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

  recordFirstImpact(kind, data = {}) { return WorldSession.recordFirstImpact.call(this, kind, data); }

  setScreenshotMode(enabled) { return WorldHud.setScreenshotMode.call(this, enabled); }

  syncWalls() {
    Object.assign(this, this.geometry.snapshot());
    this.worldDirty = true;
    this.observeSources();
    WorldHud.updateRoomStories.call(this);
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
    return this.state.presentNodes.find(node => node.roomId === room?.id) ?? null;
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
  pointerUp(point) { return PhotoActions.pointerUp.call(this, point); }

  captureMessage(result) { return PhotoActions.captureMessage.call(this, result); }

  placePhoto(point) { return PhotoActions.placePhoto.call(this, point); }

  ensureSafePlayer() {
    const safe = this.geometry.safePosition(this.player, this.geometry.roomAt(this.player)?.id ?? this.level.spawn.room);
    this.player.setPosition(safe.x, safe.y);
  }
  rotatePhoto() { return PhotoActions.rotatePhoto.call(this); }

  activateNearby() { return WorldSession.activateNearby.call(this); }

  showCausalPulse(node) { return WorldHud.showCausalPulse.call(this, node); }

  showFootprintReorder() { return WorldHud.showFootprintReorder.call(this); }

  completeWorld() { return WorldHud.completeWorld.call(this); }

  showCompletionOverlay() { return WorldHud.showCompletionOverlay.call(this); }

  toggleReplay() { return WorldHud.toggleReplay.call(this); }

  feedback(text, kind, point = this.player) { return WorldHud.feedback.call(this, text, kind, point); }

  rejectCapture(text, point) { return PhotoActions.rejectCapture.call(this, text, point); }

  beginCapture() { return PhotoActions.beginCapture.call(this); }

  updateTutorial() { updateTutorial(this); }

  triggerBeats(event, room, anchor) { return WorldHud.triggerBeats.call(this, event, room, anchor); }

  log(type, data = {}) { return WorldSession.log.call(this, type, data); }

  persistLog() { return WorldSession.persistLog.call(this); }

  saveCheckpoint() { return WorldSession.saveCheckpoint.call(this); }

  loadSave() { return WorldSession.loadSave.call(this); }

  resetCurrentRoom() { return WorldSession.resetCurrentRoom.call(this); }

  observeRoom() { return WorldSession.observeRoom.call(this); }
  observeSources() { return WorldSession.observeSources.call(this); }

  reset() { this.resetCurrentRoom(); }

  exportLogs() { return WorldHud.exportLogs.call(this); }

  tick(time, delta) {
    if (!this.completed) this.elapsedMs += Math.min(delta, 50);
    this.updateTutorial();
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.activateNearby();
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.beginCapture();
    if (Phaser.Input.Keyboard.JustDown(this.worldKeys.V)) this.toggleReplay();
    if (Phaser.Input.Keyboard.JustDown(this.worldKeys.Q)) this.rotatePhoto();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) this.scene.start('Menu');
    this.freezeMovement = this.mode === 'framing' || this.mode === 'selecting';
    this.observeRoom();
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

  mechanismState() { return WorldHud.mechanismState.call(this); }

}
