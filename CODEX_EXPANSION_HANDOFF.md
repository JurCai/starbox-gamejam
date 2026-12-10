# Codex 交接单 · 星匣内容扩展 v2（八房与照片规则深化）

> 日期：2026-12-10。执行前必读 `D:\pi\06-星匣Demo-扩展策划与开发规格.md`；该文件是字段语义、房间谜题和验收标准的唯一详细规范。
> 基线：`5c56416` / `phase2-polish`。Phase 0/1 已验收，Phase 2 代码已完成，用户已手动确认当前本地版本可运行。不要重做旧验收，也不要回滚当前游戏。
> 本任务已获得项目所有者明确授权：可以突破旧策划中的“五节点不扩”，但只在新的扩展开发线上进行，保留稳定版本可回退。

## 一、目标与边界

把当前“五房、4 次同房矩形放置”的 Demo 扩为“两层八房、10 次有效放置、6 条合法激活序”的扩展 Demo。目标首次通关 20–30 分钟，这是待试玩验证的设计指标，不得写成实测结果。

新增深度只来自既有主机制：

1. 跨房携带与放置照片。
2. 由锚点或本房目标控制的条件显影。
3. Q 旋转照片，每次 90°。
4. 一张照片框选两个片段，比较归一化相对位置。
5. H 房组合使用条件显影、双片段与旋转。

不做缩放机制、自由物理、任意位置造桥、复杂库存、多章节、移动端、账号、服务端、外部素材或构建链。拓扑门不改成猜唯一顺序的密码锁。

## 二、已裁决的关卡结构

上层保留 A/C/E/B/D；E 激活后开放中央连接，下层为 F/H/G。E 从旧终局改为“假出口/中继核”，H 是唯一终局节点。

```text
A: []
B: [A]
C: [B]
D: [A]
E: [C, D]
F: [E]
G: [E]
H: [F, G]
```

合法顺序必须为且仅为：

```text
ABCDEFGH  ABCDEGFH
ABDCEFGH  ABDCEGFH
ADBCEFGH  ADBCEGFH
```

各房放置数：A1、B1、C1、D2、E2、F1、G1、H1，共 10。C 使用 B 的跨房源；D 第二源由第一本房目标显影；E 分别使用 C/D 源；F 教旋转；G 教双片段；H 组合双片段与旋转。准确图案、反馈和防软锁规则见总规格第 4–5 节。

## 三、工程硬约束

- Windows、Python 3.13、Phaser 4.2.1 全局引入、原生 ES modules；无 Node/npm，不新增依赖。
- `vendor/` 不改，Phase 0 原型不改，旧验收文档不改写。
- 新关卡先放 `levels/expansion.json`，开发期用白名单 `?level=expansion` 进入；禁止任意路径拼接。
- 当前 `levels/main.json` 和 `starbox-world-save` 保留为五房回退。扩展存档使用 `starbox-save:v2:expansion`，校验 `levelId/schemaVersion/contentVersion`，不兼容时不得串档。
- 手持照片和 RenderTexture 不进存档；刷新后丢弃手持照片。源可无限重拍，非法放置不消耗，已激活锚点锁存。
- 跨房源可用条件只能依赖已激活锚点，不得依赖另一房可被 R 清除的目标。
- 所有颜色、线宽和节点符号进入风格层；规则代码禁止按 A/B/C 等房间 ID 写色或写谜题答案。
- 不永久加入 `window.__game` 等调试钩子；截图模式和测试工具不能成为正式游戏规则的一部分。

## 四、目标代码结构

总规格第 9 节给出了完整树。必须落实的边界如下：

- `WorldScene` 只做 Phaser 生命周期、输入和模块组装，不再继续堆规则。
- `world/WorldState.js` 管锚点、目标、顺序和终局，无 Phaser/DOM。
- `world/Requirements.js` 统一处理 `deps/requiredTargets/when`。
- `world/CollisionWorld.js` 从数据与状态生成 floors/walls/surfaces。
- `world/SaveStore.js` 管版本化存档；`PlaytestRecorder.js` 管日志。
- `mechanics/photo/PhotoRules.js` 用纯函数完成捕获、归一化、旋转和图案匹配。
- `PhotoController.js` 管 `idle/framing/selecting/preview`；`PhotoView.js` 管纹理与销毁。
- `ui/Tutorial.js` 和 `art/replay.js` 数据驱动，不能继续写死 A、C、E 或五节点位置。

依赖方向为 scene -> service/controller -> pure rules。world 与 PhotoRules 不得导入 Phaser、DOM 或 localStorage；art/UI 只读状态，不直接修改规则。

必须消除：固定 1400×800、固定 1368/768 clamp、单走廊推导、E 终局、B/D 重排、C 叙事、A 教学、A–E 符号和五节点回放等硬编码。

## 五、按序实施，每任务独立提交

从 `phase2-polish` 创建 `expansion-v2` 分支。扩展验收前不替换稳定发布标签，不覆盖旧 tag。

### T1 无行为变化重构

提取状态、存档、日志、条件判定和世界几何；五房流程、原存档和现有测试保持通过。提交信息建议：`refactor(world): make progression and saves data-driven`。

### T2 照片规则 v2

实现全局源/目标注册、跨房携带、条件显影、通用捕获签名与放置匹配。先通过小型 fixture 测试，不用 G/H 特判。提交：`feat(photo): support portable conditional fragments`。

### T3 五房增强版

在 expansion 中实现 C 回取、D 连锁显影、E 双源汇合。中间版本可暂时以 E 为终点，作为第二层失败时的独立回退。提交：`feat(level): deepen the five-room prologue`。

### T4 旋转与双片段

Q 只在 preview 生效；旋转同时改变预览、宽高、偏移和匹配签名。双片段按类型、数量、尺寸和归一化相对位置匹配，最多两片。错误组合不消耗照片。两个机制可分别提交。

### T5 第二层与八房终局

加入下层几何、F/G/H、E 假出口、H 组合题、八节点双序回放。六条顺序全部通过真实移动路径测试后，才允许把 expansion 设为默认入口。提交：`feat(level): add the lower wing and combined finale`。

### T6 收尾

更新 README、校验器、逻辑测试、真实引擎测试、试玩报告，并新增 `docs/EXPANSION_REPORT.md` 记录实现、实测和遗留。全部 DoD 通过后打 `content-v2`，不得覆盖 `phase2-polish`。

## 六、测试与验收门槛

1. 原五房回归保持通过；旧的“C/E 无谜题、只有三顺序”等断言只能留在五房 fixture，不能用来限制扩展版。
2. `validate_level.py` 检查结构、引用、边界、出生点、图案、目标、条件、DAG、所有合法前缀和终局可达；扩展版必须恰好 6 条顺序。
3. 每个新规则均有合法、非法、状态不变、重置和读档测试。非法放置不得改变目标或销毁照片。
4. 解法放 `tools/fixtures/expansion_solutions.json`，游戏运行时不读取。测试用 walkable 网格 BFS 找路，再调用真实 `movePlayer`；禁止把传送到锚点当作通关证明。
5. 六条顺序都完成实体路径通关；E 两个目标和 F/G 分支均可交换顺序。
6. 真实 Phaser 对单片段、旋转、双片段分别跑至少 20 轮替换/取消/放置/重置，纹理数无持续增长。
7. 本地与 Pages 冷首屏 ≤5000ms、核显稳定 60fps、发布 ≤10MB、控制台零错误和零非预期 404。没有实测就明确写“待测”。
8. 至少 5 名新玩家试玩后再判断 20–30 分钟目标是否成立；报告成功与失败，不筛选数据。

完整 DoD 以总规格第 14 节为准。自动化全绿不能替代真实浏览器、新玩家和性能验收。

## 七、止损与交付口径

- 12 月 11 日中午：优先保证五房增强版可玩；跨房仍不稳就停止第二层。
- 12 月 11 日晚：八房功能冻结，之后不增加新机制。
- 12 月 12 日中午：在当前稳定版、五房增强版、八房版中选择默认发布候选；之后只修 bug、测试、适配和打包。
- 12 月 13 日上传与作业③时间不可被扩展侵占。

最终报告必须区分“代码完成、自动化通过、实机通过、新玩家通过”四种状态。未完成全部验收前只称“扩展开发中”或“候选版本”，不得称成品/发布版。
