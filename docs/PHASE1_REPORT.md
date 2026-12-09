# Phase 1 核心循环报告

日期：2026-12-09  
定位：连续世界可玩 Demo，采用纯静态 Web 与程序化灰盒图形。

## 实现进度

- 🟡 T1 世界整合：已实现五房间数据与默认世界入口，待完整路线试玩确认。
- 🟡 T2 房间谜题：已实现 A/B 单照片与 D 双照片路径，待三条顺序通关确认。
- 🟡 T3 影线反馈：已实现同源图形刻印、因果脉冲与足迹重排，待画面效果确认。
- 🟡 T4 流程：已实现检查点、继续/新游戏、房间 R 重置、失焦清键与画布外取消，待刷新和失焦专项验收。
- 🟡 T5 试玩数据：已实现日志、JSON 导出和汇总脚本，待真实游玩导出并验证报告。
- 🟡 T6 发布入口：已将 `index.html` 设为游戏入口并添加 Pages 工作流，待推送、Actions 部署和公网访问验收。

## 验证

- `python tools/validate_dag.py levels/main.json`：预期验证 5 节点、5 门、3 条合法激活序。
- `python tools/validate_dag.py levels/_test_cycle.json`：预期检测到环并返回非零状态。
- `python tools/playtest_report.py <Tab 导出的 JSON>`：检查日志结构并输出五项试玩指标。
- `http://localhost:8000/tools/logic_checks.html`：运行灰盒与正式世界的浏览器逻辑检查。
- 逻辑检查、实际浏览器通关、目标设备 FPS、10–15 分钟通关时长、真实试玩导出分析与 GitHub Pages 首次部署尚待本轮验收确认。

## 发布说明

本地运行 `python -m http.server 8000` 并访问 `/`。仓库 Pages 来源需设为 GitHub Actions。工作流成功后，GitHub Actions 的 `github-pages` 环境会显示公开站点地址。

## 已知限制

- 当前房间图形和文本为 Phase 1 灰盒表达，正式美术仍属于后续阶段。
- GitHub Pages 首次启用需要在仓库设置中允许 GitHub Actions 发布，工作流配置本身不会替仓库更改该设置。
- 浏览器内试玩与公网发布状态需结合目标浏览器和 Actions 运行结果验收，报告不预填未经观察的 FPS 或通关时长。
