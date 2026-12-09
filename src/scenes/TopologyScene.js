import { LabScene } from '../core/LabScene.js';

export class TopologyScene extends LabScene {
  constructor() { super('Topology'); }

  setup() {
    const level = this.cache.json.get('graybox');
    this.nodes = level.nodes.map(node => ({ ...node, active: false }));
    this.nodeById = new Map(this.nodes.map(node => [node.id, node]));
    this.doors = level.doors;
    this.floors = [level.corridor];
    this.activatedOrder = [];
    this.invalidAttempts = 0;
    for (const node of this.nodes) {
      const room = node.room;
      this.floors.push(room, { x: room.x + room.width / 2 - 30, y: room.y + room.height, width: 60,
        height: level.corridor.y - room.y - room.height });
      this.label(room.x + 18, room.y + 18, `${node.id} 房`, '#d7e3eb');
    }
    const spawn = this.nodeById.get(level.spawn).anchor;
    this.player.setPosition(spawn.x, spawn.y + 55);
    this.label(60, 80, '空间顺序与因果顺序', '#e1e8ee');
    this.label(60, 640, '共享走廊 · 锁门后仍可返回其他房间');
    this.setInstructions('走近房间中的圆形锚点，按 E 激活。门上的暗点表示尚缺的依赖。沿下方走廊寻找可进入的房间，最后抵达 E 房。');
    this.setStatus('靠近 A 房圆形锚点，按 E 激活。');
    this.refreshDoors();
  }

  doorOpen(door) {
    return door.requires.every(id => this.nodeById.get(id).active);
  }

  refreshDoors() {
    this.walls = this.doors.filter(door => !this.doorOpen(door)).map(door => door.rect);
  }

  activateNearby() {
    const node = this.nodes.find(node => Math.hypot(this.player.x - node.anchor.x, this.player.y - node.anchor.y) <= 58);
    if (!node) { this.setStatus('走近圆形锚点后按 E。'); return false; }
    if (node.active) return false;
    if (!node.deps.every(dep => this.nodeById.get(dep).active)) {
      this.invalidAttempts++;
      this.setStatus('锚点暂未响应。观察锁门上的暗点，继续探索。');
      return false;
    }
    node.active = true;
    this.activatedOrder.push(node.id);
    this.refreshDoors();
    this.setStatus(`${node.id} 房锚点已激活。门的状态发生了变化。`);
    if (this.activatedOrder.length === this.nodes.length) {
      this.completed = true;
      this.setStatus('完成 · 五个锚点已激活，抵达出口 E。R 可重置并尝试其他顺序。');
    }
    return true;
  }

  tick() {
    if (Phaser.Input.Keyboard.JustDown(this.keys.E)) this.activateNearby();
    const nearbyDoor = this.doors.find(door => !this.doorOpen(door) &&
      Math.hypot(this.player.x - door.rect.x - door.rect.width / 2, this.player.y - door.rect.y) < 55);
    if (nearbyDoor && this.lastNearbyDoor !== nearbyDoor.id) {
      this.setStatus('门已锁定。暗点表示尚缺的依赖，可以沿走廊探索其他房间。');
    }
    this.lastNearbyDoor = nearbyDoor?.id;
  }

  draw() {
    super.draw();
    const graphics = this.graphics;
    for (const node of this.nodes) {
      const room = node.room;
      graphics.lineStyle(2, 0x667d8c).strokeRect(room.x, room.y, room.width, room.height);
      graphics.fillStyle(node.active ? 0x8fd8bb : 0x617783).fillCircle(node.anchor.x, node.anchor.y, 18);
      graphics.lineStyle(2, node.active ? 0xbcebd1 : 0xd7e3eb).strokeCircle(node.anchor.x, node.anchor.y, 23);
    }
    for (const door of this.doors) {
      const rect = door.rect;
      const open = this.doorOpen(door);
      graphics.fillStyle(open ? 0x31564d : 0x9b636a).fillRect(rect.x, rect.y, rect.width, rect.height);
      door.requires.forEach((id, index) => {
        const x = rect.x + rect.width / 2 + (index - (door.requires.length - 1) / 2) * 18;
        const active = this.nodeById.get(id).active;
        graphics.fillStyle(active ? 0x8fd8bb : 0x10151b).fillCircle(x, rect.y + rect.height / 2, 5);
        graphics.lineStyle(1, 0xd7e3eb).strokeCircle(x, rect.y + rect.height / 2, 5);
      });
    }
  }

  mechanismState() {
    const active = this.activatedOrder.join(' → ') || '无';
    return `锚点 ${active} | 锁门 ${this.walls.length} | 非法激活 ${this.invalidAttempts} | 完成 ${this.completed}`;
  }
}
