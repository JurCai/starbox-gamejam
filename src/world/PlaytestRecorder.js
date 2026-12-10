export const runFields = ['startedAt', 'invalidAttempts', 'firstImpactMs', 'firstImpactKind', 'elapsedMs', 'completedAt'];
export function runSnapshot(scene) {
  return { ...Object.fromEntries(runFields.map(key => [key, scene[key]])), levelId: scene.level.id,
    activatedOrder: [...scene.activatedOrder], events: scene.eventsLog };
}
export function recordEvent(scene, type, data = {}) {
  return { type, timestamp: Date.now(), elapsedMs: scene.elapsedMs, levelId: scene.level.id, ...data };
}
