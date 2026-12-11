export function requirementsMet(requirements = {}, state) {
  return (requirements.anchors ?? requirements.deps ?? []).every(id => state.nodeById.get(id)?.active) &&
    (requirements.notAnchors ?? []).every(id => !state.nodeById.get(id)?.active) &&
    (requirements.targets ?? requirements.requiredTargets ?? []).every(id => state.placedTargets.has(id));
}

export function canActivate(node, state) {
  return !node.active && requirementsMet(node.when, state) && requirementsMet({ anchors: node.deps, targets: node.requiredTargets }, state);
}
