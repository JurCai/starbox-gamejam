import { palette, line, opacity } from '../../art/style.js';
import { drawMark, drawDirection } from '../../art/worldArt.js';
import { artImage } from '../../art/assets.js';

export class PhotoView {
  constructor(scene) { this.scene = scene; }
  show(photo) {
    this.destroy();
    const graphic = this.scene.make.graphics({ x: 0, y: 0 }, false);
    for (const piece of photo.pieces) {
      graphic.fillStyle(palette.surface).fillRect(piece.x, piece.y, piece.width, piece.height);
      graphic.lineStyle(line.outline, palette.surfaceEdge).strokeRect(piece.x + 2, piece.y + 2, piece.width - 4, piece.height - 4);
      drawMark(graphic, piece.mark ?? piece.kind, piece.x + piece.width / 2, piece.y + piece.height / 2, 7, true);
      if (photo.directional) drawDirection(graphic, piece, photo.quarterTurns);
    }
    const texture = this.scene.add.renderTexture(0, 0, photo.width, photo.height).setOrigin(0).setDepth(5);
    texture.draw(graphic).render();
    graphic.destroy();
    this.texture = texture;
    return texture;
  }
  update(photo, cursor, visible) {
    if (!this.texture || !photo) return;
    const rect = { x: cursor.x - photo.width / 2, y: cursor.y - photo.height / 2, width: photo.width, height: photo.height };
    this.texture.setVisible(visible).setPosition(rect.x, rect.y).setAlpha(opacity.preview);
    if (visible) artImage(this.scene, 'photoFrame', 'preview', rect, 6);
  }
  destroy() {
    this.texture?.destroy();
    this.texture = null;
    this.scene.artSprites?.get('photoFrame/preview')?.setVisible(false);
  }
}
