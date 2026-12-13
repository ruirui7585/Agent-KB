---
name: pm-delivery-workflow
description: >-
  从需求讨论到契约（README.md）、高保真原型（index.html）和 PRD（PRD.md）的完整交付流程。
  触发词：「做个新需求 / 做个新功能 / 优化某功能 / 参考竞品图 / 按 TAPD 或蓝湖落地 / 画原型 / 写 PRD / 扩展画板」。
  仅在正式产品项目中使用；如果在非产品目录（如学习笔记、个人脚本仓），或只是改单句文案、调局部样式、修小 Bug、做纯翻译，直接跳过本流程。
---

# PM Delivery Workflow

## 1. 适用条件
- 同时满足两条才触发：① 用户说了上面的触发词；② 当前在正式产品目录（有 `Projects/<project>/requirements/` 结构，排除 `Projects/personal/` 等个人仓库），或者用户明确点名了产品名称。
- 任一条不满足就静默退出，按普通对话处理；如果在产品工作区但没说清是哪个产品，先问清楚再动手。

## 2. 允许工具
- 可以使用：`read_file`、`write_file`、`edit_file`、`run_command`（跑校验脚本、起本地预览、以及用户同意后的部署）、TAPD 和蓝湖的只读查询工具、只读子 Agent（`EnableWriteTools: false`）与 `browser`。
- 禁止使用：删除文件工具（`rm` / `delete`）、带写文件权限的子 Agent 或 `swarm`、TAPD 和蓝湖的修改/写入工具、自动 `git push`。

## 3. 查资料分工（防止大量原始材料塞满主窗口）
- 核心图纸主 Agent 自己直接看：当前要做的那 1 条 TAPD 需求单、目标蓝湖页面、1~2 张明确要参考的竞品图、以及已经找到位置的老组件代码片段（200 行以内）。
- 海选翻资料派只读子 Agent 去跑（用 `flash` 模型，只把对比结论和具体文件路径/单号带回来）：
  - 发了 3 张以上竞品图找方向：先从本地目录批量看图对比优劣，等用户选定后，主 Agent 只看选中的那 1~2 张；
  - 去多个老项目里找以前做没做过类似功能，或从超过 5 条的 TAPD / 蓝湖列表里筛单子；
  - 需要点开外部竞品网页看动态交互：派 `browser` 子 Agent 去跑。

## 4. 执行步骤
所有产出文件统一放在 `Projects/<project>/requirements/active/YYYYMMDD-<slug>/` 根目录下，`README.md`、`index.html`、`PRD.md` 三个文件平级存放，不要建 `docs/` 子文件夹把 PRD 藏进去。

1. 聊透需求，先写契约 `README.md`（如果用户说“只聊聊不写文档”，只给建议不建文件；如果用户直接给了定稿契约，直接跳到第 2 步）：
   - 方向、范围、权限、涉及钱或核心状态还没对齐时，每轮最多问 3 个问题，每个问题带上利弊和你的推荐方案。
   - 写入 `<需求目录>/README.md`，包含四块：
     - `## 1. 背景与基调`：解决什么痛点、交付范围（`原型+PRD` / `改旧原型` / `仅PRD`）、沿用哪个旧页面、语言与尺寸、目标用户的语气风格；
     - `## 2. 画板白名单`：`| 编号 | 画板名称 | 视角与形态 | 页面状态 | 核心区块与关键文案 |`（编号如 `S01`、`ADM01`，中间插子状态用 `S02a` 或 `S02-1`；英文遇到拿不准的新词再去查 `~/.kb/skills/social-ui-copy/SKILL.md`）；
     - `## 3. Strict Non-Goals`：这次明确不做什么、原页面哪些地方不能动、聊过但否掉的废案；
     - `## 4. 核心规则与 TBD`：`触发 -> 判断 -> 结果` 的业务规则（有后台就附带字段简表）和待确认的 `TBD`。
   - 写完把白名单和冲突点发给用户确认，等用户点头再往下走（如果已经来回聊了超过 20 轮，提醒用户可以先敲 `/compact` 清理聊天记录）。
2. 生成高保真原型 `index.html`：
   - 按 `COMMON_UI_RULES.md` 和项目 `AGENTS.md` 视觉基线编写。参考竞品截图时只学它的布局和交互流程，颜色、字体、圆角和底盘必须用咱们自己项目的风格。
   - 每个画板最外层带上 `<section class="board-section" id="board-s01" data-board-code="S01" data-board-name="...">`，画板编号和 `README.md` 白名单严格一对一。
3. 补全需求文档 `PRD.md`：
   - 对照 `README.md` 和刚写好的 `index.html` 实际界面，按 `~/.kb/templates/prd-template.md` 写出 `<需求目录>/PRD.md`（开头关联 `./index.html`，正文提页面时标上 `[S01]`，用不上的章节填 `N/A` 别直接删掉，没拍板的点分 `P0/P1` 放进 `TBD`）。
4. 跑脚本校验与质量检查：
   - 运行 `/usr/local/bin/node ~/.kb/skills/pm-delivery-workflow/scripts/validate-boards.mjs <需求目录>`，并按 `COMMON_UI_RULES.md` §3 打开本地预览自检。
   - 如果需求涉及钱、多角色复杂权限，或者画板达到 5 张以上，额外派一个只读 `pro` 子 Agent（只给它看项目 `AGENTS.md` 和刚写好的三个文件），专门挑有没有乱加功能、图文不一致或漏掉的异常边界，改完再跑一次校验脚本。
   - 只有用户明确要线上链接评审时，才读取同目录的 `references/vercel-readonly-deploy.md` 部署。

## 5. 安全约束
- 不允许没确认契约就抢跑写代码：`README.md` 用户还没点头，绝对不准动笔写 `index.html` 和 `PRD.md`。
- 不允许脱离白名单自己加戏：没写进白名单的页面、弹窗或按钮，只准记进 `TBD`，防止 Agent 擅自脑补画进原型。
- 不允许跳过脚本校验：无论多简单，`validate-boards.mjs` 没跑出 `"ok": true` 就不算交付完成。
- 读不到外部资料时立刻停手，不准瞎编：TAPD、蓝湖或竞品网页如果没登录、读出来是空的、或者弹了验证码，马上停下来交回用户处理，绝不看着标题自己脑补；外部单子若和项目 `AGENTS.md` 红线冲突，先拦下来标为 `Conflict` 请用户决定。
- 连续失败 3 次就停止并报告，不自行死磕重试：把完整报错交还人类决策；发公网部署前必须确认 `.vercelignore` 已排除 `README.md` 和 `PRD.md`，防止内部文档外泄。
