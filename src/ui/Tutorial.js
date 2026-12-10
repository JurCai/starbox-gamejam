export function updateTutorial(scene) {
  const config = scene.level.tutorial;
  const tutorial = globalThis.document?.getElementById('tutorial');
  if (!tutorial) return;
  if (!config) { tutorial.hidden = true; return; }
  const active = scene.nodeById.get(config.node)?.active;
  if (scene.geometry.roomAt(scene.player)?.id === config.room) scene.tutorialProgress = Math.max(scene.tutorialProgress, 1);
  if (config.targets.every(id => scene.placedTargets.has(id))) scene.tutorialProgress = Math.max(scene.tutorialProgress, 4);
  if (active) scene.tutorialProgress = 5;
  tutorial.hidden = Boolean(active);
  if (scene.lastTutorialProgress === scene.tutorialProgress) return;
  scene.lastTutorialProgress = scene.tutorialProgress;
  [...tutorial.children].forEach((step, index) => {
    step.dataset.state = index < scene.tutorialProgress ? 'done' : index === scene.tutorialProgress ? 'current' : 'pending';
  });
}

export function showHint(scene, event, room) {
  scene.hintsShown ??= new Set();
  const hint = scene.level.tutorial?.hints?.find(hint => hint.event === event && hint.room === room && !scene.hintsShown.has(hint.key));
  if (!hint || (hint.key === 'rotate' && scene.rotationLearned)) return;
  scene.hintsShown.add(hint.key);
  scene.setStatus(hint.text);
}
