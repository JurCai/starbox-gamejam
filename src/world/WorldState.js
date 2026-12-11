import { canActivate, requirementsMet } from './Requirements.js';

export class WorldState {
  constructor(level) {
    this.level = level;
    this.roomById = new Map(level.rooms.map(room => [room.id, room]));
    this.nodes = level.nodes.map(node => ({ ...node, roomId: node.room,
      room: this.roomById.get(node.room).rect, story: this.roomById.get(node.room).story.join(' '), active: false }));
    this.nodeById = new Map(this.nodes.map(node => [node.id, node]));
    this.targetById = new Map(level.targets.map(target => [target.id, { ...target, ...target.rect,
      node: level.nodes.find(node => node.requiredTargets.includes(target.id))?.id }]));
    this.placedTargets = new Set();
    this.activatedOrder = [];
  }
  get completed() { return this.nodeById.get(this.level.completionNode)?.active ?? false; }
  get presentNodes() {
    const visible = this.nodes.filter(node => this.visible(node));
    return visible.filter(node => !visible.some(other => other.replaces === node.id));
  }
  unmet(nodeId) {
    return (this.nodeById.get(nodeId)?.requiredTargets ?? []).filter(id => !this.placedTargets.has(id)).map(id => this.targetById.get(id));
  }
  activate(id) {
    const node = this.nodeById.get(id);
    if (!node || !canActivate(node, this)) return false;
    node.active = true;
    this.activatedOrder.push(id);
    return true;
  }
  place(id) {
    if (!this.targetById.has(id) || this.placedTargets.has(id) || !this.visible(this.targetById.get(id))) return false;
    this.placedTargets.add(id);
    return true;
  }
  resetRoom(room) {
    for (const target of this.level.targets) if (target.room === room) this.placedTargets.delete(target.id);
  }
  visible(source) { return requirementsMet(source.when, this); }
}
