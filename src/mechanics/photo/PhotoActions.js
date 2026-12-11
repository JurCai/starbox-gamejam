import { sound } from '../../core/sound.js';
import { showHint } from '../../ui/Tutorial.js';

// Scene-facing orchestration: the controller owns rules; the view owns textures.
export const PhotoActions = {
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
  },
  captureMessage(result) {
    return { empty: '没有完整框住可用片段。按 F 重试。', partial: '片段边缘被截断。按 F 重试，将高亮片段完整纳入取景框。',
      count: `已框住 ${result.pieceCount} 片，取景器最多承载 ${this.level.photo?.maxPieces ?? 2} 片。`, unavailable: '这里没有已显影的可用片段。观察轮廓与刻印。' }[result.reason] ?? '取景已取消。';
  },
  placePhoto(point) {
    if (!this.photo) return false;
    const originRoom = this.photo.originRoom;
    const result = this.photoController.place(point, this.geometry.roomAt(this.player)?.id);
    if (!result.ok) {
      this.log('photo-place-rejected', { targetId: result.target?.id, reason: result.reason, pieceCount: this.photo.pieces.length, quarterTurns: this.photo.quarterTurns });
      const failureKey = [result.target?.id, result.reason].join(':');
      this.failureCount = failureKey === this.lastFailureKey ? this.failureCount + 1 : 1;
      this.lastFailureKey = failureKey;
      this.feedback({ direction: '↻ 轮廓方向不一致。照片仍在手中。', pattern: '片段类型或相对位置不一致。照片仍在手中。',
        count: '片段数量与目标不一致。照片仍在手中。', location: '这里无法放置。走入目标房间并点击对应裂隙；F 取消。' }[result.reason], 'reject', point);
      this.rejection.rects = result.target ? this.geometry.regions(result.target) : [];
      if (this.failureCount >= 3) {
        this.rejection.until = this.elapsedMs + 2200;
        this.setStatus('照片仍在手中。对比高亮裂隙的片数、轮廓和箭头；可按 F 重新取景。');
      }
      return false;
    }
    this.failureCount = 0;
    this.lastFailureKey = null;
    this.syncWalls();
    this.ensureSafePlayer();
    this.disposePhoto();
    this.feedback('片段已归位。观察通路，前往锚点按 E。', 'place', point);
    this.tutorialProgress = Math.max(this.tutorialProgress, 4);
    this.log(this.level.legacy ? 'bridge-placed' : 'target-placed', { node: this.targetById.get(result.target.id).node,
      target: result.target.id, targetId: result.target.id, room: result.target.room, originRoom, sourcePattern: result.pattern });
    this.saveCheckpoint();
    this.triggerBeats('placement', result.target.room);
    return true;
  },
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
  },
  rejectCapture(text, point) {
    this.recordFirstImpact('rejected-capture');
    this.disposePhoto();
    this.feedback(text, 'reject', point);
  },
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
};
