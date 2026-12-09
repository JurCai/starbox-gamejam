# kimi k3.1pro 一次性审查提示词 · Phase 1 里程碑（限额节点一）

> 用法：整段粘贴给 kimi k3.1pro，附下列文件内容（或让其读仓库）。只产出清单，不改代码。回收后由豆包归入 docs/ 并排入 Phase 2 修复。

---

你是资深 Web 游戏代码审稿人。审查一个纯静态 Phaser 4.2.1 网页解谜游戏（无构建链、无 npm、无外部素材）的 Phase 1 里程碑代码。仓库：github.com/JurCai/starbox-gamejam（tag phase1-demo）。

必读文件：
1. src/scenes/WorldScene.js（正式世界：取景器实体化、依赖门、存档、试玩日志）
2. src/core/LabScene.js（移动/碰撞/相机基类）
3. levels/main.json（5 房间 DAG：空间序 A,C,E,B,D；依赖 B←A, C←B, D←A, E←C+D）
4. src/main.js（启动/菜单/导出）
5. tools/logic_checks.js（34 项自检，含三合法序实体通关）

设计约束（违反即 P0）：
- 0 软锁：任何操作序列后玩家仍能推进或重置；照片替换不得移除脚下支撑。
- 取景按玩家当前房间取源表面；框选须完整覆盖源表面（容差 8 世界像素）。
- 门控只认依赖激活序；非法激活只记录不生效。
- 存档（localStorage starbox-world-save）刷新往返不丢照片/激活/位置。
- 纯静态、vendor 不可改、无外部网络请求。

重点审查方向：
- 软锁与边界：R 重置、新游戏、续玩、画布外松手、失焦、连续替换照片、站在桥上取桥。
- 状态机：framing/selecting/preview/idle 转换是否有泄漏路径（拒绝后冻结移动的恢复）。
- 存档完整性：placedTargets 与 surfaces 重建一致性；activatedOrder 与门态一致性。
- 性能：RenderTexture/纹理生命周期、每帧分配、补间泄漏。
- 输入：Phaser 4 键盘/鼠标事件目标与 JustDown 时序的假设是否成立。

输出格式（不要重写代码）：
- P0（必须修，阻塞上线）/P1（应修，Phase 2 内）/P2（可缓）三级清单；每条：文件:行号、问题、触发序列、建议修法一句话。
- 最后给一段 ≤150 字的总体结论：是否同意进入 Phase 2。