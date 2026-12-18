# MEYKO 1.0 过审专版：无内购货币体系需求（PRD）

> 对应线框原型：[index.html](./index.html)（`S01 ~ S12`）｜**TAPD 一键带图直贴版**：在浏览器打开 [tapd-prd.html](./tapd-prd.html)（本地服务 `http://127.0.0.1:4408/tapd-prd.html`），点击右上角 **「📋 一键带图复制（直接粘贴进 TAPD）」** 即可将全套 PRD 与 12 张线框图直接 `Cmd + V` 粘贴进 TAPD。

---

## 一、C 端各模块核心改动与逻辑

### 1. 注册建档与每日自动发币（`[S01]` ~ `[S04]`）
- **a. 页面入口删减**：
  - **i.** 注册资料页 `[S01]` 移除 `Invitation code (optional)` 邀请码输入框。
  - **ii.** `1.0` 纯英文提审包隐藏登录页与 `Me` 页的 `Language` 语言切换入口。
- **b. 每日自动发币规则**：
  - **i. 触发时机与周期**：按系统统一时区（`UTC+3`）自然日（`00:00:00 ~ 23:59:59`）计算。已注册用户**每日首次进入首页大厅 `[S02]`** 时（含新用户完成 `[S01]` 注册首日进入大厅、次日冷启动打开 App 进大厅、或跨零点在线回到首页大厅），服务端自动向账户发放 **`2,000 Coins`**（开关与额度后台可配）。
  - **ii. 防重与不补发限制**：服务端以 `user_id + 自然日日期（YYYY-MM-DD）` 为唯一键防重，单账号每日仅发 1 次；未登录的天数不发放、次日不累积补发；封禁中或处于 14 天注销冷静期的账号不发放（单设备历史累计最多注册 3 个账号限制保持不变）。
  - **iii. 流水记录**：每次发放写入后端金币总账流水表（事件类型：`daily_complimentary_coins`，收入 `+2,000`）。
- **c. 进大厅轻提示与站内信留痕（文案中性克制，禁用 `Bonus / Reward / Cash`）**：
  - **i.** 当日体验金币到账进入首页大厅 `[S02]` 时，弹出 3 秒自动消失 toast：`Daily 2,000 Complimentary Coins added.`（按 `user_id + 日期` 本地标记当日仅弹 1 次；严禁使用 `Bonus / Reward / Cash` 等网赚风控词）。
  - **ii.** 后端同步通过全局置顶官方号 **`Meyko Team`**（修正原设计稿 `Mayko` 拼写）推送 1 条系统通知卡片（`[S03]` / `[S04]`）：
    - 标题：`Daily Complimentary Coins`
    - 正文：`2,000 daily Complimentary Coins have been added to your account. Join topic voice rooms and send gifts to connect with friends!`
    - 跳转控制：**`jump_url` 固定置空**，客户端不渲染卡片底部的 `Click to view >>>` 按钮。

### 2. 全局支付入口与空占位隐藏（`[S02]`、`[S08]`、`[S10]`）
- **a. 首页 Banner（`[S02]`）**：`1.0` 提审期间后台不配置任何生效中的 Banner，客户端自动隐藏 Banner 容器并收起顶部间距（展示无 Banner 布局）。
- **b. `Me` 页面资产卡与账单页（`[S08]`）**：
  - **i.** 原 `Wallet` 卡片移除右侧 `Recharge / Top up` 按钮及点击跳转事件，改为纯静态只读展示卡（标题 `My Coins`，展示金币图标 + 千分位实时整数余额）。
  - **ii.** `1.0` 前端整体隐藏「充值中心」全屏页与 `Coins Bill Record` 账单流水页（后端流水表照常记录，供 `1.1` 直接启用）。
- **c. 个人主页礼物墙（`[S10]`）**：`Collection` Tab 下**保留 `Gift` 二级子标签**，仅隐藏旁边为空占位的两个 `Other` 胶囊；下方按累计收礼数量倒序展示已收到的礼物图标、名称与右上角 `x{数量}`（无数据显 `No Data`）。
- **d. 包体与热更红线**：`1.0` 客户端工程禁止打入任何第三方支付 SDK（如 PayerMax、Airwallex）或外部充值链接；商业化开关与客户端版本号硬绑定，`1.0.x` 在架期间严禁通过服务端配置热更新开启充值入口。

### 3. 语音房与 IM 私聊礼物面板改造（`[S05]` ~ `[S07]`）
- **a. 语音房 `[S05]` 与 IM 私聊 `[S07]` 共用同一套面板规范**：
  - **i. 隐藏冗余分类 Tab**：`1.0.x` 客户端强制隐藏面板顶部的 `Lucky`、`Event`、`Backpack` 三个分类 Tab，仅展示单一基础礼物 `4×2` 网格（服务端对 `1.0.x` 请求同步过滤非 `Gift` 分类礼物）。
  - **ii. 上架礼物范围**：后台仅上架 **6~8 款中低价基础礼物（单价 `10 ~ 500 Coins`）**，高价豪华礼物与全部 `Lucky` 礼物设为下架隐藏。
  - **iii. 左下角金币余额**：去掉原胶囊按钮底色、`+` 号与点击事件，改为**自适应宽度纯文本（金币图标 + 千分位整数余额，不可点击）**，保证 `100,000` 等多位数不截断。
  - **iv. 连击数量档位**：由原稿 `1 / 77 / 777 / 7777 / 77777` 调整为 **`1 / 7 / 17 / 77`**。
- **b. 送礼扣币与余额不足拦截（`[S06]`）**：
  - **i. 扣费计算**：应付总额 = `礼物单价 × 连击数 × 有效收礼人数`。语音房多选/`All` 全麦批送时，按「客户端提交的选中麦上 UID ∩ 扣费瞬间实时在麦 UID」计费（中途下麦者剔除少扣，点击后新上麦者不计入；有效人数为 0 时不扣币并提示 toast：`No user on mic.`）；私聊对方若已拉黑送礼人提示 `Message failed. You've been blocked.`，处于 14 天注销冷静期或已注销提示 `Account deactivated`，均前置拦截不扣币。
  - **ii. 并发防超扣**：服务端校验送礼单号幂等并对送礼人账户加行锁扣减（防最小化挂房与私聊同时送礼超扣成负数），成功后实时刷新礼物面板与 `[S08]` `Me` 页余额。
  - **iii. 余额不足提示**：当账户余额 `<` 应付总额时，阻断送礼，**严禁拉起半屏快捷充值面板或任何充值引导弹窗**，语音房与私聊统一仅弹 toast：**`Not enough coins.`**。

### 4. 下游等级与榜单承接（`[S09]`、`[S11]`）
- **a. 财富与魅力等级（`[S09]`）**：
  - **i. 前端 UI 零改动**：`Wealth / Charm` 等级页 100% 保持蓝湖原稿与既有《财富与魅力等级》规则（原稿无充值词、无说明弹窗，**不在界面上新增任何说明文字**）。
  - **ii. 升级逻辑不变**：消耗免费 `Coins` 送出基础礼物照常按 `1 Coin = 1 Wealth EXP = 1 Charm EXP` 实时累加升级，麦位、公屏、主页等级徽章及 `Wealth Lv.10+` 语音房进场横幅正常生效。
- **b. 全站与房内榜单（`[S11]`）**：保持全站 `Wealth / Charm / Room` 三榜及语音房内贡献榜的 `Daily / Weekly / Monthly`（`UTC+3`）真实送礼流水统计逻辑不变。

### 5. 账号注销页文案脱敏与清币（`[S12]`）
- **a. 注销须知去金融化**：`Settings -> Delete Account` `[S12]` 删除原设计稿中的多币种词（`gold, ticket`）、财务结算纠纷词（`financial problems, settlement problems, financia disputes`）及重复段落，统一改为以下 3 条：
  - **i.** `1. Account Security Status`: `Your account must be in normal standing with no active community guideline violations or security restrictions.`
  - **ii.** `2. Complimentary Coins & Progress Clearance`: `All remaining Complimentary Coins, Wealth and Charm level EXP, badges, and personal voice room records in this account will be permanently cleared and cannot be restored.`
  - **iii.** `3. 14-Day Cooling-Off & Data Removal`: `Your profile, social connections, and login binding will be permanently deleted after 14 days. Signing back in within 14 days allows you to cancel this request.`
- **b. 资产清空时机**：确认注销后进入 14 天冷静期并强制登出（14 天内重登撤销则原免费 `Coins` 与等级保留）；满 14 天正式注销时永久清零账户剩余 `Coins` 并按既有规则脱敏账号与解散个人房间。

---

## 二、后台配置与提审准备清单

### 1. 后台配置项

| 所属模块 | 配置项 | 1.0 提审配置值与规则 |
|---|---|---|
| 系统配置 | **允许开启内购最低版本号（`min_iap_version`）** | 设为 `1.1.0`；客户端上报版本 `< 1.1.0` 时服务端不返回充值套餐且过滤非 `Gift` 礼物 |
| 系统配置 | **每日自动发币开关与额度（`daily_free_coins_amount`）** | 开启，默认每日 `2,000`（暂定，后台可改；设为 `0` 或关闭则停止每日发币、toast 与站内信，`1.1` 上内购后可直接关闭） |
| 用户管理 | **审核测试号定向预充** | 提审前为 Apple / Google 审核专用测试账号预充 **`100,000 Coins`**（暂定） |
| 礼物配置 | **1.0 上架礼物与连击数组** | 仅上架 6~8 款 `10 ~ 500 Coins` 基础礼物（高价与 `Lucky` 礼物全部下架）；连击数组配 `1,7,17,77` |
| 等级配置 | **前 10 级升级经验阈值** | 调低前 10 级累计 EXP（推荐联调值：`Lv.1=10`、`Lv.2=500`、`Lv.3=1,500` ... `Lv.10=50,000`），使 `2,000 Coins` 新号可升 `Lv.1+` 点亮徽章、`100,000 Coins` 审核号可升 `Lv.10+` 触发进场横幅 |
| 首页配置 | **首页 Banner** | `1.0` 提审期全部设为「下架」 |

### 2. 提审数据预埋与商店合规项
1. **常驻主题房（5~8 个）**：后台预置 5~8 个真实兴趣话题常驻房（音乐、电影、旅行等），禁止出现 `Test Room` 字样及擦边封面/默认头像。
2. **榜单造数与跨零点保温**：提审前用 5~8 个正常头像与国际化昵称的内部测试号，在各常驻房内**仅用 1.0 已上架的 6~8 款基础礼物**互刷（防止主页 `Collection` 出现未上架礼物），填满全站三榜及各常驻房内榜的 `Daily / Weekly / Monthly` 数据；提审等待期每日 `UTC+3 00:00:05` 自动在各常驻房补刷保温，防止 `Daily` 跨零点变空白榜。
3. **防 4.3 与多语言容器预留**：RTC/IM 严禁套用官方开源 Demo UI；包内全部图标、礼物图/动效、默认头像、音效必须为全新资源或重置文件 MD5；所有按钮、文本与金币余额容器支持自适应宽度或折行（预留西语/葡语 `+30%~50%` 扩长空间）；确保 `Report`、`Block`、`Terms / Privacy`、`Delete Account` 链路完整可用。
4. **双端提审后台审核备注（Review Notes）**：提交 App Store Connect 与 Google Play Console 审核时，在后台 **Review Notes** 中如实写明：1.0 版本暂未接入任何内购（IAP）或外部支付，用户每日首次登录获赠的 **Complimentary Coins（体验金币）** 属于纯免费体验机制，仅用于语音房和私聊内虚拟互动赠礼体验，无任何法币价值，不支持购买、兑现或提现；同时附上已预充 `100,000` 体验金币的审核测试账号供审核员测试（参考英文备注：`Note for Review Team: Version 1.0 is a free-to-use social voice community experience without in-app purchases or external payment methods. All accounts automatically receive daily Complimentary Coins solely for experiencing virtual gift interactions in voice rooms and chats. These Complimentary Coins have no monetary value and cannot be purchased, redeemed, or cashed out. Please use the provided test account (pre-loaded with 100,000 Complimentary Coins) to test gifting, levels, and leaderboards.`）。
