# Phase 1 实机验收记录（2026-12-09）

验收人：豆包（内置浏览器实机 + 逻辑自检 + 脚本复核）。对象：codex 当日交付的 Phase 1 世界整合版本（入口 index.html）。

## 结论

**Phase 1 验收通过，进入 Phase 2。** 唯一 FAIL 项归因为检查脚本缺陷（非游戏实现缺陷），已修复并复跑全绿。

## 实机结果（localhost:8000，内置浏览器）

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 启动与入口迁移 | PASS | index.html 直接进 World；game.html 为跳转页；FPS 60–165 |
| 移动与碰撞 | PASS | WASD 保持移动正常；门/墙/虚空阻挡符合关卡表；走廊只能经门洞进入（门宽 60px，路线须对齐门心） |
| A 房照片桥 | PASS | 进房后 F 取景、完整框住源表面、点击裂隙放置；裂隙 0/4→1/4；过桥可达锚点 |
| 锚点激活与因果脉冲 | PASS | E 激活 A；脉冲光点可见；B/D 门转绿、C/E 仍锁 |
| 存档往返 | PASS | 刷新后“已恢复上次的世界检查点”，玩家位置/已放桥/激活序完整恢复 |
| 导出试玩记录 | PASS | 按钮下载 JSON；localStorage 键 starbox-world-save / starbox-playtest-history |
| 控制台 | PASS（1 无害项） | 仅 favicon 404；无 JS 报错 |
| DAG 校验 | PASS | validate_dag main.json：3 合法序；_test_cycle 正确 FAIL |
| 逻辑自检 | PASS 34/34 | 修复后 tools/logic_checks.html 全绿（含三合法序实体通关、D 双裂隙、E 汇合） |
| 试玩报告脚本 | PASS | tools/playtest_report.py 对 docs/PHASE1_PLAYTEST.json 正常输出（1 局、未通关、非法激活 0） |

## 唯一 FAIL 的归因与修复

- 现象：世界检查在“D 必须先后修复两道照片裂隙”处 throw（此前 7 项通过）。
- 归因：**检查脚本 bug**。`runWorldLogicChecks` 的 branch 场景玩家停留在 A 出生点，而 `WorldScene.pointerDown/pointerUp` 按“玩家当前房间”取源表面（设计如此，实机须先走进 D 房才能取景），故 D 的框选被正确拒绝。游戏实现无缺陷。
- 修复：tools/logic_checks.js 在两次放置前用 `standOn` 把玩家移到 D 房对应源表面带中心（与实机走位一致），并把该检查拆为“第一道可修复 / 第二道修复后无剩余”两条。复跑 34/34 PASS。

## 实机 D 房验证边界（诚实记录）

- D 房内 F 取景、框选进入 selecting 模式已实机确认；合成鼠标事件在 click 放置阶段存在 pointerup 时序不稳定（测试工具层问题，Phaser 4 鼠标事件目标为 canvas/down、window/up）。
- 放置处理器与 A 房完全同路径，A 房已端到端验证；D 双裂隙由逻辑自检覆盖。**完整五房实机通关与 10–15 分钟时长实测留待 Phase 2 试玩局**（止损线 12.10 23:59 前完成）。

## 验收期临时改动（已回滚）

- src/main.js 曾加 `window.__game` 诊断钩子、index.html 曾加 `?v=9` 缓存穿透——均已还原，不在提交中。
- 浏览器窗口尺寸变化会使归一化坐标映射失效；后续实机一律用“世界坐标→canvas rect+相机”换算（已沉淀为助手函数思路）。

## 遗留与去向

1. favicon 404：Phase 2 顺带补一个内联 data URI 图标。
2. GitHub Pages：仓库 Settings→Pages→Source 需设为 GitHub Actions（用户操作），工作流已就绪。
3. 完整通关时长实测、三合法序实机各一局：Phase 2 试玩局完成，导出 JSON 跑 playtest_report.py 归档。
4. 作业①（策划案）双提交、作业②（Demo）12.10 晚：按 03 计划执行。