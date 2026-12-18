# MEYKO 充值双端开发者后台 1:1 测试模拟器（Google Play Console & App Store Connect）

> **重要声明**：本工具全部为**本地测试模拟数据（Test Data Mock）**，不连接任何真实 Google Play / Apple 开发者账号，亦不产生真实扣款。专为团队尚未购置商店开发者账号阶段，协助 PM 1:1 体验从 **输入 SKU → 配置定价/多语/审图 → 模拟用户下单生成 GPA / Apple 订单号 → 输入订单号查单验单 → 3 天 Consume 消耗 → 退款撤权 / 12 小时退款抗辩** 的全链路操作，从而精准输出 MEYKO 充值 PRD。

## 1. 本地运行与模式切换
- **启动命令**：`/usr/local/bin/node server.js`（默认端口 `4402`）
- **访问地址**：`http://127.0.0.1:4402/`
- **两种模式一键切换**：
  - **注释模式（默认开启）**：点击带蓝色虚线的模块可在右侧「原型注释」面板查看/编辑 MEYKO PRD 注释并持久化至 `annotations.json`；
  - **交互操作模式**：点击顶部栏 `模式：注释（点此切为操作模式）` 或右侧面板 `注释模式：开` 即可关闭拦截，自由输入 SKU、生成并查询 GPA / Apple 订单号、试算抽成、提交 12 小时退款抗辩与发送测试回调。

## 2. 完整覆盖操作清单

### A. Google Play Console（`com.meyko.live`）
1. **Dashboard**：4 步上线检查清单与实时状态卡片（Active SKU、未 Consume 3 天风险单、Pending 延迟单）。
2. **Test and release → Internal testing (.aab)**：还原建品前置依赖（含 `com.android.vending.BILLING` 的 `.aab` 与内测 Opt-in URL）。
3. **Monetize with Play → One-time products (SKU)**：
   - `+ Create product (输入 SKU)` 完整 3 步表单：Product ID 格式与查重校验（≤40 字符、小写/数字/`_`/`.`、永久不可复用）、快捷示例 SKU、一键同步创建相同 SKU 到 Apple、EN/TR/AR（RTL）多语配置、USD 基准价与中东/土耳其含税区域价（SA 15% VAT / AE 5% VAT / TR 20% KDV / EG 14% VAT）、Multi-quantity 开关、保存激活，以及在 SKU 详情直接「模拟生成 GPA 订单号」。
4. **Pricing templates** & **Promo codes（兑换码）**：价格模板批量改价、新建季度限额 500 个兑换码并模拟核销。
5. **Monetization setup (RTDN & 验单消耗模拟)**：Cloud Pub/Sub Topic 配置、发送测试通知（`PURCHASED` / `CANCELED` / `VOIDED`），以及输入任意 **GPA 订单号 / `purchaseToken`** 模拟调用 `purchases.products.get` 验单与 `purchases.products.consume` 消耗。
6. **Order management（GPA 订单号全流程）**：
   - 输入 `GPA.3381-...` / 内部订单号 / MEYKO UID / SKU 精准查单（带快捷填入单号）；
   - `+ Simulate New Order` 选择 SKU/地区/测试卡（`Always approves` / `Slow test card Pending` / `Always declines`）生成真实格式 `GPA.xxxx` 订单号；
   - 点击任意订单号打开 **Order Detail** 弹窗查看 `purchaseToken`、`obfuscatedAccountId`、税费与净收益，执行 `Consume`、`Pending → Charged` 及 `Issue Refund`（含 `Remove entitlement` 撤权写入 `Voided Purchases API`）。
7. **Setup → License testing & Service Account**：白名单测试 Gmail、测试响应、测试卡清单与 Service Account 权限。

### B. Apple App Store Connect（`com.meyko.live` · Apple ID `6790001234`）
1. **Apps → MEYKO → Monetization → In-App Purchases (SKU)**：
   - `+ Create IAP (输入 SKU)` 弹窗（`Consumable` vs `Non-Consumable` 锁定、Reference Name ≤64、Product ID ≤100）；
   - 详情页含可用国家/地区弹窗（`Set Up Availability`）、900 档价格点与 30% / 15% 抽成净收益测算、EN/TR/AR 本地化（Display Name ≤30 / Desc ≤45）、审图上传/移除联动 `Missing Metadata` → `Ready to Submit` → `Waiting for Review` → `Approved` 全生命周期。
2. **Apps → MEYKO → Server API → Order ID Lookup（苹果订单号查询与 12h 退款抗辩）**：
   - 还原苹果真实隐私规则（Web 端不列单笔订单，须用用户收据上的 10 位 `Order ID` 如 `MH7K9Q2P1X` 或 `transactionId` 调 `Look Up Order ID API`）；
   - 支持输入 Apple 订单号/交易号/MEYKO UID 查单、`+ Simulate iOS Purchase` 生成新 Apple 订单号 + `transactionId` + `appAccountToken` + 千分位价格（milliunits），并完整演练 **触发 `CONSUMPTION_REQUEST` → 12 小时内提交 `Send Consumption Information` 抗辩恶意退款 → 模拟 `REFUND` 自动扣币**！
3. **General → App Information (ASSN V2)**、`Distribution → 1.0 Prepare for Submission`（首包绑定内购）、`Subscriptions` & `Offer Codes`、`Trends & Reports`（财务结算周期 T+33~45 天）、`Users and Access`（`.p8` 一次性密钥 & `Sandbox Testers`）、`Business`（`Paid Apps Agreement` 前置生效开关）。

### C. 双端字段与 PRD 对照表（PRD Mapping）
- 实时汇总双端 SKU 清单与 10 项核心规则对照（融合 `KB-003` / `KB-005` / `KB-009` / `KB-018`），一键复制/下载 Markdown。
