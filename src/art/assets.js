// Paths are relative to index.html, including when hosted below a Pages project path.
export function queueArtAssets(loader, manifest) {
  for (const [role, asset] of Object.entries(manifest?.images ?? {})) {
    if (!asset.path) continue;
    if (!asset.path.startsWith('assets/') || asset.path.includes('..')) continue;
    loader.image(`art-${role}`, asset.path);
  }
}

export function artImage(scene, role, id, rect, depth = 1) {
  const texture = `art-${role}`;
  if (!scene.textures?.exists(texture)) return;
  scene.artSprites ??= new Map();
  const key = `${role}/${id}`;
  let sprite = scene.artSprites.get(key);
  if (!sprite) {
    sprite = scene.add.image(rect.x, rect.y, texture).setOrigin(0).setDepth(depth);
    scene.artSprites.set(key, sprite);
  }
  sprite.setPosition(rect.x, rect.y).setDisplaySize(rect.width, rect.height).setVisible(true);
}

export function hideArtImages(scene) {
  for (const sprite of scene.artSprites?.values() ?? []) sprite.setVisible(false);
}
