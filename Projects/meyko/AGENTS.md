# MEYKO Project Instructions

本文件是 **MEYKO**（目录 `meyko`，0-to-1 多人语音房 MVP）专属入口，直接继承工作区 [AGENTS.md](../../AGENTS.md)、[product-rules.md](../../product-rules.md) 与 [COMMON_UI_RULES.md](../../COMMON_UI_RULES.md) 全部通用规则与修改前确认门禁。

## 1. 项目边界与地区多语言约束
- **事实源与优先级**：用户最新确认 > 当前需求 `README.md`/`PRD.md` > [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) > 工作区与 `~/.kb/` 规则（未拍板 `TBD` 严禁静默假设）。
- **目标用户地区**：**印尼（Indonesia, `ID`）与菲律宾（Philippines, `PH`）**（已由中东/土耳其切换，不要求全局阿语 RTL 镜像）。
- **需求交付路径**：正式需求统一落 `requirements/active/YYYYMMDD-<slug>/`（含契约 `README.md`、唯一 `index.html`、`PRD.md`）；纯讨论或单句翻译不建目录。
- **首发语种红线**：全站 `LTR` 排版；默认以 `English` 为原型评审语言（兼覆盖菲律宾主力用户）+ `Indonesian (Bahasa Indonesia)`（按钮/胶囊/Tab 预留长词空间防截断与换行爆框）；是否同步含 `Filipino / Tagalog` 待拍板（`TBD`）。
- **对标竞品基准**：新功能交互与英文用词优先对标东南亚/印菲语聊房与泛娱乐头部竞品（暂列参考池：`SUGO`、`BIGO Live`、`Hello Yo`、`WePlay`、`Hago`、`Litmatch`、`StarMaker`，最终主对标名单 `TBD`；既有已锁定语音房排版结构仍按对应需求 `README.md` 执行）。
- **印菲合规红线**：严格遵守印尼反网赌（`Judol` / Kominfo）与商店审核红线，抽奖/宝箱/活动玩法与文案禁用赌博词及变相现金兑付闭环。

## 2. 社交与交付 Skill 路由（按阶段自动调用，不复述细则）
- **端到端立项与原型编排**：调 `~/.kb/skills/pm-delivery-workflow/SKILL.md`（串联需求收口 → 防加戏契约 → 高保真 `index.html` 调优 → 交棒 `product-prd-writer`，图文双定稿后再现切图录 TAPD；按需 Vercel 整站只读）。
- **PRD 编写、后台表与 TAPD 录入**：调 `~/.kb/skills/product-prd-writer/SKILL.md`（纯前端 / 纯后台 / 前后端联合统一在窗口按 TAPD 格式定稿并由 Agent 带图录入 TAPD）。
- **语音房机制、增长变现与盲区防漏**：方案设计调 `~/.kb/skills/sea-social-pm/SKILL.md`（印尼/菲律宾专属）；写/审 PRD 前必扫 `~/.kb/pm-kb/pm-kb.md` 语音房、风控与资损盲区卡，并重点核查中低端安卓弱网、印尼反赌合规、本地电子钱包及 `UTC+7`/`UTC+8` 时区边界（仅作脑内防漏核查，通用工程常识不默写进 PRD 正文）。
- **前台英文取词与本地化微文案**：调 `~/.kb/skills/social-ui-copy/SKILL.md` 与 `~/.kb/skills/social-app-en-translator/SKILL.md`（自动匹配 `SEA: ID/PH` 模式；若有项目确认词表则配合 `ui/COPY_GLOSSARY.md`）。
- **本地可视化微调与按需注释**：HTML 原型**禁止默认自动挂载**右侧原型注释面板（仅在用户明确要求时按需调用 `prototype-annotation-editor`）；本地静态直改按需调 `~/.kb/skills/html-visual-editor/SKILL.md`。
- **编码与术语辅助**：非琐碎前端脚本/服务代码遵循 `~/.kb/skills/karpathy-guidelines/SKILL.md`；口语化技术描述按需触发 `~/.kb/skills/vibehub/SKILL.md`。
