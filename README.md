# 错位 · 星匣 GameJam

这是星匣 GameJam 的 2D 俯视角探索解谜项目。默认入口 `index.html` 启动 I02 完整版：两层 8 个实体房间、9 个激活阶段、13 次放置，支持跨房携带、旋转、双片段重组与返回起点终局。旧八房通过 `?level=expansion`、旧五房通过 `?level=main` 保留；Phase 0 场景仍可从页面顶部进入。项目使用程序化几何，没有外部美术或音频素材。

## 运行

仓库不需要 Node、npm 或构建链。**最简单方式：双击 `启动游戏.bat`**（自动起本地服务器并打开浏览器）。

手动方式：进入此目录后启动 Python 静态服务器。

```powershell
python -m http.server 8000
```

打开 `http://localhost:8000/` 或 `http://localhost:8000/index.html`。旧链接 `game.html` 会转到新入口。公网试玩：[jurcai.github.io/starbox-gamejam](https://jurcai.github.io/starbox-gamejam/)。仓库已公开并启用 GitHub Actions Pages，每次 `master` 推送会自动发布游戏静态文件，以 `index.html` 为入口。以 Actions 中部署成功、对应资源内容更新为发布完成依据。

工作流发布目录为 `_site`，包含游戏入口、`src/`、`levels/`、`vendor/` 和 `assets/`。文档与测试工具不进入站点。免费套餐私有仓库不支持 Pages；若以后改回私有，需先确认套餐支持。

Phaser 引擎单独冒烟页保留在 `tools/engine_smoke.html`。自动化逻辑检查在 `tools/logic_checks.html`。

注意：不要直接双击 HTML 文件，浏览器会拦截 `file://` 下的 ES modules。GitHub Pages 和本地 HTTP 服务器均可正常加载。

## I02 完整主项目

I02 内容：8 个实体房间 / 9 个激活阶段 / 13 次有效放置 / 6 条合法顺序。I 是 H 完成后变化的 A 房；H 后拍摄种子并带回 A 交付，再用开局 A.source 和新轮廓一起取景、旋转 90°，最后在原锚点按 E 通关。复制规则不变，指引动画待美术阶段补齐。

启动服务器后，打开 [I02 主入口](http://localhost:8000/index.html)。`?level=return` 同样进入 I02，`?level=expansion` 回归旧八房，`?level=main` 回归旧五房；空查询或未知值均安全回退 I02 白名单入口。公网 Pages 随 master 发布。

B 教旋转，C 复用 B 原源，D 组合显影与方向，E 可逐分支交付，F 区分 90°/270°，G 探索双片段关系，H 组合应用。失败保留照片，R 仅清当前房间谜题，锚点锁存。

I02 存档使用 starbox-save:v2:return，内容版本 2；旧八房使用 starbox-save:v2:expansion，旧五房使用 starbox-world-save，三者隔离。手持照片不保存。不兼容或非法存档在首次覆盖前备份至原键的 :preserved:<时间戳> 键；存储不可写时游戏仍可运行。

关卡命令：python tools/validate_level.py 与 python tools/validation_checks.py。

[逻辑验收页](http://localhost:8000/tools/logic_checks.html) 共 244 项，包含旧五房与八房回归、照片规则、I02 六条 BFS+真实移动路径、逐锚点读档、种子与最终图案、版本和结构检查。Python 另有 21 项坏数据/报告检查。真实引擎页对单片、旋转、双片、270°、种子和最终组合各跑 20 轮，共 120 轮；纹理基线 9、峰值 10、最终 9。新玩家、完整人手 A–I 和指定核显验收待测。实施证据见 [I02_REPORT](docs/I02_REPORT.md)，发布前独立验收见 [I02_ACCEPTANCE](docs/I02_ACCEPTANCE.md)。

房间叙事显示在画布下方独立区域，与操作反馈同时保留；修复、激活后直接更新。G 房诱饵与正确双片间保留 24px 间隙，正确框选外留 12px 仍可拍摄，错误组合仍会拒绝放置。

## 正式世界操作

- WASD / 方向键移动，靠近图形锚点按 E 激活。
- 按 F 取景，拖拽框住完整青绿色片段，松手后移动半透明照片并点击裂隙放置；完整版共 13 处目标，逐房要求由刻印、轮廓和叙事提示。
- 门上不同形状与颜色的刻印对应依赖，暗点表示尚未满足的条件。
- R 重置当前房间的照片谜题，已激活锚点保留。顶部“新游戏”清空进度，“继续世界”读取最近检查点。
- Tab 显示或隐藏 FPS 调试信息。点击“导出试玩记录”下载 JSON，再交给 `tools/playtest_report.py` 汇总核心指标。
- F 也可取消取景或手中的照片；取景失败会退出框选并恢复移动。A 房五步图形引导随进度点亮。
- M 或顶部声音按钮静音，偏好保存在本机。放置、激活和拒绝各有程序化短音，首次键鼠操作后启用。
- 终局按 V 或点“重看双序”切换空间路线与因果链回放。
- F9 切换截图模式，隐藏页面操作栏、说明、状态、引导、调试与画布回放/HUD，再按恢复。保留布局与原有调试/回放状态。建议桌面视口至少 1280×720，截取游戏画布区域；触控和进一步适配留待 Phase 3。

## 美术替换管线

`src/art/style.js` 集中配色、线宽、透明度和节点形状/颜色；`worldArt.js` 绘制世界，`replay.js` 绘制终局。节点与门上的同源刻印始终保留在素材上层。

`assets/manifest.json` 的 `images` 中，每个键有 `path`、`width`、`height`、`bytes`。路径从站点根入口相对解析，只接受 `assets/` 内的文件。`path: null` 或素材未加载时使用程序化几何。加载失败仍可玩；制作素材时请修正无效路径，以避免网络 404。

替换键：`floor`、`wall`、`source`、`surface`、`gap`、`anchor`、`anchorActive`、`doorOpen`、`doorLocked`、`photoFrame`。例如把地板文件放进 assets 后，仅修改对应条目：

```json
"floor": { "path": "assets/floor.png", "width": 200, "height": 300, "bytes": 12345 }
```

示例尺寸与体积应改成实际文件信息。图像按目标区域拉伸；墙体和照片框应使用透明中部。素材只替换外观，碰撞与关卡仍由 JSON 决定。保持全部发布文件小于 10 MB。

## Phase 0 回归原型

- **1 取景器实体化**：按 F 取景，拖拽框选青绿色表面并松手，移动半透明照片后点击放置。实体表面成为可通行桥，走到右侧终点。
- **2 缩放错位**：靠近蓝色方块，按住左键抓取，滚轮切换 0.5 / 1 / 2 倍深度，松手定格。缩小穿过窄缝，放大铺过沟壑并走到终点。
- **3 拓扑门**：靠近房间中央的锚点按 E 激活。依赖未满足时锁门只显示暗点，按 R 重置。空间布局是 A、C、E、B、D，依赖顺序由关卡 JSON 决定。

灰盒场景可用顶部按钮切换，也支持 1 / 2 / 3，Esc 返回实验室菜单。Tab 显示或隐藏调试信息。速度为每秒 240 世界像素，斜向输入归一化。

拓扑门的五个房间通过下方共享走廊相连，从左到右为 A、C、E、B、D。进入门、房间和锚点的坐标在关卡 JSON 中定义，关闭的门具有实际碰撞。锚点激活距离为 58px。

缩放方块按俯视角的可站立平板处理，抓取距离为 160px。基础边长为 64px，三个深度的实际碰撞体为 32 / 64 / 128px，窄缝为 40px，沟壑宽为 100px。拖拽经过墙体时会被挡住，桥面下方的玩家需要先走回岸上才能抓取。

取景框最大为 360×260px，只有青绿色表面进入照片。放置新照片会替换上次的实体表面，玩家脚下的支撑会进行安全校验。

## 关卡与试玩数据校验

```powershell
python tools/validate_dag.py levels/main.json
python tools/validate_dag.py levels/_test_cycle.json
```

第一条应报告 3 个合法拓扑序，第二条应以非零退出码报告环。

导出日志后运行：

```powershell
python tools/playtest_report.py starbox-playtest.json
```

校验脚本也接受多个 JSON 路径。无参数时遍历 `levels/*.json`，其中包含故意构造的失败样例。关卡沿依赖边从 spawn 检查可达性，并枚举符合房间入口门约束的激活序，检查所有合法前缀均能继续推进。`doors[].to` 指定入口所通往的房间，省略时使用门 ID 作为房间 ID。

打开 `http://localhost:8000/tools/logic_checks.html` 可运行灰盒与正式世界逻辑检查。该页调用实际场景代码，绘制接口使用桩对象，覆盖取景器、缩放、拓扑路径及正式世界的照片裂隙、门控与检查点。画面、引擎场景生命周期、实际键鼠输入与性能仍需在游戏入口验证。

Phase 2 自动回归为 49 项场景逻辑 + 1 项入口 HTTP 检查，共 50 项。首次碰壁 `firstImpactMs` 取首次撞锁门或取景被拒的游戏内累计毫秒，`firstImpactKind` 标识来源；从未触发时为 null。旧日志仍可汇总。

真实引擎验收页：`http://localhost:8000/tools/runtime_checks.html?level=return`。先关闭其他同源游戏标签页，以免它们同时写检查点；保持测试页前台。它会临时保存并恢复本机进度，检查单片、旋转、双片、270°、种子和最终组合各 20 轮取景/替换/取消/放置/重置及场景重启后的 Phaser 纹理计数，随后采样 600 帧，显示 JSON 结果。桩对象检查不能代替这项 GPU/引擎检查。

冷缓存首屏须在浏览器开发工具 Network 中禁用缓存后刷新实际游戏入口，本地和 Pages 各测一次。页面首个 World 渲染帧记录为 `performance.getEntriesByName('starbox-cold-start')[0].duration`（毫秒，包含引擎、模块、关卡加载）。首屏目标 ≤5000 ms；FPS 目标为核显设备稳定 60，需记录设备与浏览器。

## 当前已知问题

- 取景器原型用 RenderTexture 承载程序化的表面层，照片只能实体化表面，不复制玩家或机关。
- Phase 1 已通过的实机结果见 `docs/PHASE1_ACCEPTANCE.md`，不作为 Phase 2 性能证据。
- Phase 2 浏览器控制因网址核验失败停止；本地/Pages 冷首屏、核显 FPS、真实纹理 20 轮、音效听感及新玩家无说明首次放置+激活仍待实机验收。当前代码与自动化结果见 `docs/PHASE2_REPORT.md`。
- 当前产物为可玩 Demo 打磨版。Phase 0 历史结果保留在 `docs/PHASE0_REPORT.md`。
