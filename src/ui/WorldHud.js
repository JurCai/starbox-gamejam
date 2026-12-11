import { palette, nodeMark, cssColor } from '../art/style.js';
import { sound } from '../core/sound.js';
import { showReplay, hideReplay } from '../art/replay.js';
import { requirementsMet } from '../world/Requirements.js';

export const WorldHud = {
  roomLabels() {
    const level = this.level;
    this.roomStories = new Map();
    this.roomLabelObjects = new Map();
    for (const room of level.rooms) {
      this.roomLabelObjects.set(room.id, this.label(room.rect.x + 12, room.rect.y + 12, room.id, cssColor(palette.text)).setFontSize(19));
    }
  },
  updateRoomStories() {
    for (const room of this.level.rooms) {
      const phase = [...(room.phases ?? [])].reverse().find(phase => requirementsMet(phase.when, this.state));
      const story = { ...room, ...phase };
      const nodes = this.state.presentNodes.filter(node => node.roomId === room.id);
      const targetIds = new Set(nodes.flatMap(node => node.requiredTargets));
      const targets = this.level.targets.filter(target => targetIds.has(target.id));
      const active = nodes.length && nodes.every(node => node.active);
      const repaired = targets.length && targets.every(target => this.placedTargets.has(target.id));
      const text = (active ? story.storyActive : repaired ? story.storyRepaired : null) ?? story.story.join(' ');
      this.roomStories?.set(room.id, text);
      this.roomLabelObjects?.get(room.id)?.setText(story.label ?? room.id);
      this.roomLabelObjects?.get(room.id)?.setPosition(room.rect.x + 12,
        room.rect.y + (phase?.labelOffsetY ?? 12));
    }
    WorldHud.showRoomStory.call(this);
  },
  showRoomStory() {
    const room = this.geometry.roomAt(this.player);
    this.roomStory = room ? this.roomStories?.get(room.id) ?? room.story.join(' ') : '';
    const element = globalThis.document?.getElementById('room-story');
    if (element) {
      element.textContent = this.roomStory;
      element.hidden = !this.roomStory;
    }
  },
  setScreenshotMode(enabled) {
    this.screenshotMode = enabled;
    this.corridorHud?.setVisible(!enabled);
    this.feedbackGraphics?.setVisible(!enabled);
    for (const object of this.replayObjects ?? []) object.setVisible(!enabled);
  },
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
  },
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
  },
  completeWorld() {
    this.completed = true;
    this.completedAt = Date.now();
    this.log('world-completed', { completionNode: this.level.completionNode, durationMs: this.elapsedMs });
    this.setStatus(this.level.completionText);
    this.setInstructions('探索完成。点击“导出试玩记录”保存本局数据，或“新游戏”重新开始。');
    this.showCompletionOverlay();
  },
  showCompletionOverlay() {
    showReplay(this);
    this.setScreenshotMode(this.screenshotMode);
    const button = globalThis.document?.querySelector('[data-action="replay"]');
    if (button) button.hidden = false;
  },
  toggleReplay() {
    if (!this.completed) return;
    if (this.replayVisible) hideReplay(this); else this.showCompletionOverlay();
  },
  feedback(text, kind, point = this.player) {
    this.setStatus(text);
    sound.play(kind);
    if (kind === 'reject') this.rejection = { x: point.x, y: point.y, until: this.elapsedMs + 850 };
  },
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
  },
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
  },
  mechanismState() {
    return `锚点 ${this.activatedOrder.join(' → ') || '无'} | 裂隙 ${this.placedTargets.size}/${this.targetById.size} | 非法尝试 ${this.invalidAttempts} | 已用 ${Math.floor(this.elapsedMs / 60000)} 分钟`;
  }
};
