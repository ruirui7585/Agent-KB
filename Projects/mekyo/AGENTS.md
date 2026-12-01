# mekyo Project Instructions

本文件是 **mekyo**（0-to-1 多人语音房 MVP）专属入口，直接继承工作区 [AGENTS.md](../../AGENTS.md)、[product-rules.md](../../product-rules.md) 与 [COMMON_UI_RULES.md](../../COMMON_UI_RULES.md) 全部通用规则与修改前确认门禁。

## 1. 项目边界与多语言约束
- **事实源与优先级**：用户最新确认 > 当前需求 `README.md`/`PRD.md` > [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) > 工作区与 `~/.kb/` 规则（未拍板 `TBD` 严禁静默假设）。
- **需求交付路径**：正式需求统一落 `requirements/active/YYYYMMDD-<slug>/`（含契约 `README.md`、唯一 `index.html`、`PRD.md`）；纯讨论或单句翻译不建目录。
- **首发三语红线**：支持 `English`（默认原型评审语言）、`Turkish`（按钮/胶囊预留长词空间防截断）、`Arabic`（全局 `RTL` 镜像；ID/靓号、金额/榜单数字、等级标、`1/7/77/177/777` 连击数豁免翻转）。
- **对标竞品基准**：新功能交互与英文用词优先对标 `YOOY`、`Yalla`、`Hawa`、`Xena`、`4Party` 真实英文 UI。

## 2. 社交与交付 Skill 路由（按阶段自动调用，不复述细则）
- **端到端需求与原型编排**：调 `~/.kb/skills/pm-delivery-workflow/SKILL.md`（串联云端收口 → 防加戏契约 → 高保真 `index.html` + `PRD.md` → 按需 Vercel 整站只读）。
- **语音房机制、增长变现与 PRD 防漏**：方案设计调 `mena-social-pm`；写/审 `PRD.md` 前必扫 `~/.kb/pm-kb/pm-kb.md` 语音房、出海 RTL 与资损盲区卡。
- **前台英文取词与本地化微文案**：调 `~/.kb/skills/social-ui-copy/SKILL.md` 与 `~/.kb/skills/social-app-en-translator/SKILL.md`（若有项目确认词表则配合 `ui/COPY_GLOSSARY.md`）。
- **本地原型注释与可视化微调**：HTML 原型默认挂载 `prototype-annotation-editor`（持久化 `annotations.json`）；本地静态直改按需调 `~/.kb/skills/html-visual-editor/SKILL.md`。
- **编码与术语辅助**：非琐碎前端脚本/服务代码遵循 `~/.kb/skills/karpathy-guidelines/SKILL.md`；口语化技术描述按需触发 `~/.kb/skills/vibehub/SKILL.md`。
