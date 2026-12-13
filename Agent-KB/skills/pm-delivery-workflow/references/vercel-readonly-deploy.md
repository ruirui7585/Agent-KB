# Vercel 公网只读原型部署规范（按需加载）

仅在用户明确要求生成线上评审链接时执行：

1. 防内部文档外泄：
   - 检查或创建目标需求目录下的 `.vercelignore`，必须同时排除 `README.md`、`PRD.md`、`FEATURE_CONTRACT.md` 等包含业务取舍、`Non-Goals` 和 `TBD` 的文档，只允许上传前端静态文件（`index.html`、`css/`、`js/`、`assets/`）。
2. 发布前人工确认：
   - 向用户列出准备上传的文件清单与目标 Vercel 项目名，用户确认后依次运行：
     `vercel whoami` -> `vercel link --yes` -> `vercel deploy --dry` -> `vercel deploy --prod --yes`（本机未装 `vercel` 时先询问用户是否安装或调用 `npx vercel@latest`）。
3. 匿名验收：
   - 用无登录请求检查线上首页返回 `HTTP 200`、静态资源无 `404`，并访问 `/PRD.md` 和 `/README.md` 确认返回 `404`（内部文档未泄露）；若未在目标海外地区网络实测，在汇报中如实注明。
