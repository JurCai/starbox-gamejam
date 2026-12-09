import { LabScene } from '../core/LabScene.js';

export class Menu extends LabScene {
  constructor() { super('Menu'); }
  setup() {
    this.label(340, 200, '机制实验室', '#e1e8ee').setFontSize(36);
    this.label(340, 270, '1   取景器实体化\n\n2   缩放错位\n\n3   拓扑门');
    this.setInstructions('按 1 / 2 / 3 或点击顶部按钮进入原型。金色方块是玩家。');
    this.setStatus('实验室已就绪');
  }
}
