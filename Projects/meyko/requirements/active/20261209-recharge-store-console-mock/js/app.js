/* MEYKO Store Console 1:1 Mock — Complete Interactive Controller (SKU + Orders + Lifecycle) */
(function (global) {
  'use strict';

  const DATA = global.MEYKO_MOCK_DATA;

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function randDigits(n) {
    let out = '';
    for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 10);
    return out;
  }

  function randAppleOrderId() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = 'M';
    for (let i = 0; i < 9; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function randPromoCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const seg = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `MKGP-${seg()}-${seg()}-${seg()}`;
  }

  const state = {
    platform: 'gp', // 'gp' | 'asc' | 'prd'
    pmHints: false,

    // Google Play Console
    gpPage: 'one-time-products',
    gpSearch: '',
    gpStatusFilter: 'All',
    gpEditingId: null,
    gpEditLocale: 'en-US',
    gpRtdnEnabled: true,
    gpRtdnTopic: 'projects/meyko-prod-mock/topics/play-billing-rtdn',
    gpRtdnPayloadKey: 'PURCHASED',
    gpVerifyInput: 'GPA.3381-8801-4120-90511',
    gpVerifyResult: null,
    gpOrderSearch: '',
    gpOrderStatusFilter: 'All',
    gpLicenseResponse: 'RESPOND_NORMALLY',
    gpLastVoidedResponse: null,

    // Apple App Store Connect
    ascTop: 'apps', // 'apps' | 'trends' | 'business' | 'users-access'
    ascAppPage: 'in-app-purchases', // 'in-app-purchases' | 'asc-iap-detail' | 'order-lookup' | 'app-information' | 'version-submission' | 'subscriptions' | 'offer-codes'
    ascUsersTab: 'integrations',
    ascSearch: '',
    ascStatusFilter: 'All',
    ascEditingId: null,
    ascEditLocale: 'en-US',
    ascCommissionRate: 0.30,
    ascProdUrl: 'https://api.meyko.mock/v1/iap/apple/notifications',
    ascSandboxUrl: 'https://sandbox-api.meyko.mock/v1/iap/apple/notifications',
    ascAssnKey: 'CONSUMPTION_REQUEST',
    ascPaidAgreementActive: true,
    ascAttachedToV1: ['meyko_coins_100', 'meyko_coins_500', 'meyko_coins_1000', 'meyko_coins_2000', 'meyko_coins_5000'],
    ascOrderQuery: 'MJ4R8T6V2W',
    ascSelectedOrderId: 'MJ4R8T6V2W',

    // Live mutable mock data
    products: deepClone(DATA.INITIAL_PRODUCTS),
    templates: deepClone(DATA.INITIAL_PRICING_TEMPLATES),
    gpPromos: deepClone(DATA.INITIAL_GP_PROMOS),
    gpOrders: deepClone(DATA.INITIAL_GP_ORDERS),
    ascOrders: deepClone(DATA.INITIAL_ASC_ORDERS),
    gpTesters: deepClone(DATA.INITIAL_GP_TESTERS),
    ascSandboxTesters: deepClone(DATA.INITIAL_ASC_SANDBOX_TESTERS),
    ascKeys: deepClone(DATA.INITIAL_ASC_KEYS)
  };

  // ---------- Toast & Modal ----------
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toastEl');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function openModal({ title, bodyHtml, footHtml, wide }) {
    const box = document.getElementById('modalBox');
    if (box) box.style.maxWidth = wide ? '700px' : '560px';
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml;
    document.getElementById('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  function formatMoney(region, amount) {
    const val = Number(amount || 0).toFixed(2);
    return `${region.symbol}${val}`;
  }

  function calcNetProceeds(localPrice, region, commissionRate) {
    const exVat = region.vatRate > 0 ? localPrice / (1 + region.vatRate) : localPrice;
    const net = exVat * (1 - commissionRate);
    return {
      exVat: Number(exVat.toFixed(2)),
      vat: Number((localPrice - exVat).toFixed(2)),
      commission: Number((exVat * commissionRate).toFixed(2)),
      net: Number(net.toFixed(2))
    };
  }

  function ascStatusClass(status) {
    if (status === 'Approved' || status === 'Completed' || status === 'Consumption Sent') return 'approved';
    if (status === 'Ready to Submit' || status === 'Consumption Requested') return 'ready';
    if (status === 'Waiting for Review') return 'waiting';
    return 'missing';
  }

  function gpStatusClass(status) {
    return String(status || 'draft').toLowerCase();
  }

  function getProductById(id) {
    return state.products.find((p) => p.id === id) || null;
  }

  function getRegion(code) {
    return DATA.REGIONS.find((r) => r.code === code) || DATA.REGIONS[0];
  }

  function switchPlatform(platform) {
    state.platform = platform;
    document.querySelectorAll('.sim-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.platform === platform);
    });
    document.querySelectorAll('.platform-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${platform}`);
    });
    renderAll();
  }

  function updateBadges() {
    const skuBadge = document.getElementById('gpSkuCountBadge');
    const ordBadge = document.getElementById('gpOrderCountBadge');
    const promoBadge = document.getElementById('gpPromoCountBadge');
    if (skuBadge) skuBadge.textContent = String(state.products.length);
    if (ordBadge) ordBadge.textContent = String(state.gpOrders.length);
    if (promoBadge) promoBadge.textContent = String(state.gpPromos.length);
  }

  function renderAll() {
    updateBadges();
    if (state.platform === 'gp') renderGooglePlay();
    if (state.platform === 'asc') renderAppStore();
    if (state.platform === 'prd') renderPrdMapping();
    if (global.MEYKO_ANNOTATIONS && typeof global.MEYKO_ANNOTATIONS.syncDom === 'function') {
      global.MEYKO_ANNOTATIONS.syncDom();
    }
  }

  // ========================================================================
  // GOOGLE PLAY CONSOLE
  // ========================================================================
  function renderGooglePlay() {
    document.querySelectorAll('[data-gp-page]').forEach((btn) => {
      const target = btn.dataset.gpPage;
      const isActive = state.gpPage === target || (state.gpPage === 'gp-product-detail' && target === 'one-time-products');
      btn.classList.toggle('active', isActive);
    });

    const container = document.getElementById('gpMainContent');
    if (!container) return;

    const views = {
      dashboard: [renderGpDashboard, bindGpDashboardEvents],
      'internal-testing': [renderGpInternalTesting, bindGpInternalTestingEvents],
      'one-time-products': [renderGpOneTimeList, bindGpOneTimeListEvents],
      'gp-product-detail': [renderGpProductEditor, bindGpProductEditorEvents],
      subscriptions: [renderGpSubscriptions, null],
      'pricing-templates': [renderGpPricingTemplates, bindGpPricingTemplateEvents],
      'promo-codes': [renderGpPromoCodes, bindGpPromoCodesEvents],
      'monetization-setup': [renderGpMonetizationSetup, bindGpMonetizationSetupEvents],
      orders: [renderGpOrders, bindGpOrdersEvents],
      'license-testing': [renderGpLicenseTesting, bindGpLicenseTestingEvents]
    };

    const entry = views[state.gpPage] || views['one-time-products'];
    container.innerHTML = entry[0]();
    if (entry[1]) entry[1]();
  }

  function renderGpDashboard() {
    const activeSkus = state.products.filter((p) => p.gpStatus === 'Active').length;
    const unconsumed = state.gpOrders.filter((o) => o.status === 'Charged' && !o.consumed).length;
    const pendingCnt = state.gpOrders.filter((o) => o.status === 'Pending').length;

    return `
      <div class="gp-breadcrumb">Google Play Console &rsaquo; <strong>Dashboard</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">MEYKO Recharge Setup Dashboard</h1>
          <p class="gp-page-sub">End-to-end Google Play Billing checklist from .aab upload &amp; SKU creation to Order ID verification &amp; refunds (Test Data).</p>
        </div>
        <div class="gp-actions">
          <button type="button" class="gp-btn" id="gpDashGoOrders">Order management (查订单号)</button>
          <button type="button" class="gp-btn gp-btn-primary" id="gpDashNewSku">+ Create SKU</button>
        </div>
      </div>

      <div class="stat-row">
        <div class="stat-card"><div class="stat-label">Active Coin SKUs</div><div class="stat-value tabular-nums">${activeSkus} / ${state.products.length}</div></div>
        <div class="stat-card"><div class="stat-label">Mock GPA Orders</div><div class="stat-value tabular-nums">${state.gpOrders.length}</div></div>
        <div class="stat-card"><div class="stat-label">Unconsumed (3-Day Risk)</div><div class="stat-value tabular-nums" style="color:${unconsumed ? '#c5221f' : '#137333'};">${unconsumed}</div></div>
        <div class="stat-card"><div class="stat-label">Pending Carrier Orders</div><div class="stat-value tabular-nums" style="color:${pendingCnt ? '#b06000' : '#137333'};">${pendingCnt}</div></div>
      </div>

      <div class="gp-card annotatable" data-spec-key="gp-dashboard-flow"
           data-spec-title="Google Play · 充值接入全链路清单"
           data-spec-note="Google Play 充值上线必须按顺序完成：1. 上传含 BILLING 权限的 .aab 至内部测试轨 → 2. 创建并激活 One-time products (SKU) → 3. 配置 Cloud Pub/Sub RTDN 实时通知 → 4. 配置 License Testers 与 Service Account → 5. 在 Order management 验证下单、Consume 消耗与退款撤权。">
        <div class="gp-card-head"><h2 class="gp-card-title">Google Play Billing Integration Steps (Click any step to operate)</h2></div>
        <div class="gp-card-body">
          <div class="step-bar">
            <div class="step-card" data-dash-jump="internal-testing">
              <div class="step-num">Step 1 · Prerequisite</div>
              <div style="font-weight:600;margin:4px 0;">Upload .aab to Internal Testing</div>
              <div style="font-size:12px;color:#5f6368;">Requires <code>com.android.vending.BILLING</code> before creating SKUs.</div>
            </div>
            <div class="step-card" data-dash-jump="one-time-products">
              <div class="step-num">Step 2 · SKU Catalog</div>
              <div style="font-weight:600;margin:4px 0;">Input &amp; Activate SKUs</div>
              <div style="font-size:12px;color:#5f6368;">Configure Product ID (≤40 chars), EN/TR/AR copy &amp; VAT prices.</div>
            </div>
            <div class="step-card" data-dash-jump="monetization-setup">
              <div class="step-num">Step 3 · Server Callback</div>
              <div style="font-weight:600;margin:4px 0;">RTDN &amp; Consume API</div>
              <div style="font-size:12px;color:#5f6368;">Receive Pub/Sub notifications &amp; call <code>consume</code> within 3 days.</div>
            </div>
            <div class="step-card" data-dash-jump="orders">
              <div class="step-num">Step 4 · Orders &amp; Risk</div>
              <div style="font-weight:600;margin:4px 0;">Order ID Lookup &amp; Refund</div>
              <div style="font-size:12px;color:#5f6368;">Search <code>GPA.xxxx</code>, simulate purchase, revoke entitlement.</div>
            </div>
          </div>
          <div style="font-size:12.5px;color:#5f6368;">
            <strong>Google Play Settlement Cycle (Financial reports):</strong> Monthly payout around the <strong>15th of the following month (T+15)</strong>; Play service fee is <strong>15%</strong> for first $1M USD annual revenue (enrolled), <strong>30%</strong> thereafter.
          </div>
        </div>
      </div>
    `;
  }

  function bindGpDashboardEvents() {
    document.getElementById('gpDashGoOrders').addEventListener('click', () => { state.gpPage = 'orders'; renderGooglePlay(); });
    document.getElementById('gpDashNewSku').addEventListener('click', () => { state.gpEditingId = null; gpDraft = null; state.gpPage = 'gp-product-detail'; renderGooglePlay(); });
    document.querySelectorAll('[data-dash-jump]').forEach((el) => {
      el.addEventListener('click', () => { state.gpPage = el.dataset.dashJump; renderGooglePlay(); });
    });
  }

  function renderGpInternalTesting() {
    return `
      <div class="gp-breadcrumb">Test and release &rsaquo; Testing &rsaquo; <strong>Internal testing</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">Internal testing</h1>
          <p class="gp-page-sub">Mandatory prerequisite before Google Play Console unlocks One-time product creation &amp; test billing.</p>
        </div>
        <button type="button" class="gp-btn gp-btn-primary" id="gpGoSkuFromInternal">Proceed to One-time products (SKU)</button>
      </div>
      <div class="gp-card">
        <div class="gp-card-head">
          <h2 class="gp-card-title">Active Internal Release · v1.0.0 (100)</h2>
          <span class="gp-chip active">Available to internal testers</span>
        </div>
        <div class="gp-card-body">
          <div class="kv-grid">
            <div><div class="kv-item-label">App Bundle (.aab)</div><div class="kv-item-val mono">meyko-release-1.0.0-vc100.aab (42.8 MB)</div></div>
            <div><div class="kv-item-label">Billing Library Detected</div><div class="kv-item-val">Google Play Billing Library v7.1.1 (OK)</div></div>
            <div><div class="kv-item-label">Manifest Permission</div><div class="kv-item-val mono">com.android.vending.BILLING</div></div>
            <div><div class="kv-item-label">Opt-in URL (Send to QA)</div><div class="kv-item-val mono">https://play.google.com/apps/internaltest/470019283746</div></div>
          </div>
          <div style="font-size:12.5px;color:#5f6368;">
            <strong>PM Prerequisite Note:</strong> If Android dev has NOT uploaded a signed <code>.aab</code> containing the Billing Library to Internal testing yet, the <strong>Create product</strong> button in Google Play Console will be disabled. Also, QA testers must accept the Opt-in URL AND be listed in <strong>License testing</strong> to pay with free test cards.
          </div>
        </div>
      </div>
    `;
  }

  function bindGpInternalTestingEvents() {
    document.getElementById('gpGoSkuFromInternal').addEventListener('click', () => { state.gpPage = 'one-time-products'; renderGooglePlay(); });
  }

  function renderGpOneTimeList() {
    const filtered = state.products.filter((p) => {
      const q = state.gpSearch.trim().toLowerCase();
      const matchSearch = !q || p.id.toLowerCase().includes(q) || p.locales['en-US'].name.toLowerCase().includes(q);
      const matchStatus = state.gpStatusFilter === 'All' || p.gpStatus === state.gpStatusFilter;
      return matchSearch && matchStatus;
    });

    const activeCount = state.products.filter((p) => p.gpStatus === 'Active').length;
    const rowsHtml = filtered.map((p) => {
      const saPrice = p.gpRegions.SA ? p.gpRegions.SA.price : 0;
      const trPrice = p.gpRegions.TR ? p.gpRegions.TR.price : 0;
      return `
        <tr class="clickable" data-gp-edit="${escapeHtml(p.id)}">
          <td>
            <div style="font-weight:600;color:#1a73e8;">${escapeHtml(p.locales['en-US'].name)}</div>
            <div style="font-size:11.5px;color:#5f6368;">${p.coins.toLocaleString()} Coins · Multi-qty: ${p.gpMultiQuantity ? 'On' : 'Off'}</div>
          </td>
          <td class="mono" style="font-weight:500;">${escapeHtml(p.id)}</td>
          <td><span class="gp-chip ${gpStatusClass(p.gpStatus)}">${escapeHtml(p.gpStatus)}</span></td>
          <td class="tabular-nums" style="font-weight:600;">$${Number(p.usdPrice).toFixed(2)}</td>
          <td class="tabular-nums" style="font-size:12px;color:#5f6368;">
            SAR ${Number(saPrice).toFixed(2)}<br/>₺${Number(trPrice).toFixed(2)}
          </td>
          <td style="white-space:nowrap;">
            <button type="button" class="gp-btn gp-btn-sm" data-gp-edit-btn="${escapeHtml(p.id)}">Edit SKU</button>
          </td>
        </tr>`;
    }).join('');

    return `
      <div class="gp-breadcrumb">Monetize with Play &rsaquo; Products &rsaquo; <strong>One-time products</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">One-time products (SKU 管理)</h1>
          <p class="gp-page-sub">Create, edit &amp; activate consumable coin SKUs for MEYKO (Test Data).</p>
        </div>
        <div class="gp-actions">
          <button type="button" class="gp-btn" id="gpQuickSimOrderBtn">Simulate Order (生成 GPA 单号)</button>
          <button type="button" class="gp-btn" id="gpExportSkuBtn">Export CSV</button>
          <button type="button" class="gp-btn gp-btn-primary" id="gpCreateProductBtn">+ Create product (输入 SKU)</button>
        </div>
      </div>

      <div class="gp-banner">
        <div style="font-weight:700;font-size:15px;">i</div>
        <div>
          <strong>3-Day Consume Redline:</strong> Backend/client must call <code>consume</code> within <strong>3 days</strong> after purchase or Google Play automatically refunds the user.
        </div>
      </div>

      <div class="gp-card annotatable" data-spec-key="gp-one-time-list"
           data-spec-title="Google Play · One-time products（一次性商品 SKU 列表）"
           data-spec-note="点击「+ Create product (输入 SKU)」体验完整 SKU 录入校验；双端 SKU 必须统一小写命名（如 meyko_coins_100）；消耗型商品 3 天内必调 consume 防自动退款。">
        <div class="gp-toolbar">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1;">
            <input type="text" class="gp-input" id="gpListSearchInput" style="max-width:260px;"
                   placeholder="Filter by SKU or Name..." value="${escapeHtml(state.gpSearch)}" />
            <select class="gp-select" id="gpStatusFilterSelect" style="max-width:150px;">
              <option value="All" ${state.gpStatusFilter === 'All' ? 'selected' : ''}>All (${state.products.length})</option>
              <option value="Active" ${state.gpStatusFilter === 'Active' ? 'selected' : ''}>Active (${activeCount})</option>
              <option value="Draft" ${state.gpStatusFilter === 'Draft' ? 'selected' : ''}>Draft</option>
              <option value="Inactive" ${state.gpStatusFilter === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
          <span style="font-size:11.5px;color:#5f6368;">Click any row to edit SKU, EN/TR/AR copy &amp; VAT pricing</span>
        </div>
        <div style="overflow-x:auto;">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Name &amp; Mapping</th>
                <th>Product ID (SKU)</th>
                <th>Status</th>
                <th>USD Base</th>
                <th>SA / TR (Tax incl.)</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="6" style="text-align:center;color:#5f6368;padding:28px;">No matching SKUs.</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="pm-hint" style="margin:12px 14px 14px;">
          <strong>PM 要点：</strong>先点上方「模式」切为操作模式，即可点 <code>+ Create product (输入 SKU)</code> 练习录入新 SKU 并一键同步至 Apple App Store Connect，或点 <code>Simulate Order</code> 模拟生成 <code>GPA.xxxx</code> 订单号！
        </div>
      </div>
    `;
  }

  function bindGpOneTimeListEvents() {
    document.getElementById('gpListSearchInput').addEventListener('input', (e) => { state.gpSearch = e.target.value; renderGooglePlay(); });
    document.getElementById('gpStatusFilterSelect').addEventListener('change', (e) => { state.gpStatusFilter = e.target.value; renderGooglePlay(); });
    document.getElementById('gpCreateProductBtn').addEventListener('click', () => {
      state.gpEditingId = null;
      gpDraft = null;
      state.gpEditLocale = 'en-US';
      state.gpPage = 'gp-product-detail';
      renderGooglePlay();
    });
    document.getElementById('gpQuickSimOrderBtn').addEventListener('click', () => openGpSimulateOrderModal());
    document.getElementById('gpExportSkuBtn').addEventListener('click', () => {
      const header = 'Product ID,Coins,USD Price,GP Status,EN Name,TR Name,AR Name\n';
      const lines = state.products.map((p) =>
        `${p.id},${p.coins},${p.usdPrice},${p.gpStatus},"${p.locales['en-US'].name}","${p.locales['tr-TR'].name}","${p.locales['ar'].name}"`
      ).join('\n');
      downloadTextFile('meyko-gp-test-skus.csv', header + lines, 'text/csv;charset=utf-8');
      showToast('已导出 Google Play 测试 SKU 表格（CSV）');
    });
    document.querySelectorAll('[data-gp-edit], [data-gp-edit-btn]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        state.gpEditingId = el.dataset.gpEdit || el.dataset.gpEditBtn;
        gpDraft = null;
        state.gpEditLocale = 'en-US';
        state.gpPage = 'gp-product-detail';
        renderGooglePlay();
      });
    });
  }

  // Working copy for Google Play Product Editor
  let gpDraft = null;

  function initGpDraft() {
    if (state.gpEditingId) {
      const found = getProductById(state.gpEditingId);
      if (found) {
        gpDraft = deepClone(found);
        gpDraft._isNew = false;
        gpDraft._syncApple = false;
        return;
      }
    }
    gpDraft = {
      _isNew: true,
      _syncApple: true,
      id: '',
      coins: 300,
      usdPrice: 2.99,
      gpStatus: 'Draft',
      gpMultiQuantity: false,
      gpTaxCategory: 'Digital content — Virtual currency',
      gpPricingTemplate: 'None',
      gpUpdated: 'Dec 9, 2026',
      ascAppleId: String(6791000010 + state.products.length),
      ascReferenceName: 'MEYKO 300 Coins Pack',
      ascType: 'Consumable',
      ascStatus: 'Missing Metadata',
      ascHasScreenshot: false,
      ascReviewNotes: '',
      ascTaxCategory: 'App Store Software',
      locales: {
        'en-US': { name: '300 Coins', desc: 'Top up 300 MEYKO Coins for voice room gifts.' },
        'tr-TR': { name: '300 Altın', desc: 'Sesli oda hediyeleri için 300 MEYKO Altın.' },
        'ar': { name: '300 عملة', desc: 'اشحن 300 عملة MEYKO لهدايا الغرف.' }
      },
      gpRegions: DATA.buildRegionalPrices(2.99),
      ascRegions: DATA.buildRegionalPrices(2.99)
    };
  }

  function renderGpProductEditor() {
    if (!gpDraft) initGpDraft();
    const loc = gpDraft.locales[state.gpEditLocale] || { name: '', desc: '' };
    const isRtl = state.gpEditLocale === 'ar';
    const idTrim = gpDraft.id.trim();
    const idValid = /^[a-z0-9][a-z0-9._]{0,39}$/.test(idTrim);
    const idDup = gpDraft._isNew && Boolean(getProductById(idTrim));
    const nameLen = loc.name.length;
    const descLen = loc.desc.length;

    const regionRows = DATA.REGIONS.map((r) => {
      const rp = gpDraft.gpRegions[r.code] || { price: DATA.roundLocalPrice(gpDraft.usdPrice, r), overridden: false, available: true };
      const breakdown = calcNetProceeds(rp.price, r, 0.30);
      return `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong> <span class="mono" style="color:#5f6368;">(${r.code})</span></td>
          <td>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" data-gp-reg-avail="${r.code}" ${rp.available ? 'checked' : ''} />
              <span>${rp.available ? 'On' : 'Off'}</span>
            </label>
          </td>
          <td class="tabular-nums">
            <div style="display:flex;align-items:center;gap:5px;">
              <span style="color:#5f6368;min-width:30px;">${escapeHtml(r.currency)}</span>
              <input type="number" step="0.01" min="0.01" class="gp-input tabular-nums" style="width:96px;padding:4px 7px;"
                     data-gp-reg-price="${r.code}" value="${Number(rp.price).toFixed(2)}" />
              ${rp.overridden ? '<span class="gp-chip draft">Custom</span>' : '<span class="gp-chip inactive">Auto</span>'}
            </div>
          </td>
          <td style="font-size:11.5px;color:#5f6368;">${escapeHtml(r.taxNote)}</td>
          <td class="tabular-nums" style="font-size:12px;">${formatMoney(r, breakdown.net)}</td>
        </tr>`;
    }).join('');

    return `
      <div class="gp-breadcrumb">
        <a id="gpBackToListLink">One-time products</a> &rsaquo; <strong>${gpDraft._isNew ? 'Create one-time product (输入 SKU)' : escapeHtml(gpDraft.id)}</strong>
      </div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">${gpDraft._isNew ? 'Create one-time product (录入新 SKU)' : escapeHtml(gpDraft.locales['en-US'].name || gpDraft.id)}</h1>
          <p class="gp-page-sub">
            Status: <span class="gp-chip ${gpStatusClass(gpDraft.gpStatus)}">${escapeHtml(gpDraft.gpStatus)}</span>
            ${gpDraft._isNew ? '· Follow steps 1–3 below to input SKU, localized names &amp; VAT pricing.' : `· Product ID: <span class="mono">${escapeHtml(gpDraft.id)}</span>`}
          </p>
        </div>
        <div class="gp-actions">
          <button type="button" class="gp-btn" id="gpCancelEditBtn">Back</button>
          ${!gpDraft._isNew ? '<button type="button" class="gp-btn" id="gpSimOrderThisSkuBtn">Simulate Order (生成订单号)</button>' : ''}
          ${!gpDraft._isNew && gpDraft.gpStatus !== 'Active' ? '<button type="button" class="gp-btn" id="gpDeleteProdBtn" style="color:#c5221f;">Delete</button>' : ''}
          <button type="button" class="gp-btn" id="gpSaveDraftBtn">Save Draft</button>
          <button type="button" class="gp-btn gp-btn-primary" id="gpToggleActiveBtn">
            ${gpDraft.gpStatus === 'Active' ? 'Deactivate' : 'Save & Activate'}
          </button>
        </div>
      </div>

      <div class="annotatable" data-spec-key="gp-product-editor"
           data-spec-title="Google Play · 商品创建/输入 SKU 与区域含税定价"
           data-spec-note="Step 1 输入 Product ID（≤40 字符，小写/数字/_/点，不可复用）；Step 2 输入 EN/TR/AR 三语名称与描述；Step 3 设置 USD 基准价并自动换算中东/土耳其含税价，保存激活后即可模拟生成 GPA 订单号。">
        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">Step 1 · Product ID (SKU) &amp; MEYKO Coin Mapping</h2>
            ${gpDraft._isNew ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;color:#5f6368;align-self:center;">快捷示例 SKU:</span>
                <button type="button" class="quick-chip" data-preset-sku="meyko_coins_300" data-preset-coins="300" data-preset-usd="2.99">meyko_coins_300 ($2.99)</button>
                <button type="button" class="quick-chip" data-preset-sku="meyko_first_topup_99" data-preset-coins="150" data-preset-usd="0.99">meyko_first_topup_99 ($0.99)</button>
              </div>` : ''}
          </div>
          <div class="gp-card-body">
            <div class="form-grid-2">
              <div class="form-field">
                <div class="form-label-row">
                  <label class="form-label" for="gpIdInput">Product ID (SKU) *</label>
                  <span class="char-counter ${gpDraft.id.length > 40 ? 'err' : ''}" id="gpIdCounter">${gpDraft.id.length} / 40</span>
                </div>
                <input type="text" class="gp-input mono" id="gpIdInput" placeholder="e.g. meyko_coins_300" value="${escapeHtml(gpDraft.id)}" ${gpDraft._isNew ? '' : 'readonly'} />
                ${gpDraft._isNew && idTrim && !idValid
                  ? '<div class="field-error">Invalid format: must start with a-z or 0-9, only lowercase letters, numbers, "_", ".", max 40 chars.</div>'
                  : idDup
                    ? '<div class="field-error">This Product ID already exists! Google Play never allows duplicate or reused SKUs.</div>'
                    : '<div class="field-help">Permanent once created — cannot be edited or reused even after deletion.</div>'}
              </div>
              <div class="form-field">
                <div class="form-label-row">
                  <label class="form-label" for="gpCoinsInput">MEYKO Coins Granted (Backend SKU Config)</label>
                </div>
                <input type="number" class="gp-input tabular-nums" id="gpCoinsInput" min="1" value="${Number(gpDraft.coins || 0)}" />
                <div class="field-help">Stored in MEYKO backend DB mapped 1-to-1 with the Product ID above.</div>
              </div>
            </div>
            ${gpDraft._isNew ? `
              <label style="display:inline-flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;background:#e8f0fe;padding:8px 12px;border-radius:6px;color:#174ea6;">
                <input type="checkbox" id="gpSyncAppleChk" ${gpDraft._syncApple ? 'checked' : ''} />
                <span><strong>同时同步创建相同 SKU 到 Apple App Store Connect</strong>（推荐：保持双端 Product ID 严格一致）</span>
              </label>` : ''}
          </div>
        </div>

        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">Step 2 · Product Details (EN / TR / AR Localization)</h2>
            <span style="font-size:12px;color:#5f6368;">Default: English (en-US)</span>
          </div>
          <div class="gp-card-body">
            <div class="lang-tabs">
              <button type="button" class="lang-tab ${state.gpEditLocale === 'en-US' ? 'active' : ''}" data-gp-locale="en-US">English (en-US)</button>
              <button type="button" class="lang-tab ${state.gpEditLocale === 'tr-TR' ? 'active' : ''}" data-gp-locale="tr-TR">Turkish (tr-TR)</button>
              <button type="button" class="lang-tab ${state.gpEditLocale === 'ar' ? 'active' : ''}" data-gp-locale="ar">Arabic (ar · RTL)</button>
            </div>
            <div class="form-field">
              <div class="form-label-row">
                <label class="form-label" for="gpNameInput">Name *</label>
                <span class="char-counter ${nameLen > 55 ? 'err' : nameLen > 25 ? 'warn' : ''}" id="gpNameCounter">${nameLen} / 55 ${nameLen > 25 ? '(Recommend ≤25)' : ''}</span>
              </div>
              <input type="text" class="gp-input ${isRtl ? 'rtl-input' : ''}" id="gpNameInput" value="${escapeHtml(loc.name)}" maxlength="80" />
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <div class="form-label-row">
                <label class="form-label" for="gpDescInput">Description *</label>
                <span class="char-counter ${descLen > 200 ? 'err' : descLen > 45 ? 'warn' : ''}" id="gpDescCounter">${descLen} / 200 ${descLen > 45 ? '(Apple max 45)' : ''}</span>
              </div>
              <textarea class="gp-textarea ${isRtl ? 'rtl-input' : ''}" id="gpDescInput" rows="2">${escapeHtml(loc.desc)}</textarea>
            </div>
          </div>
        </div>

        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">Step 3 · Price, Multi-quantity &amp; Regional VAT</h2>
            <span style="font-size:12px;color:#5f6368;">170 countries supported</span>
          </div>
          <div class="gp-card-body">
            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label" for="gpUsdPriceInput">Default price (USD, tax-exclusive) *</label>
                <div style="display:flex;gap:8px;margin-top:5px;">
                  <input type="number" step="0.01" min="0.49" class="gp-input tabular-nums" id="gpUsdPriceInput" value="${Number(gpDraft.usdPrice).toFixed(2)}" />
                  <button type="button" class="gp-btn" id="gpRecalcRegionsBtn" style="white-space:nowrap;">Auto-convert</button>
                </div>
              </div>
              <div class="form-field">
                <label class="form-label">Multi-quantity &amp; Tax</label>
                <div style="margin-top:7px;">
                  <label style="display:flex;align-items:flex-start;gap:7px;cursor:pointer;font-size:12.5px;">
                    <input type="checkbox" id="gpMultiQtyCheck" ${gpDraft.gpMultiQuantity ? 'checked' : ''} style="margin-top:2px;" />
                    <span><strong>Multi-quantity</strong> (Recommended OFF for MEYKO fixed tiers)</span>
                  </label>
                </div>
                <select class="gp-select" id="gpTaxSelect" style="margin-top:6px;">
                  <option ${gpDraft.gpTaxCategory === 'Digital content — Virtual currency' ? 'selected' : ''}>Digital content — Virtual currency</option>
                  <option ${gpDraft.gpTaxCategory === 'Streaming / Audio entertainment' ? 'selected' : ''}>Streaming / Audio entertainment</option>
                </select>
              </div>
            </div>
            <div style="overflow-x:auto;border:1px solid #eceff1;border-radius:6px;">
              <table class="gp-table">
                <thead>
                  <tr><th>Country / Region</th><th>Avail.</th><th>Buyer Price (Tax incl.)</th><th>Tax Rule</th><th>Est. Net (70%)</th></tr>
                </thead>
                <tbody>${regionRows}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindGpProductEditorEvents() {
    const goBack = () => { gpDraft = null; state.gpPage = 'one-time-products'; renderGooglePlay(); };
    document.getElementById('gpBackToListLink').addEventListener('click', goBack);
    document.getElementById('gpCancelEditBtn').addEventListener('click', goBack);

    const simBtn = document.getElementById('gpSimOrderThisSkuBtn');
    if (simBtn) simBtn.addEventListener('click', () => openGpSimulateOrderModal(gpDraft.id));

    document.querySelectorAll('[data-preset-sku]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sku = btn.dataset.presetSku;
        const coins = Number(btn.dataset.presetCoins);
        const usd = Number(btn.dataset.presetUsd);
        gpDraft.id = sku;
        gpDraft.coins = coins;
        gpDraft.usdPrice = usd;
        gpDraft.locales['en-US'].name = `${coins.toLocaleString()} Coins`;
        gpDraft.locales['tr-TR'].name = `${coins.toLocaleString()} Altın`;
        gpDraft.locales['ar'].name = `${coins.toLocaleString()} عملة`;
        gpDraft.gpRegions = DATA.buildRegionalPrices(usd);
        renderGooglePlay();
      });
    });

    const idInput = document.getElementById('gpIdInput');
    if (idInput && gpDraft._isNew) {
      idInput.addEventListener('input', (e) => {
        gpDraft.id = e.target.value;
        document.getElementById('gpIdCounter').textContent = `${gpDraft.id.length} / 40`;
      });
    }
    const syncChk = document.getElementById('gpSyncAppleChk');
    if (syncChk) syncChk.addEventListener('change', (e) => { gpDraft._syncApple = e.target.checked; });

    document.getElementById('gpCoinsInput').addEventListener('input', (e) => { gpDraft.coins = Number(e.target.value) || 0; });
    document.querySelectorAll('[data-gp-locale]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpEditLocale = btn.dataset.gpLocale; renderGooglePlay(); });
    });
    document.getElementById('gpNameInput').addEventListener('input', (e) => {
      gpDraft.locales[state.gpEditLocale].name = e.target.value;
      const len = e.target.value.length;
      const c = document.getElementById('gpNameCounter');
      c.textContent = `${len} / 55 ${len > 25 ? '(Recommend ≤25)' : ''}`;
      c.className = `char-counter ${len > 55 ? 'err' : len > 25 ? 'warn' : ''}`;
    });
    document.getElementById('gpDescInput').addEventListener('input', (e) => {
      gpDraft.locales[state.gpEditLocale].desc = e.target.value;
      const len = e.target.value.length;
      const c = document.getElementById('gpDescCounter');
      c.textContent = `${len} / 200 ${len > 45 ? '(Apple max 45)' : ''}`;
      c.className = `char-counter ${len > 200 ? 'err' : len > 45 ? 'warn' : ''}`;
    });
    document.getElementById('gpUsdPriceInput').addEventListener('input', (e) => {
      gpDraft.usdPrice = Math.max(0.49, Number(e.target.value) || 0.99);
    });
    document.getElementById('gpRecalcRegionsBtn').addEventListener('click', () => {
      gpDraft.gpRegions = DATA.buildRegionalPrices(gpDraft.usdPrice);
      showToast('已按 USD 基准价重算各地区含税价格');
      renderGooglePlay();
    });
    document.getElementById('gpMultiQtyCheck').addEventListener('change', (e) => { gpDraft.gpMultiQuantity = e.target.checked; });
    document.getElementById('gpTaxSelect').addEventListener('change', (e) => { gpDraft.gpTaxCategory = e.target.value; });

    document.querySelectorAll('[data-gp-reg-avail]').forEach((chk) => {
      chk.addEventListener('change', (e) => { gpDraft.gpRegions[chk.dataset.gpRegAvail].available = e.target.checked; renderGooglePlay(); });
    });
    document.querySelectorAll('[data-gp-reg-price]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const code = inp.dataset.gpRegPrice;
        gpDraft.gpRegions[code].price = Math.max(0.01, Number(e.target.value) || 0.99);
        gpDraft.gpRegions[code].overridden = true;
        renderGooglePlay();
      });
    });

    function commitGpProduct(nextStatus) {
      const id = gpDraft.id.trim();
      if (!/^[a-z0-9][a-z0-9._]{0,39}$/.test(id)) {
        showToast('Product ID 格式错误：须以小写字母/数字开头，仅允许 a-z、0-9、_、. 且 ≤40 字符');
        return;
      }
      if (gpDraft._isNew && getProductById(id)) {
        showToast('该 Product ID 已存在（Google Play 不允许重复或复用 SKU）');
        return;
      }
      if (!gpDraft.locales['en-US'].name.trim() || gpDraft.locales['en-US'].name.length > 55) {
        showToast('英文 Name 不能为空且不得超过 55 字符');
        return;
      }
      if (nextStatus) gpDraft.gpStatus = nextStatus;
      gpDraft.gpUpdated = 'Dec 9, 2026 (Just now)';
      const clean = deepClone(gpDraft);
      const wasNew = gpDraft._isNew;
      delete clean._isNew;
      delete clean._syncApple;

      if (wasNew) {
        clean.ascReferenceName = `MEYKO ${clean.locales['en-US'].name} Pack`;
        clean.ascRegions = DATA.buildRegionalPrices(clean.usdPrice);
        state.products.push(clean);
        state.gpEditingId = clean.id;
        gpDraft._isNew = false;
        showToast(`已创建并保存 SKU: ${clean.id}（状态：${clean.gpStatus}）`);
      } else {
        const idx = state.products.findIndex((p) => p.id === clean.id);
        if (idx >= 0) state.products[idx] = clean;
        showToast(`已保存 SKU: ${clean.id}（状态：${clean.gpStatus}）`);
      }
      renderGooglePlay();
    }

    document.getElementById('gpSaveDraftBtn').addEventListener('click', () => commitGpProduct(null));
    document.getElementById('gpToggleActiveBtn').addEventListener('click', () => {
      commitGpProduct(gpDraft.gpStatus === 'Active' ? 'Inactive' : 'Active');
    });
    const delBtn = document.getElementById('gpDeleteProdBtn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        state.products = state.products.filter((p) => p.id !== gpDraft.id);
        showToast(`已删除 ${gpDraft.id}（注意：真实 Google Play 删除后该 SKU 永久不可复用）`);
        goBack();
      });
    }
  }

  function renderGpSubscriptions() {
    return `
      <div class="gp-breadcrumb">Monetize with Play &rsaquo; Products &rsaquo; <strong>Subscriptions</strong></div>
      <div class="gp-page-head"><h1 class="gp-page-title">Subscriptions</h1></div>
      <div class="gp-card"><div class="gp-card-body" style="text-align:center;padding:38px 20px;">
        <div style="font-size:15.5px;font-weight:500;">No subscriptions in MEYKO Phase 1 MVP</div>
        <p style="max-width:540px;margin:8px auto 0;color:#5f6368;font-size:13px;">MEYKO MVP coin recharge uses <strong>One-time products</strong>. Auto-renewing VIP Base Plans &amp; Offers can be configured here later.</p>
      </div></div>
    `;
  }

  function renderGpPricingTemplates() {
    const rows = state.templates.map((tpl) => `
      <tr>
        <td><strong>${escapeHtml(tpl.name)}</strong><div class="mono" style="font-size:11px;color:#5f6368;">${escapeHtml(tpl.id)}</div></td>
        <td class="tabular-nums">$${Number(tpl.usdPrice).toFixed(2)}</td>
        <td class="tabular-nums">SAR ${Number(tpl.regions.SA.price).toFixed(2)} · ₺${Number(tpl.regions.TR.price).toFixed(2)}</td>
        <td>${tpl.linkedProducts.map((id) => `<span class="mono" style="background:#f1f3f4;padding:2px 6px;border-radius:4px;">${escapeHtml(id)}</span>`).join(' ')}</td>
        <td><button type="button" class="gp-btn gp-btn-sm" data-tpl-edit="${escapeHtml(tpl.id)}">Update USD</button></td>
      </tr>
    `).join('');
    return `
      <div class="gp-breadcrumb">Monetize with Play &rsaquo; <strong>Pricing templates</strong></div>
      <div class="gp-page-head"><h1 class="gp-page-title">Pricing templates</h1></div>
      <div class="gp-card"><table class="gp-table">
        <thead><tr><th>Template</th><th>USD</th><th>SA / TR</th><th>Linked SKUs</th><th>Action</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    `;
  }

  function bindGpPricingTemplateEvents() {
    document.querySelectorAll('[data-tpl-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = state.templates.find((t) => t.id === btn.dataset.tplEdit);
        if (!tpl) return;
        openModal({
          title: `Edit Pricing Template — ${tpl.name}`,
          bodyHtml: `<div class="form-field"><label class="form-label">New Default Price (USD)</label>
            <input type="number" step="0.01" min="0.49" class="gp-input tabular-nums" id="modalTplUsd" value="${Number(tpl.usdPrice).toFixed(2)}" /></div>`,
          footHtml: `<button type="button" class="gp-btn" id="modalCancelBtn">Cancel</button>
            <button type="button" class="gp-btn gp-btn-primary" id="modalSaveTplBtn">Apply</button>`
        });
        document.getElementById('modalCancelBtn').addEventListener('click', closeModal);
        document.getElementById('modalSaveTplBtn').addEventListener('click', () => {
          const val = Math.max(0.49, Number(document.getElementById('modalTplUsd').value) || tpl.usdPrice);
          tpl.usdPrice = val;
          tpl.regions = DATA.buildRegionalPrices(val);
          tpl.linkedProducts.forEach((pid) => {
            const p = getProductById(pid);
            if (p) { p.usdPrice = val; p.gpRegions = DATA.buildRegionalPrices(val); }
          });
          closeModal();
          showToast(`模板已更新为 $${val.toFixed(2)} 并联动关联 SKU`);
          renderGooglePlay();
        });
      });
    });
  }

  function renderGpPromoCodes() {
    const rows = state.gpPromos.map((pr, idx) => `
      <tr>
        <td><strong>${escapeHtml(pr.name)}</strong><div style="font-size:11.5px;color:#5f6368;">${escapeHtml(pr.startDate)} → ${escapeHtml(pr.endDate)}</div></td>
        <td class="mono">${escapeHtml(pr.sku)}</td>
        <td class="tabular-nums">${pr.redeemed} / ${pr.quota}</td>
        <td><span class="gp-chip active">${escapeHtml(pr.status)}</span></td>
        <td class="mono" style="font-size:11.5px;">${escapeHtml(pr.sampleCodes[0])}</td>
        <td><button type="button" class="gp-btn gp-btn-sm" data-gp-redeem-promo="${idx}">Simulate Redeem</button></td>
      </tr>
    `).join('');
    return `
      <div class="gp-breadcrumb">Monetize with Play &rsaquo; <strong>Promo codes</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">Promo codes (兑换码)</h1>
          <p class="gp-page-sub">Give away one-time products free of charge (Google Play limit: 500 promo codes per quarter across all one-time products).</p>
        </div>
        <button type="button" class="gp-btn gp-btn-primary" id="gpCreatePromoBtn">+ Create promo</button>
      </div>
      <div class="gp-card annotatable" data-spec-key="gp-promo-codes"
           data-spec-title="Google Play · Promo codes（兑换码）"
           data-spec-note="每季度所有一次性商品合计上限 500 个兑换码；用户通过 Google Play 兑换码获取金币时同样走 Billing 回调与 consume，服务端需决定是否计入累充/首充活动！">
        <table class="gp-table">
          <thead><tr><th>Promotion Name &amp; Window</th><th>Target SKU</th><th>Redeemed / Quota</th><th>Status</th><th>Sample Code</th><th>Action</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function bindGpPromoCodesEvents() {
    document.querySelectorAll('[data-gp-redeem-promo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pr = state.gpPromos[Number(btn.dataset.gpRedeemPromo)];
        if (pr.redeemed < pr.quota) pr.redeemed += 1;
        showToast(`模拟兑换码 ${pr.sampleCodes[0]} 核销成功（注意：PRD 需明确兑换码不计入首充/累充金额）`);
        renderGooglePlay();
      });
    });
    document.getElementById('gpCreatePromoBtn').addEventListener('click', () => {
      const skuOpts = state.products.filter((p) => p.gpStatus === 'Active').map((p) => `<option value="${p.id}">${p.id} (${p.locales['en-US'].name})</option>`).join('');
      openModal({
        title: 'Create Promotion (Promo Codes)',
        bodyHtml: `
          <div class="form-field"><label class="form-label">Promotion Name *</label><input type="text" class="gp-input" id="prName" value="MEYKO KOL Campaign" /></div>
          <div class="form-field"><label class="form-label">One-time Product SKU *</label><select class="gp-select" id="prSku">${skuOpts}</select></div>
          <div class="form-grid-2">
            <div class="form-field"><label class="form-label">Number of Codes (Max 500/Q)</label><input type="number" class="gp-input" id="prQuota" value="20" max="500" min="1" /></div>
            <div class="form-field"><label class="form-label">End Date</label><input type="date" class="gp-input" id="prEnd" value="2026-12-31" /></div>
          </div>
        `,
        footHtml: `<button type="button" class="gp-btn" id="prCancel">Cancel</button><button type="button" class="gp-btn gp-btn-primary" id="prSave">Generate Codes</button>`
      });
      document.getElementById('prCancel').addEventListener('click', closeModal);
      document.getElementById('prSave').addEventListener('click', () => {
        const name = document.getElementById('prName').value.trim() || 'Promo';
        const sku = document.getElementById('prSku').value;
        const quota = Math.min(500, Math.max(1, Number(document.getElementById('prQuota').value) || 10));
        state.gpPromos.unshift({
          id: 'promo_' + Date.now(),
          name,
          sku,
          startDate: '2026-12-09',
          endDate: document.getElementById('prEnd').value || '2026-12-31',
          quota,
          redeemed: 0,
          status: 'Active',
          sampleCodes: [randPromoCode(), randPromoCode()]
        });
        closeModal();
        showToast(`已生成 ${quota} 个测试兑换码`);
        renderGooglePlay();
      });
    });
  }

  function renderGpMonetizationSetup() {
    const payload = DATA.GP_RTDN_PAYLOADS[state.gpRtdnPayloadKey];
    const matchedOrder = state.gpOrders.find((o) =>
      o.orderId.toLowerCase() === state.gpVerifyInput.trim().toLowerCase() ||
      o.purchaseToken.toLowerCase() === state.gpVerifyInput.trim().toLowerCase()
    );
    return `
      <div class="gp-breadcrumb">Monetize with Play &rsaquo; <strong>Monetization setup</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">Monetization setup (RTDN &amp; 验单消耗模拟)</h1>
          <p class="gp-page-sub">Configure Google Cloud Pub/Sub RTDN and test <code>purchases.products.get</code> + <code>consume</code> by Order ID / purchaseToken.</p>
        </div>
      </div>

      <div class="annotatable" data-spec-key="gp-rtdn-setup"
           data-spec-title="Google Play · Monetization setup（RTDN 与验单消耗）"
           data-spec-note="配置 Pub/Sub Topic 接收支付/取消/退款推送；输入任意 GPA 订单号或 purchaseToken 可模拟后端调 purchases.products.get 验单并在 3 天内调用 consume 消耗防自动退款。">
        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">1. Real-time developer notifications (Cloud Pub/Sub)</h2>
            <span class="gp-chip active">Pub/Sub Connected (Mock)</span>
          </div>
          <div class="gp-card-body">
            <div class="form-field">
              <label class="form-label" for="gpRtdnTopicInput">Topic name *</label>
              <input type="text" class="gp-input mono" id="gpRtdnTopicInput" value="${escapeHtml(state.gpRtdnTopic)}" />
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
              <button type="button" class="gp-btn gp-btn-primary" id="gpSaveRtdnBtn">Save changes</button>
              <button type="button" class="gp-btn" id="gpSendTestRtdnBtn">Send test notification</button>
              <button type="button" class="gp-btn gp-btn-sm ${state.gpRtdnPayloadKey === 'PURCHASED' ? 'gp-btn-primary' : ''}" data-rtdn-key="PURCHASED">PURCHASED (1)</button>
              <button type="button" class="gp-btn gp-btn-sm ${state.gpRtdnPayloadKey === 'CANCELED' ? 'gp-btn-primary' : ''}" data-rtdn-key="CANCELED">CANCELED (2)</button>
              <button type="button" class="gp-btn gp-btn-sm ${state.gpRtdnPayloadKey === 'VOIDED' ? 'gp-btn-primary' : ''}" data-rtdn-key="VOIDED">VOIDED_PURCHASE</button>
            </div>
            <div style="font-size:12.5px;color:#3c4043;margin-bottom:8px;"><strong>${escapeHtml(payload.title)}</strong> — ${escapeHtml(payload.desc)}</div>
            <pre class="json-box">${escapeHtml(JSON.stringify(payload.json, null, 2))}</pre>
          </div>
        </div>

        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">2. Play Developer API · Verify &amp; Consume Simulator (输入订单号/Token 验单)</h2>
          </div>
          <div class="gp-card-body">
            <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
              <input type="text" class="gp-input mono" id="gpVerifyOrderInput" style="flex:1;min-width:240px;"
                     placeholder="Input GPA Order ID or purchaseToken..." value="${escapeHtml(state.gpVerifyInput)}" />
              <button type="button" class="gp-btn gp-btn-primary" id="gpRunVerifyBtn">Run purchases.products.get</button>
              ${matchedOrder && matchedOrder.status === 'Charged' && !matchedOrder.consumed
                ? `<button type="button" class="gp-btn" id="gpRunConsumeBtn" style="color:#137333;border-color:#137333;">Call purchases.products.consume (发币并消耗)</button>` : ''}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
              <span style="font-size:11.5px;color:#5f6368;align-self:center;">快捷填入单号:</span>
              ${state.gpOrders.slice(0, 3).map((o) => `<button type="button" class="quick-chip mono" data-fill-verify="${escapeHtml(o.orderId)}">${escapeHtml(o.orderId)} (${o.consumed ? 'Consumed' : o.status})</button>`).join('')}
            </div>
            ${matchedOrder ? `
              <pre class="json-box">${escapeHtml(JSON.stringify({
                endpoint: `GET /androidpublisher/v3/applications/com.meyko.live/purchases/products/${matchedOrder.sku}/tokens/${matchedOrder.purchaseToken}`,
                orderId: matchedOrder.orderId,
                purchaseState: matchedOrder.status === 'Charged' ? '0 (Purchased)' : matchedOrder.status === 'Pending' ? '2 (Pending — DO NOT CREDIT)' : '1 (Canceled/Refunded)',
                consumptionState: matchedOrder.consumed ? '1 (Consumed — Safe)' : '0 (Yet to be consumed — 3-DAY AUTO-REFUND RISK!)',
                obfuscatedExternalAccountId: matchedOrder.obfuscatedAccountId,
                obfuscatedExternalProfileId: matchedOrder.internalOrderId,
                quantity: matchedOrder.quantity,
                meykoCoinsToGrant: matchedOrder.coins
              }, null, 2))}</pre>
            ` : '<div style="font-size:12.5px;color:#c5221f;">No mock order matched that Order ID / purchaseToken. Try clicking a quick chip above or simulate a new order in Order management.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  function bindGpMonetizationSetupEvents() {
    document.getElementById('gpRtdnTopicInput').addEventListener('input', (e) => { state.gpRtdnTopic = e.target.value; });
    document.getElementById('gpSaveRtdnBtn').addEventListener('click', () => showToast('RTDN Topic 配置已保存（测试模拟）'));
    document.getElementById('gpSendTestRtdnBtn').addEventListener('click', () => showToast(`已发送测试 RTDN 至 ${state.gpRtdnTopic} (200 OK)`));
    document.querySelectorAll('[data-rtdn-key]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpRtdnPayloadKey = btn.dataset.rtdnKey; renderGooglePlay(); });
    });
    document.getElementById('gpVerifyOrderInput').addEventListener('input', (e) => { state.gpVerifyInput = e.target.value; });
    document.getElementById('gpRunVerifyBtn').addEventListener('click', () => { renderGooglePlay(); showToast('已调用 purchases.products.get 验单（模拟）'); });
    document.querySelectorAll('[data-fill-verify]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpVerifyInput = btn.dataset.fillVerify; renderGooglePlay(); });
    });
    const consumeBtn = document.getElementById('gpRunConsumeBtn');
    if (consumeBtn) {
      consumeBtn.addEventListener('click', () => {
        const o = state.gpOrders.find((x) => x.orderId.toLowerCase() === state.gpVerifyInput.trim().toLowerCase() || x.purchaseToken.toLowerCase() === state.gpVerifyInput.trim().toLowerCase());
        if (o) {
          o.consumed = true;
          showToast(`已成功执行 consume：${o.orderId} 已发币 ${o.coins} Coins 并消耗（解除 3 天退款风险）`);
          renderGooglePlay();
        }
      });
    }
  }

  // ---------- Google Play Order Management & Order Simulator ----------
  function openGpSimulateOrderModal(presetSku) {
    const activeSkus = state.products.filter((p) => p.gpStatus === 'Active');
    const skuList = activeSkus.length ? activeSkus : state.products;
    const skuOpts = skuList.map((p) => `<option value="${escapeHtml(p.id)}" ${presetSku === p.id ? 'selected' : ''}>${escapeHtml(p.id)} — ${escapeHtml(p.locales['en-US'].name)} ($${Number(p.usdPrice).toFixed(2)})</option>`).join('');
    const regOpts = DATA.REGIONS.map((r) => `<option value="${r.code}">${escapeHtml(r.name)} (${r.currency})</option>`).join('');

    openModal({
      title: 'Simulate User Recharge (生成 Google Play GPA 订单号)',
      bodyHtml: `
        <div class="form-field">
          <label class="form-label">Select SKU (Product ID) *</label>
          <select class="gp-select" id="simGpSku">${skuOpts}</select>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label">MEYKO User ID (obfuscatedAccountId) *</label>
            <input type="text" class="gp-input mono" id="simGpUid" value="4350032" />
          </div>
          <div class="form-field">
            <label class="form-label">Buyer Storefront Country *</label>
            <select class="gp-select" id="simGpCountry">${regOpts}</select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label">Test Payment Instrument</label>
            <select class="gp-select" id="simGpCard">
              <option value="Charged">Test card, always approves → Charged (Unconsumed)</option>
              <option value="Pending">Slow test card / Carrier billing → Pending</option>
              <option value="Declined">Test card, always declines → Payment Failed</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">Buyer Gmail (License Tester)</label>
            <input type="email" class="gp-input mono" id="simGpEmail" value="pm.meyko.test@gmail.com" />
          </div>
        </div>
      `,
      footHtml: `
        <button type="button" class="gp-btn" id="simGpCancel">Cancel</button>
        <button type="button" class="gp-btn gp-btn-primary" id="simGpSubmit">Generate GPA Order ID</button>
      `
    });
    document.getElementById('simGpCancel').addEventListener('click', closeModal);
    document.getElementById('simGpSubmit').addEventListener('click', () => {
      const cardType = document.getElementById('simGpCard').value;
      if (cardType === 'Declined') {
        closeModal();
        showToast('模拟支付失败（BillingResponseCode.USER_CANCELED / ITEM_UNAVAILABLE），不生成订单');
        return;
      }
      const sku = document.getElementById('simGpSku').value;
      const prod = getProductById(sku) || state.products[0];
      const country = document.getElementById('simGpCountry').value;
      const reg = getRegion(country);
      const localPrice = prod.gpRegions[country] ? prod.gpRegions[country].price : prod.usdPrice;
      const uid = document.getElementById('simGpUid').value.trim() || '4350032';
      const newOrderId = `GPA.3381-${randDigits(4)}-${randDigits(4)}-${randDigits(5)}`;
      const newOrder = {
        orderId: newOrderId,
        internalOrderId: `MK_ORD_20261209_${randDigits(5)}`,
        purchaseToken: `gp_tok_${Math.random().toString(36).slice(2, 12)}_${sku}`,
        obfuscatedAccountId: `sha256_uid_${uid}`,
        date: 'Dec 9, 2026 (Just now)',
        buyerEmail: document.getElementById('simGpEmail').value.trim() || 'pm.meyko.test@gmail.com',
        meykoUid: uid,
        country,
        sku: prod.id,
        coins: prod.coins,
        productName: prod.locales['en-US'].name,
        amount: formatMoney(reg, localPrice),
        localPriceNum: localPrice,
        usdEquiv: `$${Number(prod.usdPrice).toFixed(2)}`,
        quantity: 1,
        paymentMethod: cardType === 'Pending' ? 'Slow test card (Pending)' : 'Test card, always approves',
        status: cardType,
        consumed: false,
        entitlementRevoked: false,
        voidedReason: null
      };
      state.gpOrders.unshift(newOrder);
      state.gpOrderSearch = newOrderId;
      state.gpPage = 'orders';
      closeModal();
      showToast(`已生成模拟 Google 订单号：${newOrderId}`);
      renderGooglePlay();
    });
  }

  function openGpOrderDetailModal(orderId) {
    const o = state.gpOrders.find((x) => x.orderId === orderId);
    if (!o) return;
    const reg = getRegion(o.country);
    const breakdown = calcNetProceeds(o.localPriceNum || 9.99, reg, 0.30);

    openModal({
      title: `Order Detail — ${o.orderId}`,
      wide: true,
      bodyHtml: `
        <div class="kv-grid">
          <div><div class="kv-item-label">Google Order ID (orderId)</div><div class="kv-item-val mono">${escapeHtml(o.orderId)}</div></div>
          <div><div class="kv-item-label">MEYKO Internal Order ID (obfuscatedProfileId)</div><div class="kv-item-val mono">${escapeHtml(o.internalOrderId)}</div></div>
          <div><div class="kv-item-label">MEYKO User ID / Account Hash</div><div class="kv-item-val mono">UID ${escapeHtml(o.meykoUid)} (${escapeHtml(o.obfuscatedAccountId)})</div></div>
          <div><div class="kv-item-label">Product SKU &amp; Coins</div><div class="kv-item-val mono">${escapeHtml(o.sku)} → ${Number(o.coins).toLocaleString()} Coins</div></div>
          <div style="grid-column:1 / -1;"><div class="kv-item-label">Purchase Token (For Server Verification)</div><div class="kv-item-val mono">${escapeHtml(o.purchaseToken)}</div></div>
          <div><div class="kv-item-label">Buyer Paid / VAT / Play Fee (30%)</div><div class="kv-item-val tabular-nums">${escapeHtml(o.amount)} · VAT ${formatMoney(reg, breakdown.vat)} · Fee ${formatMoney(reg, breakdown.commission)}</div></div>
          <div><div class="kv-item-label">Est. MEYKO Net Proceeds</div><div class="kv-item-val tabular-nums" style="color:#137333;">${formatMoney(reg, breakdown.net)}</div></div>
          <div><div class="kv-item-label">Order Status</div><div class="kv-item-val"><span class="gp-chip ${gpStatusClass(o.status)}">${escapeHtml(o.status)}</span></div></div>
          <div><div class="kv-item-label">Consumption State (3-Day Redline)</div><div class="kv-item-val">${o.consumed ? '<span class="gp-chip active">1 · Consumed (Safe)</span>' : '<span class="gp-chip refunded">0 · Unconsumed (Auto-refund risk!)</span>'}</div></div>
        </div>
        ${o.voidedReason ? `<div class="gp-banner warn" style="margin-bottom:0;"><div><strong>Voided / Refund Note:</strong> ${escapeHtml(o.voidedReason)}</div></div>` : ''}
      `,
      footHtml: `
        <button type="button" class="gp-btn" id="ordDetClose">Close</button>
        ${o.status === 'Pending' ? `<button type="button" class="gp-btn gp-btn-primary" id="ordDetSettle">Simulate Pending → Charged</button>` : ''}
        ${o.status === 'Charged' && !o.consumed ? `<button type="button" class="gp-btn gp-btn-primary" id="ordDetConsume">Call Consume (发币并消耗)</button>` : ''}
        ${o.status === 'Charged' ? `<button type="button" class="gp-btn gp-btn-danger" id="ordDetRefund">Issue Refund</button>` : ''}
      `
    });
    document.getElementById('ordDetClose').addEventListener('click', closeModal);
    const settleBtn = document.getElementById('ordDetSettle');
    if (settleBtn) settleBtn.addEventListener('click', () => { o.status = 'Charged'; closeModal(); showToast(`${o.orderId} 已变为 Charged，请接着执行 Consume 发币`); renderGooglePlay(); });
    const consBtn = document.getElementById('ordDetConsume');
    if (consBtn) consBtn.addEventListener('click', () => { o.consumed = true; closeModal(); showToast(`${o.orderId} 已发币 ${o.coins} Coins 并完成 Consume 消耗`); renderGooglePlay(); });
    const refBtn = document.getElementById('ordDetRefund');
    if (refBtn) refBtn.addEventListener('click', () => { closeModal(); openGpRefundModal(o); });
  }

  function openGpRefundModal(o) {
    openModal({
      title: `Issue refund — ${o.orderId}`,
      bodyHtml: `
        <p style="margin-top:0;font-size:13px;color:#3c4043;">
          Refunding <strong>${escapeHtml(o.productName)}</strong> (${escapeHtml(o.amount)}) for MEYKO UID <code>${escapeHtml(o.meykoUid)}</code>.
        </p>
        <div class="form-field">
          <label class="form-label">Select reason for refund</label>
          <select class="gp-select" id="modalRefundReason">
            <option value="Buyer remorse">Buyer remorse</option>
            <option value="Accidental purchase">Accidental purchase</option>
            <option value="Fraudulent / Friendly fraud">Fraudulent / Friendly fraud</option>
            <option value="Customer service goodwill">Customer service goodwill</option>
          </select>
        </div>
        <div class="form-field" style="background:#fce8e6;border:1px solid #f6aea9;border-radius:8px;padding:12px;">
          <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;font-size:12.5px;color:#a50e0e;">
            <input type="checkbox" id="modalRevokeEntitlement" checked style="margin-top:3px;" />
            <span><strong>Remove entitlement (Revoke)</strong> — Writes this order into Google Play <code>Voided Purchases API</code> so MEYKO backend automatically deducts coins / flags negative balance.</span>
          </label>
        </div>
      `,
      footHtml: `
        <button type="button" class="gp-btn" id="modalRefundCancel">Cancel</button>
        <button type="button" class="gp-btn gp-btn-danger" id="modalRefundConfirm">Issue refund</button>
      `
    });
    document.getElementById('modalRefundCancel').addEventListener('click', closeModal);
    document.getElementById('modalRefundConfirm').addEventListener('click', () => {
      const reason = document.getElementById('modalRefundReason').value;
      const revoke = document.getElementById('modalRevokeEntitlement').checked;
      o.status = 'Refunded';
      o.entitlementRevoked = revoke;
      o.voidedReason = revoke ? `${reason} (Revoked → Voided Purchases API)` : `${reason} (Refunded without revoking entitlement)`;
      if (revoke) {
        state.gpLastVoidedResponse = {
          voidedPurchases: [{
            kind: 'androidpublisher#voidedPurchase',
            purchaseToken: o.purchaseToken,
            orderId: o.orderId,
            voidedSource: 1,
            voidedReason: reason === 'Fraudulent / Friendly fraud' ? 7 : 1,
            meykoUid: o.meykoUid,
            expectedBackendAction: `Deduct ${o.coins} Coins; freeze account if balance < 0`
          }]
        };
      }
      closeModal();
      showToast(`订单 ${o.orderId} 已退款${revoke ? '并写入 Voided Purchases API' : ''}`);
      renderGooglePlay();
    });
  }

  function renderGpOrders() {
    const filtered = state.gpOrders.filter((o) => {
      const q = state.gpOrderSearch.trim().toLowerCase();
      const matchQ = !q || o.orderId.toLowerCase().includes(q) || o.internalOrderId.toLowerCase().includes(q) || o.buyerEmail.toLowerCase().includes(q) || o.sku.toLowerCase().includes(q) || o.meykoUid.includes(q);
      const matchS = state.gpOrderStatusFilter === 'All' || o.status === state.gpOrderStatusFilter;
      return matchQ && matchS;
    });

    const rows = filtered.map((o) => `
      <tr>
        <td>
          <a href="#" class="mono" style="font-weight:600;color:#1a73e8;text-decoration:none;" data-gp-order-detail="${escapeHtml(o.orderId)}">${escapeHtml(o.orderId)}</a>
          <div style="font-size:11px;color:#5f6368;">${escapeHtml(o.date)} · ${escapeHtml(o.internalOrderId)}</div>
        </td>
        <td>
          <div style="font-size:12.5px;">UID <span class="mono">${escapeHtml(o.meykoUid)}</span> (${escapeHtml(o.country)})</div>
          <div style="font-size:11px;color:#5f6368;">${escapeHtml(o.buyerEmail)}</div>
        </td>
        <td>
          <div style="font-weight:500;">${escapeHtml(o.productName)}</div>
          <div class="mono" style="font-size:11px;color:#5f6368;">${escapeHtml(o.sku)}</div>
        </td>
        <td class="tabular-nums"><strong>${escapeHtml(o.amount)}</strong></td>
        <td>
          <span class="gp-chip ${gpStatusClass(o.status)}">${escapeHtml(o.status)}</span>
          ${o.status === 'Charged' && !o.consumed ? '<div style="font-size:10.5px;color:#c5221f;font-weight:600;margin-top:2px;">⚠ Unconsumed</div>' : ''}
        </td>
        <td style="white-space:nowrap;">
          <button type="button" class="gp-btn gp-btn-sm" data-gp-order-detail="${escapeHtml(o.orderId)}">Inspect</button>
          ${o.status === 'Charged' && !o.consumed
            ? `<button type="button" class="gp-btn gp-btn-sm gp-btn-primary" data-gp-quick-consume="${escapeHtml(o.orderId)}">Consume</button>`
            : o.status === 'Charged'
              ? `<button type="button" class="gp-btn gp-btn-sm" data-gp-refund="${escapeHtml(o.orderId)}">Refund</button>`
              : o.status === 'Pending'
                ? `<button type="button" class="gp-btn gp-btn-sm gp-btn-primary" data-gp-settle="${escapeHtml(o.orderId)}">Mark Paid</button>`
                : ''}
        </td>
      </tr>
    `).join('');

    return `
      <div class="gp-breadcrumb">Monitor and improve &rsaquo; <strong>Order management</strong></div>
      <div class="gp-page-head">
        <div>
          <h1 class="gp-page-title">Order management (GPA 订单号检索与退款)</h1>
          <p class="gp-page-sub">Search any <code>GPA.xxxx</code> Order ID / MEYKO UID, simulate new orders, verify &amp; consume, or issue refunds.</p>
        </div>
        <button type="button" class="gp-btn gp-btn-primary" id="gpSimOrderBtn">+ Simulate New Order (生成 GPA 订单号)</button>
      </div>

      <div class="gp-card annotatable" data-spec-key="gp-order-management"
           data-spec-title="Google Play · Order management（订单号查询、Consume 与退款撤权）"
           data-spec-note="支持直接输入 GPA 订单号、内部单号、MEYKO UID 或 SKU 查单；点击 Inspect 可看完整 purchaseToken 与分成；Charged 未消耗订单须点 Consume 解除 3 天退款风险；退款勾选 Remove entitlement 写入 Voided Purchases API。">
        <div class="gp-toolbar" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" class="gp-input mono" id="gpOrderSearchInput" style="flex:1;min-width:240px;"
                   placeholder="Input GPA Order ID (e.g. GPA.3381-9420-1856-44102), MEYKO UID or SKU..." value="${escapeHtml(state.gpOrderSearch)}" />
            <select class="gp-select" id="gpOrderStatusSelect" style="max-width:155px;">
              <option value="All" ${state.gpOrderStatusFilter === 'All' ? 'selected' : ''}>All (${state.gpOrders.length})</option>
              <option value="Charged" ${state.gpOrderStatusFilter === 'Charged' ? 'selected' : ''}>Charged</option>
              <option value="Pending" ${state.gpOrderStatusFilter === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="Refunded" ${state.gpOrderStatusFilter === 'Refunded' ? 'selected' : ''}>Refunded</option>
              <option value="Chargeback" ${state.gpOrderStatusFilter === 'Chargeback' ? 'selected' : ''}>Chargeback</option>
            </select>
            ${state.gpOrderSearch ? '<button type="button" class="gp-btn gp-btn-sm" id="gpClearOrdSearch">Clear</button>' : ''}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span style="font-size:11.5px;color:#5f6368;">快捷输入测试单号:</span>
            <button type="button" class="quick-chip mono" data-gp-quick-ord="GPA.3381-9420-1856-44102">GPA.3381-9420-1856-44102 (正常)</button>
            <button type="button" class="quick-chip mono" data-gp-quick-ord="GPA.3381-8801-4120-90511">GPA.3381-8801-4120-90511 (未Consume)</button>
            <button type="button" class="quick-chip mono" data-gp-quick-ord="GPA.3381-7714-5029-88319">GPA.3381-7714-5029-88319 (Pending)</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table class="gp-table">
            <thead>
              <tr><th>Order ID &amp; Internal ID</th><th>User</th><th>SKU</th><th>Amount</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="6" style="text-align:center;padding:24px;color:#5f6368;">No matching GPA orders.</td></tr>'}</tbody>
          </table>
        </div>
        ${state.gpLastVoidedResponse ? `
          <div style="padding:12px 16px;border-top:1px solid #eceff1;background:#fafafa;">
            <div style="font-size:12px;font-weight:600;color:#c5221f;margin-bottom:6px;">Voided Purchases API Sync Preview:</div>
            <pre class="json-box">${escapeHtml(JSON.stringify(state.gpLastVoidedResponse, null, 2))}</pre>
          </div>` : ''}
      </div>
    `;
  }

  function bindGpOrdersEvents() {
    document.getElementById('gpOrderSearchInput').addEventListener('input', (e) => { state.gpOrderSearch = e.target.value; renderGooglePlay(); });
    document.getElementById('gpOrderStatusSelect').addEventListener('change', (e) => { state.gpOrderStatusFilter = e.target.value; renderGooglePlay(); });
    const clr = document.getElementById('gpClearOrdSearch');
    if (clr) clr.addEventListener('click', () => { state.gpOrderSearch = ''; renderGooglePlay(); });
    document.getElementById('gpSimOrderBtn').addEventListener('click', () => openGpSimulateOrderModal());
    document.querySelectorAll('[data-gp-quick-ord]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpOrderSearch = btn.dataset.gpQuickOrd; renderGooglePlay(); });
    });
    document.querySelectorAll('[data-gp-order-detail]').forEach((el) => {
      el.addEventListener('click', (e) => { e.preventDefault(); openGpOrderDetailModal(el.dataset.gpOrderDetail); });
    });
    document.querySelectorAll('[data-gp-quick-consume]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = state.gpOrders.find((x) => x.orderId === btn.dataset.gpQuickConsume);
        if (o) { o.consumed = true; showToast(`已对 ${o.orderId} 执行 Consume 消耗并安全发币`); renderGooglePlay(); }
      });
    });
    document.querySelectorAll('[data-gp-settle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = state.gpOrders.find((x) => x.orderId === btn.dataset.gpSettle);
        if (o) { o.status = 'Charged'; showToast(`${o.orderId} 延迟支付到账 → Charged（待执行 Consume）`); renderGooglePlay(); }
      });
    });
    document.querySelectorAll('[data-gp-refund]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = state.gpOrders.find((x) => x.orderId === btn.dataset.gpRefund);
        if (o) openGpRefundModal(o);
      });
    });
  }

  function renderGpLicenseTesting() {
    const testerRows = state.gpTesters.map((t, idx) => `
      <tr>
        <td class="mono">${escapeHtml(t.email)}</td>
        <td>${escapeHtml(t.role)}</td>
        <td>${escapeHtml(t.region)}</td>
        <td><button type="button" class="gp-btn gp-btn-sm" data-gp-del-tester="${idx}">Remove</button></td>
      </tr>
    `).join('');
    return `
      <div class="gp-breadcrumb">Setup &rsaquo; <strong>License testing &amp; API access</strong></div>
      <div class="gp-page-head"><h1 class="gp-page-title">License testing &amp; Service account</h1></div>
      <div class="annotatable" data-spec-key="gp-license-testing"
           data-spec-title="Google Play · License testing &amp; Service Account"
           data-spec-note="配置白名单测试 Gmail 与测试响应，QA 必测 Always approves / declines / Slow test card；后端用 Service Account JSON 调 Play Developer API。">
        <div class="gp-card">
          <div class="gp-card-head">
            <h2 class="gp-card-title">License testers (Free Billing Test Cards)</h2>
            <div style="display:flex;gap:8px;">
              <input type="email" class="gp-input" id="gpNewTesterEmail" placeholder="add.tester@gmail.com" style="width:210px;" />
              <button type="button" class="gp-btn gp-btn-primary gp-btn-sm" id="gpAddTesterBtn">Add tester</button>
            </div>
          </div>
          <div class="gp-card-body">
            <div class="form-grid-2" style="margin-bottom:12px;">
              <div>
                <label class="form-label">License response</label>
                <select class="gp-select" id="gpLicenseRespSelect" style="margin-top:4px;">
                  <option value="RESPOND_NORMALLY" ${state.gpLicenseResponse === 'RESPOND_NORMALLY' ? 'selected' : ''}>RESPOND_NORMALLY</option>
                  <option value="LICENSED" ${state.gpLicenseResponse === 'LICENSED' ? 'selected' : ''}>LICENSED</option>
                  <option value="NOT_LICENSED" ${state.gpLicenseResponse === 'NOT_LICENSED' ? 'selected' : ''}>NOT_LICENSED</option>
                </select>
              </div>
              <div style="background:#f8f9fa;border:1px solid #eceff1;border-radius:6px;padding:8px 10px;font-size:12px;">
                <strong>Test Cards:</strong> <code>Always approves</code> · <code>Always declines</code> · <code>Slow test card (Pending → Charged)</code>
              </div>
            </div>
            <table class="gp-table">
              <thead><tr><th>Gmail Account</th><th>Role</th><th>Storefront</th><th>Action</th></tr></thead>
              <tbody>${testerRows}</tbody>
            </table>
          </div>
        </div>
        <div class="gp-card">
          <div class="gp-card-head"><h2 class="gp-card-title">Service Account (Backend Verification Key)</h2><span class="gp-chip active">Active</span></div>
          <div class="gp-card-body">
            <div class="mono" style="padding:8px 10px;background:#f1f3f4;border-radius:4px;margin-bottom:8px;">meyko-billing-backend@meyko-prod-mock.iam.gserviceaccount.com</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="gp-chip active">View financial data</span>
              <span class="gp-chip active">Manage orders and subscriptions</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindGpLicenseTestingEvents() {
    document.getElementById('gpLicenseRespSelect').addEventListener('change', (e) => { state.gpLicenseResponse = e.target.value; showToast(`License response → ${e.target.value}`); });
    document.getElementById('gpAddTesterBtn').addEventListener('click', () => {
      const email = (document.getElementById('gpNewTesterEmail').value || '').trim();
      if (!email.includes('@')) { showToast('请输入有效测试邮箱'); return; }
      state.gpTesters.push({ email, role: 'QA Tester', region: 'Global', added: 'Dec 9, 2026' });
      renderGooglePlay();
    });
    document.querySelectorAll('[data-gp-del-tester]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpTesters.splice(Number(btn.dataset.gpDelTester), 1); renderGooglePlay(); });
    });
  }

  // ========================================================================
  // APPLE APP STORE CONNECT
  // ========================================================================
  function renderAppStore() {
    document.querySelectorAll('[data-asc-top]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ascTop === state.ascTop);
    });

    const appBar = document.getElementById('ascAppBar');
    const warnEl = document.getElementById('ascPaidAgreementWarning');
    if (appBar) appBar.style.display = state.ascTop === 'apps' ? 'flex' : 'none';
    if (warnEl) {
      warnEl.innerHTML = state.ascPaidAgreementActive
        ? '<span class="asc-status approved"><span class="asc-status-dot"></span>Paid Apps Agreement: Active</span>'
        : '<span class="asc-status missing"><span class="asc-status-dot"></span>Paid Apps Pending — StoreKit returns []!</span>';
    }

    const sidebar = document.getElementById('ascSidebar');
    const main = document.getElementById('ascMainContent');

    if (state.ascTop === 'apps') {
      sidebar.style.display = 'block';
      sidebar.innerHTML = `
        <div class="asc-side-section">Distribution</div>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'version-submission' ? 'active' : ''}" data-asc-page="version-submission">
          <span>1.0 Prepare for Submission</span>
        </button>

        <div class="asc-side-section">General</div>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'app-information' ? 'active' : ''}" data-asc-page="app-information">
          <span>App Information (ASSN V2)</span>
        </button>

        <div class="asc-side-section">Monetization</div>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'in-app-purchases' || state.ascAppPage === 'asc-iap-detail' ? 'active' : ''}" data-asc-page="in-app-purchases">
          <span>In-App Purchases (SKU)</span>
          <span class="gp-nav-badge">${state.products.length}</span>
        </button>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'subscriptions' ? 'active' : ''}" data-asc-page="subscriptions">
          <span>Subscriptions</span>
          <span class="gp-nav-badge">0</span>
        </button>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'offer-codes' ? 'active' : ''}" data-asc-page="offer-codes">
          <span>Offer Codes</span>
        </button>

        <div class="asc-side-section">Server API · Orders</div>
        <button type="button" class="asc-side-item ${state.ascAppPage === 'order-lookup' ? 'active' : ''}" data-asc-page="order-lookup">
          <span>Order ID Lookup (查单/抗辩)</span>
          <span class="gp-nav-badge">${state.ascOrders.length}</span>
        </button>
      `;
      sidebar.querySelectorAll('[data-asc-page]').forEach((btn) => {
        btn.addEventListener('click', () => { state.ascAppPage = btn.dataset.ascPage; renderAppStore(); });
      });

      if (state.ascAppPage === 'in-app-purchases') { main.innerHTML = renderAscIapList(); bindAscIapListEvents(); }
      else if (state.ascAppPage === 'asc-iap-detail') { main.innerHTML = renderAscIapDetail(); bindAscIapDetailEvents(); }
      else if (state.ascAppPage === 'order-lookup') { main.innerHTML = renderAscOrderLookup(); bindAscOrderLookupEvents(); }
      else if (state.ascAppPage === 'app-information') { main.innerHTML = renderAscAppInformation(); bindAscAppInformationEvents(); }
      else if (state.ascAppPage === 'version-submission') { main.innerHTML = renderAscVersionSubmission(); bindAscVersionSubmissionEvents(); }
      else if (state.ascAppPage === 'subscriptions') { main.innerHTML = renderAscSubscriptions(); }
      else if (state.ascAppPage === 'offer-codes') { main.innerHTML = renderAscOfferCodes(); }
    } else if (state.ascTop === 'trends') {
      sidebar.style.display = 'none';
      main.innerHTML = renderAscTrendsReports();
    } else if (state.ascTop === 'users-access') {
      sidebar.style.display = 'block';
      sidebar.innerHTML = `
        <div class="asc-side-section">Users and Access</div>
        <button type="button" class="asc-side-item ${state.ascUsersTab === 'integrations' ? 'active' : ''}" data-asc-utab="integrations"><span>Integrations · IAP Key (.p8)</span></button>
        <button type="button" class="asc-side-item ${state.ascUsersTab === 'sandbox' ? 'active' : ''}" data-asc-utab="sandbox"><span>Sandbox · Testers</span><span class="gp-nav-badge">${state.ascSandboxTesters.length}</span></button>
      `;
      sidebar.querySelectorAll('[data-asc-utab]').forEach((btn) => {
        btn.addEventListener('click', () => { state.ascUsersTab = btn.dataset.ascUtab; renderAppStore(); });
      });
      main.innerHTML = state.ascUsersTab === 'integrations' ? renderAscIntegrations() : renderAscSandbox();
      if (state.ascUsersTab === 'integrations') bindAscIntegrationsEvents();
      else bindAscSandboxEvents();
    } else if (state.ascTop === 'business') {
      sidebar.style.display = 'none';
      main.innerHTML = renderAscBusiness();
      bindAscBusinessEvents();
    }
  }

  function renderAscIapList() {
    const filtered = state.products.filter((p) => {
      const q = state.ascSearch.trim().toLowerCase();
      const matchQ = !q || p.id.toLowerCase().includes(q) || p.ascReferenceName.toLowerCase().includes(q);
      const matchS = state.ascStatusFilter === 'All' || p.ascStatus === state.ascStatusFilter;
      return matchQ && matchS;
    });

    const rows = filtered.map((p) => `
      <tr class="clickable" data-asc-edit="${escapeHtml(p.id)}">
        <td>
          <div style="font-weight:600;color:#0071e3;">${escapeHtml(p.ascReferenceName)}</div>
          <div style="font-size:11.5px;color:#6e6e73;">${escapeHtml(p.locales['en-US'].name)} · ${p.coins.toLocaleString()} Coins</div>
        </td>
        <td class="mono">${escapeHtml(p.id)}</td>
        <td>${escapeHtml(p.ascType)}</td>
        <td><span class="asc-status ${ascStatusClass(p.ascStatus)}"><span class="asc-status-dot"></span>${escapeHtml(p.ascStatus)}</span></td>
        <td class="tabular-nums" style="font-weight:600;">$${Number(p.usdPrice).toFixed(2)}</td>
        <td><button type="button" class="asc-btn" style="padding:4px 9px;font-size:12px;" data-asc-edit-btn="${escapeHtml(p.id)}">Manage</button></td>
      </tr>
    `).join('');

    return `
      <div class="asc-page-head">
        <div class="asc-title-wrap">
          <h1 class="asc-page-title">In-App Purchases (SKU 管理)</h1>
          <button type="button" class="asc-plus-btn" id="ascCreateIapBtn" title="Create an In-App Purchase">+</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="asc-btn" id="ascGoOrderLookupBtn">Order ID Lookup (查苹果订单号)</button>
          <button type="button" class="asc-btn asc-btn-primary" id="ascCreateIapTextBtn">+ Create IAP (输入 SKU)</button>
        </div>
      </div>

      ${!state.ascPaidAgreementActive ? `
        <div class="gp-banner warn" style="border-radius:12px;">
          <div><strong>Business Blocker:</strong> Paid Apps Agreement is Pending. iOS StoreKit will return an empty product list until Active!</div>
        </div>` : ''}

      <div class="asc-card annotatable" data-spec-key="asc-iap-list"
           data-spec-title="App Store Connect · In-App Purchases（消耗型 SKU 列表）"
           data-spec-note="点击「+ Create IAP (输入 SKU)」体验 Consumable 建品；点 meyko_coins_20000 可演练上传审图使 Missing Metadata 变为 Ready to Submit 并提审过审。">
        <div class="gp-toolbar">
          <input type="text" class="asc-input" id="ascSearchInput" style="max-width:250px;" placeholder="Filter Reference Name or SKU..." value="${escapeHtml(state.ascSearch)}" />
          <select class="asc-select" id="ascStatusSelect" style="max-width:170px;">
            <option value="All" ${state.ascStatusFilter === 'All' ? 'selected' : ''}>All Statuses (${state.products.length})</option>
            <option value="Approved" ${state.ascStatusFilter === 'Approved' ? 'selected' : ''}>Approved</option>
            <option value="Ready to Submit" ${state.ascStatusFilter === 'Ready to Submit' ? 'selected' : ''}>Ready to Submit</option>
            <option value="Waiting for Review" ${state.ascStatusFilter === 'Waiting for Review' ? 'selected' : ''}>Waiting for Review</option>
            <option value="Missing Metadata" ${state.ascStatusFilter === 'Missing Metadata' ? 'selected' : ''}>Missing Metadata</option>
          </select>
        </div>
        <div style="overflow-x:auto;">
          <table class="asc-table">
            <thead><tr><th>Reference Name</th><th>Product ID (SKU)</th><th>Type</th><th>Status</th><th>USD</th><th>Action</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function openAscCreateModal() {
    openModal({
      title: 'Create an In-App Purchase (输入 iOS SKU)',
      bodyHtml: `
        <div class="form-field">
          <div class="form-label" style="margin-bottom:6px;">Type * <span style="font-weight:400;color:#6e6e73;">(Locked permanently after creation)</span></div>
          <label class="radio-card selected" id="ascTypeCardCons">
            <input type="radio" name="ascNewType" value="Consumable" checked style="margin-top:3px;" />
            <div><div style="font-weight:600;">Consumable (消耗型 — 金币充值必选)</div>
            <div style="font-size:12px;color:#6e6e73;">Can be purchased repeatedly. Family Sharing is NOT available.</div></div>
          </label>
          <label class="radio-card" id="ascTypeCardNon">
            <input type="radio" name="ascNewType" value="Non-Consumable" style="margin-top:3px;" />
            <div><div style="font-weight:600;">Non-Consumable (非消耗型 — 禁用于金币)</div>
            <div style="font-size:12px;color:#6e6e73;">Purchased once permanently per Apple ID.</div></div>
          </label>
        </div>
        <div class="form-field">
          <div class="form-label-row"><label class="form-label">Reference Name *</label><span class="char-counter" id="ascNewRefCount">0 / 64</span></div>
          <input type="text" class="asc-input" id="ascNewRefName" maxlength="64" placeholder="e.g. MEYKO 300 Coins Pack" />
        </div>
        <div class="form-grid-2">
          <div class="form-field">
            <div class="form-label-row"><label class="form-label">Product ID (SKU) *</label><span class="char-counter" id="ascNewIdCount">0 / 100</span></div>
            <input type="text" class="asc-input mono" id="ascNewProdId" maxlength="100" placeholder="e.g. meyko_coins_300" />
          </div>
          <div class="form-field">
            <label class="form-label">MEYKO Coins &amp; USD Base</label>
            <div style="display:flex;gap:6px;margin-top:5px;">
              <input type="number" class="asc-input tabular-nums" id="ascNewCoins" value="300" placeholder="Coins" />
              <select class="asc-select tabular-nums" id="ascNewUsd">${DATA.APPLE_PRICE_POINTS.map((pt) => `<option value="${pt}" ${pt === 2.99 ? 'selected' : ''}>$${pt.toFixed(2)}</option>`).join('')}</select>
            </div>
          </div>
        </div>
        <div style="font-size:12px;color:#0071e3;background:#e8f3ff;padding:8px 10px;border-radius:8px;">
          提示：Product ID 建议与 Google Play 保持完全一致（小写 + 下划线），创建后自动同步至双端测试清单。
        </div>
      `,
      footHtml: `<button type="button" class="asc-btn" id="ascModalCancel">Cancel</button><button type="button" class="asc-btn asc-btn-primary" id="ascModalCreate">Create &amp; Configure</button>`
    });
    const refInp = document.getElementById('ascNewRefName');
    const idInp = document.getElementById('ascNewProdId');
    refInp.addEventListener('input', () => { document.getElementById('ascNewRefCount').textContent = `${refInp.value.length} / 64`; });
    idInp.addEventListener('input', () => { document.getElementById('ascNewIdCount').textContent = `${idInp.value.length} / 100`; });
    document.querySelectorAll('input[name="ascNewType"]').forEach((r) => {
      r.addEventListener('change', () => {
        document.getElementById('ascTypeCardCons').classList.toggle('selected', r.value === 'Consumable' && r.checked);
        document.getElementById('ascTypeCardNon').classList.toggle('selected', r.value === 'Non-Consumable' && r.checked);
      });
    });
    document.getElementById('ascModalCancel').addEventListener('click', closeModal);
    document.getElementById('ascModalCreate').addEventListener('click', () => {
      const refName = refInp.value.trim();
      const prodId = idInp.value.trim();
      const type = document.querySelector('input[name="ascNewType"]:checked').value;
      const coins = Math.max(1, Number(document.getElementById('ascNewCoins').value) || 300);
      const usd = Number(document.getElementById('ascNewUsd').value) || 2.99;
      if (!refName || !prodId) { showToast('Reference Name 和 Product ID 为必填项'); return; }
      if (!/^[a-zA-Z0-9._]{2,100}$/.test(prodId)) { showToast('Product ID 仅支持字母、数字、下划线和点'); return; }
      if (getProductById(prodId)) { showToast('该 Product ID 已存在（不可复用）'); return; }
      state.products.push({
        id: prodId,
        coins,
        usdPrice: usd,
        gpStatus: 'Draft',
        gpMultiQuantity: false,
        gpTaxCategory: 'Digital content — Virtual currency',
        gpPricingTemplate: 'None',
        gpUpdated: 'Dec 9, 2026',
        ascAppleId: String(6791000010 + state.products.length),
        ascReferenceName: refName,
        ascType: type,
        ascStatus: 'Missing Metadata',
        ascHasScreenshot: false,
        ascReviewNotes: '',
        ascTaxCategory: 'App Store Software',
        locales: {
          'en-US': { name: `${coins.toLocaleString()} Coins`, desc: `Top up ${coins.toLocaleString()} MEYKO Coins.` },
          'tr-TR': { name: `${coins.toLocaleString()} Altın`, desc: `MEYKO için ${coins.toLocaleString()} Altın.` },
          'ar': { name: `${coins.toLocaleString()} عملة`, desc: `اشحن ${coins.toLocaleString()} عملة MEYKO.` }
        },
        gpRegions: DATA.buildRegionalPrices(usd),
        ascRegions: DATA.buildRegionalPrices(usd)
      });
      state.ascEditingId = prodId;
      state.ascAppPage = 'asc-iap-detail';
      closeModal();
      showToast(`已创建 iOS SKU: ${prodId}（当前 Missing Metadata，请补齐审图）`);
      renderAppStore();
    });
  }

  function bindAscIapListEvents() {
    document.getElementById('ascSearchInput').addEventListener('input', (e) => { state.ascSearch = e.target.value; renderAppStore(); });
    document.getElementById('ascStatusSelect').addEventListener('change', (e) => { state.ascStatusFilter = e.target.value; renderAppStore(); });
    document.getElementById('ascCreateIapBtn').addEventListener('click', openAscCreateModal);
    document.getElementById('ascCreateIapTextBtn').addEventListener('click', openAscCreateModal);
    document.getElementById('ascGoOrderLookupBtn').addEventListener('click', () => { state.ascAppPage = 'order-lookup'; renderAppStore(); });
    document.querySelectorAll('[data-asc-edit], [data-asc-edit-btn]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        state.ascEditingId = el.dataset.ascEdit || el.dataset.ascEditBtn;
        state.ascEditLocale = 'en-US';
        state.ascAppPage = 'asc-iap-detail';
        renderAppStore();
      });
    });
  }

  function renderAscIapDetail() {
    const p = getProductById(state.ascEditingId) || state.products[0];
    state.ascEditingId = p.id;
    const loc = p.locales[state.ascEditLocale] || { name: '', desc: '' };
    const isRtl = state.ascEditLocale === 'ar';
    const nameLen = loc.name.length;
    const descLen = loc.desc.length;
    const enabledCount = Object.values(p.ascRegions).filter((x) => x.available).length;
    const canSubmit = p.ascHasScreenshot && p.locales['en-US'].name.trim() && p.locales['en-US'].desc.trim() && nameLen <= 30 && descLen <= 45;

    const pricePointOpts = DATA.APPLE_PRICE_POINTS.map((pt) =>
      `<option value="${pt}" ${Number(p.usdPrice) === pt ? 'selected' : ''}>$${pt.toFixed(2)} USD</option>`
    ).join('');

    const priceRows = DATA.REGIONS.map((r) => {
      const rp = p.ascRegions[r.code] || { price: DATA.roundLocalPrice(p.usdPrice, r), overridden: false, available: true };
      const calc = calcNetProceeds(rp.price, r, state.ascCommissionRate);
      return `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong> <span class="mono" style="color:#6e6e73;">(${r.currency})</span></td>
          <td class="tabular-nums">
            <div style="display:flex;align-items:center;gap:5px;">
              <input type="number" step="0.01" class="asc-input tabular-nums" style="width:94px;padding:4px 7px;" data-asc-reg-price="${r.code}" value="${Number(rp.price).toFixed(2)}" />
              ${rp.overridden ? '<span class="gp-chip draft">Manual</span>' : '<span class="gp-chip inactive">Eq.</span>'}
            </div>
          </td>
          <td class="tabular-nums" style="font-size:12px;color:#6e6e73;">${formatMoney(r, calc.vat)} (${Math.round(r.vatRate * 100)}%)</td>
          <td class="tabular-nums" style="font-size:12px;color:#6e6e73;">-${formatMoney(r, calc.commission)}</td>
          <td class="tabular-nums" style="font-weight:600;color:#1d7a36;">${formatMoney(r, calc.net)}</td>
        </tr>`;
    }).join('');

    return `
      <div style="margin-bottom:8px;">
        <button type="button" class="asc-btn" id="ascBackToListBtn" style="border:none;padding:4px 0;background:transparent;">&lsaquo; In-App Purchases</button>
      </div>
      <div class="asc-page-head">
        <div class="asc-title-wrap">
          <h1 class="asc-page-title">${escapeHtml(p.ascReferenceName)}</h1>
          <span class="asc-status ${ascStatusClass(p.ascStatus)}"><span class="asc-status-dot"></span>${escapeHtml(p.ascStatus)}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="asc-btn" id="ascSimPurchaseThisBtn">Simulate iOS Order</button>
          <button type="button" class="asc-btn" id="ascSaveDetailBtn">Save</button>
          ${p.ascStatus === 'Waiting for Review'
            ? '<button type="button" class="asc-btn asc-btn-primary" id="ascSimApproveBtn">Simulate Apple Approve</button>'
            : `<button type="button" class="asc-btn asc-btn-primary" id="ascSubmitReviewBtn" ${!canSubmit || p.ascStatus === 'Approved' ? 'disabled' : ''}>Submit for Review</button>`}
        </div>
      </div>

      <div class="annotatable" data-spec-key="asc-iap-detail"
           data-spec-title="App Store Connect · IAP 详情、900 档定价与多语审图"
           data-spec-note="Consumable 不支持 Family Sharing；可设可用国家/地区、900 档价格与 15%/30% 分成测算；Display Name ≤30 / Desc ≤45；上传审图后由 Missing Metadata → Ready to Submit → Waiting for Review → Approved。">
        <div class="asc-card">
          <div class="asc-card-head">
            <h2 class="asc-card-title">General Information &amp; Availability</h2>
            <button type="button" class="asc-btn" id="ascAvailModalBtn" style="padding:4px 10px;font-size:12px;">Set Up Availability (${enabledCount}/${DATA.REGIONS.length} Key Markets)</button>
          </div>
          <div class="asc-card-body">
            <div class="form-grid-2">
              <div class="form-field">
                <div class="form-label-row"><label class="form-label">Reference Name</label><span class="char-counter">${p.ascReferenceName.length} / 64</span></div>
                <input type="text" class="asc-input" id="ascRefNameInput" maxlength="64" value="${escapeHtml(p.ascReferenceName)}" />
              </div>
              <div class="form-field">
                <label class="form-label">Product ID (SKU) &amp; Apple ID</label>
                <div style="display:flex;gap:8px;margin-top:5px;">
                  <input type="text" class="asc-input mono" value="${escapeHtml(p.id)}" readonly />
                  <input type="text" class="asc-input mono" value="ID: ${escapeHtml(p.ascAppleId)}" readonly style="max-width:140px;" />
                </div>
              </div>
            </div>
            <div style="font-size:12.5px;color:#6e6e73;">
              Type: <strong>${escapeHtml(p.ascType)}</strong> · Family Sharing: <strong>Not Available</strong> · Tax Category: <strong>${escapeHtml(p.ascTaxCategory)}</strong>
            </div>
          </div>
        </div>

        <div class="asc-card">
          <div class="asc-card-head">
            <h2 class="asc-card-title">Price Schedule (900 Apple Price Points)</h2>
            <select class="asc-select" id="ascCommissionSelect" style="width:220px;padding:4px 8px;">
              <option value="0.30" ${state.ascCommissionRate === 0.30 ? 'selected' : ''}>Standard Commission (30%)</option>
              <option value="0.15" ${state.ascCommissionRate === 0.15 ? 'selected' : ''}>Small Business Program (15%)</option>
            </select>
          </div>
          <div class="asc-card-body">
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px;">
              <select class="asc-select tabular-nums" id="ascBasePriceSelect" style="max-width:170px;">${pricePointOpts}</select>
              <button type="button" class="asc-btn" id="ascEqualizeBtn">Equalize Prices</button>
              <span style="font-size:12.5px;color:#1d1d1f;font-weight:600;" class="tabular-nums">
                Yield: ${Math.floor(p.coins / p.usdPrice).toLocaleString()} Coins / $1 (Floor)
              </span>
            </div>
            <div style="overflow-x:auto;border:1px solid #e8e8ed;border-radius:10px;">
              <table class="asc-table">
                <thead><tr><th>Storefront</th><th>Customer Price</th><th>VAT / KDV</th><th>Apple Fee</th><th>Net Proceeds</th></tr></thead>
                <tbody>${priceRows}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="asc-card">
          <div class="asc-card-head">
            <h2 class="asc-card-title">App Store Localization (Name ≤30 · Desc ≤45)</h2>
          </div>
          <div class="asc-card-body">
            <div class="lang-tabs">
              <button type="button" class="lang-tab ${state.ascEditLocale === 'en-US' ? 'active' : ''}" data-asc-locale="en-US">English (U.S.)</button>
              <button type="button" class="lang-tab ${state.ascEditLocale === 'tr-TR' ? 'active' : ''}" data-asc-locale="tr-TR">Turkish</button>
              <button type="button" class="lang-tab ${state.ascEditLocale === 'ar' ? 'active' : ''}" data-asc-locale="ar">Arabic (RTL)</button>
            </div>
            <div class="form-grid-2">
              <div class="form-field" style="margin-bottom:0;">
                <div class="form-label-row"><label class="form-label">Display Name *</label><span class="char-counter ${nameLen > 30 ? 'err' : ''}">${nameLen} / 30</span></div>
                <input type="text" class="asc-input ${isRtl ? 'rtl-input' : ''}" id="ascLocName" value="${escapeHtml(loc.name)}" />
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <div class="form-label-row"><label class="form-label">Description *</label><span class="char-counter ${descLen > 45 ? 'err' : ''}">${descLen} / 45</span></div>
                <input type="text" class="asc-input ${isRtl ? 'rtl-input' : ''}" id="ascLocDesc" value="${escapeHtml(loc.desc)}" />
              </div>
            </div>
          </div>
        </div>

        <div class="asc-card">
          <div class="asc-card-head"><h2 class="asc-card-title">Review Information</h2></div>
          <div class="asc-card-body">
            <div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start;">
              <div class="asc-screenshot-box">
                ${p.ascHasScreenshot ? `
                  <div class="asc-screenshot-mock">
                    <div style="display:flex;justify-content:space-between;opacity:0.85;"><span>MEYKO Wallet</span><span>1,240</span></div>
                    <div class="asc-screenshot-grid">
                      <div class="asc-screenshot-tile">100<br/>$0.99</div>
                      <div class="asc-screenshot-tile selected"><strong>${p.coins.toLocaleString()}</strong><br/>$${Number(p.usdPrice).toFixed(2)}</div>
                    </div>
                    <div style="margin-top:8px;background:#0071e3;text-align:center;border-radius:6px;padding:4px;font-weight:600;">Recharge</div>
                  </div>
                  <button type="button" class="asc-btn" id="ascToggleShotBtn" style="font-size:12px;color:#d93025;">Remove Screenshot</button>
                ` : `
                  <div style="font-size:12px;color:#d93025;font-weight:600;">Missing Screenshot</div>
                  <button type="button" class="asc-btn asc-btn-primary" id="ascToggleShotBtn" style="font-size:12px;">Upload Mock Screenshot</button>
                `}
              </div>
              <div style="flex:1;min-width:240px;">
                <div class="form-label-row"><label class="form-label">Review Notes</label><span class="char-counter">${(p.ascReviewNotes || '').length} / 4000</span></div>
                <textarea class="asc-textarea" id="ascReviewNotes" rows="7" placeholder="Provide demo account &amp; steps to open MEYKO Wallet...">${escapeHtml(p.ascReviewNotes || '')}</textarea>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindAscIapDetailEvents() {
    const p = getProductById(state.ascEditingId);
    if (!p) return;
    const recomputeStatus = () => {
      if (p.ascStatus === 'Approved' || p.ascStatus === 'Waiting for Review') return;
      const valid = p.ascHasScreenshot && p.locales['en-US'].name.trim() && p.locales['en-US'].desc.trim()
        && p.locales['en-US'].name.length <= 30 && p.locales['en-US'].desc.length <= 45;
      p.ascStatus = valid ? 'Ready to Submit' : 'Missing Metadata';
    };

    document.getElementById('ascBackToListBtn').addEventListener('click', () => { state.ascAppPage = 'in-app-purchases'; renderAppStore(); });
    document.getElementById('ascSimPurchaseThisBtn').addEventListener('click', () => openAscSimulateOrderModal(p.id));
    document.getElementById('ascAvailModalBtn').addEventListener('click', () => {
      openModal({
        title: `Availability — ${p.id}`,
        bodyHtml: DATA.REGIONS.map((r) => `
          <label style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid #f1f5f9;">
            <span><strong>${escapeHtml(r.name)}</strong> (${r.currency})</span>
            <input type="checkbox" data-modal-asc-avail="${r.code}" ${p.ascRegions[r.code].available ? 'checked' : ''} />
          </label>
        `).join(''),
        footHtml: `<button type="button" class="asc-btn asc-btn-primary" id="availDoneBtn">Done</button>`
      });
      document.querySelectorAll('[data-modal-asc-avail]').forEach((chk) => {
        chk.addEventListener('change', (e) => { p.ascRegions[chk.dataset.modalAscAvail].available = e.target.checked; });
      });
      document.getElementById('availDoneBtn').addEventListener('click', () => { closeModal(); renderAppStore(); });
    });

    document.getElementById('ascRefNameInput').addEventListener('input', (e) => { p.ascReferenceName = e.target.value; });
    document.getElementById('ascCommissionSelect').addEventListener('change', (e) => { state.ascCommissionRate = Number(e.target.value); renderAppStore(); });
    document.getElementById('ascBasePriceSelect').addEventListener('change', (e) => {
      p.usdPrice = Number(e.target.value);
      p.ascRegions = DATA.buildRegionalPrices(p.usdPrice);
      renderAppStore();
    });
    document.getElementById('ascEqualizeBtn').addEventListener('click', () => { p.ascRegions = DATA.buildRegionalPrices(p.usdPrice); showToast('已恢复苹果自动均价'); renderAppStore(); });
    document.querySelectorAll('[data-asc-reg-price]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const code = inp.dataset.ascRegPrice;
        p.ascRegions[code].price = Math.max(0.01, Number(e.target.value) || 0.99);
        p.ascRegions[code].overridden = true;
        renderAppStore();
      });
    });
    document.querySelectorAll('[data-asc-locale]').forEach((btn) => {
      btn.addEventListener('click', () => { state.ascEditLocale = btn.dataset.ascLocale; renderAppStore(); });
    });
    document.getElementById('ascLocName').addEventListener('input', (e) => { p.locales[state.ascEditLocale].name = e.target.value; recomputeStatus(); renderAppStore(); });
    document.getElementById('ascLocDesc').addEventListener('input', (e) => { p.locales[state.ascEditLocale].desc = e.target.value; recomputeStatus(); renderAppStore(); });
    document.getElementById('ascReviewNotes').addEventListener('input', (e) => { p.ascReviewNotes = e.target.value; });
    document.getElementById('ascToggleShotBtn').addEventListener('click', () => {
      p.ascHasScreenshot = !p.ascHasScreenshot;
      if (!p.ascHasScreenshot && p.ascStatus === 'Ready to Submit') p.ascStatus = 'Missing Metadata';
      recomputeStatus();
      showToast(p.ascHasScreenshot ? '已上传审图 → Ready to Submit' : '已移除审图 → Missing Metadata');
      renderAppStore();
    });
    document.getElementById('ascSaveDetailBtn').addEventListener('click', () => { recomputeStatus(); showToast(`已保存 ${p.id}（${p.ascStatus}）`); renderAppStore(); });
    const subBtn = document.getElementById('ascSubmitReviewBtn');
    if (subBtn) subBtn.addEventListener('click', () => { p.ascStatus = 'Waiting for Review'; showToast(`${p.id} 已提审（Waiting for Review）`); renderAppStore(); });
    const appBtn = document.getElementById('ascSimApproveBtn');
    if (appBtn) appBtn.addEventListener('click', () => { p.ascStatus = 'Approved'; showToast(`${p.id} 已模拟通过苹果审核（Approved）！`); renderAppStore(); });
  }

  // ---------- Apple Order ID & Transaction Lookup + 12h Refund Defense ----------
  function openAscSimulateOrderModal(presetSku) {
    const skuOpts = state.products.map((p) => `<option value="${escapeHtml(p.id)}" ${presetSku === p.id ? 'selected' : ''}>${escapeHtml(p.id)} — ${escapeHtml(p.locales['en-US'].name)} ($${Number(p.usdPrice).toFixed(2)})</option>`).join('');
    const regOpts = DATA.REGIONS.map((r) => `<option value="${r.code}">${escapeHtml(r.name)} (${r.currency})</option>`).join('');
    openModal({
      title: 'Simulate iOS StoreKit 2 Purchase (生成 Apple 订单号)',
      bodyHtml: `
        <div class="form-field"><label class="form-label">Select IAP SKU *</label><select class="asc-select" id="simAscSku">${skuOpts}</select></div>
        <div class="form-grid-2">
          <div class="form-field"><label class="form-label">MEYKO User ID (appAccountToken) *</label><input type="text" class="asc-input mono" id="simAscUid" value="4350032" /></div>
          <div class="form-field"><label class="form-label">App Store Storefront *</label><select class="asc-select" id="simAscCountry">${regOpts}</select></div>
        </div>
        <div class="form-field"><label class="form-label">Sandbox Account</label><input type="text" class="asc-input mono" id="simAscEmail" value="sandbox_sa@meyko.mock" /></div>
      `,
      footHtml: `<button type="button" class="asc-btn" id="simAscCancel">Cancel</button><button type="button" class="asc-btn asc-btn-primary" id="simAscCreate">Generate Apple Order ID</button>`
    });
    document.getElementById('simAscCancel').addEventListener('click', closeModal);
    document.getElementById('simAscCreate').addEventListener('click', () => {
      const sku = document.getElementById('simAscSku').value;
      const prod = getProductById(sku) || state.products[0];
      const country = document.getElementById('simAscCountry').value;
      const reg = getRegion(country);
      const price = prod.ascRegions[country] ? prod.ascRegions[country].price : prod.usdPrice;
      const uid = document.getElementById('simAscUid').value.trim() || '4350032';
      const orderId = randAppleOrderId();
      const txId = '2000000984' + randDigits(6);
      const newOrd = {
        orderId,
        transactionId: txId,
        originalTransactionId: txId,
        appAccountToken: `a4f1c902-${uid.slice(0, 4)}-4099-9001-meyko${uid.padStart(7, '0')}`,
        internalOrderId: `MK_IOS_20261209_${randDigits(5)}`,
        meykoUid: uid,
        sandboxEmail: document.getElementById('simAscEmail').value.trim() || 'sandbox_sa@meyko.mock',
        country,
        currency: reg.currency,
        priceMilliunits: Math.round(price * 1000),
        priceDisplay: formatMoney(reg, price),
        usdEquiv: `$${Number(prod.usdPrice).toFixed(2)}`,
        sku: prod.id,
        coins: prod.coins,
        productName: prod.locales['en-US'].name,
        environment: 'Sandbox',
        purchaseDate: 'Dec 9, 2026 (Just now)',
        status: 'Completed',
        coinsConsumedPercent: 100,
        consumptionReply: null,
        revocationReason: null
      };
      state.ascOrders.unshift(newOrd);
      state.ascOrderQuery = orderId;
      state.ascSelectedOrderId = orderId;
      state.ascTop = 'apps';
      state.ascAppPage = 'order-lookup';
      closeModal();
      showToast(`已生成模拟 Apple 订单号：${orderId}（transactionId: ${txId}）`);
      renderAppStore();
    });
  }

  function openAscConsumptionModal(o) {
    openModal({
      title: `Send Consumption Information (12h 防恶意退款抗辩) — ${o.orderId}`,
      wide: true,
      bodyHtml: `
        <p style="margin-top:0;font-size:12.5px;color:#6e6e73;">
          Endpoint: <code>PUT /inApps/v1/transactions/consumption/${escapeHtml(o.transactionId)}</code><br/>
          Apple sent a <code>CONSUMPTION_REQUEST</code>. Tell Apple how much of the ${o.coins.toLocaleString()} Coins the user already consumed so Apple can decline fraudulent refunds!
        </p>
        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label">consumptionStatus *</label>
            <select class="asc-select" id="consStatusSel">
              <option value="3 (FULLY_CONSUMED)">3 — FULLY_CONSUMED (金币已 100% 送礼消耗)</option>
              <option value="2 (PARTIALLY_CONSUMED)">2 — PARTIALLY_CONSUMED (已消耗部分金币)</option>
              <option value="1 (NOT_CONSUMED)">1 — NOT_CONSUMED (尚未消费)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">refundPreference *</label>
            <select class="asc-select" id="consPrefSel">
              <option value="2 (DECLINE)">2 — DECLINE (建议苹果拒绝退款)</option>
              <option value="1 (GRANT_FULL)">1 — GRANT_FULL (同意全额退)</option>
              <option value="3 (GRANT_PRORATED)">3 — GRANT_PRORATED (按未消费比例退)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">accountTenure (账号注册时长)</label>
            <select class="asc-select" id="consTenureSel">
              <option value="4 (30-90 days)">4 — 30–90 days</option>
              <option value="5 (90-180 days)">5 — 90–180 days</option>
              <option value="1 (0-3 days)">1 — 0–3 days (高危新号)</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">lifetimeDollarsPurchased</label>
            <select class="asc-select" id="consLtvSel">
              <option value="5 ($500-$999.99)">5 — $500–$999.99</option>
              <option value="3 ($50-$99.99)">3 — $50–$99.99</option>
              <option value="1 ($0.01-$49.99)">1 — $0.01–$49.99</option>
            </select>
          </div>
        </div>
      `,
      footHtml: `<button type="button" class="asc-btn" id="consCancel">Cancel</button><button type="button" class="asc-btn asc-btn-primary" id="consSubmit">Submit Consumption Info to Apple</button>`
    });
    document.getElementById('consCancel').addEventListener('click', closeModal);
    document.getElementById('consSubmit').addEventListener('click', () => {
      o.status = 'Consumption Sent';
      o.consumptionReply = {
        customerConsented: true,
        consumptionStatus: document.getElementById('consStatusSel').value,
        refundPreference: document.getElementById('consPrefSel').value,
        accountTenure: document.getElementById('consTenureSel').value,
        lifetimeDollarsPurchased: document.getElementById('consLtvSel').value,
        submittedAt: 'Dec 9, 2026 (Within 12h window)'
      };
      closeModal();
      showToast(`已成功向 Apple 提交 12 小时消费抗辩数据（${o.orderId}）`);
      renderAppStore();
    });
  }

  function renderAscOrderLookup() {
    const q = state.ascOrderQuery.trim().toLowerCase();
    const matched = state.ascOrders.find((o) =>
      o.orderId.toLowerCase() === q || o.transactionId === q || o.meykoUid === q || o.internalOrderId.toLowerCase() === q
    ) || state.ascOrders.find((o) => o.orderId === state.ascSelectedOrderId) || state.ascOrders[0];

    const listRows = state.ascOrders.map((o) => `
      <tr class="clickable" data-asc-pick-ord="${escapeHtml(o.orderId)}" style="${matched && matched.orderId === o.orderId ? 'background:#e8f3ff;' : ''}">
        <td class="mono" style="font-weight:600;color:#0071e3;">${escapeHtml(o.orderId)}</td>
        <td class="mono" style="font-size:11.5px;">${escapeHtml(o.transactionId)}</td>
        <td class="mono">UID ${escapeHtml(o.meykoUid)}</td>
        <td>${escapeHtml(o.sku)}</td>
        <td class="tabular-nums"><strong>${escapeHtml(o.priceDisplay)}</strong></td>
        <td><span class="asc-status ${ascStatusClass(o.status)}"><span class="asc-status-dot"></span>${escapeHtml(o.status)}</span></td>
      </tr>
    `).join('');

    return `
      <div class="asc-page-head">
        <div>
          <h1 class="asc-page-title">Order ID &amp; Transaction Lookup</h1>
          <p style="margin:4px 0 0;font-size:13px;color:#6e6e73;">App Store Server API (<code>GET /inApps/v1/lookup/{orderId}</code>) &amp; 12-Hour Refund Consumption Defense.</p>
        </div>
        <button type="button" class="asc-btn asc-btn-primary" id="ascSimNewOrderBtn">+ Simulate iOS Purchase (生成 Apple 订单号)</button>
      </div>

      <div class="gp-banner" style="border-radius:12px;">
        <div style="font-weight:700;">i</div>
        <div>
          <strong>Real Apple Privacy Rule:</strong> Unlike Google Play Console, Apple's web UI does <strong>not</strong> show a list of individual user orders. Customer support obtains the 10-character <strong>Apple Order ID</strong> (e.g. <code>MH7K9Q2P1X</code>) from the user's Apple receipt email and queries Apple's <strong>Look Up Order ID API</strong> via MEYKO's backend!
        </div>
      </div>

      <div class="annotatable" data-spec-key="asc-order-lookup"
           data-spec-title="App Store Connect · Apple 订单号查询与 12h 退款抗辩"
           data-spec-note="苹果网页后台不展示单笔用户订单，客服需让用户提供收据邮件中的 10 位 Order ID（如 MH7K9Q2P1X），通过 MEYKO 后台调 App Store Server API 查 transactionId 与 appAccountToken，并在收到 CONSUMPTION_REQUEST 后 12 小时内回传消费数据反驳恶意退款。">
        <div class="asc-card">
          <div class="asc-card-head"><h2 class="asc-card-title">1. Input Apple Order ID / Transaction ID / MEYKO UID</h2></div>
          <div class="asc-card-body">
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
              <input type="text" class="asc-input mono" id="ascOrdQueryInput" style="flex:1;min-width:240px;"
                     placeholder="Input 10-char Apple Order ID (e.g. MJ4R8T6V2W) or transactionId..." value="${escapeHtml(state.ascOrderQuery)}" />
              <button type="button" class="asc-btn asc-btn-primary" id="ascOrdLookupBtn">Look Up Order ID</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
              <span style="font-size:11.5px;color:#6e6e73;align-self:center;">快捷填入测试单号:</span>
              ${state.ascOrders.map((o) => `<button type="button" class="quick-chip mono" data-asc-fill-ord="${escapeHtml(o.orderId)}">${escapeHtml(o.orderId)} (${escapeHtml(o.status)})</button>`).join('')}
            </div>

            ${matched ? `
              <div class="kv-grid">
                <div><div class="kv-item-label">Apple Receipt Order ID</div><div class="kv-item-val mono">${escapeHtml(matched.orderId)}</div></div>
                <div><div class="kv-item-label">StoreKit 2 transactionId</div><div class="kv-item-val mono">${escapeHtml(matched.transactionId)}</div></div>
                <div><div class="kv-item-label">appAccountToken (UUID → MEYKO UID)</div><div class="kv-item-val mono">${escapeHtml(matched.appAccountToken)}</div></div>
                <div><div class="kv-item-label">MEYKO User &amp; Internal Order</div><div class="kv-item-val mono">UID ${escapeHtml(matched.meykoUid)} · ${escapeHtml(matched.internalOrderId)}</div></div>
                <div><div class="kv-item-label">Product SKU &amp; Amount (Milliunits)</div><div class="kv-item-val mono">${escapeHtml(matched.sku)} · ${escapeHtml(matched.priceDisplay)} (price: ${matched.priceMilliunits})</div></div>
                <div><div class="kv-item-label">Status &amp; Environment</div><div class="kv-item-val"><span class="asc-status ${ascStatusClass(matched.status)}"><span class="asc-status-dot"></span>${escapeHtml(matched.status)}</span> · ${escapeHtml(matched.environment)}</div></div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
                ${matched.status === 'Completed' ? `<button type="button" class="asc-btn" id="ascTriggerConsReqBtn">1. Simulate User Refund Request (触发 CONSUMPTION_REQUEST)</button>` : ''}
                ${matched.status === 'Consumption Requested' ? `<button type="button" class="asc-btn asc-btn-primary" id="ascReplyConsBtn">2. Reply Consumption Info (12小时内提交防退款抗辩)</button>` : ''}
                ${matched.status !== 'Refunded' ? `<button type="button" class="asc-btn" id="ascSimRefundBtn" style="color:#d93025;">3. Simulate Apple Approves REFUND</button>` : ''}
              </div>
              ${matched.consumptionReply ? `<div style="margin-bottom:10px;"><div style="font-size:12px;font-weight:600;color:#1d7a36;margin-bottom:4px;">Submitted Consumption Defense Payload:</div><pre class="json-box">${escapeHtml(JSON.stringify(matched.consumptionReply, null, 2))}</pre></div>` : ''}
              ${matched.revocationReason ? `<div class="gp-banner warn" style="margin-bottom:0;"><div><strong>REFUND Event Received:</strong> ${escapeHtml(matched.revocationReason)}</div></div>` : ''}
            ` : ''}
          </div>
        </div>

        <div class="asc-card">
          <div class="asc-card-head"><h2 class="asc-card-title">2. Sandbox Test Orders History (Click any row to inspect)</h2></div>
          <div style="overflow-x:auto;">
            <table class="asc-table">
              <thead><tr><th>Apple Order ID</th><th>transactionId</th><th>MEYKO UID</th><th>SKU</th><th>Price</th><th>Status</th></tr></thead>
              <tbody>${listRows}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function bindAscOrderLookupEvents() {
    document.getElementById('ascSimNewOrderBtn').addEventListener('click', () => openAscSimulateOrderModal());
    document.getElementById('ascOrdQueryInput').addEventListener('input', (e) => { state.ascOrderQuery = e.target.value; });
    document.getElementById('ascOrdLookupBtn').addEventListener('click', () => {
      const q = state.ascOrderQuery.trim().toLowerCase();
      const found = state.ascOrders.find((o) => o.orderId.toLowerCase() === q || o.transactionId === q || o.meykoUid === q);
      if (found) { state.ascSelectedOrderId = found.orderId; showToast(`查单成功：${found.orderId} → ${found.sku}`); }
      else { showToast('未找到匹配的测试 Apple 订单号，可点快捷单号或模拟下单'); }
      renderAppStore();
    });
    document.querySelectorAll('[data-asc-fill-ord], [data-asc-pick-ord]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.ascFillOrd || el.dataset.ascPickOrd;
        state.ascOrderQuery = id;
        state.ascSelectedOrderId = id;
        renderAppStore();
      });
    });

    const cur = state.ascOrders.find((o) => o.orderId === state.ascSelectedOrderId) || state.ascOrders[0];
    const trigBtn = document.getElementById('ascTriggerConsReqBtn');
    if (trigBtn && cur) trigBtn.addEventListener('click', () => { cur.status = 'Consumption Requested'; showToast(`Apple 已推送 CONSUMPTION_REQUEST，请在 12 小时内回传消费数据！`); renderAppStore(); });
    const repBtn = document.getElementById('ascReplyConsBtn');
    if (repBtn && cur) repBtn.addEventListener('click', () => openAscConsumptionModal(cur));
    const refBtn = document.getElementById('ascSimRefundBtn');
    if (refBtn && cur) refBtn.addEventListener('click', () => {
      cur.status = 'Refunded';
      cur.revocationReason = `0 (Apple approved refund — MEYKO backend revoked ${cur.coins.toLocaleString()} Coins; account frozen if balance < 0)`;
      showToast(`已模拟收到 Apple REFUND 事件并扣减 ${cur.coins} 金币`);
      renderAppStore();
    });
  }

  function renderAscAppInformation() {
    const payload = DATA.ASC_ASSN_PAYLOADS[state.ascAssnKey];
    return `
      <div class="asc-page-head"><h1 class="asc-page-title">App Information (ASSN V2)</h1></div>
      <div class="asc-card">
        <div class="asc-card-head"><h2 class="asc-card-title">General Information</h2></div>
        <div class="asc-card-body">
          <div class="form-grid-2">
            <div><span class="form-label">Name:</span> <strong>MEYKO - Voice Chat &amp; Party</strong></div>
            <div><span class="form-label">Bundle ID:</span> <span class="mono">com.meyko.live</span></div>
            <div><span class="form-label">SKU:</span> <span class="mono">MEYKO_IOS_MVP</span></div>
            <div><span class="form-label">Apple ID:</span> <span class="mono">6790001234</span></div>
          </div>
        </div>
      </div>
      <div class="asc-card annotatable" data-spec-key="asc-server-notifications"
           data-spec-title="App Store Connect · App Store Server Notifications V2"
           data-spec-note="配置生产/沙盒 V2 URL；重点实现 CONSUMPTION_REQUEST 12 小时内回传消费数据防恶意退款与 REFUND 自动扣币风控。">
        <div class="asc-card-head">
          <h2 class="asc-card-title">App Store Server Notifications</h2>
          <span class="asc-status approved"><span class="asc-status-dot"></span>Version 2 Notifications</span>
        </div>
        <div class="asc-card-body">
          <div class="form-grid-2">
            <div class="form-field"><label class="form-label">Production Server URL</label><input type="url" class="asc-input mono" id="ascProdUrlInput" value="${escapeHtml(state.ascProdUrl)}" /></div>
            <div class="form-field"><label class="form-label">Sandbox Server URL</label><input type="url" class="asc-input mono" id="ascSandboxUrlInput" value="${escapeHtml(state.ascSandboxUrl)}" /></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="asc-btn asc-btn-primary" id="ascSaveAssnBtn">Save URLs</button>
            <button type="button" class="asc-btn" id="ascTestAssnBtn">Send Test Notification</button>
            <button type="button" class="asc-btn ${state.ascAssnKey === 'CONSUMPTION_REQUEST' ? 'asc-btn-primary' : ''}" style="padding:4px 9px;font-size:12px;" data-assn-key="CONSUMPTION_REQUEST">CONSUMPTION_REQUEST</button>
            <button type="button" class="asc-btn ${state.ascAssnKey === 'REFUND' ? 'asc-btn-primary' : ''}" style="padding:4px 9px;font-size:12px;" data-assn-key="REFUND">REFUND</button>
            <button type="button" class="asc-btn ${state.ascAssnKey === 'REFUND_REVERSED' ? 'asc-btn-primary' : ''}" style="padding:4px 9px;font-size:12px;" data-assn-key="REFUND_REVERSED">REFUND_REVERSED</button>
            <button type="button" class="asc-btn ${state.ascAssnKey === 'ONE_TIME_CHARGE' ? 'asc-btn-primary' : ''}" style="padding:4px 9px;font-size:12px;" data-assn-key="ONE_TIME_CHARGE">ONE_TIME_CHARGE</button>
          </div>
          <div style="font-size:12.5px;color:#3c4043;margin-bottom:8px;"><strong>${escapeHtml(payload.title)}</strong> — ${escapeHtml(payload.desc)}</div>
          <pre class="json-box">${escapeHtml(JSON.stringify(payload.json, null, 2))}</pre>
        </div>
      </div>
    `;
  }

  function bindAscAppInformationEvents() {
    document.getElementById('ascProdUrlInput').addEventListener('input', (e) => { state.ascProdUrl = e.target.value; });
    document.getElementById('ascSandboxUrlInput').addEventListener('input', (e) => { state.ascSandboxUrl = e.target.value; });
    document.getElementById('ascSaveAssnBtn').addEventListener('click', () => showToast('ASSN V2 URLs 已保存（测试模拟）'));
    document.getElementById('ascTestAssnBtn').addEventListener('click', () => showToast('已发送 ASSN V2 TEST 事件至 Sandbox URL'));
    document.querySelectorAll('[data-assn-key]').forEach((btn) => {
      btn.addEventListener('click', () => { state.ascAssnKey = btn.dataset.assnKey; renderAppStore(); });
    });
  }

  function renderAscVersionSubmission() {
    const attachable = state.products.filter((p) => p.ascStatus !== 'Missing Metadata');
    const rows = attachable.map((p) => `
      <tr>
        <td><input type="checkbox" data-v1-attach="${escapeHtml(p.id)}" ${state.ascAttachedToV1.includes(p.id) ? 'checked' : ''} /></td>
        <td><strong>${escapeHtml(p.ascReferenceName)}</strong></td>
        <td class="mono">${escapeHtml(p.id)}</td>
        <td><span class="asc-status ${ascStatusClass(p.ascStatus)}"><span class="asc-status-dot"></span>${escapeHtml(p.ascStatus)}</span></td>
      </tr>
    `).join('');
    return `
      <div class="asc-page-head">
        <div class="asc-title-wrap"><h1 class="asc-page-title">1.0 Prepare for Submission</h1><span class="asc-status ready"><span class="asc-status-dot"></span>Prepare for Submission</span></div>
        <button type="button" class="asc-btn asc-btn-primary" id="ascV1SubmitBtn">Add for Review (${state.ascAttachedToV1.length} IAPs)</button>
      </div>
      <div class="asc-card annotatable" data-spec-key="asc-version-attach"
           data-spec-title="App Store Connect · 首包版本绑定内购提审"
           data-spec-note="新 App 首批内购无法独立提审，必须在此版本页勾选绑定随 1.0 二进制包一起提审。">
        <div class="asc-card-head"><h2 class="asc-card-title">Build: 1.0 (100) · In-App Purchases and Subscriptions</h2></div>
        <div class="asc-card-body">
          <table class="asc-table"><thead><tr><th style="width:44px;">Bind</th><th>Reference Name</th><th>Product ID</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
        </div>
      </div>
    `;
  }

  function bindAscVersionSubmissionEvents() {
    document.querySelectorAll('[data-v1-attach]').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const id = chk.dataset.v1Attach;
        if (e.target.checked && !state.ascAttachedToV1.includes(id)) state.ascAttachedToV1.push(id);
        if (!e.target.checked) state.ascAttachedToV1 = state.ascAttachedToV1.filter((x) => x !== id);
        renderAppStore();
      });
    });
    document.getElementById('ascV1SubmitBtn').addEventListener('click', () => showToast(`已将 ${state.ascAttachedToV1.length} 个内购档位绑定至 iOS 1.0 提审队列`));
  }

  function renderAscSubscriptions() {
    return `<div class="asc-page-head"><h1 class="asc-page-title">Subscriptions</h1></div>
      <div class="asc-card"><div class="asc-card-body" style="text-align:center;padding:38px 20px;">
        <div style="font-size:15.5px;font-weight:600;">No Subscription Groups in MEYKO MVP</div>
        <p style="max-width:520px;margin:8px auto 0;color:#6e6e73;font-size:13px;">Phase 1 coin recharge uses <strong>Consumable In-App Purchases</strong>.</p>
      </div></div>`;
  }

  function renderAscOfferCodes() {
    return `<div class="asc-page-head"><h1 class="asc-page-title">Offer Codes</h1></div>
      <div class="asc-card"><div class="asc-card-body">
        <p style="margin-top:0;font-size:13px;color:#6e6e73;"><strong>Apple Rule Note:</strong> App Store Offer Codes are primarily supported for <strong>Auto-Renewable Subscriptions</strong> and select One-Time Offers (not standard Consumable coin packs). Redemption URL format: <code>https://apps.apple.com/redeem?ctx=offercodes&amp;id=6790001234&amp;code=XXXX</code>.</p>
      </div></div>`;
  }

  function renderAscTrendsReports() {
    return `
      <div class="asc-page-head"><h1 class="asc-page-title">Sales, Trends &amp; Financial Reports (财务结算参考)</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="stat-label">Mock Gross Sales (7d)</div><div class="stat-value tabular-nums">$12,480.00</div></div>
        <div class="stat-card"><div class="stat-label">Est. Local VAT/KDV</div><div class="stat-value tabular-nums">-$1,622.40</div></div>
        <div class="stat-card"><div class="stat-label">Apple Commission (30%)</div><div class="stat-value tabular-nums">-$3,257.28</div></div>
        <div class="stat-card"><div class="stat-label">Est. Net Proceeds</div><div class="stat-value tabular-nums" style="color:#1d7a36;">$7,600.32</div></div>
      </div>
      <div class="asc-card">
        <div class="asc-card-head"><h2 class="asc-card-title">Storefront Proceeds &amp; Settlement Cycle (Test Data)</h2></div>
        <div class="asc-card-body">
          <table class="asc-table">
            <thead><tr><th>Territory</th><th>Top SKU</th><th>Orders</th><th>Gross (Local)</th><th>VAT Rate</th><th>Payout Cycle</th></tr></thead>
            <tbody>
              <tr><td><strong>Saudi Arabia (SA)</strong></td><td class="mono">meyko_coins_10000</td><td class="tabular-nums">64</td><td class="tabular-nums">SAR 25,599.36</td><td>15% VAT</td><td>Apple Fiscal Month + 33~45 days</td></tr>
              <tr><td><strong>Türkiye (TR)</strong></td><td class="mono">meyko_coins_5000</td><td class="tabular-nums">41</td><td class="tabular-nums">₺81,999.59</td><td>20% KDV</td><td>Apple Fiscal Month + 33~45 days</td></tr>
              <tr><td><strong>United Arab Emirates (AE)</strong></td><td class="mono">meyko_coins_2000</td><td class="tabular-nums">38</td><td class="tabular-nums">AED 12,158.48</td><td>5% VAT</td><td>Apple Fiscal Month + 33~45 days</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAscIntegrations() {
    const keyRows = state.ascKeys.map((k, idx) => `
      <tr>
        <td><strong>${escapeHtml(k.name)}</strong></td>
        <td class="mono">${escapeHtml(k.keyId)}</td>
        <td><span class="asc-status approved"><span class="asc-status-dot"></span>${escapeHtml(k.status)}</span></td>
        <td>${k.downloaded ? '<span style="font-size:12px;color:#6e6e73;">Downloaded (Once only)</span>' : `<button type="button" class="asc-btn asc-btn-primary" style="padding:4px 9px;font-size:12px;" data-download-p8="${idx}">Download .p8 (Once)</button>`}</td>
      </tr>
    `).join('');
    return `
      <div class="asc-page-head"><div class="asc-title-wrap"><h1 class="asc-page-title">Keys · In-App Purchase (.p8)</h1><button type="button" class="asc-plus-btn" id="ascGenKeyBtn">+</button></div></div>
      <div class="asc-card annotatable" data-spec-key="asc-integrations-sandbox"
           data-spec-title="App Store Connect · API 密钥（.p8）与沙盒测试账号"
           data-spec-note="In-App Purchase .p8 密钥仅可下载 1 次，用于 App Store Server API 查单与提交 12h 退款消费数据；Sandbox 账号必测多国币种与 Interrupt Purchases。">
        <div class="asc-card-head"><h2 class="asc-card-title">In-App Purchase Keys</h2><span class="mono" style="font-size:11.5px;color:#6e6e73;">Issuer ID: 69a6de7e-4410-47e3-e053-5b8c7c11a4d1</span></div>
        <table class="asc-table"><thead><tr><th>Name</th><th>Key ID</th><th>Status</th><th>Private Key</th></tr></thead><tbody>${keyRows}</tbody></table>
      </div>
    `;
  }

  function bindAscIntegrationsEvents() {
    document.getElementById('ascGenKeyBtn').addEventListener('click', () => {
      const randId = 'MK' + Math.random().toString(36).substring(2, 10).toUpperCase();
      state.ascKeys.push({ name: `MEYKO IAP Key #${state.ascKeys.length + 1}`, keyId: randId, status: 'Active', generatedBy: 'PM', generatedDate: 'Dec 9, 2026', downloaded: false });
      showToast(`已生成测试 .p8 Key: ${randId}（仅可下载 1 次）`);
      renderAppStore();
    });
    document.querySelectorAll('[data-download-p8]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = state.ascKeys[Number(btn.dataset.downloadP8)];
        k.downloaded = true;
        downloadTextFile(`SubscriptionKey_${k.keyId}_TEST.p8`, `-----BEGIN PRIVATE KEY-----\nTEST_MOCK_ONLY_${k.keyId}\n-----END PRIVATE KEY-----\n`, 'text/plain');
        renderAppStore();
      });
    });
  }

  function renderAscSandbox() {
    const rows = state.ascSandboxTesters.map((t, idx) => `
      <tr>
        <td class="mono">${escapeHtml(t.email)}</td>
        <td>${escapeHtml(t.country)}</td>
        <td><label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;">
          <input type="checkbox" data-sb-interrupt="${idx}" ${t.interruptPurchases ? 'checked' : ''} /> ${t.interruptPurchases ? 'On' : 'Off'}</label></td>
        <td><button type="button" class="asc-btn" style="padding:4px 8px;font-size:12px;" data-sb-clear="${idx}">Clear (${t.purchasesCount})</button></td>
      </tr>
    `).join('');
    return `
      <div class="asc-page-head"><div class="asc-title-wrap"><h1 class="asc-page-title">Sandbox · Testers</h1><button type="button" class="asc-plus-btn" id="ascAddSandboxBtn">+</button></div></div>
      <div class="asc-card annotatable" data-spec-key="asc-integrations-sandbox"
           data-spec-title="App Store Connect · API 密钥（.p8）与沙盒测试账号"
           data-spec-note="多国沙盒账号测试 US/SA/TR 币种与 Interrupt Purchases 中断恢复。">
        <table class="asc-table"><thead><tr><th>Apple Account</th><th>Country</th><th>Interrupt Purchases</th><th>History</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
    `;
  }

  function bindAscSandboxEvents() {
    document.querySelectorAll('[data-sb-interrupt]').forEach((chk) => {
      chk.addEventListener('change', (e) => { state.ascSandboxTesters[Number(chk.dataset.sbInterrupt)].interruptPurchases = e.target.checked; renderAppStore(); });
    });
    document.querySelectorAll('[data-sb-clear]').forEach((btn) => {
      btn.addEventListener('click', () => { state.ascSandboxTesters[Number(btn.dataset.sbClear)].purchasesCount = 0; showToast('已清空沙盒购买记录'); renderAppStore(); });
    });
    document.getElementById('ascAddSandboxBtn').addEventListener('click', () => {
      openModal({
        title: 'New Sandbox Tester',
        bodyHtml: `<div class="form-field"><label class="form-label">Email *</label><input type="email" class="asc-input mono" id="sbEmail" placeholder="sandbox_ae@meyko.mock" /></div>
          <div class="form-field"><label class="form-label">Country</label><select class="asc-select" id="sbCountry"><option>Saudi Arabia</option><option>Türkiye</option><option>United Arab Emirates</option><option>United States</option></select></div>`,
        footHtml: `<button type="button" class="asc-btn" id="sbCancel">Cancel</button><button type="button" class="asc-btn asc-btn-primary" id="sbCreate">Create</button>`
      });
      document.getElementById('sbCancel').addEventListener('click', closeModal);
      document.getElementById('sbCreate').addEventListener('click', () => {
        const email = document.getElementById('sbEmail').value.trim();
        if (!email) return;
        state.ascSandboxTesters.push({ email, firstName: 'QA', lastName: 'Test', country: document.getElementById('sbCountry').value, interruptPurchases: false, renewalRate: '5 min', purchasesCount: 0 });
        closeModal();
        renderAppStore();
      });
    });
  }

  function renderAscBusiness() {
    return `
      <div class="asc-page-head"><h1 class="asc-page-title">Business · Agreements, Tax, and Banking</h1></div>
      <div class="asc-card annotatable" data-spec-key="asc-business-agreements"
           data-spec-title="App Store Connect · Paid Apps Agreement（付费协议前置依赖）"
           data-spec-note="Paid Apps 协议未 Active 时，StoreKit 拉取商品返回空数组，须提前 2 周审批邓白氏、收款银行卡与 W-8BEN-E 税表。">
        <div class="asc-card-head">
          <h2 class="asc-card-title">Agreements</h2>
          <button type="button" class="asc-btn" id="ascTogglePaidAgreeBtn">Simulate: Switch Paid Apps to ${state.ascPaidAgreementActive ? 'Pending' : 'Active'}</button>
        </div>
        <div class="asc-card-body">
          <table class="asc-table">
            <thead><tr><th>Agreement</th><th>Status</th><th>Tax</th><th>Banking</th><th>StoreKit Impact</th></tr></thead>
            <tbody>
              <tr><td><strong>Free Apps</strong></td><td><span class="asc-status approved"><span class="asc-status-dot"></span>Active</span></td><td>N/A</td><td>N/A</td><td>Publish free binary</td></tr>
              <tr><td><strong>Paid Apps</strong></td><td>${state.ascPaidAgreementActive ? '<span class="asc-status approved"><span class="asc-status-dot"></span>Active</span>' : '<span class="asc-status missing"><span class="asc-status-dot"></span>Pending</span>'}</td>
                <td>${state.ascPaidAgreementActive ? 'W-8BEN-E OK' : 'Required'}</td><td>${state.ascPaidAgreementActive ? 'USD Wire OK' : 'Missing'}</td>
                <td><strong>${state.ascPaidAgreementActive ? 'Returns IAP SKUs normally' : 'BLOCKER: Returns empty []!'}</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function bindAscBusinessEvents() {
    document.getElementById('ascTogglePaidAgreeBtn').addEventListener('click', () => {
      state.ascPaidAgreementActive = !state.ascPaidAgreementActive;
      showToast(state.ascPaidAgreementActive ? 'Paid Apps → Active' : 'Paid Apps → Pending（切回 Apps 可见告警）');
      renderAppStore();
    });
  }

  // ========================================================================
  // PRD MAPPING WORKBENCH
  // ========================================================================
  function renderPrdMapping() {
    const container = document.getElementById('prdMainContent');
    if (!container) return;
    const mapRows = DATA.PRD_MAPPING_ROWS.map((r) => `
      <tr>
        <td style="font-weight:600;width:18%;">${escapeHtml(r.dim)}</td>
        <td style="width:26%;">${escapeHtml(r.google)}</td>
        <td style="width:26%;">${escapeHtml(r.apple)}</td>
        <td style="width:30%;background:#f8faff;color:#1e3a8a;font-weight:500;">${escapeHtml(r.meykoPrd)}</td>
      </tr>
    `).join('');
    const skuRows = state.products.map((p) => `
      <tr>
        <td class="mono" style="font-weight:600;">${escapeHtml(p.id)}</td>
        <td class="tabular-nums">${p.coins.toLocaleString()}</td>
        <td class="tabular-nums">$${Number(p.usdPrice).toFixed(2)}</td>
        <td class="tabular-nums">SAR ${Number(p.gpRegions.SA.price).toFixed(2)}</td>
        <td class="tabular-nums">₺${Number(p.gpRegions.TR.price).toFixed(2)}</td>
        <td>${escapeHtml(p.locales['en-US'].name)} / ${escapeHtml(p.locales['tr-TR'].name)} / <span dir="rtl">${escapeHtml(p.locales['ar'].name)}</span></td>
      </tr>
    `).join('');

    container.innerHTML = `
      <div class="prd-hero">
        <div>
          <h1 style="margin:0;font-size:21px;">MEYKO 充值功能 · 双端商店字段与 PRD 规则对照表</h1>
          <p style="margin:5px 0 0;color:#475569;font-size:13px;">实时同步 SKU 与订单规范（融入 <code>KB-003</code> 幂等、<code>KB-005</code> 阿语 RTL、<code>KB-009</code> Floor、<code>KB-018</code> 防串号）。</p>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="gp-btn gp-btn-primary" id="copyPrdMdBtn">复制 PRD Markdown</button>
          <button type="button" class="gp-btn" id="downloadPrdMdBtn">下载 .md</button>
        </div>
      </div>
      <div class="annotatable" data-spec-key="prd-mapping-matrix" data-spec-title="双端字段与 MEYKO 充值 PRD 对照总表" data-spec-note="一键导出 SKU 配置表与 10 项双端红线规则。">
        <div class="prd-table-wrap">
          <div style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;">一、MEYKO 充值 SKU 测试清单（实时同步）</div>
          <div style="overflow-x:auto;"><table class="prd-table"><thead><tr><th>Product ID</th><th>Coins</th><th>USD</th><th>SA (SAR)</th><th>TR (TRY)</th><th>EN / TR / AR</th></tr></thead><tbody>${skuRows}</tbody></table></div>
        </div>
        <div class="prd-table-wrap">
          <div style="padding:12px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;">二、Google Play vs Apple App Store 10 项核心差异与 PRD 必写口径</div>
          <div style="overflow-x:auto;"><table class="prd-table"><thead><tr><th>维度</th><th>Google Play</th><th>App Store Connect</th><th>MEYKO PRD 必写口径</th></tr></thead><tbody>${mapRows}</tbody></table></div>
        </div>
      </div>
    `;

    const buildMarkdown = () => {
      let md = '# MEYKO 充值双端商店配置与规则约束（测试草稿）\n\n## 1. SKU 档位配置表\n\n| Product ID | 金币数 | USD | SAR | TRY | EN | TR | AR |\n|---|---:|---:|---:|---:|---|---|---|\n';
      state.products.forEach((p) => { md += `| \`${p.id}\` | ${p.coins} | $${Number(p.usdPrice).toFixed(2)} | SAR ${Number(p.gpRegions.SA.price).toFixed(2)} | ₺${Number(p.gpRegions.TR.price).toFixed(2)} | ${p.locales['en-US'].name} | ${p.locales['tr-TR'].name} | ${p.locales['ar'].name} |\n`; });
      md += '\n## 2. 双端规则差异与 MEYKO PRD 必写口径\n\n| 维度 | Google Play | Apple App Store | MEYKO PRD 必写口径 |\n|---|---|---|---|\n';
      DATA.PRD_MAPPING_ROWS.forEach((r) => { md += `| ${r.dim} | ${r.google} | ${r.apple} | ${r.meykoPrd} |\n`; });
      return md;
    };
    document.getElementById('copyPrdMdBtn').addEventListener('click', () => {
      const md = buildMarkdown();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(() => showToast('已复制 Markdown 配置表'));
      else downloadTextFile('meyko-recharge-store-spec.md', md, 'text/markdown;charset=utf-8');
    });
    document.getElementById('downloadPrdMdBtn').addEventListener('click', () => {
      downloadTextFile('meyko-recharge-store-spec.md', buildMarkdown(), 'text/markdown;charset=utf-8');
      showToast('已下载 meyko-recharge-store-spec.md');
    });
  }

  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const SPEC_ROUTES = {
    'gp-dashboard-flow': () => { state.platform = 'gp'; state.gpPage = 'dashboard'; },
    'gp-one-time-list': () => { state.platform = 'gp'; state.gpPage = 'one-time-products'; },
    'gp-product-editor': () => { state.platform = 'gp'; state.gpEditingId = null; gpDraft = null; state.gpPage = 'gp-product-detail'; },
    'gp-promo-codes': () => { state.platform = 'gp'; state.gpPage = 'promo-codes'; },
    'gp-rtdn-setup': () => { state.platform = 'gp'; state.gpPage = 'monetization-setup'; },
    'gp-order-management': () => { state.platform = 'gp'; state.gpPage = 'orders'; },
    'gp-license-testing': () => { state.platform = 'gp'; state.gpPage = 'license-testing'; },
    'asc-iap-list': () => { state.platform = 'asc'; state.ascTop = 'apps'; state.ascAppPage = 'in-app-purchases'; },
    'asc-iap-detail': () => { state.platform = 'asc'; state.ascTop = 'apps'; state.ascEditingId = state.products[6]?.id || state.products[0]?.id; state.ascAppPage = 'asc-iap-detail'; },
    'asc-order-lookup': () => { state.platform = 'asc'; state.ascTop = 'apps'; state.ascAppPage = 'order-lookup'; },
    'asc-server-notifications': () => { state.platform = 'asc'; state.ascTop = 'apps'; state.ascAppPage = 'app-information'; },
    'asc-version-attach': () => { state.platform = 'asc'; state.ascTop = 'apps'; state.ascAppPage = 'version-submission'; },
    'asc-integrations-sandbox': () => { state.platform = 'asc'; state.ascTop = 'users-access'; state.ascUsersTab = 'integrations'; },
    'asc-business-agreements': () => { state.platform = 'asc'; state.ascTop = 'business'; },
    'prd-mapping-matrix': () => { state.platform = 'prd'; }
  };

  function navigateToModule(specKey) {
    const fn = SPEC_ROUTES[specKey];
    if (fn) { fn(); switchPlatform(state.platform); }
  }

  function init() {
    document.querySelectorAll('.sim-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchPlatform(btn.dataset.platform));
    });
    const hintsBtn = document.getElementById('togglePmHintsBtn');
    if (hintsBtn) {
      hintsBtn.addEventListener('click', () => {
        state.pmHints = !state.pmHints;
        document.body.classList.toggle('show-pm-hints', state.pmHints);
        hintsBtn.classList.toggle('active', state.pmHints);
        hintsBtn.textContent = state.pmHints ? 'PM 要点：开' : 'PM 要点：关';
      });
    }
    document.querySelectorAll('[data-gp-page]').forEach((btn) => {
      btn.addEventListener('click', () => { state.gpPage = btn.dataset.gpPage; gpDraft = null; renderGooglePlay(); });
    });
    const gpGlobalSearch = document.getElementById('gpGlobalSearch');
    if (gpGlobalSearch) {
      gpGlobalSearch.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const val = e.target.value.trim();
        const low = val.toLowerCase();
        if (low.startsWith('gpa.') || low.includes('order') || low.includes('refund')) { state.gpPage = 'orders'; state.gpOrderSearch = val; }
        else if (low.includes('rtdn') || low.includes('pub')) { state.gpPage = 'monetization-setup'; }
        else if (low.includes('promo')) { state.gpPage = 'promo-codes'; }
        else if (low.includes('test') || low.includes('license')) { state.gpPage = 'license-testing'; }
        else { state.gpPage = 'one-time-products'; state.gpSearch = val; }
        renderGooglePlay();
      });
    }
    document.querySelectorAll('[data-asc-top]').forEach((btn) => {
      btn.addEventListener('click', () => { state.ascTop = btn.dataset.ascTop; renderAppStore(); });
    });
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => { if (e.target.id === 'modalBackdrop') closeModal(); });
    renderAll();
  }

  global.MEYKO_CONSOLE = { state, switchPlatform, navigateToModule, showToast, downloadTextFile };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
