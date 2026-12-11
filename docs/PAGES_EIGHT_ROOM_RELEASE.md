# 八房主项目发布记录

2026-12-11：项目所有者明确确认当前八房内容可以作为主项目发布到 Pages。此前验收记录保留为历史证据；本次依照新的明确发布决定推进，不将未测项表述为已通过。

范围：基于 aae0503，主入口默认 expansion；main 查询保留旧五房。G 留边与独立叙事修复纳入发布。未增加 I 房。

TASK_I01 已阅读：示例 I 区与上层房间重叠、同位双门存在冲突、唯一 initial-source 依赖 I 自身激活造成自锁，且与“回 A 取片段、旋转/双片”叙事不一致。已向用户说明，用户决定先只发布八房，等待调整策划。因此不新增 I 数据、测试或终局切换。

检查：157 项浏览器逻辑、Python关卡校验与20项数据检查；此前真实引擎三类各20轮通过（见 DIRECTION_C_ACCEPTANCE）。新玩家、完整人手通关、冷缓存/指定核显性能仍为待测。

发布步骤：提交默认入口变更；合并到 master；推送触发现有 Pages 工作流；检查 Actions 与公网默认入口的10处裂隙和八房节点。公网核验后补记部署证据。

## 已完成的部署证据

- master 与 origin/master 发布提交：83685c3e372898c7f20cf3d3c23457c9b10f96dc。
- Pages 工作流第7次执行成功，耗时18秒：https://github.com/JurCai/starbox-gamejam/actions/runs/48768229008 。
- 公网无查询参数直接进入八房，显示独立新叙事和裂隙0/10；游戏控制台未捕获error/warn。
- index.html、src/world/LevelLoader.js、levels/expansion.json、src/ui/WorldHud.js 均HTTP200；返回正文与本地发布文件一致（仅归一化换行）。
- Python关卡校验与20项检查复跑通过。157项游戏逻辑在此前内容修复时通过；本次默认入口断言已更新，但本地浏览器仍复用旧模块缓存，新入口断言的浏览器重跑未取得有效结果，不将缓存页的157项成功当作该新断言的证明。公网实际默认进入八房提供入口切换的独立证据。
- TASK_I01 等待修订，未开发I房。

地址：https://jurcai.github.io/starbox-gamejam/ 。旧五房：https://jurcai.github.io/starbox-gamejam/?level=main 。

回退：旧五房文件与旧存档保留，可直接使用 main 查询；历史稳定代码 phase2-polish / 5c56416。八房源内容版本2，不清除已有八房存档。
