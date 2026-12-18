---
name: html-visual-editor
description: 为本地静态 HTML 原型提供可视化直改、0.5s 防抖/失焦自动写回原 .html 文件，以及停顿 6s 自动部署 Vercel Production（公网整站只读）。支持新增文本、文字直改、8 向缩放、W/H 与等比 Scale、字体加粗/对齐、Cmd/Ctrl+D 复制、样式显隐、拖拽与调序、图片直换落盘相对路径。
argument-hint: "[HTML file or project directory path]"
---

# HTML Visual Editor

用于本地静态 HTML 原型的所见即所得直改、本地原文件自动写回与 Vercel 公网自动同步。

## 核心能力与边界

1. **新增文本与文字/样式直改**：开启「页面编辑」后拦截原跳转/表单；按 **`T`** 键后单击画板任意位置（或**双击画板/容器空白处**，或点面板「＋ 新增文本 (T)」）即可在目标处直接新建文本框并输入（未输入内容离开或按 `Esc` 自动清理，不留空白占位）；单击或拖拽模式下双击已有文字可纯文本直改，按 `Cmd/Ctrl+Enter` / `Esc` 或失焦结束，停顿 `500ms` 或失焦自动写回原 `.html`；支持 8 向拖拽缩放（`Shift`/锁定等比）、W/H 与 Scale (%)、加粗/对齐、颜色/字号/内外边距/圆角、显隐恢复。
2. **快捷键复制粘贴、调序、拖拽与换图**：选中元素支持 **`Cmd/Ctrl+C`** 复制、**`Cmd/Ctrl+V`** 粘贴（连续粘贴自动错位 `+14px`，也支持粘贴外部 SVG/图片）、`Cmd/Ctrl+D` 同级复制（自动生成唯一 `id`）、上下调序、`Alt/Option` 自由拖拽；点击或拖入图片直接替换，自动保存至 `./assets/images/` 并以相对路径写回。
3. **纯净写回与多画板/iframe 兼容**：纯静态 HTML 优先按唯一 `id` 与过滤外部插件节点后的结构映射直接写回原 `.html`（不残留编辑器 UI/脚本，并自动清理过期补丁）；JS 动态渲染 / 多 `<iframe>` 原型在父窗口统一挂载面板，改动存 `visual-edits.json` 并通过极简只读加载器 `.visual-editor/ve-apply.js` 生效（后续静态保存会保留该引用）。若未连接保存服务，面板会以黄色警告提示离线暂存并在刷新后提供草稿恢复。
4. **自动部署与公网整站只读**（遵循 `pm-delivery-workflow` 第 4 步公网只读红线）：本地落盘后进入 `6s` 静默合并倒计时（可开关或手动一键发布），自动执行 `vercel deploy --prod --yes`（未关联时先 `vercel link --yes`）；在非本地公网域名（如 `*.vercel.app`）下完全禁用编辑器与一切修改能力。

## 启用方式（权威源：`/Users/shilv/Agent-Workspace/Agent-KB/skills/html-visual-editor`，`~/.gemini/config/skills/html-visual-editor` 为同步副本）

1. **单项目本地自动保存服务（推荐，支持所有静态与动态原型自动写回）**：
   ```bash
   /usr/local/bin/node ~/.kb/skills/html-visual-editor/scripts/visual-edit-server.mjs \
     --root <html-project-dir> --port 4180 --no-auto-deploy
   ```
   可选：`--deploy-delay <ms>`（默认 `6000`）、`--prod-alias <url>`、去掉 `--no-auto-deploy` 则开启停顿后自动发布 Vercel。
   > 注意：普通 `python3 -m http.server` 或只读 `server.js` 没有写入接口，必须通过上述服务（或方式 2 守护进程）打开才能自动落盘；未连接时可点面板「绑定本地文件」直写单文件。
2. **通用守护服务 + Chrome 扩展（双击任意本地 `.html` 即出现编辑开关）**：
   ```bash
   /usr/local/bin/node ~/.kb/skills/html-visual-editor/scripts/universal-edit-daemon.mjs --port 4199
   ```
   在 `chrome://extensions/` 开启开发者模式 → 加载已解压扩展 `~/.gemini/config/skills/html-visual-editor/chrome-extension` → 详情页开启「允许访问文件网址」。
3. **显式注入单 HTML 文件（仅离线注入，不自带保存服务）**：
   ```bash
   /usr/local/bin/node ~/.kb/skills/html-visual-editor/scripts/inject-visual-editor.mjs --html <path/to/index.html>
   ```

## 验证清单

- [ ] 左上角出现可拖动编辑面板，含本地保存与 Vercel 同步状态栏。
- [ ] 改字停顿 `0.5s`/失焦后显示 `已自动保存至 HTML ✓`，停顿 `6s`（或手动触发）自动执行 `vercel deploy --prod --yes` 并更新公网链接。
- [ ] 公网 Vercel 页面展示最新内容、无编辑器残留、整站只读。
