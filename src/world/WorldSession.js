import { showHint } from '../ui/Tutorial.js';
import { sound } from '../core/sound.js';
import { WorldHud } from '../ui/WorldHud.js';
import { recordEvent, runSnapshot, runFields } from './PlaytestRecorder.js';

export const WorldSession = {
  initialize() {
    this.visibleSources = null;
    this.failureCount = 0;
    this.lastFailureKey = null;
    this.eventsLog = [];
    this.invalidAttempts = 0;
    this.firstImpactMs = null;
    this.firstImpactKind = null;
    this.lastLockedDoor = null;
    this.screenshotMode = this.registry?.get('screenshotMode') ?? false;
    this.startedAt = Date.now();
    this.elapsedMs = 0;
    this.completedAt = null;
    this.storyShown = false;
    this.tutorialProgress = 0;
    this.lastTutorialProgress = null;
    this.replayObjects = [];
    this.replayVisible = false;
    this.footprintReordered = false;
    this.lastRoomId = null;
    this.lastVisitedRoomId = null;
    this.beatsShown = new Set();
    this.hintsShown = new Set();
    this.rotationLearned = false;
    this.lastCheckpointAt = 0;
    this.rejection = null;
  },
  recordFirstImpact(kind, data = {}) {
    if (this.firstImpactMs !== null || this.completed) return;
    this.firstImpactMs = this.elapsedMs;
    this.firstImpactKind = kind;
    this.log('first-impact', { kind, firstImpactMs: this.firstImpactMs, ...data });
    this.saveCheckpoint();
  },
  activateNearby() {
    const node = this.state.presentNodes.filter(item => !item.active &&
      Math.hypot(this.player.x - item.anchor.x, this.player.y - item.anchor.y) <= 58)
      .sort((a, b) => Math.hypot(this.player.x - a.anchor.x, this.player.y - a.anchor.y) -
        Math.hypot(this.player.x - b.anchor.x, this.player.y - b.anchor.y))[0];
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
    this.ensureSafePlayer();
    this.showCausalPulse(node);
    this.setStatus(`${node.id} 房锚点已响应，光沿新开启的因果边流向远处。`);
    this.triggerBeats('activation', node.roomId, node.id);
    if (this.state.completed) this.completeWorld();
    this.saveCheckpoint();
    return true;
  },
  log(type, data = {}) {
    this.eventsLog.push(recordEvent(this, type, data));
    this.persistLog();
  },
  persistLog() { this.store.persist(runSnapshot(this)); },
  saveCheckpoint() {
    this.store.save({ ...runSnapshot(this), activated: [...this.activatedOrder], placed: [...this.placedTargets],
      player: { x: this.player.x, y: this.player.y }, room: this.geometry.roomAt(this.player)?.id ?? this.level.spawn.room });
  },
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
  },
  resetCurrentRoom() {
    const room = this.geometry.roomAt(this.player) ?? this.state.roomById.get(this.lastVisitedRoomId) ?? this.state.roomById.get(this.level.spawn.room);
    this.state.resetRoom(room.id);
    this.surfaces = [];
    this.disposePhoto();
    this.mode = 'idle';
    this.syncWalls();
    const entry = room.entry;
    this.player.setPosition(entry.x, entry.y);
    WorldHud.showRoomStory.call(this);
    this.log('room-reset', { room: room.id });
    this.saveCheckpoint();
    this.setStatus(`${room.id} 房的照片与裂隙已重置，已激活的锚点保留。`);
    this.tutorialProgress = 0;
    this.updateTutorial();
  },
  observeRoom() {
    const room = this.geometry.roomAt(this.player);
    if ((room?.id ?? null) === this.lastRoomId) return;
    this.lastRoomId = room?.id ?? null;
    WorldHud.showRoomStory.call(this);
    this.log('room-entered', { room: this.lastRoomId });
    if (room) {
      this.lastVisitedRoomId = room.id;
      this.triggerBeats('enter', room.id);
      showHint(this, 'enter', room.id);
    }
    this.saveCheckpoint();
  },
  observeSources() {
    const visible = new Set(this.level.sources.filter(source => this.state.visible(source)).map(source => source.id));
    if (this.visibleSources) for (const id of visible) {
      if (!this.visibleSources.has(id)) this.log('source-revealed', { sourceId: id, trigger: this.level.sources.find(source => source.id === id).when });
    }
    this.visibleSources = visible;
  }
};
