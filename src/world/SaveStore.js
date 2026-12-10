export class SaveStore {
  constructor(level, storage) {
    this.level = level;
    this.storageProvider = storage;
    this.key = level.legacy ? 'starbox-world-save' : `starbox-save:v2:${level.id}`;
    this.historyKey = level.legacy ? 'starbox-playtest-history' : 'starbox-playtest-history:v2';
  }
  get storage() { return this.storageProvider ?? globalThis.localStorage; }
  load() {
    let value;
    try { value = JSON.parse(this.storage.getItem(this.key) ?? 'null'); } catch { return { reason: 'invalid' }; }
    if (!value) return { reason: 'empty' };
    if (!this.level.legacy && (value.schemaVersion !== 2 || value.levelId !== this.level.id || value.contentVersion !== this.level.contentVersion)) return { reason: 'incompatible' };
    if (!Array.isArray(value.activated) || !Array.isArray(value.placed) || !Number.isFinite(value.player?.x) || !Number.isFinite(value.player?.y)) return { reason: 'invalid' };
    const ids = new Set(this.level.nodes.map(node => node.id));
    const targets = new Set(this.level.targets.map(target => target.id));
    if (value.activated.some(id => !ids.has(id)) || new Set(value.activated).size !== value.activated.length || value.placed.some(id => !targets.has(id))) return { reason: 'invalid' };
    const active = new Set();
    for (const id of value.activated) {
      if (!this.level.nodes.find(node => node.id === id).deps.every(dep => active.has(dep))) return { reason: 'invalid' };
      active.add(id);
    }
    return { value };
  }
  save(value) {
    const clean = { ...value, schemaVersion: 2, levelId: this.level.id, contentVersion: this.level.contentVersion };
    this.storage.setItem(this.key, JSON.stringify(clean));
  }
  clear() { this.storage.removeItem(this.key); }
  history() {
    try { const value = JSON.parse(this.storage.getItem(this.historyKey) ?? '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
  }
  persist(run) {
    const history = this.history();
    const index = history.findIndex(item => item.startedAt === run.startedAt && (!item.levelId || item.levelId === run.levelId));
    if (index < 0) history.push(run); else history[index] = run;
    this.storage.setItem(this.historyKey, JSON.stringify(history.slice(-30)));
  }
}
