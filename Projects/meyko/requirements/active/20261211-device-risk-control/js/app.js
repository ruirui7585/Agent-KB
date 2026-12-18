/* Meyko MVP Admin — Dual-Tab Controller for Device Risk Management */
(function () {
  const {
    BASE_NOW_STR,
    DEFAULT_START,
    DEFAULT_END,
    BAN_REASON_OPTIONS,
    BAN_DURATION_OPTIONS,
    devices,
    loginLogs
  } = window.MeykoDeviceData;

  const MAX_RANGE_DAYS = 90;
  const CURRENT_OPERATOR = '风控运营';
  const INVALID_DEVICE_BLACKLIST = new Set([
    'INVALID_EMPTY',
    'UNKNOWN',
    'NULL',
    'NONE',
    '00000000',
    '00000000-0000-0000-0000-000000000000'
  ]);

  let banOpCounter = 0;

  const appState = {
    activeTab: 'logs', // 'logs' | 'banned'
    filter: {
      deviceId: '',
      uid: '',
      startTime: DEFAULT_START,
      endTime: DEFAULT_END
    },
    sortOrder: 'desc', // 'desc' | 'asc'
    page: 1,
    pageSize: 20,
    bannedFilter: {
      deviceId: '',
      status: '',
      reason: '',
      startTime: '',
      endTime: ''
    },
    bannedPage: 1,
    bannedPageSize: 20,
    activeDrawerDeviceId: null,
    activeModalType: null // 'ban' | 'manual-ban' | 'unban' | 'reset-quota' | null
  };

  /* =========================================================================
     Helpers: Escaping, Dates, Formatting, Clipboard, Toast, Floating Tooltip
     ========================================================================= */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseDateTime(str) {
    if (!str) return null;
    const normalized = String(str).trim().replace(' ', 'T');
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatYmdHm(date) {
    return (
      date.getFullYear() +
      '-' +
      pad2(date.getMonth() + 1) +
      '-' +
      pad2(date.getDate()) +
      ' ' +
      pad2(date.getHours()) +
      ':' +
      pad2(date.getMinutes())
    );
  }

  function formatYmdHms(date) {
    return formatYmdHm(date) + ':' + pad2(date.getSeconds());
  }

  function nextActionTimestamp() {
    banOpCounter += 1;
    const base = parseDateTime(BASE_NOW_STR) || new Date();
    const dt = new Date(base.getTime() + banOpCounter * 1000);
    return formatYmdHms(dt);
  }

  function formatDeviceShort(deviceId) {
    if (!deviceId) return '-';
    if (deviceId === 'INVALID_EMPTY' || deviceId.length <= 16) return deviceId;
    return deviceId.slice(0, 8) + '...' + deviceId.slice(-4);
  }

  function isInvalidDeviceId(id) {
    const upper = String(id || '').trim().toUpperCase();
    return !upper || INVALID_DEVICE_BLACKLIST.has(upper) || upper.startsWith('INVALID_');
  }

  function computeRemainingText(device) {
    if (device.status === 'perm_banned') {
      return '永久封禁（无自动解封时间）';
    }
    if (!device.banUntil) {
      return device.banDurationLabel || '-';
    }
    const now = parseDateTime(BASE_NOW_STR);
    const until = parseDateTime(device.banUntil + ':00');
    if (!now || !until) {
      return `${device.banDurationLabel || '临时封禁'}（至 ${device.banUntil}）`;
    }
    const diffMs = Math.max(0, until.getTime() - now.getTime());
    const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    const remainStr = days > 0 ? `${days}天 ${hours}小时` : `${hours}小时`;
    return `${device.banDurationLabel || '临时封禁'} / 剩余 ${remainStr}（至 ${device.banUntil}）`;
  }

  function buildBanTooltip(device) {
    if (!device || device.status === 'normal') return '';
    const lines = [
      `封禁原因：${device.banReason || '未记录'}`,
      `到期时间：${device.status === 'perm_banned' ? '永久封禁' : (device.banUntil || '-')}`
    ];
    if (device.banNote && device.banNote.trim()) {
      lines.push(`内部备注：${device.banNote.trim()}`);
    }
    return lines.join('\n');
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    while (container.children.length >= 2) {
      container.firstElementChild.remove();
    }
    const item = document.createElement('div');
    item.className = 'toast-item ' + (type || 'info');
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.2s';
      setTimeout(() => item.remove(), 220);
    }, 2400);
  }
  window.showToast = showToast;

  function copyText(text) {
    const onSuccess = () => showToast('复制成功', 'success');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onSuccess).catch(() => fallbackCopy(text, onSuccess));
    } else {
      fallbackCopy(text, onSuccess);
    }
  }

  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_e) { /* ignore */ }
    document.body.removeChild(ta);
    if (cb) cb();
  }

  /* Global Floating Tooltip */
  function setupFloatingTooltip() {
    const tip = document.getElementById('global-tooltip');
    if (!tip) return;
    let activeTarget = null;

    function positionTooltip(target) {
      const rect = target.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const gap = 8;
      let top = rect.top - tipRect.height - gap;
      if (top < 8) {
        top = rect.bottom + gap;
      }
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      const maxLeft = window.innerWidth - tipRect.width - 10;
      left = Math.max(10, Math.min(maxLeft, left));
      tip.style.top = Math.round(top) + 'px';
      tip.style.left = Math.round(left) + 'px';
    }

    function showFor(target) {
      const text = target.getAttribute('data-tooltip');
      if (!text) return;
      activeTarget = target;
      tip.textContent = text;
      tip.setAttribute('aria-hidden', 'false');
      tip.classList.add('visible');
      positionTooltip(target);
    }

    function hide() {
      activeTarget = null;
      tip.classList.remove('visible');
      tip.setAttribute('aria-hidden', 'true');
    }

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[data-tooltip]');
      if (!target) {
        if (activeTarget) hide();
        return;
      }
      if (target !== activeTarget) showFor(target);
    });

    document.addEventListener('mouseout', (e) => {
      if (!activeTarget) return;
      const related = e.relatedTarget;
      if (!related || !activeTarget.contains(related)) {
        const next = related && related.closest ? related.closest('[data-tooltip]') : null;
        if (next) showFor(next);
        else hide();
      }
    });

    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
  }

  /* =========================================================================
     Rendering Helpers (Tags, Statuses, Icons)
     ========================================================================= */
  const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const WARN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
  const INFO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';

  function renderRiskTagsHtml(tags) {
    const list = Array.isArray(tags) && tags.length ? tags : ['正常'];
    return list
      .map((tag) => {
        if (tag === '模拟器') return '<span class="pill pill-orange">模拟器</span>';
        if (tag === 'Root/越狱') return '<span class="pill pill-red">Root/越狱</span>';
        return '<span class="pill pill-gray">正常</span>';
      })
      .join('');
  }

  /* Tab 1 Compact Status Pill + Hover Tooltip for Ban Reason & Expiry */
  function renderCompactStatusHtml(device) {
    if (!device || device.status === 'normal') {
      return '<span class="status-badge"><span class="dot dot-green"></span>正常</span>';
    }
    const tip = buildBanTooltip(device);
    if (device.status === 'temp_banned') {
      return `<span class="pill pill-orange status-pill-tip" data-tooltip="${escapeHtml(tip)}">临时封禁</span>`;
    }
    return `<span class="pill pill-red status-pill-tip" data-tooltip="${escapeHtml(tip)}">永久封禁</span>`;
  }

  /* Drawer / Tab 2 Status + Expiry */
  function renderStatusWithExpiryHtml(device) {
    if (!device || device.status === 'normal') {
      return '<span class="status-badge"><span class="dot dot-green"></span>正常</span>';
    }
    if (device.status === 'temp_banned') {
      return `
        <div class="status-cell">
          <span class="pill pill-orange">临时封禁</span>
          <span class="status-subtime">至 ${escapeHtml(device.banUntil || '-')}</span>
        </div>
      `;
    }
    return `
      <div class="status-cell">
        <span class="pill pill-red">永久封禁</span>
        <span class="status-subtime">永久生效</span>
      </div>
    `;
  }

  function renderAccountStatusHtml(status) {
    if (status === '正常') {
      return '<span class="status-badge"><span class="dot dot-green"></span>正常</span>';
    }
    if (status === '封禁中') {
      return '<span class="pill pill-red">封禁中</span>';
    }
    if (status === '注销冷静期') {
      return '<span class="pill pill-orange">注销冷静期</span>';
    }
    return '<span class="pill pill-gray">已注销</span>';
  }

  function renderTwoLineTime(str) {
    if (!str) return '-';
    const parts = str.split(' ');
    if (parts.length < 2) return escapeHtml(str);
    return `<div class="time-two-line"><span>${escapeHtml(parts[0])}</span><span class="time-hms">${escapeHtml(parts[1])}</span></div>`;
  }

  /* =========================================================================
     Dual-Tab Switching & Cross-Tab Synchronization
     ========================================================================= */
  function getAllBannedDevices() {
    return Object.values(devices)
      .filter((dev) => dev && !dev.isInvalid && (dev.status === 'temp_banned' || dev.status === 'perm_banned'))
      .sort((a, b) => (b.bannedAt || '').localeCompare(a.bannedAt || ''));
  }

  function updateBannedTabBadge() {
    const badge = document.getElementById('banned-tab-count');
    if (badge) {
      badge.textContent = String(getAllBannedDevices().length);
    }
  }

  function switchTab(tabKey) {
    const nextTab = tabKey === 'banned' ? 'banned' : 'logs';
    appState.activeTab = nextTab;

    document.querySelectorAll('.page-tab[data-tab]').forEach((btn) => {
      const isActive = btn.getAttribute('data-tab') === nextTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    const paneLogs = document.getElementById('tab-pane-logs');
    const paneBanned = document.getElementById('tab-pane-banned');
    if (paneLogs) paneLogs.classList.toggle('active', nextTab === 'logs');
    if (paneBanned) paneBanned.classList.toggle('active', nextTab === 'banned');

    if (nextTab === 'logs') renderLoginTable();
    else renderBannedTable();
  }

  function syncAllViews() {
    updateBannedTabBadge();
    renderLoginTable();
    renderBannedTable();
    if (appState.activeDrawerDeviceId) {
      const dev = devices[appState.activeDrawerDeviceId];
      if (dev && !dev.isInvalid) {
        renderDrawerContent(dev);
      } else {
        closeRelatedDrawer();
      }
    }
  }

  /* =========================================================================
     TAB 1: Device Login Details Table
     ========================================================================= */
  function getFilteredLogs() {
    const fDevice = appState.filter.deviceId;
    const fUid = appState.filter.uid;
    const startDt = parseDateTime(appState.filter.startTime);
    const endDt = parseDateTime(appState.filter.endTime);

    const list = loginLogs.filter((row) => {
      if (fDevice && row.deviceId !== fDevice) return false;
      if (fUid && row.uid !== fUid) return false;
      const rowDt = parseDateTime(row.loginTime);
      if (startDt && rowDt && rowDt.getTime() < startDt.getTime()) return false;
      if (endDt && rowDt && rowDt.getTime() > endDt.getTime() + 59999) return false;
      return true;
    });

    list.sort((a, b) => {
      const cmp = a.loginTime.localeCompare(b.loginTime);
      return appState.sortOrder === 'desc' ? -cmp : cmp;
    });

    return list;
  }

  function renderLoginTable() {
    const tbody = document.getElementById('login-table-body');
    const summaryEl = document.getElementById('table-summary-text');
    const pageInfoEl = document.getElementById('pagination-info');
    const pagesEl = document.getElementById('pagination-pages');
    if (!tbody) return;

    const filtered = getFilteredLogs();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / appState.pageSize));
    if (appState.page > totalPages) appState.page = totalPages;

    const startIdx = (appState.page - 1) * appState.pageSize;
    const pageRows = filtered.slice(startIdx, startIdx + appState.pageSize);

    const sortIcons = document.getElementById('sort-icons');
    if (sortIcons) {
      const up = sortIcons.querySelector('.sort-up');
      const down = sortIcons.querySelector('.sort-down');
      if (up) up.classList.toggle('active', appState.sortOrder === 'asc');
      if (down) down.classList.toggle('active', appState.sortOrder === 'desc');
    }

    if (summaryEl) {
      const isDefault =
        !appState.filter.deviceId &&
        !appState.filter.uid &&
        appState.filter.startTime === DEFAULT_START &&
        appState.filter.endTime === DEFAULT_END;
      summaryEl.textContent = isDefault
        ? `近 7 天共 ${total} 条登录记录 · 按登录时间${appState.sortOrder === 'desc' ? '倒序' : '升序'}`
        : `筛选命中 ${total} 条记录 · 按登录时间${appState.sortOrder === 'desc' ? '倒序' : '升序'}`;
    }

    if (pageRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="10">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <p>未查询到匹配的设备登录明细，请检查设备号 / UID 是否完整或调整时间范围</p>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = pageRows
        .map((row) => {
          const dev = devices[row.deviceId];
          const isInvalid = Boolean(dev && dev.isInvalid);
          const isBanned = dev && (dev.status === 'temp_banned' || dev.status === 'perm_banned');
          const modelStr = dev ? `${dev.platform} / ${dev.model} / ${dev.osVersion}` : '-';
          const versionStr = row.appVersion || (dev && dev.appVersion) || '-';
          const regionStr = row.region || (dev && dev.region) || '-';
          const shortCode = formatDeviceShort(row.deviceId);
          const tooltipText = isInvalid ? `${row.deviceId}（异常兜底设备号）` : row.deviceId;

          const relatedActionHtml = isInvalid
            ? `<span class="tooltip-anchor" data-tooltip="无效设备号无法关联溯源">
                 <button type="button" class="link-btn" disabled aria-disabled="true">查关联号</button>
               </span>`
            : `<button type="button" class="link-btn" data-action="related" data-device-id="${escapeHtml(row.deviceId)}">查关联号</button>`;

          let banActionHtml = '';
          if (isInvalid) {
            banActionHtml = `
              <span class="tooltip-anchor" data-tooltip="无效设备号，禁止写入封禁黑名单">
                <button type="button" class="link-btn" disabled aria-disabled="true">封禁设备</button>
              </span>
            `;
          } else if (isBanned) {
            banActionHtml = `<button type="button" class="link-btn unban" data-action="unban" data-device-id="${escapeHtml(row.deviceId)}">解封设备</button>`;
          } else {
            banActionHtml = `<button type="button" class="link-btn danger" data-action="ban" data-device-id="${escapeHtml(row.deviceId)}" data-ban-uid="${escapeHtml(row.uid)}" data-ban-nick="${escapeHtml(row.nickname)}">封禁设备</button>`;
          }

          return `
            <tr data-row-id="${escapeHtml(row.id)}" data-device-id="${escapeHtml(row.deviceId)}">
              <td class="cell-time">${escapeHtml(row.loginTime)}</td>
              <td>
                <div class="device-cell">
                  <span class="device-code ${isInvalid ? 'invalid' : ''}" data-tooltip="${escapeHtml(tooltipText)}">${escapeHtml(shortCode)}</span>
                  <button type="button" class="copy-btn" data-copy-device="${escapeHtml(row.deviceId)}" data-tooltip="复制完整设备号" aria-label="复制设备号">${COPY_SVG}</button>
                </div>
              </td>
              <td class="cell-model">${escapeHtml(modelStr)}</td>
              <td class="cell-version">${escapeHtml(versionStr)}</td>
              <td class="cell-region">${escapeHtml(regionStr)}</td>
              <td>
                <div class="user-cell">
                  <button type="button" class="uid-link" data-uid="${escapeHtml(row.uid)}" data-nick="${escapeHtml(row.nickname)}">${escapeHtml(row.uid)}</button>
                  <span class="user-nick" title="${escapeHtml(row.nickname)}">${escapeHtml(row.nickname)}</span>
                </div>
              </td>
              <td>${escapeHtml(row.loginMethod)}</td>
              <td>
                <div class="risk-tags">${renderRiskTagsHtml(row.riskTagsAtLogin)}</div>
              </td>
              <td>${renderCompactStatusHtml(dev)}</td>
              <td>
                <div class="action-group">
                  ${relatedActionHtml}
                  <span class="action-divider" aria-hidden="true"></span>
                  ${banActionHtml}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    if (pageInfoEl) {
      if (total === 0) {
        pageInfoEl.textContent = '共 0 条记录';
      } else {
        const from = startIdx + 1;
        const to = Math.min(total, startIdx + pageRows.length);
        pageInfoEl.textContent = `共 ${total} 条记录，当前显示第 ${from} - ${to} 条`;
      }
    }

    if (pagesEl) {
      let html = `<button type="button" class="page-btn" data-page="${appState.page - 1}" ${appState.page <= 1 ? 'disabled' : ''}>上一页</button>`;
      for (let p = 1; p <= totalPages; p++) {
        html += `<button type="button" class="page-btn ${p === appState.page ? 'active' : ''}" data-page="${p}">${p}</button>`;
      }
      html += `<button type="button" class="page-btn" data-page="${appState.page + 1}" ${appState.page >= totalPages ? 'disabled' : ''}>下一页</button>`;
      pagesEl.innerHTML = html;
    }
  }

  /* =========================================================================
     TAB 2: Banned Devices List Table (1 Row Per Banned Device)
     ========================================================================= */
  function getFilteredBannedDevices() {
    const f = appState.bannedFilter;
    const startDt = parseDateTime(f.startTime);
    const endDt = parseDateTime(f.endTime);

    return getAllBannedDevices().filter((dev) => {
      if (f.deviceId && dev.deviceId !== f.deviceId) return false;
      if (f.status && dev.status !== f.status) return false;
      if (f.reason && dev.banReason !== f.reason) return false;
      if (startDt || endDt) {
        const banDt = parseDateTime(dev.bannedAt);
        if (!banDt) return false;
        if (startDt && banDt.getTime() < startDt.getTime()) return false;
        if (endDt && banDt.getTime() > endDt.getTime() + 59999) return false;
      }
      return true;
    });
  }

  function renderBannedTable() {
    const tbody = document.getElementById('banned-table-body');
    const summaryEl = document.getElementById('banned-summary-text');
    const pageInfoEl = document.getElementById('banned-pagination-info');
    const pagesEl = document.getElementById('banned-pagination-pages');
    if (!tbody) return;

    const filtered = getFilteredBannedDevices();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / appState.bannedPageSize));
    if (appState.bannedPage > totalPages) appState.bannedPage = totalPages;

    const startIdx = (appState.bannedPage - 1) * appState.bannedPageSize;
    const pageRows = filtered.slice(startIdx, startIdx + appState.bannedPageSize);

    if (summaryEl) {
      const allCount = getAllBannedDevices().length;
      const isFiltered = Boolean(
        appState.bannedFilter.deviceId ||
        appState.bannedFilter.status ||
        appState.bannedFilter.reason ||
        appState.bannedFilter.startTime ||
        appState.bannedFilter.endTime
      );
      summaryEl.textContent = isFiltered
        ? `筛选命中 ${total} 台封禁设备（当前总封禁 ${allCount} 台）`
        : `当前共 ${allCount} 台封禁中设备 · 每台设备仅占一行，按封禁时间倒序`;
    }

    if (pageRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <p>当前筛选条件下暂无封禁中的设备</p>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = pageRows
        .map((dev) => {
          const isPerm = dev.status === 'perm_banned';
          const shortCode = formatDeviceShort(dev.deviceId);
          const modelStr = `${dev.platform || '-'} / ${dev.model || '-'} / ${dev.osVersion || '-'}`;
          const hasNote = Boolean(dev.banNote && dev.banNote.trim());
          const noteText = hasNote ? dev.banNote.trim() : '未填写内部备注';
          const fullReasonTip = `封禁原因：${dev.banReason || '未记录'}\n内部备注：${noteText}`;

          return `
            <tr data-banned-device-id="${escapeHtml(dev.deviceId)}">
              <td>
                <div class="device-cell">
                  <span class="device-code" data-tooltip="${escapeHtml(dev.deviceId)}">${escapeHtml(shortCode)}</span>
                  <button type="button" class="copy-btn" data-copy-device="${escapeHtml(dev.deviceId)}" data-tooltip="复制完整设备号" aria-label="复制设备号">${COPY_SVG}</button>
                </div>
              </td>
              <td class="cell-model">${escapeHtml(modelStr)}</td>
              <td>${renderStatusWithExpiryHtml(dev)}</td>
              <td>
                <div class="ban-board-meta ${isPerm ? 'is-perm' : ''}" data-tooltip="${escapeHtml(fullReasonTip)}">
                  <div class="ban-board-reason">原因：${escapeHtml(dev.banReason || '未记录')}</div>
                  <div class="ban-board-note ${hasNote ? '' : 'is-empty'}">备注：${escapeHtml(noteText)}</div>
                </div>
              </td>
              <td>
                <div class="operator-time-cell">
                  <span class="operator-time-name">${escapeHtml(dev.bannedBy || CURRENT_OPERATOR)}</span>
                  <span class="operator-time-ts">${escapeHtml(dev.bannedAt || '-')}</span>
                </div>
              </td>
              <td>
                <div class="action-group">
                  <button type="button" class="link-btn" data-action="related" data-device-id="${escapeHtml(dev.deviceId)}">查关联号</button>
                  <span class="action-divider" aria-hidden="true"></span>
                  <button type="button" class="link-btn unban" data-action="unban" data-device-id="${escapeHtml(dev.deviceId)}">解封设备</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    if (pageInfoEl) {
      pageInfoEl.textContent = total === 0
        ? '共 0 台设备'
        : `共 ${total} 台封禁设备，当前显示第 ${startIdx + 1} - ${Math.min(total, startIdx + pageRows.length)} 台`;
    }

    if (pagesEl) {
      let html = `<button type="button" class="page-btn" data-banned-page="${appState.bannedPage - 1}" ${appState.bannedPage <= 1 ? 'disabled' : ''}>上一页</button>`;
      for (let p = 1; p <= totalPages; p++) {
        html += `<button type="button" class="page-btn ${p === appState.bannedPage ? 'active' : ''}" data-banned-page="${p}">${p}</button>`;
      }
      html += `<button type="button" class="page-btn" data-banned-page="${appState.bannedPage + 1}" ${appState.bannedPage >= totalPages ? 'disabled' : ''}>下一页</button>`;
      pagesEl.innerHTML = html;
    }
  }

  /* =========================================================================
     680px Right Drawer: 查关联号
     ========================================================================= */
  function openRelatedDrawer(deviceId) {
    const dev = devices[deviceId];
    if (!dev || dev.isInvalid) return;
    appState.activeDrawerDeviceId = deviceId;

    const backdrop = document.getElementById('drawer-backdrop');
    renderDrawerContent(dev);
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeRelatedDrawer() {
    appState.activeDrawerDeviceId = null;
    const backdrop = document.getElementById('drawer-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
  }

  function renderDrawerContent(dev) {
    const bodyEl = document.getElementById('drawer-body');
    const footerEl = document.getElementById('drawer-footer');
    if (!bodyEl || !footerEl) return;

    const sortedAccounts = [...(dev.relatedAccounts || [])].sort((a, b) =>
      b.lastLoginAt.localeCompare(a.lastLoginAt)
    );

    const h24Full = dev.quota.h24 >= 2;
    const d30Full = dev.quota.d30 >= 3;
    const totalFull = dev.quota.total >= 5;
    const allZero = dev.quota.h24 === 0 && dev.quota.d30 === 0 && dev.quota.total === 0;
    const isBanned = dev.status === 'temp_banned' || dev.status === 'perm_banned';

    bodyEl.innerHTML = `
      <div class="device-summary-box">
        <div class="summary-top-row">
          <div class="summary-id-group">
            <span class="summary-field-label">完整设备号</span>
            <div class="summary-full-id">
              <span>${escapeHtml(dev.deviceId)}</span>
              <button type="button" class="copy-btn" data-copy-device="${escapeHtml(dev.deviceId)}" data-tooltip="复制完整设备号" aria-label="复制完整设备号">${COPY_SVG}</button>
            </div>
          </div>
          <div class="summary-status-box">
            <span class="summary-field-label">当前设备状态</span>
            ${renderStatusWithExpiryHtml(dev)}
          </div>
        </div>

        <div class="summary-meta-grid">
          <div class="summary-meta-item">
            <span class="summary-field-label">机型与系统</span>
            <span class="summary-meta-val">${escapeHtml(`${dev.platform} / ${dev.model} / ${dev.osVersion}`)}</span>
          </div>
          <div class="summary-meta-item">
            <span class="summary-field-label">App 版本号</span>
            <span class="summary-meta-val mono">${escapeHtml(dev.appVersion || '-')}</span>
          </div>
          <div class="summary-meta-item">
            <span class="summary-field-label">最近登录地区</span>
            <span class="summary-meta-val">${escapeHtml(dev.region || '-')}</span>
          </div>
          <div class="summary-meta-item">
            <span class="summary-field-label">环境风险标签</span>
            <div class="risk-tags">${renderRiskTagsHtml(dev.riskTags)}</div>
          </div>
        </div>

        ${
          isBanned
            ? `<div class="drawer-ban-box ${dev.status === 'perm_banned' ? 'is-perm' : ''}">
                <div class="drawer-ban-row">
                  <span class="drawer-ban-label">封禁原因</span>
                  <span class="drawer-ban-val"><strong>${escapeHtml(dev.banReason || '未记录')}</strong>（${escapeHtml(computeRemainingText(dev))}）</span>
                </div>
                <div class="drawer-ban-row">
                  <span class="drawer-ban-label">封禁备注</span>
                  <span class="drawer-ban-val">${escapeHtml(dev.banNote && dev.banNote.trim() ? dev.banNote.trim() : '未填写内部备注')}</span>
                </div>
                <div class="drawer-ban-row">
                  <span class="drawer-ban-label">操作记录</span>
                  <span class="drawer-ban-val num">${escapeHtml(dev.bannedBy || CURRENT_OPERATOR)} · ${escapeHtml(dev.bannedAt || '-')}</span>
                </div>
              </div>`
            : ''
        }

        <div class="quota-strip">
          <div class="quota-metrics">
            <span>24小时注册：<strong class="quota-val ${h24Full ? 'is-full' : ''}">${dev.quota.h24}/2</strong></span>
            <span class="quota-sep">｜</span>
            <span>30天内注册：<strong class="quota-val ${d30Full ? 'is-full' : ''}">${dev.quota.d30}/3</strong></span>
            <span class="quota-sep">｜</span>
            <span>历史累计注册：<strong class="quota-val ${totalFull ? 'is-full' : ''}">${dev.quota.total}/5</strong></span>
          </div>
          ${
            allZero
              ? `<span class="tooltip-anchor" data-tooltip="当前注册计数均为 0，无需重置">
                   <button type="button" class="btn btn-outline btn-sm" disabled>重置注册计数</button>
                 </span>`
              : `<button type="button" class="btn btn-outline btn-sm" id="btn-reset-quota" data-device-id="${escapeHtml(dev.deviceId)}">重置注册计数</button>`
          }
        </div>
      </div>

      <section class="drawer-section">
        <div class="drawer-section-head">
          <h3 class="drawer-section-title">关联账号列表（共 ${sortedAccounts.length} 个）</h3>
        </div>
        <p class="business-hint-text">说明：注销冷静期、已注销及被封禁账号仍默认占用设备注册名额；游客账号转正前不计入。</p>
        <div class="table-wrap">
          <table class="data-table related-table">
            <thead>
              <tr>
                <th style="width:15%;">UID</th>
                <th style="width:21%;">昵称</th>
                <th style="width:14%;">关联类型</th>
                <th style="width:16%;">账号状态</th>
                <th style="width:17%;">首次登录时间</th>
                <th style="width:17%;">最近登录时间</th>
              </tr>
            </thead>
            <tbody>
              ${
                sortedAccounts.length === 0
                  ? '<tr><td colspan="6"><div class="empty-state" style="padding:24px 12px;"><p>暂无关联账号记录（如手动录入的外部设备）</p></div></td></tr>'
                  : sortedAccounts
                      .map((acc) => {
                        const relPill =
                          acc.relationType === '注册设备'
                            ? '<span class="pill pill-blue">注册设备</span>'
                            : '<span class="pill pill-gray">仅登录</span>';
                        return `
                          <tr>
                            <td>
                              <button type="button" class="uid-link" data-uid="${escapeHtml(acc.uid)}" data-nick="${escapeHtml(acc.nickname)}">${escapeHtml(acc.uid)}</button>
                            </td>
                            <td title="${escapeHtml(acc.nickname)}" style="max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(acc.nickname)}</td>
                            <td>${relPill}</td>
                            <td>${renderAccountStatusHtml(acc.accountStatus)}</td>
                            <td>${renderTwoLineTime(acc.firstLoginAt)}</td>
                            <td>${renderTwoLineTime(acc.lastLoginAt)}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    const primaryFooterBtn = isBanned
      ? `<button type="button" class="btn btn-primary" data-drawer-action="unban" data-device-id="${escapeHtml(dev.deviceId)}">解封该设备</button>`
      : `<button type="button" class="btn btn-danger" data-drawer-action="ban" data-device-id="${escapeHtml(dev.deviceId)}">封禁该设备</button>`;

    footerEl.innerHTML = `
      <button type="button" class="btn btn-secondary" id="drawer-close-footer">关闭</button>
      <div>${primaryFooterBtn}</div>
    `;
  }

  /* =========================================================================
     Modals: Ban Device / Manual Ban Device / Unban Device / Reset Quota
     ========================================================================= */
  function openModal({ title, compact, bodyHtml, footerHtml, onMount }) {
    const backdrop = document.getElementById('modal-backdrop');
    const dialog = document.getElementById('modal-dialog');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    const footerEl = document.getElementById('modal-footer');
    if (!backdrop || !dialog || !titleEl || !bodyEl || !footerEl) return;

    dialog.classList.toggle('compact', Boolean(compact));
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footerEl.innerHTML = footerHtml;
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');

    if (typeof onMount === 'function') onMount(bodyEl, footerEl);
  }

  function closeModal() {
    appState.activeModalType = null;
    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
  }

  /* Modal 1 & 1B: 封禁设备 / 手动封禁设备 */
  function findRelatedAccountStatus(uid) {
    if (!uid) return null;
    for (const dev of Object.values(devices)) {
      if (!dev || !Array.isArray(dev.relatedAccounts)) continue;
      const found = dev.relatedAccounts.find((a) => a.uid === uid);
      if (found) return found.accountStatus;
    }
    return null;
  }

  function syncBanAccountStatus(uid) {
    if (!uid) return;
    Object.values(devices).forEach((dev) => {
      if (!dev || !Array.isArray(dev.relatedAccounts)) return;
      dev.relatedAccounts.forEach((acc) => {
        if (acc.uid === uid) acc.accountStatus = '封禁中';
      });
    });
  }

  function openBanModal(deviceId, options) {
    const isManual = Boolean(options && options.manual);
    const recordUid = !isManual && options && options.uid ? String(options.uid) : '';
    const recordNick = !isManual && options && options.nickname ? String(options.nickname) : '';
    const existingDev = !isManual ? devices[deviceId] : null;
    if (!isManual && (!existingDev || existingDev.isInvalid)) return;
    appState.activeModalType = isManual ? 'manual-ban' : 'ban';

    const durationRadios = BAN_DURATION_OPTIONS.map((opt) => {
      const permClass = opt.value === 'permanent' ? 'is-perm' : '';
      return `
        <label class="radio-option ${permClass}">
          <input type="radio" name="ban-duration" value="${escapeHtml(opt.value)}">
          <span>${escapeHtml(opt.label)}</span>
        </label>
      `;
    }).join('');

    const reasonOptions =
      '<option value="">请选择封禁原因分类</option>' +
      BAN_REASON_OPTIONS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');

    const deviceFieldHtml = isManual
      ? `
        <div class="form-field">
          <label class="form-label is-required" for="manual-ban-device-input">目标设备号</label>
          <input type="text" id="manual-ban-device-input" class="control-input mono" placeholder="请输入完整设备号（如 ios_... 或 and_...）" autocomplete="off" required>
          <div class="field-hint">支持手动封禁已有或外部上报的完整设备号；将自动拦截无效兜底设备号</div>
          <div class="field-error" id="err-manual-device">请输入目标设备号</div>
        </div>
      `
      : `
        <div class="form-field">
          <label class="form-label">目标设备号</label>
          <div class="readonly-value-box">${escapeHtml(existingDev.deviceId)}</div>
        </div>
      `;

    let syncUidFieldHtml = '';
    if (recordUid) {
      const accStatus = findRelatedAccountStatus(recordUid);
      const isAlreadyBanned = accStatus === '封禁中';
      const isDeleted = accStatus === '已注销';
      const isDisabled = isAlreadyBanned || isDeleted;
      const statusBadge = isAlreadyBanned
        ? '<span class="pill pill-red">当前已封禁中</span>'
        : isDeleted
          ? '<span class="pill pill-gray">当前已注销</span>'
          : '';
      const subText = isAlreadyBanned
        ? `${recordNick ? `昵称：${recordNick} · ` : ''}该账号已处于封禁状态，无需重复勾选`
        : isDeleted
          ? `${recordNick ? `昵称：${recordNick} · ` : ''}该账号已注销，不支持同步封禁`
          : `${recordNick ? `昵称：${recordNick} · ` : ''}默认不勾选（仅封禁设备）；勾选后将按所选时长与原因同步封禁该账号`;

      syncUidFieldHtml = `
        <div class="ban-uid-option ${isDisabled ? 'is-disabled' : ''}" id="ban-uid-option-box">
          <label class="ban-uid-check-label" for="ban-also-uid-checkbox">
            <input type="checkbox" id="ban-also-uid-checkbox" ${isDisabled ? 'disabled' : ''}>
            <span>同时封禁该条记录账号（UID: <span class="mono">${escapeHtml(recordUid)}</span>）</span>
            ${statusBadge}
          </label>
          <div class="ban-uid-sub">${escapeHtml(subText)}</div>
        </div>
      `;
    }

    openModal({
      title: isManual ? '手动封禁设备' : '封禁设备',
      compact: false,
      bodyHtml: `
        <div class="alert-bar danger" role="alert">
          ${WARN_SVG}
          <div>封禁后，该设备当前在线的账号将被立即作废登录态并<strong>强制踢出语聊房</strong>，且禁止注册新号或登录已有账号。</div>
        </div>

        <form id="ban-device-form" class="form-stack" novalidate>
          ${deviceFieldHtml}
          ${syncUidFieldHtml}

          <div class="form-field">
            <label class="form-label is-required">封禁时长</label>
            <div class="radio-btn-group" id="ban-duration-group">${durationRadios}</div>
            <div class="field-error" id="err-ban-duration">请选择封禁时长</div>
          </div>

          <div class="form-field">
            <label class="form-label is-required" for="ban-reason-select">封禁原因分类</label>
            <select id="ban-reason-select" class="control-select is-placeholder" required>
              ${reasonOptions}
            </select>
            <div class="field-hint">该分类将映射为前端封禁弹窗展示给用户的多语言原因</div>
            <div class="field-error" id="err-ban-reason">请选择封禁原因分类</div>
          </div>

          <div class="form-field">
            <label class="form-label" for="ban-internal-note">内部备注</label>
            <textarea id="ban-internal-note" class="control-textarea" maxlength="200" placeholder="仅后台留档，不向用户展示"></textarea>
            <div class="textarea-meta">
              <span class="field-hint">提交后将外显在「封禁设备列表」与抽屉回显中，不向客户端用户展示</span>
              <span class="field-error" id="err-ban-note">内部备注最多 200 字</span>
              <span class="char-counter" id="ban-note-counter">0 / 200</span>
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" id="modal-cancel-btn">取消</button>
        <button type="button" class="btn btn-danger" id="modal-confirm-ban">确认封禁</button>
      `,
      onMount(bodyEl, footerEl) {
        const manualDevInput = bodyEl.querySelector('#manual-ban-device-input');
        const errManualDev = bodyEl.querySelector('#err-manual-device');
        const banUidCheckbox = bodyEl.querySelector('#ban-also-uid-checkbox');
        const banUidBox = bodyEl.querySelector('#ban-uid-option-box');
        const durationGroup = bodyEl.querySelector('#ban-duration-group');
        const errDuration = bodyEl.querySelector('#err-ban-duration');
        const reasonSelect = bodyEl.querySelector('#ban-reason-select');
        const errReason = bodyEl.querySelector('#err-ban-reason');
        const noteInput = bodyEl.querySelector('#ban-internal-note');
        const noteCounter = bodyEl.querySelector('#ban-note-counter');
        const errNote = bodyEl.querySelector('#err-ban-note');

        if (banUidCheckbox && banUidBox) {
          banUidCheckbox.addEventListener('change', () => {
            banUidBox.classList.toggle('is-checked', banUidCheckbox.checked);
          });
        }

        function validateManualDevice() {
          if (!isManual) return true;
          const cleanId = (manualDevInput.value || '').replace(/\s+/g, '');
          manualDevInput.value = cleanId;
          let errMsg = '';
          if (!cleanId) {
            errMsg = '请输入目标设备号';
          } else if (isInvalidDeviceId(cleanId)) {
            errMsg = '无效设备号，禁止写入封禁黑名单';
          } else if (devices[cleanId] && devices[cleanId].status !== 'normal') {
            errMsg = '该设备当前已处于封禁状态，无需重复封禁';
          }
          manualDevInput.classList.toggle('is-invalid', Boolean(errMsg));
          errManualDev.textContent = errMsg;
          errManualDev.classList.toggle('visible', Boolean(errMsg));
          return !errMsg;
        }

        function getSelectedDuration() {
          const checked = bodyEl.querySelector('input[name="ban-duration"]:checked');
          return checked ? checked.value : '';
        }

        function validateDuration() {
          const valid = Boolean(getSelectedDuration());
          durationGroup.classList.toggle('is-invalid', !valid);
          errDuration.classList.toggle('visible', !valid);
          return valid;
        }

        function validateReason() {
          const valid = Boolean(reasonSelect.value);
          reasonSelect.classList.toggle('is-invalid', !valid);
          errReason.classList.toggle('visible', !valid);
          return valid;
        }

        function validateNote() {
          const valid = noteInput.value.length <= 200;
          noteInput.classList.toggle('is-invalid', !valid);
          errNote.classList.toggle('visible', !valid);
          return valid;
        }

        if (manualDevInput) {
          manualDevInput.addEventListener('blur', validateManualDevice);
          manualDevInput.addEventListener('input', () => {
            if (manualDevInput.classList.contains('is-invalid')) validateManualDevice();
          });
        }

        durationGroup.querySelectorAll('input[name="ban-duration"]').forEach((radio) => {
          radio.addEventListener('change', validateDuration);
        });

        reasonSelect.addEventListener('change', () => {
          reasonSelect.classList.toggle('is-placeholder', !reasonSelect.value);
          validateReason();
        });
        reasonSelect.addEventListener('blur', validateReason);

        noteInput.addEventListener('input', () => {
          noteCounter.textContent = `${noteInput.value.length} / 200`;
          validateNote();
        });

        footerEl.querySelector('#modal-cancel-btn').addEventListener('click', closeModal);

        footerEl.querySelector('#modal-confirm-ban').addEventListener('click', () => {
          const ok0 = validateManualDevice();
          const ok1 = validateDuration();
          const ok2 = validateReason();
          const ok3 = validateNote();
          if (!ok0 || !ok1 || !ok2 || !ok3) {
            showToast('请先完善必填封禁信息后再确认', 'error');
            return;
          }

          let targetDev = existingDev;
          if (isManual) {
            const cleanId = manualDevInput.value.trim();
            if (devices[cleanId]) {
              targetDev = devices[cleanId];
            } else {
              const lower = cleanId.toLowerCase();
              const inferredPlatform = lower.startsWith('ios_')
                ? 'iOS'
                : lower.startsWith('and_')
                  ? 'Android'
                  : '未知平台';
              targetDev = {
                deviceId: cleanId,
                isInvalid: false,
                platform: inferredPlatform,
                model: '手动录入设备',
                osVersion: '-',
                region: '未知',
                riskTags: ['正常'],
                status: 'normal',
                banUntil: null,
                banDurationLabel: '',
                banReason: '',
                banNote: '',
                bannedAt: '',
                bannedBy: '',
                quota: { h24: 0, d30: 0, total: 0 },
                relatedAccounts: []
              };
              devices[cleanId] = targetDev;
            }
          }

          const durVal = getSelectedDuration();
          const durMeta = BAN_DURATION_OPTIONS.find((o) => o.value === durVal);
          const reasonVal = reasonSelect.value;
          const noteVal = noteInput.value.trim();
          const alsoBanUid = Boolean(banUidCheckbox && !banUidCheckbox.disabled && banUidCheckbox.checked && recordUid);

          if (durVal === 'permanent') {
            targetDev.status = 'perm_banned';
            targetDev.banUntil = null;
          } else {
            targetDev.status = 'temp_banned';
            const now = parseDateTime(BASE_NOW_STR) || new Date();
            const untilDate = new Date(now.getTime() + durMeta.hours * 3600 * 1000);
            targetDev.banUntil = formatYmdHm(untilDate);
          }
          targetDev.banDurationLabel = durMeta ? durMeta.label : '';
          targetDev.banReason = reasonVal;
          targetDev.banNote = noteVal;
          targetDev.bannedAt = nextActionTimestamp();
          targetDev.bannedBy = CURRENT_OPERATOR;

          if (alsoBanUid) {
            syncBanAccountStatus(recordUid);
          }

          closeModal();
          syncAllViews();

          const baseToast =
            targetDev.status === 'perm_banned'
              ? '已永久封禁该设备'
              : `已临时封禁该设备（${targetDev.banDurationLabel}）`;
          showToast(
            alsoBanUid
              ? `${baseToast}，并已同步封禁账号（UID: ${recordUid}）`
              : `${baseToast}，已同步加入「封禁设备列表」`,
            'success'
          );
        });
      }
    });
  }

  /* Modal 2: 解封设备 */
  function openUnbanModal(deviceId) {
    const dev = devices[deviceId];
    if (!dev || dev.status === 'normal') return;
    appState.activeModalType = 'unban';

    openModal({
      title: '解封设备',
      compact: false,
      bodyHtml: `
        <div class="alert-bar info" role="status">
          ${INFO_SVG}
          <div>解封设备仅恢复该手机的登录与注册权限，<strong>不会自动解封名下已被单独封禁的违规 UID</strong>。</div>
        </div>

        <div class="readonly-echo-grid">
          <div class="echo-row">
            <span class="echo-label">目标设备号</span>
            <span class="echo-val mono">${escapeHtml(dev.deviceId)}</span>
          </div>
          <div class="echo-row">
            <span class="echo-label">原封禁原因</span>
            <span class="echo-val">${escapeHtml(dev.banReason || '未记录')}</span>
          </div>
          <div class="echo-row">
            <span class="echo-label">原封禁时长 / 剩余时间</span>
            <span class="echo-val">${escapeHtml(computeRemainingText(dev))}</span>
          </div>
        </div>

        <form id="unban-device-form" class="form-stack" novalidate>
          <div class="form-field">
            <label class="form-label is-required" for="unban-note-input">解封备注</label>
            <textarea id="unban-note-input" class="control-textarea" maxlength="200" placeholder="请填写解封原因或申诉工单号" required></textarea>
            <div class="textarea-meta">
              <span class="field-error" id="err-unban-note">请填写解封原因或申诉工单号</span>
              <span class="char-counter" id="unban-note-counter">0 / 200</span>
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" id="modal-cancel-btn">取消</button>
        <button type="button" class="btn btn-primary" id="modal-confirm-unban">确认解封</button>
      `,
      onMount(bodyEl, footerEl) {
        const noteInput = bodyEl.querySelector('#unban-note-input');
        const errNote = bodyEl.querySelector('#err-unban-note');
        const counter = bodyEl.querySelector('#unban-note-counter');

        function validateUnbanNote() {
          const val = noteInput.value.trim();
          const valid = val.length > 0 && val.length <= 200;
          noteInput.classList.toggle('is-invalid', !valid);
          errNote.classList.toggle('visible', !valid);
          return valid;
        }

        noteInput.addEventListener('input', () => {
          counter.textContent = `${noteInput.value.length} / 200`;
          if (noteInput.value.trim().length > 0) validateUnbanNote();
        });
        noteInput.addEventListener('blur', validateUnbanNote);

        footerEl.querySelector('#modal-cancel-btn').addEventListener('click', closeModal);

        footerEl.querySelector('#modal-confirm-unban').addEventListener('click', () => {
          if (!validateUnbanNote()) {
            noteInput.focus();
            showToast('请填写解封备注后再确认解封', 'error');
            return;
          }

          dev.status = 'normal';
          dev.banUntil = null;
          dev.banDurationLabel = '';
          dev.banReason = '';
          dev.banNote = '';
          dev.bannedAt = '';
          dev.bannedBy = '';

          closeModal();
          syncAllViews();
          showToast('设备已解封，已移出封禁列表并同步恢复正常状态', 'success');
        });
      }
    });
  }

  /* Modal 3: 重置注册计数二次确认 */
  function openResetQuotaModal(deviceId) {
    const dev = devices[deviceId];
    if (!dev || dev.isInvalid) return;
    appState.activeModalType = 'reset-quota';

    openModal({
      title: '确认重置注册计数',
      compact: true,
      bodyHtml: `
        <div class="alert-bar warn" style="margin-bottom:12px;">
          ${WARN_SVG}
          <div>重置后将清空该设备的注册频次限制，仅用于核实真实用户误伤后放行</div>
        </div>
        <div class="readonly-echo-grid" style="margin-bottom:0;">
          <div class="echo-row">
            <span class="echo-label" style="width:96px;">目标设备号</span>
            <span class="echo-val mono">${escapeHtml(dev.deviceId)}</span>
          </div>
          <div class="echo-row">
            <span class="echo-label" style="width:96px;">当前计数</span>
            <span class="echo-val num">24h: ${dev.quota.h24}/2 ｜ 30天: ${dev.quota.d30}/3 ｜ 历史: ${dev.quota.total}/5</span>
          </div>
          <div class="echo-row">
            <span class="echo-label" style="width:96px;">重置后计数</span>
            <span class="echo-val num" style="color:var(--success-text);">24h: 0/2 ｜ 30天: 0/3 ｜ 历史: 0/5</span>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" id="modal-cancel-btn">取消</button>
        <button type="button" class="btn btn-primary" id="modal-confirm-reset">确认重置</button>
      `,
      onMount(_bodyEl, footerEl) {
        footerEl.querySelector('#modal-cancel-btn').addEventListener('click', closeModal);
        footerEl.querySelector('#modal-confirm-reset').addEventListener('click', () => {
          dev.quota = { h24: 0, d30: 0, total: 0 };
          closeModal();
          if (appState.activeDrawerDeviceId === dev.deviceId) {
            renderDrawerContent(dev);
          }
          showToast('已重置该设备注册计数（24h / 30天 / 历史均已归零）', 'success');
        });
      }
    });
  }

  /* =========================================================================
     Filter Forms (Tab 1 & Tab 2), Table Events, Sidebar & Keyboard Wiring
     ========================================================================= */
  function setFilterError(msg) {
    const errEl = document.getElementById('filter-error-msg');
    const rangeBox = document.getElementById('date-range-box');
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.classList.toggle('visible', Boolean(msg));
    }
    if (rangeBox) rangeBox.classList.toggle('is-invalid', Boolean(msg));
  }

  function applyLoginFilterSubmit() {
    const deviceInput = document.getElementById('filter-device-id');
    const uidInput = document.getElementById('filter-uid');
    const startInput = document.getElementById('filter-start-time');
    const endInput = document.getElementById('filter-end-time');

    const cleanDevice = (deviceInput.value || '').replace(/\s+/g, '');
    const cleanUid = (uidInput.value || '').replace(/\s+/g, '');
    deviceInput.value = cleanDevice;
    uidInput.value = cleanUid;

    const startVal = startInput.value;
    const endVal = endInput.value;
    const startDt = parseDateTime(startVal);
    const endDt = parseDateTime(endVal);

    if (!startDt || !endDt) {
      setFilterError('请选择完整的登录时间起止范围');
      return;
    }
    if (endDt.getTime() < startDt.getTime()) {
      setFilterError('结束时间不能早于开始时间，请重新选择');
      return;
    }
    const diffDays = (endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > MAX_RANGE_DAYS) {
      setFilterError(`登录时间查询跨度最长支持 ${MAX_RANGE_DAYS} 天（当前已选约 ${Math.ceil(diffDays)} 天），请缩短范围`);
      return;
    }

    setFilterError('');
    appState.filter = {
      deviceId: cleanDevice,
      uid: cleanUid,
      startTime: startVal,
      endTime: endVal
    };
    appState.page = 1;
    renderLoginTable();
    showToast(`查询完成，共命中 ${getFilteredLogs().length} 条登录记录`, 'info');
  }

  function resetLoginFilters() {
    document.getElementById('filter-device-id').value = '';
    document.getElementById('filter-uid').value = '';
    document.getElementById('filter-start-time').value = DEFAULT_START;
    document.getElementById('filter-end-time').value = DEFAULT_END;

    setFilterError('');
    appState.filter = {
      deviceId: '',
      uid: '',
      startTime: DEFAULT_START,
      endTime: DEFAULT_END
    };
    appState.sortOrder = 'desc';
    appState.page = 1;
    renderLoginTable();
    showToast('已重置筛选条件，恢复默认近 7 天数据', 'info');
  }

  function setBannedFilterError(msg) {
    const errEl = document.getElementById('banned-filter-error-msg');
    const rangeBox = document.getElementById('banned-date-range-box');
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.classList.toggle('visible', Boolean(msg));
    }
    if (rangeBox) rangeBox.classList.toggle('is-invalid', Boolean(msg));
  }

  function applyBannedFilterSubmit() {
    const devInput = document.getElementById('banned-filter-device');
    const statusSel = document.getElementById('banned-filter-status');
    const reasonSel = document.getElementById('banned-filter-reason');
    const startInput = document.getElementById('banned-filter-start');
    const endInput = document.getElementById('banned-filter-end');

    const cleanDevice = (devInput.value || '').replace(/\s+/g, '');
    devInput.value = cleanDevice;

    const startVal = startInput.value;
    const endVal = endInput.value;
    const startDt = parseDateTime(startVal);
    const endDt = parseDateTime(endVal);

    if (startDt && endDt && endDt.getTime() < startDt.getTime()) {
      setBannedFilterError('封禁结束时间不能早于开始时间，请重新选择');
      return;
    }

    setBannedFilterError('');
    appState.bannedFilter = {
      deviceId: cleanDevice,
      status: statusSel.value,
      reason: reasonSel.value,
      startTime: startVal,
      endTime: endVal
    };
    appState.bannedPage = 1;
    renderBannedTable();
    showToast(`查询完成，共命中 ${getFilteredBannedDevices().length} 台封禁设备`, 'info');
  }

  function resetBannedFilters() {
    document.getElementById('banned-filter-device').value = '';
    document.getElementById('banned-filter-status').value = '';
    document.getElementById('banned-filter-reason').value = '';
    document.getElementById('banned-filter-start').value = '';
    document.getElementById('banned-filter-end').value = '';

    setBannedFilterError('');
    appState.bannedFilter = {
      deviceId: '',
      status: '',
      reason: '',
      startTime: '',
      endTime: ''
    };
    appState.bannedPage = 1;
    renderBannedTable();
    showToast('已重置封禁设备筛选条件', 'info');
  }

  function bindEvents() {
    // Sidebar collapsible group toggle
    const riskToggle = document.getElementById('nav-toggle-risk');
    const riskGroup = document.getElementById('nav-group-risk');
    if (riskToggle && riskGroup) {
      riskToggle.addEventListener('click', () => {
        const isOpen = riskGroup.classList.toggle('open');
        riskToggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    const navDeviceRisk = document.getElementById('nav-device-risk');
    if (navDeviceRisk) {
      navDeviceRisk.addEventListener('click', () => {
        closeModal();
        closeRelatedDrawer();
        if (appState.activeTab !== 'logs') {
          switchTab('logs');
          showToast('已返回「设备风控管理 · 设备登录明细」', 'info');
        } else {
          syncAllViews();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          showToast('当前已位于「设备风控管理」，列表数据已刷新', 'info');
        }
      });
    }

    document.querySelectorAll('.nav-placeholder').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-nav-hint') || '该模块';
        showToast(`当前原型聚焦「风控管理 / 设备风控管理」，「${name}」为导航占位项`, 'info');
      });
    });

    // Dual-Tab switching
    document.querySelectorAll('.page-tab[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    // Tab 1 Filter form
    const filterForm = document.getElementById('filter-form');
    if (filterForm) {
      filterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        applyLoginFilterSubmit();
      });
    }
    const resetBtn = document.getElementById('btn-reset');
    if (resetBtn) resetBtn.addEventListener('click', resetLoginFilters);

    ['filter-start-time', 'filter-end-time'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => setFilterError(''));
    });

    // Tab 2 Filter form & Manual Ban button
    const bannedForm = document.getElementById('banned-filter-form');
    if (bannedForm) {
      bannedForm.addEventListener('submit', (e) => {
        e.preventDefault();
        applyBannedFilterSubmit();
      });
    }
    const bannedResetBtn = document.getElementById('btn-banned-reset');
    if (bannedResetBtn) bannedResetBtn.addEventListener('click', resetBannedFilters);

    ['banned-filter-start', 'banned-filter-end'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => setBannedFilterError(''));
    });

    const manualBanBtn = document.getElementById('btn-manual-ban');
    if (manualBanBtn) {
      manualBanBtn.addEventListener('click', () => openBanModal(null, { manual: true }));
    }

    // Tab 1 Sort & Pagination
    const sortBtn = document.getElementById('sort-login-time');
    if (sortBtn) {
      sortBtn.addEventListener('click', () => {
        appState.sortOrder = appState.sortOrder === 'desc' ? 'asc' : 'desc';
        appState.page = 1;
        renderLoginTable();
      });
    }

    const pageSizeSelect = document.getElementById('page-size-select');
    if (pageSizeSelect) {
      pageSizeSelect.addEventListener('change', () => {
        appState.pageSize = Number(pageSizeSelect.value) || 20;
        appState.page = 1;
        renderLoginTable();
      });
    }

    const pagesEl = document.getElementById('pagination-pages');
    if (pagesEl) {
      pagesEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.page-btn[data-page]');
        if (!btn || btn.disabled) return;
        appState.page = Number(btn.getAttribute('data-page')) || 1;
        renderLoginTable();
      });
    }

    const bannedPagesEl = document.getElementById('banned-pagination-pages');
    if (bannedPagesEl) {
      bannedPagesEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.page-btn[data-banned-page]');
        if (!btn || btn.disabled) return;
        appState.bannedPage = Number(btn.getAttribute('data-banned-page')) || 1;
        renderBannedTable();
      });
    }

    // Delegated clicks for Copy, UID link, Table Row actions, Drawer actions
    document.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-copy-device]');
      if (copyBtn) {
        copyText(copyBtn.getAttribute('data-copy-device'));
        return;
      }

      const uidBtn = e.target.closest('.uid-link[data-uid]');
      if (uidBtn) {
        const uid = uidBtn.getAttribute('data-uid');
        const nick = uidBtn.getAttribute('data-nick') || '';
        showToast(`模拟跳转用户详情页：UID ${uid}（${nick}）`, 'info');
        return;
      }

      const rowActionBtn = e.target.closest('[data-action][data-device-id]');
      if (rowActionBtn && !rowActionBtn.disabled) {
        const action = rowActionBtn.getAttribute('data-action');
        const deviceId = rowActionBtn.getAttribute('data-device-id');
        if (action === 'related') openRelatedDrawer(deviceId);
        else if (action === 'ban') {
          const banUid = rowActionBtn.getAttribute('data-ban-uid') || '';
          const banNick = rowActionBtn.getAttribute('data-ban-nick') || '';
          openBanModal(deviceId, banUid ? { uid: banUid, nickname: banNick } : undefined);
        }
        else if (action === 'unban') openUnbanModal(deviceId);
        return;
      }

      const drawerActionBtn = e.target.closest('[data-drawer-action][data-device-id]');
      if (drawerActionBtn && !drawerActionBtn.disabled) {
        const action = drawerActionBtn.getAttribute('data-drawer-action');
        const deviceId = drawerActionBtn.getAttribute('data-device-id');
        if (action === 'ban') openBanModal(deviceId);
        else if (action === 'unban') openUnbanModal(deviceId);
        return;
      }

      const resetQuotaBtn = e.target.closest('#btn-reset-quota');
      if (resetQuotaBtn && !resetQuotaBtn.disabled) {
        openResetQuotaModal(resetQuotaBtn.getAttribute('data-device-id'));
        return;
      }

      if (e.target.closest('#drawer-close-footer')) {
        closeRelatedDrawer();
      }
    });

    // Drawer & Modal close controls
    const drawerClose = document.getElementById('drawer-close');
    if (drawerClose) drawerClose.addEventListener('click', closeRelatedDrawer);

    const drawerBackdrop = document.getElementById('drawer-backdrop');
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', (e) => {
        if (e.target === drawerBackdrop) closeRelatedDrawer();
      });
    }

    const modalClose = document.getElementById('modal-close');
    if (modalClose) modalClose.addEventListener('click', closeModal);

    const modalBackdrop = document.getElementById('modal-backdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', (e) => {
        if (e.target === modalBackdrop) closeModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (appState.activeModalType) closeModal();
      else if (appState.activeDrawerDeviceId) closeRelatedDrawer();
    });
  }

  function init() {
    const startInput = document.getElementById('filter-start-time');
    const endInput = document.getElementById('filter-end-time');
    if (startInput) startInput.value = DEFAULT_START;
    if (endInput) endInput.value = DEFAULT_END;

    setupFloatingTooltip();
    bindEvents();
    syncAllViews();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
