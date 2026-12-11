const fallback = new Map();
const memoryStorage = { getItem: key => fallback.get(key) ?? null, setItem: (key, value) => fallback.set(key, value), removeItem: key => fallback.delete(key) };
export class SaveStore {
  constructor(level, storage) {
    this.level = level;
    this.storageProvider = storage;
    this.key = level.legacy ? 'starbox-world-save' : 'starbox-save:v2:' + level.id;
    this.historyKey = level.legacy ? 'starbox-playtest-history' : 'starbox-playtest-history:v2';
  }
  get storage() {
    try { return this.storageProvider ?? globalThis.localStorage ?? memoryStorage; } catch { return memoryStorage; }
  }
  load() {
    let value;
    try { value = JSON.parse(this.storage.getItem(this.key) ?? 'null'); } catch { this.preserve = true; return { reason: 'invalid' }; }
    if (!value) return { reason: 'empty' };
    const fail = reason => { this.preserve = true; return { reason }; };
    if (!this.level.legacy && (value.schemaVersion !== 2 || value.levelId !== this.level.id || value.contentVersion !== this.level.contentVersion)) return fail('incompatible');
    if (!Array.isArray(value.activated) || !Array.isArray(value.placed) || !Number.isFinite(value.player?.x) || !Number.isFinite(value.player?.y)) return fail('invalid');
    const ids = new Set(this.level.nodes.map(node => node.id));
    const targets = new Set(this.level.targets.map(target => target.id));
    if (value.activated.some(id => !ids.has(id)) || new Set(value.activated).size !== value.activated.length || new Set(value.placed).size !== value.placed.length || value.placed.some(id => !targets.has(id))) return fail('invalid');
    for (const key of ['elapsedMs', 'invalidAttempts']) if (value[key] !== undefined && (!Number.isFinite(value[key]) || value[key] < 0)) return fail('invalid');
    for (const key of ['startedAt', 'completedAt']) if (value[key] != null && (!Number.isFinite(value[key]) || value[key] <= 0)) return fail('invalid');
    if (value.room !== undefined && !this.level.rooms.some(room => room.id === value.room)) return fail('invalid');
    if (value.events !== undefined && (!Array.isArray(value.events) || value.events.some(event => !event || typeof event.type !== 'string' || !Number.isFinite(event.elapsedMs) || event.elapsedMs < 0))) return fail('invalid');
    const active = new Set();
    for (const id of value.activated) {
      if (!this.level.nodes.find(node => node.id === id).deps.every(dep => active.has(dep))) return fail('invalid');
      active.add(id);
    }
    for (const id of value.placed) {
      const when = this.level.targets.find(target => target.id === id).when ?? {};
      if (!(when.anchors ?? []).every(anchor => active.has(anchor)) ||
        !(when.targets ?? []).every(target => value.placed.includes(target)) ||
        (when.notAnchors ?? []).some(anchor => active.has(anchor))) return fail('invalid');
    }
    return { value };
  }
  save(value) {
    const fields = ['activated', 'placed', 'player', 'room', 'startedAt', 'elapsedMs', 'invalidAttempts', 'firstImpactMs', 'firstImpactKind', 'completedAt', 'events'];
    const clean = Object.fromEntries(fields.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
    Object.assign(clean, { schemaVersion: 2, levelId: this.level.id, contentVersion: this.level.contentVersion });
    try {
      if (this.preserve) {
        const old = this.storage.getItem(this.key);
        if (old !== null) this.storage.setItem(this.key + ':preserved:' + Date.now(), old);
        this.preserve = false;
      }
      this.storage.setItem(this.key, JSON.stringify(clean));
      return true;
    } catch { return false; }
  }
  clear() { try { this.storage.removeItem(this.key); } catch { /* Storage may be disabled. */ } }
  history() {
    try { const value = JSON.parse(this.storage.getItem(this.historyKey) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
  }
  persist(run) {
    const history = this.history();
    const index = history.findIndex(item => item.startedAt === run.startedAt && (!item.levelId || item.levelId === run.levelId));
    if (index < 0) history.push(run); else history[index] = run;
    try { this.storage.setItem(this.historyKey, JSON.stringify(history.slice(-30))); } catch { /* Gameplay remains available when storage is full. */ }
  }
}
