/* MEYKO Voice Room PC Admin Console — Full Interactive Application (B01–B08)
 * Chart Traceability (per references/chart-rules.md):
 *  1. Trend Chart (#bi-chart-trend): Adapted from Apache ECharts Official Example
 *     "Mix Line-Bar" (https://echarts.apache.org/examples/zh/editor.html?c=mix-line-bar)
 *     Reason: Combines Enter UV & Mic UV bars (left axis) with Room Gift Coins & Lucky RTP% smooth lines (right axis).
 *     Local color adaptation: Platform Blue #165DFF, Success Green #00B42A, Warning Orange #FF7D00, Danger Red #F53F3F on #FFFFFF card.
 *  2. Revenue Split Chart (#bi-chart-revenue): Adapted from Apache ECharts Official Example
 *     "Stacked Column" (https://echarts.apache.org/examples/zh/editor.html?c=bar-stack)
 *     Reason: Clearly breaks down Regular Gift revenue vs Lucky Gift net revenue vs Lucky Rebate payout coins.
 */
(function () {
  const DATA = window.MEYKO_ADMIN_DATA;
  const appState = {
    role: 'super_admin',
    board: 'b01',
    b02Tab: 'country',
    b07Tab: 'reports',
    b08ChartMode: 'daily',
    b01Filter: { q: '', status: '', country: '', micType: '', distribution: '', sortKey: '', sortDir: '' },
    b02CountryFilter: { status: '' },
    b02BannerFilter: { status: '', country: '' },
    b03Filter: { q: '', tab: '', scene: '', effect: '', status: '' },
    b04Filter: { type: '', status: '' },
    b05Filter: { q: '', scene: '', tab: '', allMic: '', luckyHit: '', status: '' },
    b05HighlightBatch: '',
    b06Filter: { dim: 'wealth', period: 'daily', roomId: '3334445', snapshotDate: '2026-12-10', q: '', riskOnly: false },
    b07ReportFilter: { q: '', type: '', scene: '', priority: '', status: '' },
    b07WordFilter: { q: '', lang: '', scene: '', strategy: '', status: '' },
    b08Filter: { range: '7d', country: 'ALL', platform: 'ALL', micType: 'ALL' },
    charts: []
  };

  const ICONS = {
    rooms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>',
    smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  const NAV_GROUPS = [
    {
      label: '房间运营监控',
      items: [
        { id: 'b01', code: 'B01', title: '语音房实时列表', icon: 'rooms' },
        { id: 'b02', code: 'B02', title: '首页分发与全局配置', icon: 'sliders' }
      ]
    },
    {
      label: '房内互动资产',
      items: [
        { id: 'b03', code: 'B03', title: '礼物 SKU 与 Lucky 奖池', icon: 'gift' },
        { id: 'b04', code: 'B04', title: '麦位表情包配置', icon: 'smile' }
      ]
    },
    {
      label: '交易与榜单',
      items: [
        { id: 'b05', code: 'B05', title: '送礼与返奖流水明细', icon: 'receipt' },
        { id: 'b06', code: 'B06', title: '榜单实时监控', icon: 'trophy' }
      ]
    },
    {
      label: '安全风控与数据',
      items: [
        { id: 'b07', code: 'B07', title: '举报工单与敏感词', icon: 'shield', badgeFn: () => DATA.reports.filter((r) => r.priority === 'P0' && r.status === 'pending').length },
        { id: 'b08', code: 'B08', title: '语音房数据大盘 BI', icon: 'chart', tag: 'P1' }
      ]
    }
  ];

  // Utilities
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function fmtInt(n) {
    return Number(n || 0).toLocaleString('en-US');
  }
  // KB-009: Floor abbreviation preview (never round up)
  function fmtFloorAbbr(n) {
    const val = Number(n || 0);
    if (val >= 1000000) return (Math.floor(val / 100000) / 10).toFixed(1) + 'M';
    if (val >= 1000) return (Math.floor(val / 100) / 10).toFixed(1) + 'K';
    return String(val);
  }
  function nowStr(ms) {
    const d = new Date();
    const p = (x, l = 2) => String(x).padStart(l, '0');
    const base = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    return ms ? `${base}.${p(d.getMilliseconds(), 3)}` : base;
  }
  function rolePerm() {
    return DATA.roles[appState.role];
  }
  function countryName(code) {
    if (code === 'ALL') return '全部国家';
    const c = DATA.countries.find((x) => x.code === code);
    return c ? `${c.code} · ${c.nameEn}` : code;
  }
  function calcLuckyRtp(tiers) {
    return tiers.reduce((sum, t) => sum + Number(t.multiplier || 0) * (Number(t.prob || 0) / 100), 0) * 100;
  }
  function calcLuckyProbSum(tiers) {
    return tiers.reduce((sum, t) => sum + Number(t.prob || 0), 0);
  }

  function showToast(msg, type) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const item = document.createElement('div');
    item.className = 'toast-item ' + (type || '');
    item.textContent = msg;
    box.appendChild(item);
    setTimeout(() => {
      item.remove();
    }, 2600);
  }
  window.showAdminToast = showToast;

  function copyId(val) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(val)).catch(() => {});
    }
    showToast(`已复制 ID：${val}`, 'success');
  }

  function exportCsv(filename, headers, rows) {
    if (!rolePerm().canExport) {
      showToast('当前角色无导出权限', 'error');
      return;
    }
    const escapeCell = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`已按当前筛选条件导出 ${rows.length} 条记录（${filename}）`, 'success');
  }

  // Modal & Drawer Helpers with strict pre-save validation support
  function openModal({ title, bodyHtml, footerHtml, wide, onMount }) {
    const backdrop = document.getElementById('modal-backdrop');
    const dialog = document.getElementById('modal-dialog');
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHtml;
    document.getElementById('modal-footer').innerHTML = footerHtml;
    dialog.classList.toggle('wide', Boolean(wide));
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    if (onMount) onMount(dialog);
  }
  function closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  function openDrawer({ title, bodyHtml, footerHtml, onMount }) {
    const backdrop = document.getElementById('drawer-backdrop');
    document.getElementById('drawer-title').textContent = title;
    document.getElementById('drawer-body').innerHTML = bodyHtml;
    document.getElementById('drawer-footer').innerHTML = footerHtml || '<button type="button" class="btn btn-secondary" data-close-drawer>关闭</button>';
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.querySelectorAll('[data-close-drawer]').forEach((b) => b.addEventListener('click', closeDrawer));
    if (onMount) onMount(backdrop);
  }
  function closeDrawer() {
    const backdrop = document.getElementById('drawer-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  // Generic Field Validator (Blur + Submit Pre-Save Guard)
  function bindFieldValidation(container, rules) {
    function setError(name, msg) {
      const input = container.querySelector(`[name="${name}"]`);
      const errEl = container.querySelector(`[data-err="${name}"]`);
      if (input) input.classList.toggle('is-invalid', Boolean(msg));
      if (errEl) {
        errEl.textContent = msg || '';
        errEl.classList.toggle('visible', Boolean(msg));
      }
      return !msg;
    }

    function validateOne(name) {
      const rule = rules[name];
      if (!rule) return true;
      const msg = rule(container);
      return setError(name, msg);
    }

    Object.keys(rules).forEach((name) => {
      const el = container.querySelector(`[name="${name}"]`);
      if (!el) return;
      el.addEventListener('blur', () => validateOne(name));
      el.addEventListener('input', () => {
        if (el.classList.contains('is-invalid')) validateOne(name);
      });
      el.addEventListener('change', () => validateOne(name));
    });

    return {
      validateAll() {
        let ok = true;
        Object.keys(rules).forEach((name) => {
          if (!validateOne(name)) ok = false;
        });
        return ok;
      },
      setError
    };
  }

  function disposeCharts() {
    appState.charts.forEach((c) => {
      try { c.dispose(); } catch (_e) {}
    });
    appState.charts = [];
  }

  // Sidebar & Topbar Rendering
  function renderSidebar() {
    const navEl = document.getElementById('sidebar-nav-list');
    const perm = rolePerm();
    navEl.innerHTML = NAV_GROUPS.map((g) => {
      const itemsHtml = g.items
        .map((item) => {
          const allowed = perm.boards.includes(item.id);
          const active = appState.board === item.id;
          const badgeCount = item.badgeFn ? item.badgeFn() : 0;
          return `
            <button type="button" class="nav-item ${active ? 'active' : ''} ${!allowed ? 'disabled' : ''}" data-nav-board="${item.id}" ${!allowed ? 'disabled title="当前角色无权访问该看板"' : ''}>
              ${ICONS[item.icon]}
              <span class="nav-item-text">${esc(item.code)} ${esc(item.title)}</span>
              ${badgeCount > 0 ? `<span class="nav-badge-p0" title="待处理儿童安全 P0 工单">${badgeCount}</span>` : ''}
              ${item.tag ? `<span class="nav-badge-tag">${esc(item.tag)}</span>` : ''}
            </button>
          `;
        })
        .join('');
      return `<div class="nav-group"><div class="nav-group-label">${esc(g.label)}</div>${itemsHtml}</div>`;
    }).join('');

    navEl.querySelectorAll('[data-nav-board]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-nav-board');
        if (!rolePerm().boards.includes(next)) return;
        appState.board = next;
        renderAll();
      });
    });
  }

  function renderBreadcrumb(subTitle) {
    const bc = document.getElementById('topbar-breadcrumb');
    const flat = NAV_GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, group: g.label })));
    const cur = flat.find((x) => x.id === appState.board) || flat[0];
    bc.innerHTML = `
      <span>${esc(cur.group)}</span>
      <span class="breadcrumb-sep">/</span>
      <span class="breadcrumb-current">${esc(cur.code)} ${esc(cur.title)}</span>
      ${subTitle ? `<span class="breadcrumb-sep">/</span><span class="breadcrumb-current">${esc(subTitle)}</span>` : ''}
    `;
    document.getElementById('topbar-tz').textContent = DATA.globalConfig.resetTimezone;
    document.getElementById('operator-role-label').textContent = rolePerm().label;
  }

  // =========================================================================
  // B01: 语音房实时列表与管理看板
  // =========================================================================
  function roomStatusBadge(r) {
    const map = {
      live: '<span class="status-badge"><span class="dot dot-green"></span>在播</span>',
      idle: '<span class="status-badge"><span class="dot dot-gray"></span>空闲</span>',
      banned_temp: `<span class="status-badge" title="解封时间：${esc(r.banExpireAt)}"><span class="dot dot-orange"></span>临时封禁</span>`,
      banned_perm: '<span class="status-badge"><span class="dot dot-red"></span>永久封禁</span>',
      dissolved: '<span class="status-badge"><span class="dot dot-gray"></span>已注销解散</span>'
    };
    return map[r.status] || r.status;
  }

  function distPill(r) {
    if (r.distribution === 'pinned') return `<span class="pill pill-blue" title="权重 ${r.pinWeight}，到期 ${esc(r.pinExpireAt)}">人工置顶 (#${r.pinWeight})</span>`;
    if (r.distribution === 'hidden') return '<span class="pill pill-gray">禁止上首页</span>';
    return '<span class="pill pill-green">正常分发</span>';
  }

  function renderB01() {
    renderBreadcrumb();
    const perm = rolePerm();
    const f = appState.b01Filter;
    let rows = DATA.rooms.filter((r) => {
      if (f.q) {
        const q = f.q.toLowerCase();
        if (!r.showId.includes(q) && !r.hostShowId.includes(q) && !r.name.toLowerCase().includes(q)) return false;
      }
      if (f.status && r.status !== f.status) return false;
      if (f.country && r.country !== f.country) return false;
      if (f.micType && String(r.micType) !== f.micType) return false;
      if (f.distribution && r.distribution !== f.distribution) return false;
      return true;
    });

    if (f.sortKey) {
      rows = [...rows].sort((a, b) => {
        const va = a[f.sortKey], vb = b[f.sortKey];
        const cmp = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb));
        return f.sortDir === 'asc' ? cmp : -cmp;
      });
    } else {
      rows = [...rows].sort((a, b) => b.onlineCount - a.onlineCount);
    }

    const sortIcons = (key) => {
      const ascOn = f.sortKey === key && f.sortDir === 'asc' ? 'on' : '';
      const descOn = f.sortKey === key && f.sortDir === 'desc' ? 'on' : '';
      return `<span class="sort-icons"><span class="${ascOn}">▲</span><span class="${descOn}">▼</span></span>`;
    };

    const main = document.getElementById('app-main');
    main.innerHTML = `
      <section class="card annotatable" data-spec-key="b01-filter" data-spec-title="B01 语音房实时检索与筛选区" data-spec-note="支持按房间Show ID/房主Show ID/房间名模糊搜索，按状态、国家标签、麦位类型、分发策略筛选。">
        <div class="filter-bar">
          <div class="filter-item">
            <label>关键词</label>
            <input type="text" class="control-input" id="b01-q" value="${esc(f.q)}" placeholder="请输入房间Show ID / 房主ID / 房名">
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select class="control-select ${!f.status ? 'is-placeholder' : ''}" id="b01-status">
              <option value="">请选择房间状态</option>
              <option value="live" ${f.status === 'live' ? 'selected' : ''}>在播（≥1人在麦）</option>
              <option value="idle" ${f.status === 'idle' ? 'selected' : ''}>空闲（0人在麦）</option>
              <option value="banned_temp" ${f.status === 'banned_temp' ? 'selected' : ''}>临时封禁</option>
              <option value="banned_perm" ${f.status === 'banned_perm' ? 'selected' : ''}>永久封禁</option>
              <option value="dissolved" ${f.status === 'dissolved' ? 'selected' : ''}>已注销解散</option>
            </select>
          </div>
          <div class="filter-item">
            <label>国家</label>
            <select class="control-select ${!f.country ? 'is-placeholder' : ''}" id="b01-country">
              <option value="">请选择国家标签</option>
              ${DATA.countries.map((c) => `<option value="${c.code}" ${f.country === c.code ? 'selected' : ''}>${c.code} · ${esc(c.nameEn)}</option>`).join('')}
            </select>
          </div>
          <div class="filter-item">
            <label>麦位</label>
            <select class="control-select ${!f.micType ? 'is-placeholder' : ''}" id="b01-mic">
              <option value="">请选择麦位类型</option>
              <option value="10" ${f.micType === '10' ? 'selected' : ''}>10 麦 (2×5)</option>
              <option value="15" ${f.micType === '15' ? 'selected' : ''}>15 麦 (3×5)</option>
              <option value="20" ${f.micType === '20' ? 'selected' : ''}>20 麦 (4×5)</option>
            </select>
          </div>
          <div class="filter-item">
            <label>分发策略</label>
            <select class="control-select ${!f.distribution ? 'is-placeholder' : ''}" id="b01-dist">
              <option value="">请选择分发策略</option>
              <option value="normal" ${f.distribution === 'normal' ? 'selected' : ''}>正常分发</option>
              <option value="pinned" ${f.distribution === 'pinned' ? 'selected' : ''}>人工置顶</option>
              <option value="hidden" ${f.distribution === 'hidden' ? 'selected' : ''}>禁止上首页</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" id="b01-search-btn">查询</button>
            <button type="button" class="btn btn-secondary" id="b01-reset-btn">重置</button>
          </div>
        </div>
      </section>

      <section class="card annotatable" data-spec-key="b01-table" data-spec-title="B01 语音房实时列表与管控操作" data-spec-note="在麦数≥1才入首页瀑布流；Bio按0-300字锁定；房主销号后房间强制解散且7位Show ID永不回收。">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">语音房实时列表</h2>
            <span class="card-sub">共 ${rows.length} 个房间 · 实时在播 ${rows.filter((x) => x.status === 'live').length} 个（在麦 ≥ ${DATA.globalConfig.minHotOnMic} 人进入首页瀑布流）</span>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-outline" id="b01-export-btn">${ICONS.download} 导出 Excel</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>房间 Show ID</th>
                <th>房间信息</th>
                <th>房主昵称 / Show ID</th>
                <th>所属国家</th>
                <th>麦位</th>
                <th><span class="th-sort" data-sort="onlineCount">在麦 / 在线 ${sortIcons('onlineCount')}</span></th>
                <th><span class="th-sort" data-sort="todayCoins">今日房内流水 ${sortIcons('todayCoins')}</span></th>
                <th>房间公告 (0-300字)</th>
                <th>首页分发</th>
                <th>状态</th>
                <th><span class="th-sort" data-sort="lastActiveAt">最后活跃 (${DATA.globalConfig.resetTimezone}) ${sortIcons('lastActiveAt')}</span></th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? '<tr><td colspan="12"><div class="empty-state"><p>未匹配到符合条件的语音房，请调整检索词或筛选条件</p></div></td></tr>'
                  : rows
                      .map(
                        (r) => `
                <tr>
                  <td>
                    <span class="copy-id" title="底层 room_id: ${esc(r.roomId)}">${esc(r.showId)}
                      <button type="button" class="copy-btn" data-copy="${esc(r.showId)}" title="复制房间 Show ID">${ICONS.copy}</button>
                    </span>
                  </td>
                  <td>
                    <div class="cell-user">
                      <span class="avatar-circle" style="background:${esc(r.avatarColor)}">${esc(r.avatarText)}</span>
                      <div>
                        <div style="font-weight:500;">${esc(r.name)}</div>
                        <div style="font-size:11.5px;color:var(--text-3);">${esc(r.createdAt)} 建房</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>${esc(r.hostName)}</div>
                    <span class="copy-id" style="color:var(--text-3);font-size:12px;">${esc(r.hostShowId)}
                      <button type="button" class="copy-btn" data-copy="${esc(r.hostShowId)}" title="复制房主 Show ID">${ICONS.copy}</button>
                    </span>
                  </td>
                  <td><span class="pill pill-gray">${esc(countryName(r.country))}</span></td>
                  <td class="num">${r.micType} 麦</td>
                  <td class="num"><strong>${r.onMicCount}</strong> / ${r.onlineCount}</td>
                  <td class="num">
                    <button type="button" class="link-btn num" data-jump-room-log="${esc(r.showId)}" title="穿透查看该房送礼流水">${fmtInt(r.todayCoins)}</button>
                  </td>
                  <td><div class="truncate-cell" title="${esc(r.bio || '未设置公告')}">${esc(r.bio || '-')}</div></td>
                  <td>${distPill(r)}</td>
                  <td>${roomStatusBadge(r)}</td>
                  <td class="mono">${esc(r.lastActiveAt)}</td>
                  <td>
                    <div class="action-group">
                      <button type="button" class="link-btn" data-room-detail="${esc(r.showId)}">详情</button>
                      ${
                        r.status !== 'dissolved'
                          ? `
                        ${perm.canEditRoom ? `<button type="button" class="link-btn" data-room-edit="${esc(r.showId)}">编辑</button>` : ''}
                        ${perm.canBanRoom ? `<button type="button" class="link-btn ${r.status.startsWith('banned') ? '' : 'danger'}" data-room-ban="${esc(r.showId)}">${r.status.startsWith('banned') ? '解封' : '封禁'}</button>` : ''}
                      `
                          : '<span style="color:var(--text-3);font-size:12px;">终态归档</span>'
                      }
                    </div>
                  </td>
                </tr>
              `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
        <div class="table-footer">
          <span>显示第 1–${rows.length} 条，共 ${rows.length} 条 · 7位房间 Show ID 永不回收</span>
          <div class="pagination"><button type="button" class="page-btn" disabled>上一页</button><button type="button" class="page-btn active">1</button><button type="button" class="page-btn" disabled>下一页</button></div>
        </div>
      </section>
    `;

    // Events
    document.getElementById('b01-search-btn').addEventListener('click', () => {
      appState.b01Filter.q = document.getElementById('b01-q').value.trim();
      appState.b01Filter.status = document.getElementById('b01-status').value;
      appState.b01Filter.country = document.getElementById('b01-country').value;
      appState.b01Filter.micType = document.getElementById('b01-mic').value;
      appState.b01Filter.distribution = document.getElementById('b01-dist').value;
      renderB01();
    });
    document.getElementById('b01-reset-btn').addEventListener('click', () => {
      appState.b01Filter = { q: '', status: '', country: '', micType: '', distribution: '', sortKey: '', sortDir: '' };
      renderB01();
    });
    document.getElementById('b01-export-btn').addEventListener('click', () => {
      exportCsv(
        'meyko_voice_rooms.csv',
        ['房间Show ID', '房间名称', '房主昵称', '房主Show ID', '所属国家', '麦位', '在麦人数', '实时在线', '今日房内流水(金币)', '房间公告(0-300)', '首页分发', '房间状态', '最后活跃时间'],
        rows.map((r) => [r.showId, r.name, r.hostName, r.hostShowId, r.country, r.micType, r.onMicCount, r.onlineCount, r.todayCoins, r.bio, r.distribution, r.status, r.lastActiveAt])
      );
    });
    main.querySelectorAll('[data-sort]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.getAttribute('data-sort');
        if (appState.b01Filter.sortKey !== key) {
          appState.b01Filter.sortKey = key;
          appState.b01Filter.sortDir = 'desc';
        } else if (appState.b01Filter.sortDir === 'desc') {
          appState.b01Filter.sortDir = 'asc';
        } else {
          appState.b01Filter.sortKey = '';
          appState.b01Filter.sortDir = '';
        }
        renderB01();
      });
    });
    main.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyId(b.getAttribute('data-copy'))));
    main.querySelectorAll('[data-jump-room-log]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!rolePerm().boards.includes('b05')) {
          showToast('当前角色无权查看送礼流水看板', 'warn');
          return;
        }
        appState.b05Filter.q = b.getAttribute('data-jump-room-log');
        appState.board = 'b05';
        renderAll();
      });
    });
    main.querySelectorAll('[data-room-detail]').forEach((b) => b.addEventListener('click', () => openRoomDetailDrawer(b.getAttribute('data-room-detail'))));
    main.querySelectorAll('[data-room-edit]').forEach((b) => b.addEventListener('click', () => openRoomEditModal(b.getAttribute('data-room-edit'))));
    main.querySelectorAll('[data-room-ban]').forEach((b) => b.addEventListener('click', () => openRoomBanModal(b.getAttribute('data-room-ban'))));
  }

  function openRoomDetailDrawer(showId, activeTab = 'seats') {
    const room = DATA.rooms.find((r) => r.showId === showId);
    if (!room) return;
    const perm = rolePerm();
    const renderTabBody = () => {
      if (activeTab === 'seats') {
        return `
          <div class="info-strip info">${ICONS.info}<span>强制抱下麦 / 禁麦操作将立即递增房间快照版本号并推送 RTC/RTM 强制执行（KB-015 防僵尸麦位）。</span></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>麦位号</th><th>麦位状态</th><th>麦上用户 / Show ID</th><th>上麦时间</th><th>麦位计数器(日清零)</th><th>操作</th></tr></thead>
              <tbody>
                ${
                  room.seats.length === 0
                    ? '<tr><td colspan="6"><div class="empty-state"><p>当前房间无活跃麦位快照</p></div></td></tr>'
                    : room.seats
                        .map(
                          (s) => `
                  <tr>
                    <td><strong>#${s.seatNo}</strong> ${s.role === 'HOST' ? '<span class="pill pill-blue">HOST</span>' : ''}</td>
                    <td>${
                      s.status === 'occupied'
                        ? '<span class="pill pill-green">有人</span>'
                        : s.status === 'muted'
                        ? '<span class="pill pill-orange">已禁麦</span>'
                        : s.status === 'locked'
                        ? '<span class="pill pill-red">已锁麦</span>'
                        : '<span class="pill pill-gray">空麦</span>'
                    }</td>
                    <td>${s.userName ? `${esc(s.userName)} <span class="mono" style="color:var(--text-3)">(${esc(s.userId)})</span>` : '-'}</td>
                    <td class="mono">${esc(s.upAt || '-')}</td>
                    <td class="num">${fmtInt(s.heartCount)}</td>
                    <td>
                      ${
                        s.userName && perm.canBanRoom
                          ? `<div class="action-group">
                              <button type="button" class="link-btn warn" data-seat-mute="${s.seatNo}">${s.status === 'muted' ? '解禁麦' : '强制禁麦'}</button>
                              <button type="button" class="link-btn danger" data-seat-kick="${s.seatNo}">抱下麦</button>
                             </div>`
                          : '<span style="color:var(--text-3)">-</span>'
                      }
                    </td>
                  </tr>`
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>`;
      }
      if (activeTab === 'admins') {
        return `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>管理员昵称</th><th>管理员 Show ID</th><th>任命时间</th><th>操作</th></tr></thead>
              <tbody>
                ${
                  room.admins.length === 0
                    ? '<tr><td colspan="4"><div class="empty-state"><p>该房间暂未设置房间管理员</p></div></td></tr>'
                    : room.admins
                        .map(
                          (a) => `
                  <tr>
                    <td>${esc(a.userName)}</td>
                    <td class="mono">${esc(a.userId)}</td>
                    <td class="mono">${esc(a.appointedAt)}</td>
                    <td>${perm.canEditRoom ? `<button type="button" class="link-btn danger" data-rm-admin="${esc(a.userId)}">移除管理员</button>` : '-'}</td>
                  </tr>`
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>`;
      }
      return `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>被处置用户 / ID</th><th>管控类型</th><th>操作人 ID</th><th>生效时间</th><th>自动解禁时间</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              ${
                room.bans.length === 0
                  ? '<tr><td colspan="7"><div class="empty-state"><p>该房间暂无 24h 踢出或房间拉黑记录</p></div></td></tr>'
                  : room.bans
                      .map(
                        (b, idx) => `
                <tr>
                  <td>${esc(b.userName)} <span class="mono" style="color:var(--text-3)">(${esc(b.userId)})</span></td>
                  <td>${b.type === 'blacklist' ? '<span class="pill pill-red">房间拉黑-永久</span>' : '<span class="pill pill-orange">踢出房间-24h</span>'}</td>
                  <td class="mono">${esc(b.operatorId)}</td>
                  <td class="mono">${esc(b.createdAt)}</td>
                  <td class="mono">${esc(b.expireAt)}</td>
                  <td>${b.status === 'active' ? '<span class="status-badge"><span class="dot dot-red"></span>生效中</span>' : '<span class="status-badge"><span class="dot dot-gray"></span>已解除</span>'}</td>
                  <td>${b.status === 'active' && perm.canEditRoom ? `<button type="button" class="link-btn" data-unban-idx="${idx}">后台解除</button>` : '-'}</td>
                </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>`;
    };

    const bodyHtml = `
      <div class="detail-kv-grid">
        <div><div class="detail-kv-label">房间 Show ID / 底层 ID</div><div class="detail-kv-val mono">${esc(room.showId)} / ${esc(room.roomId)}</div></div>
        <div><div class="detail-kv-label">房主昵称 / Show ID</div><div class="detail-kv-val">${esc(room.hostName)} (${esc(room.hostShowId)})</div></div>
        <div><div class="detail-kv-label">当前状态 / 麦位</div><div class="detail-kv-val">${roomStatusBadge(room)} · ${room.micType} 麦</div></div>
        <div><div class="detail-kv-label">所属国家标签</div><div class="detail-kv-val">${esc(countryName(room.country))}</div></div>
        <div><div class="detail-kv-label">在麦 / 实时在线</div><div class="detail-kv-val num">${room.onMicCount} / ${room.onlineCount}</div></div>
        <div><div class="detail-kv-label">今日房内流水</div><div class="detail-kv-val num">${fmtInt(room.todayCoins)} 金币</div></div>
        <div style="grid-column:1 / -1;"><div class="detail-kv-label">房间公告 / Bio（上限 300 字符）</div><div class="detail-kv-val">${esc(room.bio || '暂无公告')}</div></div>
      </div>
      <div>
        <div class="tab-bar">
          <button type="button" class="tab-btn ${activeTab === 'seats' ? 'active' : ''}" data-drawer-tab="seats">实时麦位状态 (${room.seats.length})</button>
          <button type="button" class="tab-btn ${activeTab === 'admins' ? 'active' : ''}" data-drawer-tab="admins">房间管理员 (${room.admins.length})</button>
          <button type="button" class="tab-btn ${activeTab === 'bans' ? 'active' : ''}" data-drawer-tab="bans">24h 踢出 & 房间黑名单 (${room.bans.length})</button>
        </div>
        ${renderTabBody()}
      </div>
    `;

    const footerHtml = `
      ${perm.canBanRoom && room.status !== 'dissolved' ? `<button type="button" class="btn btn-danger-soft" id="drawer-clear-chat">强制清空公屏</button>` : ''}
      <button type="button" class="btn btn-secondary" data-close-drawer>关闭</button>
    `;

    openDrawer({
      title: `房间实时详情 · ${room.name} (${room.showId})`,
      bodyHtml,
      footerHtml,
      onMount(el) {
        el.querySelectorAll('[data-drawer-tab]').forEach((t) => {
          t.addEventListener('click', () => openRoomDetailDrawer(showId, t.getAttribute('data-drawer-tab')));
        });
        el.querySelectorAll('[data-seat-mute]').forEach((b) => {
          b.addEventListener('click', () => {
            const seatNo = Number(b.getAttribute('data-seat-mute'));
            const seat = room.seats.find((s) => s.seatNo === seatNo);
            if (!seat) return;
            seat.status = seat.status === 'muted' ? 'occupied' : 'muted';
            showToast(`已对 #${seatNo} 麦执行${seat.status === 'muted' ? '强制禁麦' : '解除禁麦'}并推送快照`, 'success');
            openRoomDetailDrawer(showId, 'seats');
          });
        });
        el.querySelectorAll('[data-seat-kick]').forEach((b) => {
          b.addEventListener('click', () => {
            const seatNo = Number(b.getAttribute('data-seat-kick'));
            const seat = room.seats.find((s) => s.seatNo === seatNo);
            if (!seat) return;
            const kicked = seat.userName;
            seat.status = 'empty';
            seat.userName = '';
            seat.userId = '';
            seat.upAt = '';
            seat.heartCount = 0;
            room.onMicCount = Math.max(0, room.onMicCount - 1);
            if (room.onMicCount === 0 && room.status === 'live') room.status = 'idle';
            showToast(`已将 ${kicked} 强制抱下 #${seatNo} 麦（快照版本号+1）`, 'success');
            renderB01();
            openRoomDetailDrawer(showId, 'seats');
          });
        });
        el.querySelectorAll('[data-rm-admin]').forEach((b) => {
          b.addEventListener('click', () => {
            const uid = b.getAttribute('data-rm-admin');
            room.admins = room.admins.filter((a) => a.userId !== uid);
            showToast(`已移除房管 ${uid}`, 'success');
            openRoomDetailDrawer(showId, 'admins');
          });
        });
        el.querySelectorAll('[data-unban-idx]').forEach((b) => {
          b.addEventListener('click', () => {
            const idx = Number(b.getAttribute('data-unban-idx'));
            if (room.bans[idx]) room.bans[idx].status = 'released';
            showToast('已后台解除该用户房内限制', 'success');
            openRoomDetailDrawer(showId, 'bans');
          });
        });
        const clr = el.querySelector('#drawer-clear-chat');
        if (clr) {
          clr.addEventListener('click', () => {
            showToast(`已强制清空房间 ${room.showId} 公屏并下发系统清屏回显`, 'success');
          });
        }
      }
    });
  }

  function openRoomEditModal(showId) {
    const room = DATA.rooms.find((r) => r.showId === showId);
    if (!room) return;
    openModal({
      title: `编辑房间运营信息 · ${room.showId}`,
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">房间名称（1–30 字符）</label>
              <input type="text" class="control-input" name="name" value="${esc(room.name)}" placeholder="请输入房间名称（1-30字符）" maxlength="35">
              <span class="field-error" data-err="name"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">所属国家标签</label>
              <select class="control-select" name="country">
                ${DATA.countries.map((c) => `<option value="${c.code}" ${room.country === c.code ? 'selected' : ''}>${c.code} · ${esc(c.nameEn)}</option>`).join('')}
              </select>
              <span class="field-error" data-err="country"></span>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label">房间公告 / Bio（上限 300 字符 · 已按蓝湖锁定）<span id="bio-counter" style="margin-left:auto;color:var(--text-3);font-weight:400;">${(room.bio || '').length}/300</span></label>
            <textarea class="control-textarea" name="bio" placeholder="请输入房间公告或留空清空违规公告（最多300字符）">${esc(room.bio || '')}</textarea>
            <span class="field-error" data-err="bio"></span>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">首页分发策略</label>
              <select class="control-select" name="distribution" id="room-edit-dist">
                <option value="normal" ${room.distribution === 'normal' ? 'selected' : ''}>正常分发（按实时在线降序）</option>
                <option value="pinned" ${room.distribution === 'pinned' ? 'selected' : ''}>人工置顶</option>
                <option value="hidden" ${room.distribution === 'hidden' ? 'selected' : ''}>禁止上首页（仅支持搜索进房）</option>
              </select>
              <span class="field-error" data-err="distribution"></span>
            </div>
            <div class="form-field" id="pin-weight-wrap" style="${room.distribution === 'pinned' ? '' : 'display:none;'}">
              <label class="form-label is-required">置顶排序权重（越小越靠前）</label>
              <input type="number" class="control-input" name="pinWeight" value="${room.pinWeight || 10}" placeholder="请输入正整数权重">
              <span class="field-error" data-err="pinWeight"></span>
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="modal-save-room">保存修改</button>`,
      onMount(dialog) {
        const bioInput = dialog.querySelector('[name="bio"]');
        const counter = dialog.querySelector('#bio-counter');
        bioInput.addEventListener('input', () => {
          counter.textContent = `${bioInput.value.length}/300`;
          counter.style.color = bioInput.value.length > 300 ? 'var(--danger)' : 'var(--text-3)';
        });
        const distSel = dialog.querySelector('#room-edit-dist');
        const pinWrap = dialog.querySelector('#pin-weight-wrap');
        distSel.addEventListener('change', () => {
          pinWrap.style.display = distSel.value === 'pinned' ? '' : 'none';
        });
        const validator = bindFieldValidation(dialog, {
          name: (c) => {
            const v = c.querySelector('[name="name"]').value.trim();
            if (!v) return '请输入房间名称';
            if (v.length > 30) return '房间名称不能超过 30 个字符';
            return '';
          },
          bio: (c) => (c.querySelector('[name="bio"]').value.length > 300 ? '房间公告/Bio 不能超过 300 个字符' : ''),
          pinWeight: (c) => {
            if (c.querySelector('[name="distribution"]').value !== 'pinned') return '';
            const n = Number(c.querySelector('[name="pinWeight"]').value);
            return !Number.isInteger(n) || n < 1 ? '请输入大于 0 的整数置顶权重' : '';
          }
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#modal-save-room').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          room.name = dialog.querySelector('[name="name"]').value.trim();
          room.country = dialog.querySelector('[name="country"]').value;
          room.bio = dialog.querySelector('[name="bio"]').value.trim();
          room.distribution = distSel.value;
          room.pinWeight = room.distribution === 'pinned' ? Number(dialog.querySelector('[name="pinWeight"]').value) : 0;
          closeModal();
          showToast(`房间 ${room.showId} 运营配置已保存并立即生效`, 'success');
          renderB01();
        });
      }
    });
  }

  function openRoomBanModal(showId) {
    const room = DATA.rooms.find((r) => r.showId === showId);
    if (!room) return;
    if (room.status.startsWith('banned')) {
      room.status = 'idle';
      room.banExpireAt = '';
      room.distribution = 'normal';
      showToast(`已解除房间 ${room.showId} 封禁，状态恢复为空闲`, 'success');
      renderB01();
      return;
    }
    openModal({
      title: `高危操作：封禁房间 ${room.showId}`,
      bodyHtml: `
        <div class="form-stack">
          <div class="info-strip danger">${ICONS.info}<span>封禁将立即强制清退房内所有在线及麦上用户、销毁 RTC 会话、移出首页与搜索，并调用 IM 系统通知触达房主。</span></div>
          <div class="form-field">
            <label class="form-label is-required">封禁时长</label>
            <select class="control-select" name="duration">
              <option value="">请选择封禁时长</option>
              <option value="24h">临时封禁 24 小时</option>
              <option value="7d">临时封禁 7 天</option>
              <option value="perm">永久封禁</option>
            </select>
            <span class="field-error" data-err="duration"></span>
          </div>
          <div class="form-field">
            <label class="form-label is-required">封禁原因（同步下发系统通知）</label>
            <textarea class="control-textarea" name="reason" placeholder="请输入具体违规原因，如 Advertising harassment / 恶意引流"></textarea>
            <span class="field-error" data-err="reason"></span>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-danger" id="modal-confirm-ban">确认强制封禁</button>`,
      onMount(dialog) {
        const validator = bindFieldValidation(dialog, {
          duration: (c) => (!c.querySelector('[name="duration"]').value ? '请选择封禁时长' : ''),
          reason: (c) => (!c.querySelector('[name="reason"]').value.trim() ? '请输入封禁原因' : '')
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#modal-confirm-ban').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          const dur = dialog.querySelector('[name="duration"]').value;
          room.status = dur === 'perm' ? 'banned_perm' : 'banned_temp';
          room.banExpireAt = dur === '24h' ? '2026-12-11 14:30:00' : dur === '7d' ? '2026-12-17 14:30:00' : '永久';
          room.onMicCount = 0;
          room.onlineCount = 0;
          room.distribution = 'hidden';
          room.seats = [];
          closeModal();
          showToast(`房间 ${room.showId} 已强制封禁并清退在房用户`, 'success');
          renderB01();
        });
      }
    });
  }

  // =========================================================================
  // B02: 首页分发与房间全局配置 (国家标签 / 首页 Banner / 全局配置[无音乐开关])
  // =========================================================================
  function renderB02() {
    const tabNames = { country: '首页国家标签配置', banner: '首页 Banner 配置', global: '房间全局默认配置' };
    renderBreadcrumb(tabNames[appState.b02Tab]);
    const perm = rolePerm();
    const main = document.getElementById('app-main');

    const tabBarHtml = `
      <div class="tab-bar" style="margin-bottom:0;border-bottom:0;">
        <button type="button" class="tab-btn ${appState.b02Tab === 'country' ? 'active' : ''}" data-b02-tab="country">2.1 首页国家标签配置</button>
        <button type="button" class="tab-btn ${appState.b02Tab === 'banner' ? 'active' : ''}" data-b02-tab="banner">2.2 首页 Banner 配置（无配置默认隐藏）</button>
        <button type="button" class="tab-btn ${appState.b02Tab === 'global' ? 'active' : ''}" data-b02-tab="global">2.3 房间全局默认配置</button>
      </div>
    `;

    let panelHtml = '';
    if (appState.b02Tab === 'country') {
      const st = appState.b02CountryFilter.status;
      const list = DATA.countries
        .filter((c) => !st || (st === 'enabled' ? c.enabled : !c.enabled))
        .sort((a, b) => a.sort - b.sort);
      panelHtml = `
        <section class="card annotatable" data-spec-key="b02-country" data-spec-title="B02.1 首页国家标签配置" data-spec-note="支持后台新增国家标签与排序权重，控制首页 Country Tab 展示与顺序。">
          <div class="card-header">
            <div class="filter-bar">
              <div class="filter-item">
                <label>状态</label>
                <select class="control-select ${!st ? 'is-placeholder' : ''}" id="b02-c-status">
                  <option value="">请选择状态</option>
                  <option value="enabled" ${st === 'enabled' ? 'selected' : ''}>启用</option>
                  <option value="disabled" ${st === 'disabled' ? 'selected' : ''}>停用</option>
                </select>
              </div>
              <button type="button" class="btn btn-secondary" id="b02-c-reset">重置</button>
            </div>
            <div class="card-actions">
              ${perm.canEditConfig ? `<button type="button" class="btn btn-primary" id="b02-add-country">${ICONS.plus} 新增国家标签</button>` : ''}
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>标签 ID</th><th>ISO 码</th><th>展示名称 (EN / TR / AR)</th><th>国旗图标</th><th>排序权重</th><th>当前在播房数</th><th>状态</th><th>最后操作人 / 时间</th><th>操作</th></tr></thead>
              <tbody>
                ${list
                  .map((c) => {
                    const liveCnt = DATA.rooms.filter((r) => r.country === c.code && r.status === 'live').length;
                    return `
                  <tr>
                    <td class="mono">${esc(c.id)}</td>
                    <td><strong>${esc(c.code)}</strong></td>
                    <td>${esc(c.nameEn)} / ${esc(c.nameTr)} / <span dir="rtl">${esc(c.nameAr)}</span></td>
                    <td><span class="pill" style="background:${esc(c.color)};color:#fff;">${esc(c.code)}</span></td>
                    <td class="num">${c.sort}</td>
                    <td class="num"><button type="button" class="link-btn" data-jump-country="${esc(c.code)}">${liveCnt} 间</button></td>
                    <td>
                      <label class="switch">
                        <input type="checkbox" ${c.enabled ? 'checked' : ''} ${!perm.canEditConfig ? 'disabled' : ''} data-toggle-country="${esc(c.id)}">
                        <span class="switch-slider"></span>
                      </label>
                    </td>
                    <td class="mono">${esc(c.updatedBy)} · ${esc(c.updatedAt)}</td>
                    <td>${perm.canEditConfig ? `<button type="button" class="link-btn" data-edit-country="${esc(c.id)}">编辑</button>` : '-'}</td>
                  </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    } else if (appState.b02Tab === 'banner') {
      const bf = appState.b02BannerFilter;
      const activeCount = DATA.banners.filter((b) => b.status === 'active').length;
      const list = DATA.banners
        .filter((b) => (!bf.status || b.status === bf.status) && (!bf.country || b.countries.includes('ALL') || b.countries.includes(bf.country)))
        .sort((a, b) => a.sort - b.sort);

      panelHtml = `
        <div class="info-strip ${activeCount === 0 ? 'warn' : 'info'}">
          ${ICONS.info}
          <span>${
            activeCount === 0
              ? '当前无「生效中」的首页 Banner：C 端首页将自动隐藏 Banner 模块并收起占位间距（展示蓝湖《首页无banner》布局）。'
              : `当前共 ${activeCount} 条「生效中」首页 Banner（规格 366×100，支持 EN/TR/AR 三语配图防 RTL 错乱）；若全部下线，C 端首页默认自动隐藏。`
          }</span>
        </div>
        <section class="card annotatable" data-spec-key="b02-banner" data-spec-title="B02.2 首页 Banner 配置（无生效默认隐藏）" data-spec-note="纳入 MVP 必上；无生效 Banner 时客户端首页默认隐藏并收起间距；曝光按 KB-012 有效曝光统计。">
          <div class="card-header">
            <div class="filter-bar">
              <div class="filter-item">
                <label>状态</label>
                <select class="control-select ${!bf.status ? 'is-placeholder' : ''}" id="b02-b-status">
                  <option value="">请选择状态</option>
                  <option value="active" ${bf.status === 'active' ? 'selected' : ''}>生效中</option>
                  <option value="scheduled" ${bf.status === 'scheduled' ? 'selected' : ''}>待生效</option>
                  <option value="offline" ${bf.status === 'offline' ? 'selected' : ''}>已下线</option>
                </select>
              </div>
              <div class="filter-item">
                <label>投放国家</label>
                <select class="control-select ${!bf.country ? 'is-placeholder' : ''}" id="b02-b-country">
                  <option value="">请选择投放国家</option>
                  ${DATA.countries.map((c) => `<option value="${c.code}" ${bf.country === c.code ? 'selected' : ''}>${c.code} · ${esc(c.nameEn)}</option>`).join('')}
                </select>
              </div>
              <button type="button" class="btn btn-secondary" id="b02-b-reset">重置</button>
            </div>
            <div class="card-actions">
              ${perm.canEditConfig ? `<button type="button" class="btn btn-primary" id="b02-add-banner">${ICONS.plus} 新建 Banner</button>` : ''}
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Banner ID</th><th>内部备注名</th><th>Banner 图 (EN / TR / AR · 366×100)</th><th>跳转类型 / 地址</th><th>投放国家</th><th>生效时间段 (UTC+3)</th><th>排序</th><th>状态</th><th>有效曝光 / 点击 / CTR</th><th>操作</th></tr></thead>
              <tbody>
                ${list
                  .map((b) => {
                    const ctr = b.exposure > 0 ? ((b.clicks / b.exposure) * 100).toFixed(2) + '%' : '0.00%';
                    const jumpLabel = { none: '无跳转', app_route: 'App 内链', h5: '应用内 H5', external: '外部浏览器' }[b.jumpType];
                    return `
                  <tr>
                    <td class="mono">${esc(b.id)}</td>
                    <td style="font-weight:500;">${esc(b.remark)}</td>
                    <td>
                      <div class="banner-preview-box" style="background:${esc(b.color)}" title="EN: ${esc(b.imgEn)} | TR: ${esc(b.imgTr || '兜底EN')} | AR: ${esc(b.imgAr || '兜底EN')}">${esc(b.imgEn)}</div>
                      <div style="font-size:11px;color:var(--text-3);margin-top:3px;">TR:${b.imgTr ? '已配' : '兜底EN'} · AR:${b.imgAr ? '已配(RTL)' : '兜底EN'}</div>
                    </td>
                    <td>
                      <div><span class="pill pill-gray">${jumpLabel}</span></div>
                      <div class="truncate-cell mono" style="max-width:160px;font-size:11.5px;color:var(--text-3);margin-top:3px;" title="${esc(b.jumpUrl)}">${esc(b.jumpUrl || '-')}</div>
                    </td>
                    <td>${b.countries.map((c) => `<span class="pill pill-blue" style="margin-right:3px;">${esc(c)}</span>`).join('')}</td>
                    <td class="mono" style="font-size:12px;">${esc(b.startAt)}<br>~ ${esc(b.endAt)}</td>
                    <td class="num">${b.sort}</td>
                    <td>${
                      b.status === 'active'
                        ? '<span class="status-badge"><span class="dot dot-green"></span>生效中</span>'
                        : b.status === 'scheduled'
                        ? '<span class="status-badge"><span class="dot dot-blue"></span>待生效</span>'
                        : '<span class="status-badge"><span class="dot dot-gray"></span>已下线</span>'
                    }</td>
                    <td class="num" style="font-size:12.5px;">${fmtInt(b.exposure)} / ${fmtInt(b.clicks)}<div style="color:var(--primary);font-weight:500;">CTR ${ctr}</div></td>
                    <td>
                      <div class="action-group">
                        ${perm.canEditConfig ? `<button type="button" class="link-btn" data-edit-banner="${esc(b.id)}">编辑</button>` : ''}
                        ${perm.canEditConfig && b.status !== 'offline' ? `<button type="button" class="link-btn danger" data-offline-banner="${esc(b.id)}">下线</button>` : ''}
                        ${perm.canEditConfig && b.status === 'offline' ? `<button type="button" class="link-btn" data-online-banner="${esc(b.id)}">重新上线</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    } else {
      const cfg = DATA.globalConfig;
      const pool = cfg.showIdPool;
      const usedPct = ((pool.used / pool.total) * 100).toFixed(2);
      const remain = pool.total - pool.used;
      panelHtml = `
        <section class="card annotatable" data-spec-key="b02-global" data-spec-title="B02.3 房间全局默认配置（无本地音乐开关）" data-spec-note="仅超级管理员可修改。已按最新决议移除本地音乐全局开关；保留三语欢迎语、默认麦位数、瀑布流门槛、清零时区与7位Show ID号段池监控。">
          <div class="card-header">
            <div class="card-title-group">
              <h2 class="card-title">房间全局默认参数</h2>
              <span class="card-sub">${perm.canEditGlobal ? '当前为超级管理员视角，可保存生效' : '当前角色仅只读查看（需超级管理员修改）'} · 本期不做本地音乐全局开关</span>
            </div>
          </div>
          <div class="config-form-wrap form-stack" id="b02-global-form">
            <div class="form-field">
              <label class="form-label is-required">进房默认系统欢迎语 · English (EN，上限 300 字符)</label>
              <textarea class="control-textarea" name="welcomeEn" ${!perm.canEditGlobal ? 'disabled' : ''} placeholder="请输入英文进房默认欢迎语">${esc(cfg.welcomeEn)}</textarea>
              <span class="field-error" data-err="welcomeEn"></span>
            </div>
            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label is-required">进房默认欢迎语 · Turkish (TR)</label>
                <textarea class="control-textarea" name="welcomeTr" ${!perm.canEditGlobal ? 'disabled' : ''} placeholder="请输入土耳其语进房欢迎语">${esc(cfg.welcomeTr)}</textarea>
                <span class="field-error" data-err="welcomeTr"></span>
              </div>
              <div class="form-field">
                <label class="form-label is-required">进房默认欢迎语 · Arabic (AR · RTL)</label>
                <textarea class="control-textarea" dir="rtl" name="welcomeAr" ${!perm.canEditGlobal ? 'disabled' : ''} placeholder="请输入阿拉伯语进房欢迎语">${esc(cfg.welcomeAr)}</textarea>
                <span class="field-error" data-err="welcomeAr"></span>
              </div>
            </div>
            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label is-required">个人新房默认麦位数</label>
                <select class="control-select" name="defaultMicType" ${!perm.canEditGlobal ? 'disabled' : ''}>
                  <option value="10" ${cfg.defaultMicType === 10 ? 'selected' : ''}>10 麦 (默认 · 2×5)</option>
                  <option value="15" ${cfg.defaultMicType === 15 ? 'selected' : ''}>15 麦 (3×5)</option>
                  <option value="20" ${cfg.defaultMicType === 20 ? 'selected' : ''}>20 麦 (4×5)</option>
                </select>
              </div>
              <div class="form-field">
                <label class="form-label is-required">首页瀑布流准入最低在麦人数</label>
                <input type="number" class="control-input" name="minHotOnMic" value="${cfg.minHotOnMic}" ${!perm.canEditGlobal ? 'disabled' : ''} placeholder="请输入 1-5 的正整数">
                <span class="field-error" data-err="minHotOnMic"></span>
              </div>
            </div>
            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label is-required">榜单与麦位计数器清零基准时区（高危）</label>
                <select class="control-select" name="resetTimezone" ${!perm.canEditGlobal ? 'disabled' : ''}>
                  <option value="UTC+3" ${cfg.resetTimezone === 'UTC+3' ? 'selected' : ''}>UTC+3（利雅得 / 伊斯坦布尔 · 推荐）</option>
                  <option value="UTC+4" ${cfg.resetTimezone === 'UTC+4' ? 'selected' : ''}>UTC+4（迪拜）</option>
                  <option value="UTC+0" ${cfg.resetTimezone === 'UTC+0' ? 'selected' : ''}>UTC+0（标准时间）</option>
                </select>
                <span class="field-hint">修改清零时区将延迟至次日 00:00:00 生效，避免当日榜单数据错乱。</span>
              </div>
              <div class="form-field">
                <label class="form-label">房间 Show ID 号段池监控（只读）</label>
                <div style="padding:10px 12px;background:var(--bg-subtle);border-radius:4px;border:1px solid var(--border-1);">
                  <div style="display:flex;justify-content:space-between;font-size:12.5px;">
                    <span>当前号段：<strong>${pool.digits} 位随机号</strong>（永不回收）</span>
                    <span class="num">已用 ${usedPct}%</span>
                  </div>
                  <div class="pool-meter"><div class="pool-meter-fill" style="width:${Math.max(3, Number(usedPct))}%"></div></div>
                  <div style="font-size:12px;color:var(--text-3);">已分配 ${fmtInt(pool.used)} / 剩余 ${fmtInt(remain)}（剩余 &lt; ${pool.alertThresholdPct}% 飞书告警并自动扩 8 位）</div>
                </div>
              </div>
            </div>
            ${
              perm.canEditGlobal
                ? `<div class="form-footer"><button type="button" class="btn btn-primary" id="b02-save-global">保存全局配置</button></div>`
                : ''
            }
          </div>
        </section>
      `;
    }

    main.innerHTML = `<div class="card" style="padding:4px 20px 0;">${tabBarHtml}</div>${panelHtml}`;

    main.querySelectorAll('[data-b02-tab]').forEach((t) => {
      t.addEventListener('click', () => {
        appState.b02Tab = t.getAttribute('data-b02-tab');
        renderB02();
      });
    });

    if (appState.b02Tab === 'country') {
      document.getElementById('b02-c-status').addEventListener('change', (e) => {
        appState.b02CountryFilter.status = e.target.value;
        renderB02();
      });
      document.getElementById('b02-c-reset').addEventListener('click', () => {
        appState.b02CountryFilter.status = '';
        renderB02();
      });
      const addBtn = document.getElementById('b02-add-country');
      if (addBtn) addBtn.addEventListener('click', () => openCountryModal(null));
      main.querySelectorAll('[data-edit-country]').forEach((b) => b.addEventListener('click', () => openCountryModal(b.getAttribute('data-edit-country'))));
      main.querySelectorAll('[data-toggle-country]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const item = DATA.countries.find((x) => x.id === cb.getAttribute('data-toggle-country'));
          if (item) {
            item.enabled = cb.checked;
            item.updatedAt = nowStr();
            showToast(`国家标签 ${item.code} 已${item.enabled ? '启用' : '停用'}`, 'success');
          }
        });
      });
      main.querySelectorAll('[data-jump-country]').forEach((b) => {
        b.addEventListener('click', () => {
          appState.b01Filter.country = b.getAttribute('data-jump-country');
          appState.board = 'b01';
          renderAll();
        });
      });
    } else if (appState.b02Tab === 'banner') {
      document.getElementById('b02-b-status').addEventListener('change', (e) => {
        appState.b02BannerFilter.status = e.target.value;
        renderB02();
      });
      document.getElementById('b02-b-country').addEventListener('change', (e) => {
        appState.b02BannerFilter.country = e.target.value;
        renderB02();
      });
      document.getElementById('b02-b-reset').addEventListener('click', () => {
        appState.b02BannerFilter = { status: '', country: '' };
        renderB02();
      });
      const addBtn = document.getElementById('b02-add-banner');
      if (addBtn) addBtn.addEventListener('click', () => openBannerModal(null));
      main.querySelectorAll('[data-edit-banner]').forEach((b) => b.addEventListener('click', () => openBannerModal(b.getAttribute('data-edit-banner'))));
      main.querySelectorAll('[data-offline-banner]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = DATA.banners.find((x) => x.id === b.getAttribute('data-offline-banner'));
          if (item) {
            item.status = 'offline';
            showToast(`Banner ${item.id} 已下线`, 'success');
            renderB02();
          }
        });
      });
      main.querySelectorAll('[data-online-banner]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = DATA.banners.find((x) => x.id === b.getAttribute('data-online-banner'));
          if (item) {
            item.status = 'active';
            showToast(`Banner ${item.id} 已恢复生效`, 'success');
            renderB02();
          }
        });
      });
    } else {
      const form = document.getElementById('b02-global-form');
      const saveBtn = document.getElementById('b02-save-global');
      if (saveBtn) {
        const validator = bindFieldValidation(form, {
          welcomeEn: (c) => {
            const v = c.querySelector('[name="welcomeEn"]').value.trim();
            if (!v) return '请输入英文默认进房欢迎语';
            return v.length > 300 ? '欢迎语不能超过 300 字符' : '';
          },
          welcomeTr: (c) => (!c.querySelector('[name="welcomeTr"]').value.trim() ? '请输入土耳其语欢迎语' : ''),
          welcomeAr: (c) => (!c.querySelector('[name="welcomeAr"]').value.trim() ? '请输入阿拉伯语欢迎语' : ''),
          minHotOnMic: (c) => {
            const n = Number(c.querySelector('[name="minHotOnMic"]').value);
            return !Number.isInteger(n) || n < 1 || n > 5 ? '请输入 1–5 的正整数' : '';
          }
        });
        saveBtn.addEventListener('click', () => {
          if (!validator.validateAll()) return;
          DATA.globalConfig.welcomeEn = form.querySelector('[name="welcomeEn"]').value.trim();
          DATA.globalConfig.welcomeTr = form.querySelector('[name="welcomeTr"]').value.trim();
          DATA.globalConfig.welcomeAr = form.querySelector('[name="welcomeAr"]').value.trim();
          DATA.globalConfig.defaultMicType = Number(form.querySelector('[name="defaultMicType"]').value);
          DATA.globalConfig.minHotOnMic = Number(form.querySelector('[name="minHotOnMic"]').value);
          DATA.globalConfig.resetTimezone = form.querySelector('[name="resetTimezone"]').value;
          renderBreadcrumb('房间全局默认配置');
          showToast('房间全局配置已保存并生效', 'success');
        });
      }
    }
  }

  function openCountryModal(id) {
    const existing = id ? DATA.countries.find((c) => c.id === id) : null;
    openModal({
      title: existing ? `编辑国家标签 · ${existing.code}` : '新增首页国家标签',
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">国家代码 (ISO 二位码)</label>
              <input type="text" class="control-input" name="code" value="${esc(existing ? existing.code : '')}" ${existing ? 'disabled' : ''} placeholder="请输入二位码，如 KW / QA">
              <span class="field-error" data-err="code"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">排序权重（升序）</label>
              <input type="number" class="control-input" name="sort" value="${existing ? existing.sort : 10}" placeholder="请输入正整数，数字越小越靠前">
              <span class="field-error" data-err="sort"></span>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">英文展示名 (EN)</label>
              <input type="text" class="control-input" name="nameEn" value="${esc(existing ? existing.nameEn : '')}" placeholder="请输入英文国家名">
              <span class="field-error" data-err="nameEn"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">土耳其语展示名 (TR)</label>
              <input type="text" class="control-input" name="nameTr" value="${esc(existing ? existing.nameTr : '')}" placeholder="请输入土耳其语国家名">
              <span class="field-error" data-err="nameTr"></span>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label is-required">阿拉伯语展示名 (AR · RTL)</label>
            <input type="text" class="control-input" dir="rtl" name="nameAr" value="${esc(existing ? existing.nameAr : '')}" placeholder="请输入阿拉伯语国家名">
            <span class="field-error" data-err="nameAr"></span>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="save-country-btn">保存</button>`,
      onMount(dialog) {
        const validator = bindFieldValidation(dialog, {
          code: (c) => {
            if (existing) return '';
            const v = c.querySelector('[name="code"]').value.trim().toUpperCase();
            if (!/^[A-Z]{2}$/.test(v)) return '请输入 2 位大写英文字母国家代码';
            if (DATA.countries.some((x) => x.code === v)) return '该国家标签已存在，禁止重复创建';
            return '';
          },
          sort: (c) => (Number(c.querySelector('[name="sort"]').value) >= 1 ? '' : '请输入 ≥ 1 的排序权重'),
          nameEn: (c) => (!c.querySelector('[name="nameEn"]').value.trim() ? '请输入英文名称' : ''),
          nameTr: (c) => (!c.querySelector('[name="nameTr"]').value.trim() ? '请输入土耳其语名称' : ''),
          nameAr: (c) => (!c.querySelector('[name="nameAr"]').value.trim() ? '请输入阿拉伯语名称' : '')
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#save-country-btn').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          if (existing) {
            existing.sort = Number(dialog.querySelector('[name="sort"]').value);
            existing.nameEn = dialog.querySelector('[name="nameEn"]').value.trim();
            existing.nameTr = dialog.querySelector('[name="nameTr"]').value.trim();
            existing.nameAr = dialog.querySelector('[name="nameAr"]').value.trim();
            existing.updatedAt = nowStr();
          } else {
            DATA.countries.push({
              id: 'CT-0' + (DATA.countries.length + 1),
              code: dialog.querySelector('[name="code"]').value.trim().toUpperCase(),
              nameEn: dialog.querySelector('[name="nameEn"]').value.trim(),
              nameTr: dialog.querySelector('[name="nameTr"]').value.trim(),
              nameAr: dialog.querySelector('[name="nameAr"]').value.trim(),
              color: '#165DFF',
              sort: Number(dialog.querySelector('[name="sort"]').value),
              enabled: true,
              updatedBy: '冲鸭',
              updatedAt: nowStr()
            });
          }
          closeModal();
          showToast('国家标签配置已保存', 'success');
          renderB02();
        });
      }
    });
  }

  function openBannerModal(id) {
    const existing = id ? DATA.banners.find((b) => b.id === id) : null;
    const initJump = existing ? existing.jumpType : 'none';
    openModal({
      title: existing ? `编辑首页 Banner · ${existing.id}` : '新建首页 Banner',
      wide: true,
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">内部备注名（不外显）</label>
              <input type="text" class="control-input" name="remark" value="${esc(existing ? existing.remark : '')}" placeholder="请输入运营备注名称（1-50字）">
              <span class="field-error" data-err="remark"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">排序权重（升序）</label>
              <input type="number" class="control-input" name="sort" value="${existing ? existing.sort : 10}" placeholder="请输入正整数">
              <span class="field-error" data-err="sort"></span>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">英文版 Banner 图 (EN · 366×100)</label>
              <input type="text" class="control-input" name="imgEn" value="${esc(existing ? existing.imgEn : '')}" placeholder="请输入图片标题/资源名（必填）">
              <span class="field-error" data-err="imgEn"></span>
            </div>
            <div class="form-field">
              <label class="form-label">土耳其语 Banner 图 (TR · 留空兜底 EN)</label>
              <input type="text" class="control-input" name="imgTr" value="${esc(existing ? existing.imgTr : '')}" placeholder="可选，留空自动展示 EN 图">
            </div>
          </div>
          <div class="form-field">
            <label class="form-label">阿拉伯语 Banner 图 (AR · 独立配图适配 RTL)</label>
            <input type="text" class="control-input" dir="rtl" name="imgAr" value="${esc(existing ? existing.imgAr : '')}" placeholder="可选，建议配 RTL 专用 Banner 图">
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">跳转类型</label>
              <select class="control-select" name="jumpType" id="bn-jump-type">
                <option value="none" ${initJump === 'none' ? 'selected' : ''}>无跳转（默认）</option>
                <option value="app_route" ${initJump === 'app_route' ? 'selected' : ''}>App 内链</option>
                <option value="h5" ${initJump === 'h5' ? 'selected' : ''}>应用内 H5</option>
                <option value="external" ${initJump === 'external' ? 'selected' : ''}>外部浏览器</option>
              </select>
            </div>
            <div class="form-field" id="bn-jump-url-wrap" style="${initJump === 'none' ? 'display:none;' : ''}">
              <label class="form-label is-required">跳转地址</label>
              <input type="text" class="control-input" name="jumpUrl" value="${esc(existing ? existing.jumpUrl : '')}" placeholder="请输入 https:// 或 meyko:// 路由">
              <span class="field-error" data-err="jumpUrl"></span>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">生效开始时间 (UTC+3)</label>
              <input type="text" class="control-input mono" name="startAt" value="${esc(existing ? existing.startAt : '2026-12-10 00:00:00')}" placeholder="YYYY-MM-DD HH:mm:ss">
              <span class="field-error" data-err="startAt"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">生效结束时间 (UTC+3)</label>
              <input type="text" class="control-input mono" name="endAt" value="${esc(existing ? existing.endAt : '2026-12-25 23:59:59')}" placeholder="YYYY-MM-DD HH:mm:ss">
              <span class="field-error" data-err="endAt"></span>
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="save-banner-btn">保存 Banner</button>`,
      onMount(dialog) {
        const jt = dialog.querySelector('#bn-jump-type');
        const urlWrap = dialog.querySelector('#bn-jump-url-wrap');
        jt.addEventListener('change', () => {
          urlWrap.style.display = jt.value === 'none' ? 'none' : '';
        });
        const validator = bindFieldValidation(dialog, {
          remark: (c) => (!c.querySelector('[name="remark"]').value.trim() ? '请输入内部备注名' : ''),
          sort: (c) => (Number(c.querySelector('[name="sort"]').value) >= 1 ? '' : '请输入 ≥ 1 的排序权重'),
          imgEn: (c) => (!c.querySelector('[name="imgEn"]').value.trim() ? '请上传/填写英文主 Banner 图' : ''),
          jumpUrl: (c) => {
            if (c.querySelector('[name="jumpType"]').value === 'none') return '';
            const u = c.querySelector('[name="jumpUrl"]').value.trim();
            if (!u) return '请输入跳转地址';
            return /^(https?:\/\/|meyko:\/\/)/i.test(u) ? '' : '地址须以 https://、http:// 或 meyko:// 开头';
          },
          startAt: (c) => (!c.querySelector('[name="startAt"]').value.trim() ? '请输入生效开始时间' : ''),
          endAt: (c) => {
            const s = c.querySelector('[name="startAt"]').value.trim();
            const e = c.querySelector('[name="endAt"]').value.trim();
            if (!e) return '请输入生效结束时间';
            return e <= s ? '结束时间必须晚于开始时间' : '';
          }
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#save-banner-btn').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          const payload = {
            remark: dialog.querySelector('[name="remark"]').value.trim(),
            sort: Number(dialog.querySelector('[name="sort"]').value),
            imgEn: dialog.querySelector('[name="imgEn"]').value.trim(),
            imgTr: dialog.querySelector('[name="imgTr"]').value.trim(),
            imgAr: dialog.querySelector('[name="imgAr"]').value.trim(),
            jumpType: jt.value,
            jumpUrl: jt.value === 'none' ? '' : dialog.querySelector('[name="jumpUrl"]').value.trim(),
            startAt: dialog.querySelector('[name="startAt"]').value.trim(),
            endAt: dialog.querySelector('[name="endAt"]').value.trim()
          };
          if (existing) {
            Object.assign(existing, payload);
          } else {
            DATA.banners.unshift({
              id: 'BN-' + (101 + DATA.banners.length),
              ...payload,
              color: '#165DFF',
              countries: ['ALL'],
              status: 'active',
              exposure: 0,
              clicks: 0
            });
          }
          closeModal();
          showToast('首页 Banner 配置已保存', 'success');
          renderB02();
        });
      }
    });
  }

  // =========================================================================
  // B03: 礼物 SKU 配置看板 (含 Lucky Gift 概率返金币奖池配置)
  // =========================================================================
  function renderB03() {
    renderBreadcrumb();
    const perm = rolePerm();
    const f = appState.b03Filter;
    const rows = DATA.gifts
      .filter((g) => {
        if (f.q && !String(g.id).includes(f.q) && !g.nameEn.toLowerCase().includes(f.q.toLowerCase())) return false;
        if (f.tab && g.tab !== f.tab) return false;
        if (f.scene && !g.scenes.includes(f.scene)) return false;
        if (f.effect && g.effectLevel !== f.effect) return false;
        if (f.status && g.status !== f.status) return false;
        return true;
      })
      .sort((a, b) => a.sort - b.sort);

    const effectMap = { none: '无特效', mic_float: '麦位飘效', fullscreen: '全屏大特效' };
    const main = document.getElementById('app-main');
    main.innerHTML = `
      <div class="info-strip warn">
        ${ICONS.info}
        <span><strong>Lucky Gift 概率返金币机制已启用</strong>：概率档位之和强制校验 = <code>100.00%</code>，修改返奖池与熔断阈值仅限<strong>超级管理员</strong>且须密码二次确认；全屏特效强制开启触摸穿透 + 3 秒加载超时降级（KB-006）。</span>
      </div>
      <section class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>礼物检索</label>
            <input type="text" class="control-input" id="b03-q" value="${esc(f.q)}" placeholder="请输入礼物 ID 或英文名称">
          </div>
          <div class="filter-item">
            <label>分类 Tab</label>
            <select class="control-select ${!f.tab ? 'is-placeholder' : ''}" id="b03-tab">
              <option value="">请选择分类 Tab</option>
              <option value="Gift" ${f.tab === 'Gift' ? 'selected' : ''}>Gift（常规礼物）</option>
              <option value="Lucky Gift" ${f.tab === 'Lucky Gift' ? 'selected' : ''}>Lucky Gift（返币礼物）</option>
            </select>
          </div>
          <div class="filter-item">
            <label>适用场景</label>
            <select class="control-select ${!f.scene ? 'is-placeholder' : ''}" id="b03-scene">
              <option value="">请选择场景</option>
              <option value="voice_room" ${f.scene === 'voice_room' ? 'selected' : ''}>语音房</option>
              <option value="im" ${f.scene === 'im' ? 'selected' : ''}>私聊</option>
            </select>
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select class="control-select ${!f.status ? 'is-placeholder' : ''}" id="b03-status">
              <option value="">请选择状态</option>
              <option value="online" ${f.status === 'online' ? 'selected' : ''}>上架</option>
              <option value="offline" ${f.status === 'offline' ? 'selected' : ''}>下架</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" id="b03-search-btn">查询</button>
            <button type="button" class="btn btn-secondary" id="b03-reset-btn">重置</button>
          </div>
        </div>
      </section>

      <section class="card annotatable" data-spec-key="b03-table" data-spec-title="B03 礼物 SKU 与 Lucky 概率返金币配置" data-spec-note="支持 Gift / Lucky Gift 双Tab配置；Lucky Gift 绑定概率返奖池(总概率=100%、实时理论RTP%、熔断阈值与超管二次确认)。">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">礼物 SKU 配置列表</h2>
            <span class="card-sub">共 ${rows.length} 个 SKU（含 ${rows.filter((x) => x.tab === 'Lucky Gift').length} 个 Lucky 返币礼物）</span>
          </div>
          <div class="card-actions">
            ${perm.canEditGift ? `<button type="button" class="btn btn-primary" id="b03-add-gift">${ICONS.plus} 新增礼物</button>` : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>礼物 ID</th>
                <th>礼物名称 (EN/TR/AR)</th>
                <th>分类 Tab</th>
                <th>适用场景</th>
                <th>售价 / 财富·魅力</th>
                <th>特效层级 / 资源</th>
                <th>角标 / 连击档位</th>
                <th>Lucky 概率返奖池 (RTP / 熔断)</th>
                <th>排序</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map((g) => {
                  const lp = g.luckyPool;
                  const rtp = lp ? calcLuckyRtp(lp.tiers).toFixed(2) + '%' : '-';
                  const maxMult = lp ? Math.max(...lp.tiers.map((t) => t.multiplier)) + 'x' : '-';
                  return `
                <tr>
                  <td class="mono">${g.id}</td>
                  <td>
                    <div class="cell-user">
                      <span class="thumb-square" style="background:${esc(g.color)}">${esc(g.nameEn.slice(0, 2).toUpperCase())}</span>
                      <div>
                        <div style="font-weight:500;">${esc(g.nameEn)}</div>
                        <div style="font-size:11.5px;color:var(--text-3);">${esc(g.nameTr)} · <span dir="rtl">${esc(g.nameAr)}</span></div>
                      </div>
                    </div>
                  </td>
                  <td>${g.tab === 'Lucky Gift' ? '<span class="pill pill-purple">Lucky Gift</span>' : '<span class="pill pill-blue">Gift</span>'}</td>
                  <td>${g.scenes.map((s) => `<span class="pill pill-gray" style="margin-right:3px;">${s === 'voice_room' ? '语音房' : '私聊'}</span>`).join('')}</td>
                  <td class="num"><strong>${fmtInt(g.price)}</strong> 金币<div style="font-size:11.5px;color:var(--text-3);">W:${fmtInt(g.wealthExp)} / C:${fmtInt(g.charmExp)}</div></td>
                  <td><div>${effectMap[g.effectLevel]}</div><div class="mono" style="font-size:11.5px;color:var(--text-3);">${esc(g.effectFormat)}</div></td>
                  <td>
                    ${g.badge ? `<span class="pill pill-orange">${esc(g.badge)}</span>` : '<span style="color:var(--text-3)">无</span>'}
                    <div class="mono" style="font-size:11.5px;color:var(--text-3);margin-top:3px;">${esc(g.combos)}</div>
                  </td>
                  <td>
                    ${
                      lp
                        ? `
                      <div><span class="mono" style="font-weight:600;">${esc(lp.poolId)}</span> · RTP <strong>${rtp}</strong> · 最高 <strong>${maxMult}</strong></div>
                      <div style="font-size:11.5px;margin-top:2px;">
                        ${lp.circuitStatus === 'warning' ? '<span class="pill pill-orange">接近小时预警线</span>' : '<span class="pill pill-green">熔断正常</span>'}
                        <span style="color:var(--text-3);margin-left:4px;">日上限 ${fmtFloorAbbr(lp.dailyCapCoins)}</span>
                      </div>
                    `
                        : '<span style="color:var(--text-3)">常规礼物无返奖</span>'
                    }
                  </td>
                  <td class="num">${g.sort}</td>
                  <td>
                    <label class="switch">
                      <input type="checkbox" ${g.status === 'online' ? 'checked' : ''} ${!perm.canEditGift ? 'disabled' : ''} data-toggle-gift="${g.id}">
                      <span class="switch-slider"></span>
                    </label>
                  </td>
                  <td>
                    <div class="action-group">
                      ${perm.canEditGift ? `<button type="button" class="link-btn" data-edit-gift="${g.id}">编辑</button>` : ''}
                      ${g.tab === 'Lucky Gift' ? `<button type="button" class="link-btn ${perm.canEditLuckyPool ? 'warn' : ''}" data-edit-pool="${g.id}">${perm.canEditLuckyPool ? '配置奖池' : '查看奖池'}</button>` : ''}
                    </div>
                  </td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('b03-search-btn').addEventListener('click', () => {
      appState.b03Filter.q = document.getElementById('b03-q').value.trim();
      appState.b03Filter.tab = document.getElementById('b03-tab').value;
      appState.b03Filter.scene = document.getElementById('b03-scene').value;
      appState.b03Filter.status = document.getElementById('b03-status').value;
      renderB03();
    });
    document.getElementById('b03-reset-btn').addEventListener('click', () => {
      appState.b03Filter = { q: '', tab: '', scene: '', effect: '', status: '' };
      renderB03();
    });
    const addBtn = document.getElementById('b03-add-gift');
    if (addBtn) addBtn.addEventListener('click', () => openGiftModal(null));
    main.querySelectorAll('[data-edit-gift]').forEach((b) => b.addEventListener('click', () => openGiftModal(Number(b.getAttribute('data-edit-gift')))));
    main.querySelectorAll('[data-edit-pool]').forEach((b) => b.addEventListener('click', () => openLuckyPoolModal(Number(b.getAttribute('data-edit-pool')))));
    main.querySelectorAll('[data-toggle-gift]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const g = DATA.gifts.find((x) => x.id === Number(cb.getAttribute('data-toggle-gift')));
        if (g) {
          g.status = cb.checked ? 'online' : 'offline';
          showToast(`礼物 ${g.nameEn} 已${g.status === 'online' ? '上架' : '下架'}（历史流水与主页 Collection 不受影响）`, 'success');
        }
      });
    });
  }

  function openGiftModal(giftId) {
    const existing = giftId ? DATA.gifts.find((g) => g.id === giftId) : null;
    const initTab = existing ? existing.tab : 'Gift';
    const initScenes = existing ? existing.scenes : ['voice_room'];
    openModal({
      title: existing ? `编辑礼物 SKU · #${existing.id} ${existing.nameEn}` : '新增礼物 SKU',
      wide: true,
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">礼物英文名 (EN · 1–24 字符)</label>
              <input type="text" class="control-input" name="nameEn" value="${esc(existing ? existing.nameEn : '')}" placeholder="请输入礼物英文名称">
              <span class="field-error" data-err="nameEn"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">所属分类 Tab</label>
              <select class="control-select" name="tab" id="gift-tab-sel">
                <option value="Gift" ${initTab === 'Gift' ? 'selected' : ''}>Gift（常规礼物）</option>
                <option value="Lucky Gift" ${initTab === 'Lucky Gift' ? 'selected' : ''}>Lucky Gift（含概率返金币）</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label">土耳其语名 (TR · 选填)</label>
              <input type="text" class="control-input" name="nameTr" value="${esc(existing ? existing.nameTr : '')}" placeholder="可选，留空兜底 EN">
            </div>
            <div class="form-field">
              <label class="form-label">阿拉伯语名 (AR · 选填)</label>
              <input type="text" class="control-input" dir="rtl" name="nameAr" value="${esc(existing ? existing.nameAr : '')}" placeholder="可选，留空兜底 EN">
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">售价（金币正整数）</label>
              <input type="number" class="control-input" name="price" value="${existing ? existing.price : ''}" placeholder="请输入 ≥1 的金币整数">
              <span class="field-error" data-err="price"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">适用场景（至少选 1 项）</label>
              <div class="checkbox-row">
                <label class="checkbox-label"><input type="checkbox" name="scene_vr" ${initScenes.includes('voice_room') ? 'checked' : ''}> 语音房</label>
                <label class="checkbox-label"><input type="checkbox" name="scene_im" ${initScenes.includes('im') ? 'checked' : ''}> 私聊</label>
              </div>
              <span class="field-error" data-err="scenes"></span>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">特效播放层级</label>
              <select class="control-select" name="effectLevel">
                <option value="none" ${existing && existing.effectLevel === 'none' ? 'selected' : ''}>无特效</option>
                <option value="mic_float" ${!existing || existing.effectLevel === 'mic_float' ? 'selected' : ''}>麦位飘效</option>
                <option value="fullscreen" ${existing && existing.effectLevel === 'fullscreen' ? 'selected' : ''}>全屏大特效（触摸穿透 + 3秒降级）</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label is-required">连击数量档位（英文逗号分隔）</label>
              <input type="text" class="control-input mono" name="combos" value="${esc(existing ? existing.combos : '1,7,77,177,777')}" placeholder="默认 1,7,77,177,777">
              <span class="field-error" data-err="combos"></span>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label">礼物角标标签</label>
              <select class="control-select" name="badge">
                <option value="" ${!existing || !existing.badge ? 'selected' : ''}>无角标</option>
                <option value="Hot" ${existing && existing.badge === 'Hot' ? 'selected' : ''}>Hot</option>
                <option value="New" ${existing && existing.badge === 'New' ? 'selected' : ''}>New</option>
                <option value="Lucky" ${existing && existing.badge === 'Lucky' ? 'selected' : ''}>Lucky</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label is-required">排序权重（升序）</label>
              <input type="number" class="control-input" name="sort" value="${existing ? existing.sort : 10}" placeholder="数字越小越靠前">
              <span class="field-error" data-err="sort"></span>
            </div>
          </div>
          <div id="gift-lucky-hint" class="info-strip warn" style="${initTab === 'Lucky Gift' ? '' : 'display:none;'}">
            ${ICONS.info}<span>该礼物归属 <strong>Lucky Gift</strong>：保存基础信息后，请由<strong>超级管理员</strong>在列表点击「配置奖池」核定概率档位（总和严格 = 100.00%）与返奖熔断阈值。</span>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="save-gift-btn">保存礼物</button>`,
      onMount(dialog) {
        const tabSel = dialog.querySelector('#gift-tab-sel');
        const hint = dialog.querySelector('#gift-lucky-hint');
        tabSel.addEventListener('change', () => {
          hint.style.display = tabSel.value === 'Lucky Gift' ? '' : 'none';
        });
        const validator = bindFieldValidation(dialog, {
          nameEn: (c) => {
            const v = c.querySelector('[name="nameEn"]').value.trim();
            if (!v) return '请输入礼物英文名称';
            return v.length > 24 ? '英文名不能超过 24 字符' : '';
          },
          price: (c) => {
            const n = Number(c.querySelector('[name="price"]').value);
            return !Number.isInteger(n) || n < 1 ? '请输入 ≥ 1 的金币正整数' : '';
          },
          combos: (c) => (/^\d+(,\d+)*$/.test(c.querySelector('[name="combos"]').value.trim()) ? '' : '请输入英文逗号分隔的正整数，如 1,7,77,177,777'),
          sort: (c) => (Number(c.querySelector('[name="sort"]').value) >= 1 ? '' : '请输入 ≥ 1 的排序权重')
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#save-gift-btn').addEventListener('click', () => {
          const ok = validator.validateAll();
          const scenes = [];
          if (dialog.querySelector('[name="scene_vr"]').checked) scenes.push('voice_room');
          if (dialog.querySelector('[name="scene_im"]').checked) scenes.push('im');
          const sceneOk = validator.setError('scenes', scenes.length === 0 ? '请至少勾选 1 个适用场景' : '');
          if (!ok || !sceneOk) return;
          const price = Number(dialog.querySelector('[name="price"]').value);
          const tab = tabSel.value;
          const base = {
            nameEn: dialog.querySelector('[name="nameEn"]').value.trim(),
            nameTr: dialog.querySelector('[name="nameTr"]').value.trim() || dialog.querySelector('[name="nameEn"]').value.trim(),
            nameAr: dialog.querySelector('[name="nameAr"]').value.trim() || dialog.querySelector('[name="nameEn"]').value.trim(),
            tab,
            scenes,
            price,
            wealthExp: price,
            charmExp: price,
            effectLevel: dialog.querySelector('[name="effectLevel"]').value,
            badge: dialog.querySelector('[name="badge"]').value,
            combos: dialog.querySelector('[name="combos"]').value.trim(),
            sort: Number(dialog.querySelector('[name="sort"]').value)
          };
          if (existing) {
            Object.assign(existing, base);
            if (tab === 'Lucky Gift' && !existing.luckyPool) {
              existing.luckyPool = {
                poolId: 'LP-' + existing.id + '-A',
                roomBroadcastMulti: 50,
                globalBroadcastMulti: 100,
                hourlyCapCoins: 200000,
                dailyCapCoins: 1500000,
                rtpAlertDeltaPct: 15,
                circuitStatus: 'normal',
                tiers: [
                  { label: '未中奖', multiplier: 0, prob: 82.37 },
                  { label: '小奖 2x', multiplier: 2, prob: 15.00 },
                  { label: '中奖 10x', multiplier: 10, prob: 2.40 },
                  { label: '大奖 50x', multiplier: 50, prob: 0.17 },
                  { label: '超级 100x', multiplier: 100, prob: 0.05 },
                  { label: '头奖 500x', multiplier: 500, prob: 0.01 }
                ]
              };
            }
            if (tab !== 'Lucky Gift') existing.luckyPool = null;
          } else {
            const nextId = tab === 'Lucky Gift' ? 2001 + DATA.gifts.length : 1001 + DATA.gifts.length;
            DATA.gifts.push({
              id: nextId,
              ...base,
              color: tab === 'Lucky Gift' ? '#722ED1' : '#165DFF',
              effectFormat: base.effectLevel === 'none' ? '-' : 'SVGA (240KB)',
              status: 'online',
              luckyPool:
                tab === 'Lucky Gift'
                  ? {
                      poolId: 'LP-' + nextId + '-A',
                      roomBroadcastMulti: 50,
                      globalBroadcastMulti: 100,
                      hourlyCapCoins: 200000,
                      dailyCapCoins: 1500000,
                      rtpAlertDeltaPct: 15,
                      circuitStatus: 'normal',
                      tiers: [
                        { label: '未中奖', multiplier: 0, prob: 82.37 },
                        { label: '小奖 2x', multiplier: 2, prob: 15.00 },
                        { label: '中奖 10x', multiplier: 10, prob: 2.40 },
                        { label: '大奖 50x', multiplier: 50, prob: 0.17 },
                        { label: '超级 100x', multiplier: 100, prob: 0.05 },
                        { label: '头奖 500x', multiplier: 500, prob: 0.01 }
                      ]
                    }
                  : null
            });
          }
          closeModal();
          showToast('礼物 SKU 已保存并刷新配置缓存', 'success');
          renderB03();
        });
      }
    });
  }

  function openLuckyPoolModal(giftId) {
    const gift = DATA.gifts.find((g) => g.id === giftId);
    if (!gift || !gift.luckyPool) return;
    const lp = gift.luckyPool;
    const canEdit = rolePerm().canEditLuckyPool;
    const draftTiers = lp.tiers.map((t) => ({ ...t }));

    const renderSummary = (container) => {
      const sum = calcLuckyProbSum(draftTiers);
      const rtp = calcLuckyRtp(draftTiers);
      const bar = container.querySelector('#lucky-sum-bar');
      const isOk = Math.abs(sum - 100) < 0.0001;
      bar.className = 'lucky-summary-bar ' + (isOk ? 'valid' : 'invalid');
      bar.innerHTML = `
        <span>各档位概率合计：<strong>${sum.toFixed(2)}%</strong> ${isOk ? '（校验通过 = 100.00%）' : '（错误：必须严格等于 100.00%，否则阻断保存）'}</span>
        <span>系统核算理论 RTP：<strong>${rtp.toFixed(2)}%</strong>（预期毛利 ${(100 - rtp).toFixed(2)}%）</span>
      `;
    };

    openModal({
      title: `Lucky Gift 概率返金币奖池配置 · #${gift.id} ${gift.nameEn}`,
      wide: true,
      bodyHtml: `
        <div class="form-stack">
          ${!canEdit ? `<div class="info-strip warn">${ICONS.info}<span>当前角色（${esc(rolePerm().label)}）仅可只读查看奖池参数，修改 Lucky 概率与熔断阈值需切换为「超级管理员」。</span></div>` : ''}
          <div class="lucky-section">
            <div class="lucky-section-head">
              <span class="lucky-section-title">奖池标识：${esc(lp.poolId)} · 礼物单价 ${fmtInt(gift.price)} 金币</span>
              <span class="pill ${lp.circuitStatus === 'warning' ? 'pill-orange' : 'pill-green'}">${lp.circuitStatus === 'warning' ? '接近预警线' : '熔断正常'}</span>
            </div>
            <table class="lucky-tiers-table">
              <thead><tr><th>档位说明</th><th>返奖倍数 (×单价)</th><th>单次返奖金币</th><th>中奖概率 (%)</th><th>单项 RTP 贡献</th></tr></thead>
              <tbody id="lucky-tiers-tbody">
                ${draftTiers
                  .map(
                    (t, i) => `
                  <tr>
                    <td>${esc(t.label)}</td>
                    <td><input type="number" class="control-input num" data-tier-mult="${i}" value="${t.multiplier}" ${!canEdit ? 'disabled' : ''}></td>
                    <td class="num" data-tier-coins="${i}">${fmtInt(t.multiplier * gift.price)}</td>
                    <td><input type="number" step="0.01" class="control-input num" data-tier-prob="${i}" value="${t.prob}" ${!canEdit ? 'disabled' : ''}></td>
                    <td class="num" data-tier-rtp="${i}">${(t.multiplier * t.prob).toFixed(2)}%</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
            <div id="lucky-sum-bar" class="lucky-summary-bar valid"></div>
          </div>

          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">单小时全局返奖熔断上限（金币）</label>
              <input type="number" class="control-input num" name="hourlyCapCoins" value="${lp.hourlyCapCoins}" ${!canEdit ? 'disabled' : ''} placeholder="请输入小时熔断上限">
              <span class="field-error" data-err="hourlyCapCoins"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">单日全局返奖熔断上限（金币）</label>
              <input type="number" class="control-input num" name="dailyCapCoins" value="${lp.dailyCapCoins}" ${!canEdit ? 'disabled' : ''} placeholder="请输入单日熔断上限">
              <span class="field-error" data-err="dailyCapCoins"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">房内飘屏 / 全站广播触发倍数</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <input type="number" class="control-input num" style="width:110px;" name="roomBroadcastMulti" value="${lp.roomBroadcastMulti}" ${!canEdit ? 'disabled' : ''}> <span style="color:var(--text-3)">x 房内 /</span>
                <input type="number" class="control-input num" style="width:110px;" name="globalBroadcastMulti" value="${lp.globalBroadcastMulti}" ${!canEdit ? 'disabled' : ''}> <span style="color:var(--text-3)">x 全站</span>
              </div>
            </div>
            <div class="form-field">
              <label class="form-label is-required">实时 RTP 偏离告警阈值 (+%)</label>
              <input type="number" class="control-input num" name="rtpAlertDeltaPct" value="${lp.rtpAlertDeltaPct}" ${!canEdit ? 'disabled' : ''} placeholder="如 15 代表超理论值+15%推飞书告警">
              <span class="field-error" data-err="rtpAlertDeltaPct"></span>
            </div>
          </div>

          ${
            canEdit
              ? `
            <div class="form-field">
              <label class="form-label is-required">超级管理员二次确认口令（高危资损必填）</label>
              <input type="password" class="control-input" name="adminPwd" value="" placeholder="请输入超管操作密码（演示环境输入任意 4 位以上字符即可）">
              <span class="field-error" data-err="adminPwd"></span>
            </div>
          `
              : ''
          }
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>${canEdit ? '取消' : '关闭'}</button>${canEdit ? '<button type="button" class="btn btn-primary" id="save-pool-btn">验证并保存奖池</button>' : ''}`,
      onMount(dialog) {
        renderSummary(dialog);
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        if (!canEdit) return;

        dialog.querySelectorAll('[data-tier-mult], [data-tier-prob]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const idx = Number(inp.getAttribute('data-tier-mult') ?? inp.getAttribute('data-tier-prob'));
            const m = Number(dialog.querySelector(`[data-tier-mult="${idx}"]`).value || 0);
            const p = Number(dialog.querySelector(`[data-tier-prob="${idx}"]`).value || 0);
            draftTiers[idx].multiplier = m;
            draftTiers[idx].prob = p;
            dialog.querySelector(`[data-tier-coins="${idx}"]`).textContent = fmtInt(m * gift.price);
            dialog.querySelector(`[data-tier-rtp="${idx}"]`).textContent = (m * p).toFixed(2) + '%';
            renderSummary(dialog);
          });
        });

        const validator = bindFieldValidation(dialog, {
          hourlyCapCoins: (c) => (Number(c.querySelector('[name="hourlyCapCoins"]').value) >= 1000 ? '' : '小时熔断上限须 ≥ 1,000 金币'),
          dailyCapCoins: (c) => {
            const h = Number(c.querySelector('[name="hourlyCapCoins"]').value);
            const d = Number(c.querySelector('[name="dailyCapCoins"]').value);
            return d < h ? '单日熔断上限不得小于单小时上限' : '';
          },
          rtpAlertDeltaPct: (c) => (Number(c.querySelector('[name="rtpAlertDeltaPct"]').value) >= 1 ? '' : '请输入 ≥ 1 的告警偏离百分比'),
          adminPwd: (c) => (c.querySelector('[name="adminPwd"]').value.trim().length >= 4 ? '' : '请输入至少 4 位超管二次确认口令')
        });

        dialog.querySelector('#save-pool-btn').addEventListener('click', () => {
          const fieldsOk = validator.validateAll();
          const probSum = calcLuckyProbSum(draftTiers);
          if (Math.abs(probSum - 100) >= 0.0001) {
            renderSummary(dialog);
            showToast(`保存被拦截：概率合计为 ${probSum.toFixed(2)}%，必须严格等于 100.00%`, 'error');
            return;
          }
          if (!fieldsOk) return;
          lp.tiers = draftTiers;
          lp.hourlyCapCoins = Number(dialog.querySelector('[name="hourlyCapCoins"]').value);
          lp.dailyCapCoins = Number(dialog.querySelector('[name="dailyCapCoins"]').value);
          lp.roomBroadcastMulti = Number(dialog.querySelector('[name="roomBroadcastMulti"]').value);
          lp.globalBroadcastMulti = Number(dialog.querySelector('[name="globalBroadcastMulti"]').value);
          lp.rtpAlertDeltaPct = Number(dialog.querySelector('[name="rtpAlertDeltaPct"]').value);
          closeModal();
          showToast(`Lucky 奖池 ${lp.poolId} 已生效（理论 RTP ${calcLuckyRtp(lp.tiers).toFixed(2)}%），审计日志已落库`, 'success');
          renderB03();
        });
      }
    });
  }

  // =========================================================================
  // B04: 麦位表情包配置看板
  // =========================================================================
  function renderB04() {
    renderBreadcrumb();
    const perm = rolePerm();
    const f = appState.b04Filter;
    const rows = DATA.micEmojis
      .filter((e) => (!f.type || e.resourceType === f.type) && (!f.status || e.status === f.status))
      .sort((a, b) => a.sort - b.sort);

    const main = document.getElementById('app-main');
    main.innerHTML = `
      <section class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>资源类型</label>
            <select class="control-select ${!f.type ? 'is-placeholder' : ''}" id="b04-type">
              <option value="">请选择资源类型</option>
              <option value="静态图" ${f.type === '静态图' ? 'selected' : ''}>静态图</option>
              <option value="SVGA" ${f.type === 'SVGA' ? 'selected' : ''}>SVGA</option>
              <option value="Lottie" ${f.type === 'Lottie' ? 'selected' : ''}>Lottie</option>
            </select>
          </div>
          <div class="filter-item">
            <label>状态</label>
            <select class="control-select ${!f.status ? 'is-placeholder' : ''}" id="b04-status">
              <option value="">请选择状态</option>
              <option value="online" ${f.status === 'online' ? 'selected' : ''}>上架</option>
              <option value="offline" ${f.status === 'offline' ? 'selected' : ''}>下架</option>
            </select>
          </div>
          <button type="button" class="btn btn-secondary" id="b04-reset">重置</button>
        </div>
      </section>

      <section class="card annotatable" data-spec-key="b04-table" data-spec-title="B04 麦位表情包配置" data-spec-note="支持静/动态(SVGA/Lottie)配置；播放冷却时长直接控制上麦发送A表情期间点击B无效的冷却机制。">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">麦位表情包列表</h2>
            <span class="card-sub">用户上麦后点击同时展示于麦位与公屏 · 播放期内锁定连点冷却</span>
          </div>
          <div class="card-actions">
            ${perm.canEditEmoji ? `<button type="button" class="btn btn-primary" id="b04-add">${ICONS.plus} 新增麦位表情</button>` : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>表情 ID</th><th>内部名称</th><th>缩略图</th><th>资源类型</th><th>播放资源文件</th><th>公屏回显图</th><th>播放 / 冷却时长</th><th>排序</th><th>状态</th><th>最后更新</th><th>操作</th></tr></thead>
            <tbody>
              ${rows
                .map(
                  (e) => `
                <tr>
                  <td class="mono">${esc(e.id)}</td>
                  <td style="font-weight:500;">${esc(e.name)}</td>
                  <td><span class="thumb-square" style="background:${esc(e.thumbColor)}">${esc(e.name.slice(0, 2).toUpperCase())}</span></td>
                  <td><span class="pill ${e.resourceType === 'SVGA' ? 'pill-blue' : e.resourceType === 'Lottie' ? 'pill-purple' : 'pill-gray'}">${esc(e.resourceType)}</span></td>
                  <td class="mono">${esc(e.resourceFile)}</td>
                  <td>${esc(e.chatIconMode)}</td>
                  <td class="num"><strong>${e.cooldownSec.toFixed(1)} s</strong></td>
                  <td class="num">${e.sort}</td>
                  <td>
                    <label class="switch">
                      <input type="checkbox" ${e.status === 'online' ? 'checked' : ''} ${!perm.canEditEmoji ? 'disabled' : ''} data-toggle-emoji="${esc(e.id)}">
                      <span class="switch-slider"></span>
                    </label>
                  </td>
                  <td class="mono">${esc(e.updatedBy)} · ${esc(e.updatedAt)}</td>
                  <td>${perm.canEditEmoji ? `<button type="button" class="link-btn" data-edit-emoji="${esc(e.id)}">编辑</button>` : '-'}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('b04-type').addEventListener('change', (e) => { appState.b04Filter.type = e.target.value; renderB04(); });
    document.getElementById('b04-status').addEventListener('change', (e) => { appState.b04Filter.status = e.target.value; renderB04(); });
    document.getElementById('b04-reset').addEventListener('click', () => { appState.b04Filter = { type: '', status: '' }; renderB04(); });
    const addBtn = document.getElementById('b04-add');
    if (addBtn) addBtn.addEventListener('click', () => openEmojiModal(null));
    main.querySelectorAll('[data-edit-emoji]').forEach((b) => b.addEventListener('click', () => openEmojiModal(b.getAttribute('data-edit-emoji'))));
    main.querySelectorAll('[data-toggle-emoji]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const em = DATA.micEmojis.find((x) => x.id === cb.getAttribute('data-toggle-emoji'));
        if (em) {
          em.status = cb.checked ? 'online' : 'offline';
          em.updatedAt = nowStr();
          showToast(`麦位表情 ${em.name} 已${em.status === 'online' ? '上架' : '下架'}`, 'success');
        }
      });
    });
  }

  function openEmojiModal(id) {
    const existing = id ? DATA.micEmojis.find((x) => x.id === id) : null;
    openModal({
      title: existing ? `编辑麦位表情 · ${existing.id}` : '新增麦位表情',
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">内部名称（后台备注）</label>
              <input type="text" class="control-input" name="name" value="${esc(existing ? existing.name : '')}" placeholder="请输入表情名称，如 Victory">
              <span class="field-error" data-err="name"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">资源类型</label>
              <select class="control-select" name="resourceType">
                <option value="SVGA" ${!existing || existing.resourceType === 'SVGA' ? 'selected' : ''}>SVGA 动态</option>
                <option value="Lottie" ${existing && existing.resourceType === 'Lottie' ? 'selected' : ''}>Lottie JSON</option>
                <option value="静态图" ${existing && existing.resourceType === '静态图' ? 'selected' : ''}>静态图 (PNG/WebP)</option>
              </select>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label is-required">播放资源文件名（上限 500KB）</label>
            <input type="text" class="control-input mono" name="resourceFile" value="${esc(existing ? existing.resourceFile : '')}" placeholder="请输入文件名，如 emoji_cheer.svga (160KB)">
            <span class="field-error" data-err="resourceFile"></span>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">播放 / 冷却时长（秒，1.0–10.0）</label>
              <input type="number" step="0.5" class="control-input num" name="cooldownSec" value="${existing ? existing.cooldownSec : 3.0}" placeholder="默认 3.0">
              <span class="field-error" data-err="cooldownSec"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">排序权重</label>
              <input type="number" class="control-input num" name="sort" value="${existing ? existing.sort : 10}" placeholder="数字越小越靠前">
              <span class="field-error" data-err="sort"></span>
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="save-emoji-btn">保存</button>`,
      onMount(dialog) {
        const validator = bindFieldValidation(dialog, {
          name: (c) => (!c.querySelector('[name="name"]').value.trim() ? '请输入表情内部名称' : ''),
          resourceFile: (c) => (!c.querySelector('[name="resourceFile"]').value.trim() ? '请上传或填写资源文件名' : ''),
          cooldownSec: (c) => {
            const v = Number(c.querySelector('[name="cooldownSec"]').value);
            return isNaN(v) || v < 1 || v > 10 ? '冷却时长须在 1.0–10.0 秒之间' : '';
          },
          sort: (c) => (Number(c.querySelector('[name="sort"]').value) >= 1 ? '' : '请输入 ≥ 1 的排序权重')
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#save-emoji-btn').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          const payload = {
            name: dialog.querySelector('[name="name"]').value.trim(),
            resourceType: dialog.querySelector('[name="resourceType"]').value,
            resourceFile: dialog.querySelector('[name="resourceFile"]').value.trim(),
            cooldownSec: Number(dialog.querySelector('[name="cooldownSec"]').value),
            sort: Number(dialog.querySelector('[name="sort"]').value),
            updatedBy: '冲鸭',
            updatedAt: nowStr()
          };
          if (existing) {
            Object.assign(existing, payload);
          } else {
            DATA.micEmojis.push({ id: 'EM-0' + (DATA.micEmojis.length + 1), thumbColor: '#165DFF', chatIconMode: '复用缩略图', status: 'online', ...payload });
          }
          closeModal();
          showToast('麦位表情配置已保存', 'success');
          renderB04();
        });
      }
    });
  }

  // =========================================================================
  // B05: 送礼流水与 Lucky 返奖明细看板
  // =========================================================================
  function renderB05() {
    renderBreadcrumb();
    const f = appState.b05Filter;
    const rows = DATA.giftLogs.filter((l) => {
      if (f.q) {
        const q = f.q.toLowerCase();
        const hay = `${l.orderId} ${l.batchId} ${l.roomShowId} ${l.senderId} ${l.receiverId} ${l.giftId} ${l.giftName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (f.scene && l.scene !== f.scene) return false;
      if (f.tab && l.giftTab !== f.tab) return false;
      if (f.allMic && String(l.isAllMic) !== f.allMic) return false;
      if (f.luckyHit === 'hit' && !l.luckyHit) return false;
      if (f.luckyHit === 'miss' && (l.giftTab !== 'Lucky Gift' || l.luckyHit)) return false;
      return true;
    });

    const totalConsumed = rows.reduce((s, r) => s + r.totalCoins, 0);
    const totalRebate = rows.reduce((s, r) => s + r.rebateCoins, 0);
    const main = document.getElementById('app-main');
    main.innerHTML = `
      <section class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>单号 / ID</label>
            <input type="text" class="control-input" id="b05-q" value="${esc(f.q)}" placeholder="送礼单号 / batch_id / 房间或用户ID">
          </div>
          <div class="filter-item">
            <label>场景</label>
            <select class="control-select ${!f.scene ? 'is-placeholder' : ''}" id="b05-scene">
              <option value="">请选择场景</option>
              <option value="voice_room" ${f.scene === 'voice_room' ? 'selected' : ''}>语音房</option>
              <option value="im" ${f.scene === 'im' ? 'selected' : ''}>私聊</option>
            </select>
          </div>
          <div class="filter-item">
            <label>分类</label>
            <select class="control-select ${!f.tab ? 'is-placeholder' : ''}" id="b05-tab">
              <option value="">请选择分类</option>
              <option value="Gift" ${f.tab === 'Gift' ? 'selected' : ''}>Gift</option>
              <option value="Lucky Gift" ${f.tab === 'Lucky Gift' ? 'selected' : ''}>Lucky Gift</option>
            </select>
          </div>
          <div class="filter-item">
            <label>Lucky 中奖</label>
            <select class="control-select ${!f.luckyHit ? 'is-placeholder' : ''}" id="b05-lucky">
              <option value="">请选择中奖状态</option>
              <option value="hit" ${f.luckyHit === 'hit' ? 'selected' : ''}>仅看触发返奖</option>
              <option value="miss" ${f.luckyHit === 'miss' ? 'selected' : ''}>Lucky 未中奖</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-primary" id="b05-search">查询</button>
            <button type="button" class="btn btn-secondary" id="b05-reset">重置</button>
          </div>
        </div>
      </section>

      <section class="card annotatable" data-spec-key="b05-table" data-spec-title="B05 送礼流水与 Lucky 返奖明细对账" data-spec-note="全选 All 批送按 1 收礼人=1 子单 + 共享 batch_id 落库；幂等键防重扣与防重复返币(KB-003)；支持点击穿透《充值中心》总账流水。">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">送礼与返奖流水明细</h2>
            <span class="card-sub">当前筛选消耗 <strong>${fmtInt(totalConsumed)}</strong> 金币 · Lucky 返还 <strong>${fmtInt(totalRebate)}</strong> 金币 · 净消耗 <strong>${fmtInt(totalConsumed - totalRebate)}</strong> 金币</span>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-outline" id="b05-export">${ICONS.download} 导出 Excel</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>送礼单号 (幂等键) / 批次号</th>
                <th>场景 / 房间</th>
                <th>送礼人</th>
                <th>收礼人</th>
                <th>礼物 / 单价×数量</th>
                <th>消耗金币</th>
                <th>Lucky 倍数 / 返还 / 净消耗</th>
                <th>关联总账流水 (充值中心)</th>
                <th>状态</th>
                <th>交易时间 (UTC+3 · ms)</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? '<tr><td colspan="10"><div class="empty-state"><p>暂无匹配的送礼流水记录</p></div></td></tr>'
                  : rows
                      .map((l) => {
                        const net = l.totalCoins - l.rebateCoins;
                        const isBatchHi = appState.b05HighlightBatch && appState.b05HighlightBatch === l.batchId;
                        return `
                  <tr class="${isBatchHi ? 'row-highlight' : ''}">
                    <td>
                      <div class="mono" style="font-size:12px;">${esc(l.orderId)}</div>
                      <div>
                        <button type="button" class="link-btn mono" style="font-size:11.5px;padding:0;" data-batch-hi="${esc(l.batchId)}" title="点击高亮同批次全选麦位子单">${esc(l.batchId)}</button>
                        ${l.isAllMic ? '<span class="pill pill-blue" style="margin-left:4px;height:18px;font-size:11px;">All批送</span>' : ''}
                      </div>
                    </td>
                    <td>
                      <div>${l.scene === 'voice_room' ? '<span class="pill pill-blue">语音房</span>' : '<span class="pill pill-gray">私聊</span>'}</div>
                      <div style="font-size:12px;color:var(--text-3);margin-top:2px;">${l.roomShowId ? `${esc(l.roomShowId)} · ${esc(l.roomName)}` : '-'}</div>
                    </td>
                    <td>${esc(l.senderName)}<div class="mono" style="font-size:11.5px;color:var(--text-3);">${esc(l.senderId)}</div></td>
                    <td>${esc(l.receiverName)}<div class="mono" style="font-size:11.5px;color:var(--text-3);">${esc(l.receiverId)}</div></td>
                    <td>
                      <div>${esc(l.giftName)} ${l.giftTab === 'Lucky Gift' ? '<span class="pill pill-purple" style="height:18px;font-size:11px;">Lucky</span>' : ''}</div>
                      <div class="num" style="font-size:12px;color:var(--text-3);">${fmtInt(l.unitPrice)} × ${l.qty}</div>
                    </td>
                    <td class="num"><strong>${fmtInt(l.totalCoins)}</strong></td>
                    <td class="num">
                      ${
                        l.giftTab === 'Lucky Gift'
                          ? l.luckyHit
                            ? `<span class="pill pill-orange">中奖 ${l.luckyMultiplier}x</span> · 返 <strong>+${fmtInt(l.rebateCoins)}</strong><div style="font-size:12px;color:${net < 0 ? 'var(--danger)' : 'var(--text-3)'};font-weight:${net < 0 ? '600' : '400'};">净消耗 ${fmtInt(net)}</div>`
                            : '<span style="color:var(--text-3)">未中奖 · 返 0</span>'
                          : '<span style="color:var(--text-3)">-</span>'
                      }
                    </td>
                    <td>
                      <button type="button" class="link-btn mono" style="font-size:12px;padding:0;" data-ledger-view="${esc(l.orderId)}">扣: ${esc(l.ledgerId)}</button>
                      ${l.rebateLedgerId ? `<div class="mono" style="font-size:11.5px;color:var(--warning);">返: ${esc(l.rebateLedgerId)}</div>` : ''}
                    </td>
                    <td><span class="status-badge"><span class="dot dot-green"></span>成功</span></td>
                    <td class="mono" style="font-size:12px;">${esc(l.createdAt)}</td>
                  </tr>`;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    document.getElementById('b05-search').addEventListener('click', () => {
      appState.b05Filter.q = document.getElementById('b05-q').value.trim();
      appState.b05Filter.scene = document.getElementById('b05-scene').value;
      appState.b05Filter.tab = document.getElementById('b05-tab').value;
      appState.b05Filter.luckyHit = document.getElementById('b05-lucky').value;
      renderB05();
    });
    document.getElementById('b05-reset').addEventListener('click', () => {
      appState.b05Filter = { q: '', scene: '', tab: '', allMic: '', luckyHit: '', status: '' };
      appState.b05HighlightBatch = '';
      renderB05();
    });
    document.getElementById('b05-export').addEventListener('click', () => {
      exportCsv(
        'meyko_gift_logs.csv',
        ['送礼单号', '批次号', '场景', '房间ID', '送礼人ID', '收礼人ID', '礼物', '分类', '单价', '数量', '消耗金币', 'Lucky倍数', '返还金币', '净消耗', '扣费流水ID', '返奖流水ID', '交易时间'],
        rows.map((l) => [l.orderId, l.batchId, l.scene, l.roomShowId, l.senderId, l.receiverId, l.giftName, l.giftTab, l.unitPrice, l.qty, l.totalCoins, l.luckyMultiplier, l.rebateCoins, l.totalCoins - l.rebateCoins, l.ledgerId, l.rebateLedgerId, l.createdAt])
      );
    });
    main.querySelectorAll('[data-batch-hi]').forEach((b) => {
      b.addEventListener('click', () => {
        const bid = b.getAttribute('data-batch-hi');
        appState.b05HighlightBatch = appState.b05HighlightBatch === bid ? '' : bid;
        showToast(appState.b05HighlightBatch ? `已高亮同批次 ${bid} 的全部批送子明细` : '已取消批次高亮', 'info');
        renderB05();
      });
    });
    main.querySelectorAll('[data-ledger-view]').forEach((b) => {
      b.addEventListener('click', () => {
        const l = DATA.giftLogs.find((x) => x.orderId === b.getAttribute('data-ledger-view'));
        if (!l) return;
        openModal({
          title: `跨看板穿透 · 充值中心全局金币流水对账`,
          bodyHtml: `
            <div class="detail-kv-grid">
              <div><div class="detail-kv-label">扣费总账流水 ID</div><div class="detail-kv-val mono">${esc(l.ledgerId)}</div></div>
              <div><div class="detail-kv-label">交易事件 / 收支</div><div class="detail-kv-val">room_gift_send · 支出</div></div>
              <div><div class="detail-kv-label">变动金额（正数）</div><div class="detail-kv-val num">${fmtInt(l.totalCoins)} 金币</div></div>
              ${
                l.rebateLedgerId
                  ? `
                <div><div class="detail-kv-label">返奖总账流水 ID</div><div class="detail-kv-val mono" style="color:var(--warning);">${esc(l.rebateLedgerId)}</div></div>
                <div><div class="detail-kv-label">返奖事件 / 收支</div><div class="detail-kv-val">lucky_rebate · 收入</div></div>
                <div><div class="detail-kv-label">返还金额（${l.luckyMultiplier}x）</div><div class="detail-kv-val num">+${fmtInt(l.rebateCoins)} 金币</div></div>
              `
                  : ''
              }
            </div>
            <p style="font-size:12.5px;color:var(--text-3);margin:12px 0 0;">注：实际生产后台此处直接联动跳转至《充值中心》「流水记录看板」（TAPD 1136844448001001516），不重复建总账表。</p>
          `,
          footerHtml: '<button type="button" class="btn btn-primary" data-close-modal>知道了</button>',
          onMount(d) { d.querySelector('[data-close-modal]').addEventListener('click', closeModal); }
        });
      });
    });
  }

  // =========================================================================
  // B06: 榜单实时监控与干预看板
  // =========================================================================
  function renderB06() {
    renderBreadcrumb();
    const perm = rolePerm();
    const f = appState.b06Filter;
    let source = DATA.rankings[f.dim] || [];
    if (f.dim === 'in_room' && f.roomId) {
      source = source.filter((x) => !x.roomShowId || x.roomShowId === f.roomId);
    }
    const rows = source
      .filter((x) => (!f.q || x.id.includes(f.q) || x.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.riskOnly || x.riskRefund))
      .sort((a, b) => (a.excluded === b.excluded ? b[f.period] - a[f.period] : a.excluded ? 1 : -1));

    const periodWindow = {
      daily: `${f.snapshotDate} 00:00:00 ~ ${f.snapshotDate} 23:59:59`,
      weekly: '2026-12-07 00:00:00 ~ 2026-12-13 23:59:59',
      monthly: '2026-12-01 00:00:00 ~ 2026-12-31 23:59:59'
    }[f.period];

    const main = document.getElementById('app-main');
    main.innerHTML = `
      <section class="card">
        <div class="tab-bar">
          <button type="button" class="tab-btn ${f.dim === 'wealth' ? 'active' : ''}" data-rank-dim="wealth">全站财富榜 (Wealth)</button>
          <button type="button" class="tab-btn ${f.dim === 'charm' ? 'active' : ''}" data-rank-dim="charm">全站魅力榜 (Charm)</button>
          <button type="button" class="tab-btn ${f.dim === 'room' ? 'active' : ''}" data-rank-dim="room">全站房间榜 (Room)</button>
          <button type="button" class="tab-btn ${f.dim === 'in_room' ? 'active' : ''}" data-rank-dim="in_room">指定房内贡献榜</button>
        </div>
        <div class="filter-bar">
          <div class="filter-item">
            <label>统计周期</label>
            <select class="control-select" id="b06-period">
              <option value="daily" ${f.period === 'daily' ? 'selected' : ''}>Daily（日榜）</option>
              <option value="weekly" ${f.period === 'weekly' ? 'selected' : ''}>Weekly（周榜）</option>
              <option value="monthly" ${f.period === 'monthly' ? 'selected' : ''}>Monthly（月榜）</option>
            </select>
          </div>
          ${
            f.dim === 'in_room'
              ? `<div class="filter-item"><label>房间 Show ID</label><input type="text" class="control-input short mono" id="b06-room" value="${esc(f.roomId)}" placeholder="请输入房间ID"></div>`
              : ''
          }
          <div class="filter-item">
            <label>历史快照日期</label>
            <input type="date" class="control-input short" id="b06-date" value="${esc(f.snapshotDate)}">
          </div>
          <div class="filter-item">
            <label>主体检索</label>
            <input type="text" class="control-input short" id="b06-q" value="${esc(f.q)}" placeholder="用户/房间 Show ID">
          </div>
          <label class="checkbox-label"><input type="checkbox" id="b06-risk" ${f.riskOnly ? 'checked' : ''}> 仅看退款风控主体</label>
          <button type="button" class="btn btn-primary" id="b06-search">查询</button>
        </div>
      </section>

      <section class="card annotatable" data-spec-key="b06-table" data-spec-title="B06 全站与房内榜单实时监控" data-spec-note="覆盖 Wealth/Charm/Room 及房内贡献榜，UTC+3 切割；后台展示精确整数，C 端遵循 KB-009 向下取整 Floor；标红商店退款风控主体。">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">实时榜单快照</h2>
            <span class="card-sub">统计区间（${DATA.globalConfig.resetTimezone}）：${periodWindow}</span>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-outline" id="b06-export">${ICONS.download} 导出榜单</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>排名</th><th>主体类型</th><th>主体名称 / Show ID</th><th>所属国家</th><th>榜单累计精确值 (C 端 Floor 预览)</th><th>退款风控标记</th><th>上榜状态</th><th>操作</th></tr></thead>
            <tbody>
              ${(() => {
                let rankNo = 0;
                return rows
                  .map((r) => {
                    if (!r.excluded) rankNo += 1;
                    const val = r[f.period];
                    return `
                  <tr class="${r.riskRefund ? 'row-p0' : ''}">
                    <td class="num"><strong>${r.excluded ? '-' : rankNo}</strong></td>
                    <td><span class="pill pill-gray">${esc(r.entityType)}</span></td>
                    <td>
                      <div style="font-weight:500;">${esc(r.name)}</div>
                      <span class="copy-id" style="color:var(--text-3);font-size:12px;">${esc(r.id)} <button type="button" class="copy-btn" data-copy="${esc(r.id)}">${ICONS.copy}</button></span>
                    </td>
                    <td>${esc(countryName(r.country))}</td>
                    <td class="num"><strong>${fmtInt(val)}</strong> <span class="pill pill-gray" style="margin-left:6px;" title="KB-009 向下取整防四舍五入客诉">C端显 ${fmtFloorAbbr(val)}</span></td>
                    <td>${r.riskRefund ? '<span class="pill pill-red">存在苹果/谷歌退款扣回</span>' : '<span style="color:var(--text-3)">正常</span>'}</td>
                    <td>${r.excluded ? '<span class="status-badge"><span class="dot dot-red"></span>已移出榜单</span>' : '<span class="status-badge"><span class="dot dot-green"></span>正常展示</span>'}</td>
                    <td>
                      <div class="action-group">
                        <button type="button" class="link-btn" data-rank-log="${esc(r.id)}">查送礼明细</button>
                        ${perm.canEditRank ? `<button type="button" class="link-btn ${r.excluded ? '' : 'danger'}" data-rank-toggle="${esc(r.id)}">${r.excluded ? '恢复上榜' : '移出榜单'}</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
                  })
                  .join('');
              })()}
            </tbody>
          </table>
        </div>
      </section>
    `;

    main.querySelectorAll('[data-rank-dim]').forEach((b) => b.addEventListener('click', () => { appState.b06Filter.dim = b.getAttribute('data-rank-dim'); renderB06(); }));
    document.getElementById('b06-search').addEventListener('click', () => {
      appState.b06Filter.period = document.getElementById('b06-period').value;
      appState.b06Filter.snapshotDate = document.getElementById('b06-date').value;
      appState.b06Filter.q = document.getElementById('b06-q').value.trim();
      appState.b06Filter.riskOnly = document.getElementById('b06-risk').checked;
      const roomInp = document.getElementById('b06-room');
      if (roomInp) appState.b06Filter.roomId = roomInp.value.trim();
      renderB06();
    });
    document.getElementById('b06-export').addEventListener('click', () => {
      exportCsv(`meyko_ranking_${f.dim}_${f.period}.csv`, ['主体ID', '主体名称', '类型', '国家', '累计值', '风控退款标记', '是否移出'], rows.map((r) => [r.id, r.name, r.entityType, r.country, r[f.period], r.riskRefund ? '是' : '否', r.excluded ? '已移出' : '正常']));
    });
    main.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyId(b.getAttribute('data-copy'))));
    main.querySelectorAll('[data-rank-log]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!rolePerm().boards.includes('b05')) {
          showToast('当前角色无权访问送礼流水看板', 'warn');
          return;
        }
        appState.b05Filter.q = b.getAttribute('data-rank-log');
        appState.board = 'b05';
        renderAll();
      });
    });
    main.querySelectorAll('[data-rank-toggle]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-rank-toggle');
        const target = (DATA.rankings[f.dim] || []).find((x) => x.id === id);
        if (!target) return;
        if (target.excluded) {
          target.excluded = false;
          showToast(`已恢复 ${target.name} 上榜资格`, 'success');
          renderB06();
          return;
        }
        openModal({
          title: `移出当前榜单 · ${target.name} (${target.id})`,
          bodyHtml: `
            <div class="form-stack">
              <div class="info-strip warn">${ICONS.info}<span>移出榜单仅屏蔽前台榜单展示，不篡改真实历史送礼流水。</span></div>
              <div class="form-field">
                <label class="form-label is-required">剔除原因</label>
                <textarea class="control-textarea" name="reason" placeholder="请输入移出原因，如 苹果内购恶意退款刷榜"></textarea>
                <span class="field-error" data-err="reason"></span>
              </div>
            </div>
          `,
          footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-danger" id="confirm-exclude">确认移出</button>`,
          onMount(d) {
            const v = bindFieldValidation(d, { reason: (c) => (!c.querySelector('[name="reason"]').value.trim() ? '请输入剔除原因' : '') });
            d.querySelector('[data-close-modal]').addEventListener('click', closeModal);
            d.querySelector('#confirm-exclude').addEventListener('click', () => {
              if (!v.validateAll()) return;
              target.excluded = true;
              closeModal();
              showToast(`已将 ${target.name} 移出当前榜单`, 'success');
              renderB06();
            });
          }
        });
      });
    });
  }

  // =========================================================================
  // B07: 举报工单 & 敏感词风控看板
  // =========================================================================
  function renderB07() {
    renderBreadcrumb(appState.b07Tab === 'reports' ? '举报工单处理' : '敏感词库配置');
    const perm = rolePerm();
    const main = document.getElementById('app-main');
    const p0Count = DATA.reports.filter((r) => r.priority === 'P0' && r.status === 'pending').length;

    const tabBarHtml = `
      <div class="tab-bar" style="margin-bottom:0;border-bottom:0;">
        <button type="button" class="tab-btn ${appState.b07Tab === 'reports' ? 'active' : ''}" data-b07-tab="reports">7.1 举报工单处理 ${p0Count > 0 ? `<span class="nav-badge-p0" style="margin-left:4px;">P0: ${p0Count}</span>` : ''}</button>
        <button type="button" class="tab-btn ${appState.b07Tab === 'words' ? 'active' : ''}" data-b07-tab="words">7.2 敏感词库配置（双档拦截）</button>
      </div>
    `;

    let bodyHtml = '';
    if (appState.b07Tab === 'reports') {
      const f = appState.b07ReportFilter;
      const rows = DATA.reports
        .filter((r) => {
          if (f.q && !`${r.id} ${r.targetId} ${r.reporterId} ${r.roomShowId}`.includes(f.q)) return false;
          if (f.type && r.type !== f.type) return false;
          if (f.scene && r.scene !== f.scene) return false;
          if (f.status && r.status !== f.status) return false;
          return true;
        })
        .sort((a, b) => {
          if (a.priority !== b.priority) return a.priority === 'P0' ? -1 : 1;
          if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
          return a.createdAt.localeCompare(b.createdAt);
        });

      bodyHtml = `
        <section class="card">
          <div class="filter-bar">
            <div class="filter-item"><label>检索</label><input type="text" class="control-input" id="b07-rq" value="${esc(f.q)}" placeholder="举报单号 / 被举报ID / 房间ID"></div>
            <div class="filter-item">
              <label>举报类型</label>
              <select class="control-select ${!f.type ? 'is-placeholder' : ''}" id="b07-rtype">
                <option value="">请选择举报类型</option>
                <option value="Child safety" ${f.type === 'Child safety' ? 'selected' : ''}>Child safety (儿童安全 P0)</option>
                <option value="Politically sensitive" ${f.type === 'Politically sensitive' ? 'selected' : ''}>Politically sensitive (政治敏感)</option>
                <option value="Pornographic vulgarity" ${f.type === 'Pornographic vulgarity' ? 'selected' : ''}>Pornographic vulgarity (低俗内容)</option>
                <option value="Advertising harassment" ${f.type === 'Advertising harassment' ? 'selected' : ''}>Advertising harassment (广告骚扰)</option>
                <option value="Personal attacks" ${f.type === 'Personal attacks' ? 'selected' : ''}>Personal attacks (人身攻击)</option>
              </select>
            </div>
            <div class="filter-item">
              <label>状态</label>
              <select class="control-select ${!f.status ? 'is-placeholder' : ''}" id="b07-rstatus">
                <option value="">请选择处理状态</option>
                <option value="pending" ${f.status === 'pending' ? 'selected' : ''}>待处理</option>
                <option value="punished" ${f.status === 'punished' ? 'selected' : ''}>已处罚</option>
                <option value="ignored" ${f.status === 'ignored' ? 'selected' : ''}>已忽略</option>
              </select>
            </div>
            <button type="button" class="btn btn-primary" id="b07-rsearch">查询</button>
            <button type="button" class="btn btn-secondary" id="b07-rreset">重置</button>
          </div>
        </section>

        <section class="card annotatable" data-spec-key="b07-reports" data-spec-title="B07.1 举报工单处理（儿童安全 P0 置顶）" data-spec-note="补齐《用户系统》待补充后台字段；Child safety 标红P0置顶并推飞书群；提交瞬间冻结现场证据快照(含300字Bio与近20条公屏)。">
          <div class="card-header">
            <div class="card-title-group">
              <h2 class="card-title">举报工单队列</h2>
              <span class="card-sub">Child safety 自动标红 P0 置顶 · 现场快照已冻结</span>
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-outline" id="b07-rexport">${ICONS.download} 导出 Excel</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>优先级</th><th>举报单号</th><th>场景 / 房间</th><th>举报类型 (5 大枚举)</th><th>被举报对象 / 历史违规</th><th>举报人</th><th>举报时间</th><th>状态 / 处置动作</th><th>操作</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (r) => `
                  <tr class="${r.priority === 'P0' && r.status === 'pending' ? 'row-p0' : ''}">
                    <td>${r.priority === 'P0' ? '<span class="pill pill-red">P0 高危</span>' : '<span class="pill pill-gray">P1 常规</span>'}</td>
                    <td class="mono">${esc(r.id)}</td>
                    <td><div>${esc(r.scene)}</div><div class="mono" style="font-size:11.5px;color:var(--text-3);">${r.roomShowId ? '房间 ' + esc(r.roomShowId) : '-'}</div></td>
                    <td><span class="pill ${r.type === 'Child safety' ? 'pill-red' : 'pill-orange'}">${esc(r.typeLabel)}</span></td>
                    <td>
                      <div style="font-weight:500;">${esc(r.targetName)} <span class="mono" style="color:var(--text-3);font-size:12px;">(${esc(r.targetId)})</span></div>
                      <div style="font-size:11.5px;color:${r.historyReports >= 3 ? 'var(--danger)' : 'var(--text-3)'};">累计被举报 ${r.historyReports} 次 · 曾处罚 ${r.historyPunish} 次</div>
                    </td>
                    <td>${esc(r.reporterName)}<div class="mono" style="font-size:11.5px;color:var(--text-3);">${esc(r.reporterId)}</div></td>
                    <td class="mono" style="font-size:12px;">${esc(r.createdAt)}</td>
                    <td>
                      ${
                        r.status === 'pending'
                          ? '<span class="status-badge"><span class="dot dot-orange"></span>待处理</span>'
                          : r.status === 'punished'
                          ? `<span class="status-badge"><span class="dot dot-red"></span>已处罚</span><div style="font-size:11.5px;color:var(--text-3);">${esc(r.action)}</div>`
                          : '<span class="status-badge"><span class="dot dot-gray"></span>已忽略</span>'
                      }
                    </td>
                    <td><button type="button" class="link-btn" data-open-report="${esc(r.id)}">${r.status === 'pending' && perm.canHandleReport ? '快照与处置' : '查看快照'}</button></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    } else {
      const f = appState.b07WordFilter;
      const rows = DATA.sensitiveWords.filter((w) => {
        if (f.q && !w.word.toLowerCase().includes(f.q.toLowerCase())) return false;
        if (f.lang && w.lang !== f.lang) return false;
        if (f.strategy && w.strategy !== f.strategy) return false;
        return true;
      });
      bodyHtml = `
        <section class="card">
          <div class="filter-bar">
            <div class="filter-item"><label>敏感词</label><input type="text" class="control-input" id="b07-wq" value="${esc(f.q)}" placeholder="请输入关键词搜索"></div>
            <div class="filter-item">
              <label>语种</label>
              <select class="control-select ${!f.lang ? 'is-placeholder' : ''}" id="b07-wlang">
                <option value="">请选择语种</option>
                <option value="通用" ${f.lang === '通用' ? 'selected' : ''}>通用</option>
                <option value="EN" ${f.lang === 'EN' ? 'selected' : ''}>English (EN)</option>
                <option value="TR" ${f.lang === 'TR' ? 'selected' : ''}>Turkish (TR)</option>
                <option value="AR" ${f.lang === 'AR' ? 'selected' : ''}>Arabic (AR)</option>
              </select>
            </div>
            <div class="filter-item">
              <label>拦截策略</label>
              <select class="control-select ${!f.strategy ? 'is-placeholder' : ''}" id="b07-wstrat">
                <option value="">请选择拦截策略</option>
                <option value="block" ${f.strategy === 'block' ? 'selected' : ''}>强拦截（Toast 阻断）</option>
                <option value="shadow_ban" ${f.strategy === 'shadow_ban' ? 'selected' : ''}>单边自嗨 Shadow Ban</option>
              </select>
            </div>
            <button type="button" class="btn btn-primary" id="b07-wsearch">查询</button>
            <button type="button" class="btn btn-secondary" id="b07-wreset">重置</button>
          </div>
        </section>

        <section class="card annotatable" data-spec-key="b07-words" data-spec-title="B07.2 敏感词库配置（双档拦截）" data-spec-note="支持5场景过滤；采纳 KB-013：常规敏感词走强拦截，黑产引流词在公屏场景可配单边自嗨 Shadow Ban。">
          <div class="card-header">
            <div class="card-title-group">
              <h2 class="card-title">敏感词库列表</h2>
              <span class="card-sub">保存后 1 分钟内全节点热更新 · 英文默认不区分大小写</span>
            </div>
            <div class="card-actions">
              ${perm.canEditWords ? `<button type="button" class="btn btn-primary" id="b07-add-word">${ICONS.plus} 新增敏感词</button>` : ''}
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>词条 ID</th><th>敏感词内容</th><th>适用语种</th><th>生效场景</th><th>拦截策略 (KB-013)</th><th>等级</th><th>近7天命中</th><th>状态</th><th>更新人 / 时间</th></tr></thead>
              <tbody>
                ${rows
                  .map(
                    (w) => `
                  <tr>
                    <td class="mono">${esc(w.id)}</td>
                    <td style="font-weight:600;" dir="auto">${esc(w.word)}</td>
                    <td><span class="pill pill-gray">${esc(w.lang)}</span></td>
                    <td>${w.scenes.map((s) => `<span class="pill pill-blue" style="margin:1px 3px 1px 0;">${esc(s)}</span>`).join('')}</td>
                    <td>${w.strategy === 'shadow_ban' ? '<span class="pill pill-purple">单边自嗨 Shadow Ban</span>' : '<span class="pill pill-orange">强拦截 + Toast</span>'}</td>
                    <td><span class="pill ${w.level === '高危' ? 'pill-red' : 'pill-gray'}">${esc(w.level)}</span></td>
                    <td class="num">${fmtInt(w.hits7d)}</td>
                    <td>
                      <label class="switch">
                        <input type="checkbox" ${w.enabled ? 'checked' : ''} ${!perm.canEditWords ? 'disabled' : ''} data-toggle-word="${esc(w.id)}">
                        <span class="switch-slider"></span>
                      </label>
                    </td>
                    <td class="mono">${esc(w.updatedBy)} · ${esc(w.updatedAt)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }

    main.innerHTML = `<div class="card" style="padding:4px 20px 0;">${tabBarHtml}</div>${bodyHtml}`;
    main.querySelectorAll('[data-b07-tab]').forEach((t) => t.addEventListener('click', () => { appState.b07Tab = t.getAttribute('data-b07-tab'); renderB07(); }));

    if (appState.b07Tab === 'reports') {
      document.getElementById('b07-rsearch').addEventListener('click', () => {
        appState.b07ReportFilter.q = document.getElementById('b07-rq').value.trim();
        appState.b07ReportFilter.type = document.getElementById('b07-rtype').value;
        appState.b07ReportFilter.status = document.getElementById('b07-rstatus').value;
        renderB07();
      });
      document.getElementById('b07-rreset').addEventListener('click', () => { appState.b07ReportFilter = { q: '', type: '', scene: '', priority: '', status: '' }; renderB07(); });
      document.getElementById('b07-rexport').addEventListener('click', () => {
        exportCsv('meyko_reports.csv', ['单号', '优先级', '场景', '房间ID', '举报类型', '被举报ID', '举报人ID', '状态', '处置动作', '对外原因'], DATA.reports.map((r) => [r.id, r.priority, r.scene, r.roomShowId, r.type, r.targetId, r.reporterId, r.status, r.action, r.banReason]));
      });
      main.querySelectorAll('[data-open-report]').forEach((b) => b.addEventListener('click', () => openReportDrawer(b.getAttribute('data-open-report'))));
    } else {
      document.getElementById('b07-wsearch').addEventListener('click', () => {
        appState.b07WordFilter.q = document.getElementById('b07-wq').value.trim();
        appState.b07WordFilter.lang = document.getElementById('b07-wlang').value;
        appState.b07WordFilter.strategy = document.getElementById('b07-wstrat').value;
        renderB07();
      });
      document.getElementById('b07-wreset').addEventListener('click', () => { appState.b07WordFilter = { q: '', lang: '', scene: '', strategy: '', status: '' }; renderB07(); });
      const addBtn = document.getElementById('b07-add-word');
      if (addBtn) addBtn.addEventListener('click', openWordModal);
      main.querySelectorAll('[data-toggle-word]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const w = DATA.sensitiveWords.find((x) => x.id === cb.getAttribute('data-toggle-word'));
          if (w) {
            w.enabled = cb.checked;
            w.updatedAt = nowStr();
            showToast(`敏感词 "${w.word}" 已${w.enabled ? '启用' : '停用'}`, 'success');
          }
        });
      });
    }
  }

  function openReportDrawer(id) {
    const r = DATA.reports.find((x) => x.id === id);
    if (!r) return;
    const canHandle = rolePerm().canHandleReport && r.status === 'pending';
    openDrawer({
      title: `举报工单证据快照与处置 · ${r.id}`,
      bodyHtml: `
        ${r.priority === 'P0' ? `<div class="info-strip danger">${ICONS.info}<span><strong>P0 儿童安全高危工单</strong>：已同步推飞书风控群，请优先核查冻结快照并按平台 CSAE 红线处置。</span></div>` : ''}
        <div class="detail-kv-grid">
          <div><div class="detail-kv-label">举报类型</div><div class="detail-kv-val">${esc(r.typeLabel)}</div></div>
          <div><div class="detail-kv-label">举报场景 / 房间</div><div class="detail-kv-val">${esc(r.scene)} ${r.roomShowId ? `(${esc(r.roomShowId)})` : ''}</div></div>
          <div><div class="detail-kv-label">提交时间</div><div class="detail-kv-val mono">${esc(r.createdAt)}</div></div>
          <div><div class="detail-kv-label">被举报对象</div><div class="detail-kv-val">${esc(r.targetName)} (${esc(r.targetId)})</div></div>
          <div><div class="detail-kv-label">历史违规记录</div><div class="detail-kv-val">累计被举报 ${r.historyReports} 次 / 处罚 ${r.historyPunish} 次</div></div>
          <div><div class="detail-kv-label">冻结房名 / 个人简介</div><div class="detail-kv-val">${esc(r.snapshot.roomName)} / ${esc(r.snapshot.targetBio)}</div></div>
          <div style="grid-column:1 / -1;"><div class="detail-kv-label">冻结房间公告 / Bio（上限 300 字符）</div><div class="detail-kv-val">${esc(r.snapshot.roomBio)}</div></div>
        </div>

        <div>
          <div style="font-size:13px;font-weight:600;margin-bottom:8px;">冻结公屏聊天快照（提交举报瞬间自动留存）</div>
          <div class="chat-snapshot-box">
            ${
              r.snapshot.chatLogs.length === 0
                ? '<span style="color:var(--text-3);font-size:12.5px;">非房内公屏场景，无公屏聊天记录</span>'
                : r.snapshot.chatLogs.map((c) => `<div class="chat-line ${c.flagged ? 'flagged' : ''}"><span class="mono">[${esc(c.time)}]</span> <strong>${esc(c.user)}:</strong> ${esc(c.text)}</div>`).join('')
            }
          </div>
        </div>

        ${
          canHandle
            ? `
          <div class="form-stack" id="report-handle-form" style="border-top:1px solid var(--border-1);padding-top:14px;">
            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label is-required">处置动作</label>
                <select class="control-select" name="action" id="rpt-action-sel">
                  <option value="">请选择处置动作</option>
                  <option value="ignore">无违规（忽略归档）</option>
                  <option value="warn">发送系统警告（调用 IM 系统通知）</option>
                  <option value="kick_mic">强制抱下麦 + 清空公屏</option>
                  <option value="ban_room_7d">封禁房间 7 天 + 清空违规公告</option>
                  <option value="ban_acc_7d">封禁账号 7 天（强踢下麦/退房）</option>
                  <option value="ban_acc_perm">永久封禁账号（含解散个人房）</option>
                </select>
                <span class="field-error" data-err="action"></span>
              </div>
              <div class="form-field" id="rpt-reason-wrap" style="display:none;">
                <label class="form-label is-required">对外封禁原因 {reason}（联动登录弹窗）</label>
                <input type="text" class="control-input" name="banReason" value="${esc(r.type)}" placeholder="如 Child safety / Advertising harassment">
                <span class="field-error" data-err="banReason"></span>
              </div>
            </div>
            <div class="form-field">
              <label class="form-label is-required">内部审核备注（留痕审计）</label>
              <textarea class="control-textarea" name="remark" placeholder="请输入核查依据与处理说明（限 200 字）"></textarea>
              <span class="field-error" data-err="remark"></span>
            </div>
          </div>
        `
            : `<div class="info-strip info">${ICONS.info}<span>处置记录：${esc(r.action || '待风控专员处理')} ${r.handler ? `（${esc(r.handler)} · ${esc(r.handledAt)}）` : ''} ${r.remark ? '· 备注：' + esc(r.remark) : ''}</span></div>`
        }
      `,
      footerHtml: canHandle ? `<button type="button" class="btn btn-secondary" data-close-drawer>取消</button><button type="button" class="btn btn-danger" id="submit-report-btn">确认执行处置</button>` : `<button type="button" class="btn btn-secondary" data-close-drawer>关闭</button>`,
      onMount(el) {
        if (!canHandle) return;
        const form = el.querySelector('#report-handle-form');
        const actSel = el.querySelector('#rpt-action-sel');
        const reasonWrap = el.querySelector('#rpt-reason-wrap');
        actSel.addEventListener('change', () => {
          reasonWrap.style.display = actSel.value.startsWith('ban_') ? '' : 'none';
        });
        const validator = bindFieldValidation(form, {
          action: (c) => (!c.querySelector('[name="action"]').value ? '请选择处置动作' : ''),
          banReason: (c) => (c.querySelector('[name="action"]').value.startsWith('ban_') && !c.querySelector('[name="banReason"]').value.trim() ? '封禁动作必须填写对外 {reason}' : ''),
          remark: (c) => (!c.querySelector('[name="remark"]').value.trim() ? '请填写内部审核备注' : '')
        });
        el.querySelector('#submit-report-btn').addEventListener('click', () => {
          if (!validator.validateAll()) return;
          const act = actSel.value;
          const labelMap = {
            ignore: '无违规(忽略)',
            warn: '发送系统警告(IM通知)',
            kick_mic: '强制抱下麦 + 清空公屏',
            ban_room_7d: '封禁房间(7天) + 清空违规公告',
            ban_acc_7d: '临时封号(7天)',
            ban_acc_perm: '永久封号 + 强解个人房'
          };
          r.status = act === 'ignore' ? 'ignored' : 'punished';
          r.action = labelMap[act];
          r.banReason = act.startsWith('ban_') ? form.querySelector('[name="banReason"]').value.trim() : '';
          r.remark = form.querySelector('[name="remark"]').value.trim();
          r.handler = '冲鸭';
          r.handledAt = nowStr();
          closeDrawer();
          showToast(`工单 ${r.id} 已完成处置：${r.action}`, 'success');
          renderSidebar();
          renderB07();
        });
      }
    });
  }

  function openWordModal() {
    openModal({
      title: '新增敏感词条（1 分钟内热更新）',
      bodyHtml: `
        <div class="form-stack">
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">敏感词内容（1–50 字符）</label>
              <input type="text" class="control-input" name="word" placeholder="请输入敏感词（支持 EN/TR/AR）">
              <span class="field-error" data-err="word"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">适用语种</label>
              <select class="control-select" name="lang">
                <option value="通用">通用（全语种）</option>
                <option value="EN">English (EN)</option>
                <option value="TR">Turkish (TR)</option>
                <option value="AR">Arabic (AR)</option>
              </select>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label is-required">生效场景（至少选 1 项）</label>
            <div class="checkbox-row" id="sw-scenes-box">
              <label class="checkbox-label"><input type="checkbox" value="房间名称" checked> 房间名称</label>
              <label class="checkbox-label"><input type="checkbox" value="房间公告" checked> 房间公告 (Bio)</label>
              <label class="checkbox-label"><input type="checkbox" value="公屏聊天" checked> 公屏聊天</label>
              <label class="checkbox-label"><input type="checkbox" value="用户昵称"> 用户昵称</label>
              <label class="checkbox-label"><input type="checkbox" value="个人简介"> 个人简介</label>
            </div>
            <span class="field-error" data-err="scenes"></span>
          </div>
          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label is-required">拦截策略（KB-013）</label>
              <select class="control-select" name="strategy">
                <option value="block">强拦截（阻断提交并弹 Toast）</option>
                <option value="shadow_ban">单边自嗨 Shadow Ban（仅公屏聊天可用）</option>
              </select>
              <span class="field-error" data-err="strategy"></span>
            </div>
            <div class="form-field">
              <label class="form-label is-required">风险等级</label>
              <select class="control-select" name="level">
                <option value="高危">高危</option>
                <option value="常规">常规</option>
              </select>
            </div>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-secondary" data-close-modal>取消</button><button type="button" class="btn btn-primary" id="save-word-btn">保存词条</button>`,
      onMount(dialog) {
        const getScenes = () => Array.from(dialog.querySelectorAll('#sw-scenes-box input:checked')).map((i) => i.value);
        const validator = bindFieldValidation(dialog, {
          word: (c) => (!c.querySelector('[name="word"]').value.trim() ? '请输入敏感词内容' : ''),
          strategy: (c) => {
            if (c.querySelector('[name="strategy"]').value === 'shadow_ban' && !getScenes().includes('公屏聊天')) {
              return '单边自嗨 Shadow Ban 仅支持在勾选「公屏聊天」场景时启用';
            }
            return '';
          }
        });
        dialog.querySelector('[data-close-modal]').addEventListener('click', closeModal);
        dialog.querySelector('#save-word-btn').addEventListener('click', () => {
          const ok = validator.validateAll();
          const scenes = getScenes();
          const sOk = validator.setError('scenes', scenes.length === 0 ? '请至少勾选 1 个生效场景' : '');
          if (!ok || !sOk) return;
          DATA.sensitiveWords.unshift({
            id: 'SW-00' + (DATA.sensitiveWords.length + 1),
            word: dialog.querySelector('[name="word"]').value.trim(),
            lang: dialog.querySelector('[name="lang"]').value,
            scenes,
            strategy: dialog.querySelector('[name="strategy"]').value,
            level: dialog.querySelector('[name="level"]').value,
            hits7d: 0,
            enabled: true,
            updatedBy: '冲鸭',
            updatedAt: nowStr()
          });
          closeModal();
          showToast('敏感词条已保存并触发热更新', 'success');
          renderB07();
        });
      }
    });
  }

  // =========================================================================
  // B08: 语音房核心业务数据大盘 (BI + Apache ECharts)
  // =========================================================================
  function renderB08() {
    renderBreadcrumb();
    disposeCharts();
    const f = appState.b08Filter;
    const scaleMap = { ALL: 1, TR: 0.34, SA: 0.38, AE: 0.18, EG: 0.1 };
    const platMap = { ALL: 1, iOS: 0.56, Android: 0.44 };
    const micMap = { ALL: 1, '10': 0.58, '15': 0.27, '20': 0.15 };
    const mult = (scaleMap[f.country] || 1) * (platMap[f.platform] || 1) * (micMap[f.micType] || 1);

    const rawSeries = f.range === '1d' ? DATA.biDailySeries.slice(-1) : DATA.biDailySeries;
    const series = rawSeries.map((d) => {
      const enterUv = Math.max(0, Math.round(d.enterUv * mult));
      const micUv = Math.max(0, Math.round(d.micUv * mult));
      const giftCoins = Math.max(0, Math.round(d.giftCoins * mult));
      const luckyCoins = Math.max(0, Math.round(d.luckyCoins * mult));
      const luckyRebate = Math.max(0, Math.round(d.luckyRebate * mult));
      const giftUv = Math.max(0, Math.round(d.giftUv * mult));
      const rtp = luckyCoins > 0 ? Number(((luckyRebate / luckyCoins) * 100).toFixed(2)) : 0;
      return {
        ...d,
        liveRooms: Math.max(1, Math.round(d.liveRooms * mult)),
        pcu: Math.max(1, Math.round(d.pcu * mult)),
        acu: Math.max(1, Math.round(d.acu * mult)),
        enterUv,
        micUv,
        giftCoins,
        luckyCoins,
        luckyRebate,
        luckyNet: luckyCoins - luckyRebate,
        totalGiftCoins: giftCoins + luckyCoins,
        giftUv,
        rtp
      };
    });

    const latest = series[series.length - 1];
    const sumGift = series.reduce((s, x) => s + x.giftCoins, 0);
    const sumLucky = series.reduce((s, x) => s + x.luckyCoins, 0);
    const sumRebate = series.reduce((s, x) => s + x.luckyRebate, 0);
    const sumTotal = sumGift + sumLucky;
    const avgRtp = sumLucky > 0 ? (sumRebate / sumLucky) * 100 : 0;
    const sumEnter = series.reduce((s, x) => s + x.enterUv, 0);
    const sumMic = series.reduce((s, x) => s + x.micUv, 0);
    const sumGiftUv = series.reduce((s, x) => s + x.giftUv, 0);
    const micRate = sumEnter > 0 ? ((sumMic / sumEnter) * 100).toFixed(2) + '%' : '0.00%';
    const payRate = sumEnter > 0 ? ((sumGiftUv / sumEnter) * 100).toFixed(2) + '%' : '0.00%';
    const arppu = sumGiftUv > 0 ? Math.round(sumTotal / sumGiftUv) : 0;
    const sumP0 = series.reduce((s, x) => s + x.p0Reports, 0);

    const main = document.getElementById('app-main');
    main.innerHTML = `
      <section class="card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>统计区间</label>
            <select class="control-select" id="b08-range">
              <option value="1d" ${f.range === '1d' ? 'selected' : ''}>今日实时 (12-10)</option>
              <option value="7d" ${f.range === '7d' ? 'selected' : ''}>近 7 天 (12-04 ~ 12-10)</option>
            </select>
          </div>
          <div class="filter-item">
            <label>国家/地区</label>
            <select class="control-select" id="b08-country">
              <option value="ALL" ${f.country === 'ALL' ? 'selected' : ''}>全部国家 (ALL)</option>
              <option value="SA" ${f.country === 'SA' ? 'selected' : ''}>SA · Saudi Arabia</option>
              <option value="TR" ${f.country === 'TR' ? 'selected' : ''}>TR · Türkiye</option>
              <option value="AE" ${f.country === 'AE' ? 'selected' : ''}>AE · UAE</option>
              <option value="EG" ${f.country === 'EG' ? 'selected' : ''}>EG · Egypt</option>
            </select>
          </div>
          <div class="filter-item">
            <label>客户端平台</label>
            <select class="control-select" id="b08-platform">
              <option value="ALL" ${f.platform === 'ALL' ? 'selected' : ''}>全部平台</option>
              <option value="iOS" ${f.platform === 'iOS' ? 'selected' : ''}>iOS</option>
              <option value="Android" ${f.platform === 'Android' ? 'selected' : ''}>Android</option>
            </select>
          </div>
          <div class="filter-item">
            <label>麦位规格</label>
            <select class="control-select" id="b08-mic">
              <option value="ALL" ${f.micType === 'ALL' ? 'selected' : ''}>全部麦位</option>
              <option value="10" ${f.micType === '10' ? 'selected' : ''}>10 麦</option>
              <option value="15" ${f.micType === '15' ? 'selected' : ''}>15 麦</option>
              <option value="20" ${f.micType === '20' ? 'selected' : ''}>20 麦</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="button" class="btn btn-outline" id="b08-export">${ICONS.download} 导出明细</button>
          </div>
        </div>
      </section>

      <div class="kpi-grid annotatable" data-spec-key="b08-bi" data-spec-title="B08 语音房核心业务数据大盘（含 Lucky RTP 风控）" data-spec-note="基准时区 UTC+3；实时追踪开播供给、进房/上麦转化、房内流水、Lucky 返奖实际 RTP%（超理论值+15%自动标红）及儿童安全 P0 SLA。">
        <div class="kpi-card">
          <div class="kpi-label"><span>有效开播房数 / 峰值在线 PCU</span><span class="pill pill-blue">供给</span></div>
          <div class="kpi-value">${fmtInt(latest.liveRooms)} 间</div>
          <div class="kpi-sub"><span>PCU ${fmtInt(latest.pcu)} · ACU ${fmtInt(latest.acu)}</span><span class="trend-up">+7.8%</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>累计进房 UV / 上麦转化率</span><span class="pill pill-green">互动</span></div>
          <div class="kpi-value">${fmtInt(sumEnter)}</div>
          <div class="kpi-sub"><span>上麦率 ${micRate} · 人均停留 ${latest.avgStayMin} 分钟</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>房内送礼总金币 / ARPPU</span><span class="pill pill-orange">变现</span></div>
          <div class="kpi-value">${fmtInt(sumTotal)}</div>
          <div class="kpi-sub"><span>渗透率 ${payRate} · ARPPU ${fmtInt(arppu)} 金币</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Lucky 实际 RTP% / 净收入</span><span class="pill ${avgRtp > 85 ? 'pill-red' : 'pill-purple'}">Lucky 风控</span></div>
          <div class="kpi-value" style="color:${avgRtp > 85 ? 'var(--danger)' : 'var(--text-1)'};">${avgRtp.toFixed(2)}%</div>
          <div class="kpi-sub"><span>返奖 ${fmtFloorAbbr(sumRebate)} · 净收 ${fmtFloorAbbr(sumLucky - sumRebate)} · P0举报 ${sumP0}</span></div>
        </div>
      </div>

      <div class="charts-grid">
        <section class="card">
          <div class="card-header">
            <div class="card-title-group">
              <h2 class="card-title">进房/上麦活跃与 Lucky 实际 RTP% 趋势</h2>
              <span class="card-sub">Apache ECharts · Mix Line-Bar 双轴联动</span>
            </div>
          </div>
          <div class="chart-container" id="bi-chart-trend"></div>
        </section>

        <section class="card">
          <div class="card-header">
            <div class="card-title-group">
              <h2 class="card-title">房内送礼金币与 Lucky 返奖拆分</h2>
              <span class="card-sub">Apache ECharts · Stacked Column</span>
            </div>
          </div>
          <div class="chart-container" id="bi-chart-revenue"></div>
        </section>
      </div>

      <section class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">按日核心指标明细表（UTC+3）</h2>
            <span class="card-sub">所有比率分母为 0 时统一兜底展示 0.00%</span>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>日期</th>
                <th>有效开播房数</th>
                <th>PCU / ACU</th>
                <th>进房 UV</th>
                <th>上麦 UV (转化率)</th>
                <th>常规 Gift 金币</th>
                <th>Lucky 消耗金币</th>
                <th>Lucky 返还金币</th>
                <th>Lucky 实际 RTP%</th>
                <th>Lucky 净收入</th>
                <th>举报数 (P0)</th>
              </tr>
            </thead>
            <tbody>
              ${series
                .map(
                  (d) => `
                <tr>
                  <td class="mono">${esc(d.date)}</td>
                  <td class="num">${fmtInt(d.liveRooms)}</td>
                  <td class="num">${fmtInt(d.pcu)} / ${fmtInt(d.acu)}</td>
                  <td class="num">${fmtInt(d.enterUv)}</td>
                  <td class="num">${fmtInt(d.micUv)} (${d.enterUv > 0 ? ((d.micUv / d.enterUv) * 100).toFixed(1) : '0.0'}%)</td>
                  <td class="num">${fmtInt(d.giftCoins)}</td>
                  <td class="num">${fmtInt(d.luckyCoins)}</td>
                  <td class="num" style="color:var(--warning);">${fmtInt(d.luckyRebate)}</td>
                  <td class="num"><span class="pill ${d.rtp > 78 ? 'pill-red' : 'pill-green'}">${d.rtp.toFixed(2)}%</span></td>
                  <td class="num"><strong>${fmtInt(d.luckyNet)}</strong></td>
                  <td class="num">${d.reports} ${d.p0Reports > 0 ? `<span class="pill pill-red">P0:${d.p0Reports}</span>` : ''}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    ['b08-range', 'b08-country', 'b08-platform', 'b08-mic'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        appState.b08Filter.range = document.getElementById('b08-range').value;
        appState.b08Filter.country = document.getElementById('b08-country').value;
        appState.b08Filter.platform = document.getElementById('b08-platform').value;
        appState.b08Filter.micType = document.getElementById('b08-mic').value;
        renderB08();
      });
    });
    document.getElementById('b08-export').addEventListener('click', () => {
      exportCsv('meyko_voice_room_bi.csv', ['日期', '有效开播房数', 'PCU', 'ACU', '进房UV', '上麦UV', 'Gift金币', 'Lucky消耗', 'Lucky返还', '实际RTP%', 'Lucky净收入', '举报数', 'P0举报数'], series.map((d) => [d.date, d.liveRooms, d.pcu, d.acu, d.enterUv, d.micUv, d.giftCoins, d.luckyCoins, d.luckyRebate, d.rtp + '%', d.luckyNet, d.reports, d.p0Reports]));
    });

    // Render Real Apache ECharts Instances
    if (window.echarts) {
      const dates = series.map((d) => d.date);
      const trendEl = document.getElementById('bi-chart-trend');
      const revEl = document.getElementById('bi-chart-revenue');

      const c1 = window.echarts.init(trendEl);
      c1.setOption({
        color: ['#165DFF', '#00B42A', '#FF7D00', '#F53F3F'],
        tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
        legend: { top: 0, textStyle: { color: '#4E5969', fontSize: 12 } },
        grid: { left: 16, right: 16, top: 44, bottom: 20, containLabel: true },
        xAxis: { type: 'category', data: dates, axisLine: { lineStyle: { color: '#E5E6EB' } }, axisLabel: { color: '#86909C' } },
        yAxis: [
          { type: 'value', name: 'UV', nameTextStyle: { color: '#86909C' }, splitLine: { lineStyle: { color: '#F2F3F5' } }, axisLabel: { color: '#86909C' } },
          { type: 'value', name: 'RTP%', min: 0, max: 100, nameTextStyle: { color: '#86909C' }, splitLine: { show: false }, axisLabel: { color: '#86909C', formatter: '{value}%' } }
        ],
        series: [
          { name: '进房 UV', type: 'bar', barMaxWidth: 22, data: series.map((d) => d.enterUv), itemStyle: { borderRadius: [3, 3, 0, 0] } },
          { name: '上麦 UV', type: 'bar', barMaxWidth: 22, data: series.map((d) => d.micUv), itemStyle: { borderRadius: [3, 3, 0, 0] } },
          { name: 'Lucky 实际 RTP%', type: 'line', yAxisIndex: 1, smooth: true, symbolSize: 6, lineStyle: { width: 2.5 }, data: series.map((d) => d.rtp) }
        ]
      });

      const c2 = window.echarts.init(revEl);
      c2.setOption({
        color: ['#165DFF', '#00B42A', '#FF7D00'],
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: { top: 0, textStyle: { color: '#4E5969', fontSize: 12 } },
        grid: { left: 16, right: 16, top: 44, bottom: 20, containLabel: true },
        xAxis: { type: 'category', data: dates, axisLine: { lineStyle: { color: '#E5E6EB' } }, axisLabel: { color: '#86909C' } },
        yAxis: { type: 'value', name: '金币', nameTextStyle: { color: '#86909C' }, splitLine: { lineStyle: { color: '#F2F3F5' } }, axisLabel: { color: '#86909C' } },
        series: [
          { name: '常规 Gift 收入', type: 'bar', stack: 'rev', barMaxWidth: 26, data: series.map((d) => d.giftCoins) },
          { name: 'Lucky 净收入', type: 'bar', stack: 'rev', barMaxWidth: 26, data: series.map((d) => d.luckyNet) },
          { name: 'Lucky 返还金币', type: 'bar', stack: 'rev', barMaxWidth: 26, data: series.map((d) => d.luckyRebate), itemStyle: { borderRadius: [3, 3, 0, 0] } }
        ]
      });

      appState.charts.push(c1, c2);
    }
  }

  // Main Router
  function renderBoard() {
    const perm = rolePerm();
    if (!perm.boards.includes(appState.board)) {
      appState.board = perm.boards[0];
    }
    disposeCharts();
    const map = { b01: renderB01, b02: renderB02, b03: renderB03, b04: renderB04, b05: renderB05, b06: renderB06, b07: renderB07, b08: renderB08 };
    (map[appState.board] || renderB01)();
    if (window.AnnotationEditor) window.AnnotationEditor.refresh();
  }

  function renderAll() {
    renderSidebar();
    renderBoard();
  }

  function boot() {
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('drawer-close').addEventListener('click', closeDrawer);
    document.getElementById('modal-backdrop').addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') closeModal(); });
    document.getElementById('drawer-backdrop').addEventListener('click', (e) => { if (e.target.id === 'drawer-backdrop') closeDrawer(); });

    const roleSelect = document.getElementById('role-select');
    roleSelect.addEventListener('change', () => {
      appState.role = roleSelect.value;
      closeDrawer();
      closeModal();
      showToast(`已切换角色视角：${rolePerm().label}（${rolePerm().desc}）`, 'info');
      renderAll();
    });

    window.addEventListener('resize', () => {
      appState.charts.forEach((c) => { try { c.resize(); } catch (_e) {} });
    });

    if (window.AnnotationEditor) window.AnnotationEditor.init();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
