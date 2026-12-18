/* Meyko MVP Admin — Report Tickets & Risk Linkage Controller */
(function () {
  const {
    BASE_NOW_STR,
    REPORT_REASONS,
    HIGH_RISK_SET,
    RESTRICT_TYPES,
    RESTRICT_DURATIONS,
    BAN_DURATIONS,
    kpiMetrics,
    devices,
    pendingTickets,
    processedTickets
  } = window.MeykoReportData;

  const CURRENT_OPERATOR = '风控运营';
  let opCounter = 0;

  const COPY_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const WARN_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';

  const appState = {
    activeTab: 'pending', // 'pending' | 'processed'
    kpiQuickFilter: null, // null | 'nearTimeout' | 'highRisk'
    t1Filter: {
      targetType: '',
      targetId: '',
      reason: '',
      priority: '',
      startTime: '',
      endTime: ''
    },
    t1Page: 1,
    t1PageSize: 20,
    t2Filter: {
      targetId: '',
      reporterUid: '',
      result: '',
      operator: '',
      startTime: '',
      endTime: ''
    },
    t2Page: 1,
    t2PageSize: 20,
    drawer: {
      open: false,
      mode: 'action', // 'action' | 'readonly' | 'recheck'
      recheckOrigin: 'drawer', // 'drawer' | 'table'
      ticketId: null,
      historyExpanded: false,
      form: null
    },
    quickDismiss: {
      open: false,
      ticketId: null,
      note: '',
      error: ''
    }
  };

  /* =========================================================================
     Helpers
     ========================================================================= */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function parseDateTime(str) {
    if (!str) return null;
    const normalized = String(str).trim().replace(' ', 'T');
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function formatShortMdHm(str) {
    if (!str) return '-';
    const s = String(str).trim();
    return s.length >= 16 ? s.slice(5, 16) : s;
  }

  function nextProcessedTime() {
    opCounter += 1;
    const base = parseDateTime(BASE_NOW_STR) || new Date();
    const dt = new Date(base.getTime() + opCounter * 60000);
    return (
      dt.getFullYear() +
      '-' +
      pad2(dt.getMonth() + 1) +
      '-' +
      pad2(dt.getDate()) +
      ' ' +
      pad2(dt.getHours()) +
      ':' +
      pad2(dt.getMinutes())
    );
  }

  function formatDeviceShort(deviceId) {
    if (!deviceId) return '-';
    if (deviceId === 'INVALID_EMPTY' || deviceId.length <= 16) return deviceId;
    return deviceId.slice(0, 8) + '...' + deviceId.slice(-4);
  }

  function formatUsd(amount) {
    return '$' + Number(amount || 0).toLocaleString('en-US');
  }

  function getTargetTypeMeta(type) {
    if (type === 'room') return { label: '语音房', cls: 'type-tag-room' };
    if (type === 'message') return { label: '消息', cls: 'type-tag-message' };
    return { label: '用户', cls: 'type-tag-user' };
  }

  function isHighRiskTicket(ticket) {
    return HIGH_RISK_SET.has(ticket.primaryReason);
  }

  function isDeviceInvalid(deviceId) {
    const dev = devices[deviceId];
    return !dev || Boolean(dev.isInvalid);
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
    }, 2500);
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

  function setupFloatingTooltip() {
    const tip = document.getElementById('global-tooltip');
    if (!tip) return;
    let activeTarget = null;

    function positionTooltip(target) {
      const rect = target.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const gap = 8;
      let top = rect.top - tipRect.height - gap;
      if (top < 8) top = rect.bottom + gap;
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

  function renderReasonCellHtml(ticket) {
    const dist = Array.isArray(ticket.reasonDistribution) ? ticket.reasonDistribution : [];
    const extraCount = Math.max(0, dist.length - 1);
    let extraHtml = '';
    if (extraCount > 0) {
      const tipLines = dist.map((d) => `${d.reason}：${d.count} 次`);
      extraHtml = `<span class="reason-more-badge" data-tooltip="${escapeHtml(tipLines.join('\n'))}">+${extraCount}项</span>`;
    }
    return `
      <div class="reason-cell">
        <span class="reason-primary">${escapeHtml(ticket.primaryReason)}</span>
        ${extraHtml}
      </div>
    `;
  }

  function renderTargetCellHtml(ticket, clickable) {
    const tm = getTargetTypeMeta(ticket.targetType);
    const idHtml = clickable
      ? `<button type="button" class="uid-link" data-open-ticket="${escapeHtml(ticket.ticketId)}">${escapeHtml(ticket.targetId)}</button>`
      : `<span class="mono" style="font-weight:600;">${escapeHtml(ticket.targetId)}</span>`;
    const subPrefix = ticket.targetType === 'room' && ticket.hostUid
      ? `${ticket.targetName} · 房主 ${ticket.hostUid}`
      : ticket.targetName;
    const dotCls =
      ticket.liveDot === 'green' ? 'dot-green'
      : ticket.liveDot === 'blue' ? 'dot-blue'
      : ticket.liveDot === 'red' ? 'dot-red'
      : 'dot-gray';

    return `
      <div class="target-cell">
        <div class="target-main-line">
          <span class="type-tag ${tm.cls}">[${tm.label}]</span>
          ${idHtml}
        </div>
        <div class="target-sub-line">
          <span class="target-name" title="${escapeHtml(subPrefix)}">${escapeHtml(subPrefix)}</span>
          <span class="status-badge"><span class="dot ${dotCls}"></span>${escapeHtml(ticket.liveStatus)}</span>
        </div>
      </div>
    `;
  }

  function renderRelatedLinkBtnHtml(deviceId) {
    if (isDeviceInvalid(deviceId)) {
      return `
        <span class="tooltip-anchor" data-tooltip="无效设备号无法关联溯源">
          <button type="button" class="link-btn" disabled aria-disabled="true">查关联号</button>
        </span>
      `;
    }
    return `<button type="button" class="link-btn" data-open-related="${escapeHtml(deviceId)}">查关联号</button>`;
  }

  /* =========================================================================
     Top Micro KPI Dashboard (Direct Card Click to Filter)
     ========================================================================= */
  function renderKpiDashboard() {
    const totalPending = pendingTickets.length;
    const nearTimeoutCount = pendingTickets.filter((t) => t.waitHours > 18).length;
    const highRiskCount = pendingTickets.filter((t) => isHighRiskTicket(t)).length;
    const slaPct = ((kpiMetrics.slaCompliant / Math.max(1, kpiMetrics.slaTotal)) * 100).toFixed(1) + '%';
    const punishPct = ((kpiMetrics.todayPunished / Math.max(1, kpiMetrics.todayProcessed)) * 100).toFixed(1) + '%';

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setEl('kpi-pending-count', String(totalPending));
    setEl('kpi-timeout-count', String(nearTimeoutCount));
    setEl('kpi-highrisk-count', String(highRiskCount));
    setEl('kpi-today-processed', String(kpiMetrics.todayProcessed));
    setEl('kpi-sla-rate', slaPct);
    setEl('kpi-punish-rate', punishPct);
    setEl('kpi-punish-split', `封号 ${kpiMetrics.banAccount} ｜ 封设备 ${kpiMetrics.banDevice} ｜ 禁言/禁麦 ${kpiMetrics.restrict}`);

    const highValEl = document.getElementById('kpi-highrisk-count');
    if (highValEl) highValEl.classList.toggle('is-danger', highRiskCount > 0);

    const cardPending = document.getElementById('kpi-card-pending');
    const cardHigh = document.getElementById('kpi-card-highrisk');
    const cardToday = document.getElementById('kpi-card-today');
    const cardPunish = document.getElementById('kpi-card-punish');

    const isTimeoutActive = appState.activeTab === 'pending' && appState.kpiQuickFilter === 'nearTimeout';
    const isHighActive = appState.activeTab === 'pending' && appState.kpiQuickFilter === 'highRisk';
    const isProcessedActive = appState.activeTab === 'processed' && appState.t2Filter.result === '';
    const isPunishedActive = appState.activeTab === 'processed' && appState.t2Filter.result === 'punished';

    if (cardPending) cardPending.classList.toggle('is-active-danger', isTimeoutActive);
    if (cardHigh) cardHigh.classList.toggle('is-active-danger', isHighActive);
    if (cardToday) cardToday.classList.toggle('is-active', isProcessedActive);
    if (cardPunish) cardPunish.classList.toggle('is-active', isPunishedActive);

    setEl('pending-tab-count', String(totalPending));
    setEl('processed-tab-count', String(processedTickets.length));
  }

  function handleKpiClick(action) {
    if (action === 'nearTimeout') {
      const next = appState.kpiQuickFilter === 'nearTimeout' ? null : 'nearTimeout';
      appState.kpiQuickFilter = next;
      appState.t1Filter.priority = '';
      const prioEl = document.getElementById('t1-filter-priority');
      if (prioEl) prioEl.value = '';
      appState.t1Page = 1;
      switchTab('pending');
      return;
    }

    if (action === 'highRisk') {
      const next = appState.kpiQuickFilter === 'highRisk' ? null : 'highRisk';
      appState.kpiQuickFilter = next;
      appState.t1Filter.priority = next ? 'high' : '';
      const prioEl = document.getElementById('t1-filter-priority');
      if (prioEl) prioEl.value = appState.t1Filter.priority;
      appState.t1Page = 1;
      switchTab('pending');
      return;
    }

    if (action === 'processed') {
      appState.t2Filter.result = '';
      const resEl = document.getElementById('t2-filter-result');
      if (resEl) resEl.value = '';
      appState.t2Page = 1;
      switchTab('processed');
      return;
    }

    if (action === 'punished') {
      appState.t2Filter.result = 'punished';
      const resEl = document.getElementById('t2-filter-result');
      if (resEl) resEl.value = 'punished';
      appState.t2Page = 1;
      switchTab('processed');
    }
  }

  /* =========================================================================
     Dual Tab Switching & Full Sync
     ========================================================================= */
  function switchTab(tabKey) {
    const next = tabKey === 'processed' ? 'processed' : 'pending';
    appState.activeTab = next;

    document.querySelectorAll('.page-tab[data-tab]').forEach((btn) => {
      const isActive = btn.getAttribute('data-tab') === next;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    const p1 = document.getElementById('tab-pane-pending');
    const p2 = document.getElementById('tab-pane-processed');
    if (p1) p1.classList.toggle('active', next === 'pending');
    if (p2) p2.classList.toggle('active', next === 'processed');

    renderKpiDashboard();
    if (next === 'pending') renderPendingTable();
    else renderProcessedTable();

    if (window.AnnotationEditor && window.AnnotationEditor.refresh) {
      window.AnnotationEditor.refresh();
    }
  }

  function syncAllViews() {
    renderKpiDashboard();
    renderPendingTable();
    renderProcessedTable();
    if (window.AnnotationEditor && window.AnnotationEditor.refresh) {
      window.AnnotationEditor.refresh();
    }
  }

  /* =========================================================================
     TAB 1: Pending Tickets (Aggregation + Priority Sort + 3 Action Buttons)
     ========================================================================= */
  function getFilteredPendingTickets() {
    const f = appState.t1Filter;
    const startDt = parseDateTime(f.startTime);
    const endDt = parseDateTime(f.endTime);
    const qId = (f.targetId || '').trim().toLowerCase();

    const list = pendingTickets.filter((t) => {
      if (appState.kpiQuickFilter === 'nearTimeout' && !(t.waitHours > 18)) return false;
      if (appState.kpiQuickFilter === 'highRisk' && !isHighRiskTicket(t)) return false;
      if (f.targetType && t.targetType !== f.targetType) return false;
      if (qId) {
        const hitTarget = String(t.targetId || '').toLowerCase().includes(qId);
        const hitHost = String(t.hostUid || '').toLowerCase().includes(qId);
        const hitName = String(t.targetName || '').toLowerCase().includes(qId);
        if (!hitTarget && !hitHost && !hitName) return false;
      }
      if (f.reason) {
        const hitPrimary = t.primaryReason === f.reason;
        const hitDist = (t.reasonDistribution || []).some((d) => d.reason === f.reason);
        if (!hitPrimary && !hitDist) return false;
      }
      if (f.priority === 'high' && !isHighRiskTicket(t)) return false;
      if (f.priority === 'normal' && isHighRiskTicket(t)) return false;
      if (startDt || endDt) {
        const dt = parseDateTime(t.firstReportAt);
        if (!dt) return false;
        if (startDt && dt.getTime() < startDt.getTime()) return false;
        if (endDt && dt.getTime() > endDt.getTime() + 59999) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const aHigh = isHighRiskTicket(a) ? 1 : 0;
      const bHigh = isHighRiskTicket(b) ? 1 : 0;
      if (bHigh !== aHigh) return bHigh - aHigh;

      const aUrgent = a.waitHours > 18 ? 1 : 0;
      const bUrgent = b.waitHours > 18 ? 1 : 0;
      if (bUrgent !== aUrgent) return bUrgent - aUrgent;

      if (b.uniqueDeviceCount !== a.uniqueDeviceCount) {
        return b.uniqueDeviceCount - a.uniqueDeviceCount;
      }
      return String(a.firstReportAt).localeCompare(String(b.firstReportAt));
    });

    return list;
  }

  function renderPendingTable() {
    const tbody = document.getElementById('pending-table-body');
    const summaryEl = document.getElementById('t1-summary-text');
    const quickWrap = document.getElementById('t1-quick-filter-wrap');
    const pageInfoEl = document.getElementById('t1-pagination-info');
    const pagesEl = document.getElementById('t1-pagination-pages');
    if (!tbody) return;

    const filtered = getFilteredPendingTickets();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / appState.t1PageSize));
    if (appState.t1Page > totalPages) appState.t1Page = totalPages;

    const startIdx = (appState.t1Page - 1) * appState.t1PageSize;
    const pageRows = filtered.slice(startIdx, startIdx + appState.t1PageSize);

    if (quickWrap) {
      if (appState.kpiQuickFilter === 'nearTimeout') {
        quickWrap.innerHTML = `<span class="quick-filter-chip">临近超时 (&gt;18h)<button type="button" id="btn-clear-quick" aria-label="清除筛选">&times;</button></span>`;
      } else if (appState.kpiQuickFilter === 'highRisk') {
        quickWrap.innerHTML = `<span class="quick-filter-chip">高危红线<button type="button" id="btn-clear-quick" aria-label="清除筛选">&times;</button></span>`;
      } else {
        quickWrap.innerHTML = '';
      }
    }

    if (summaryEl) {
      summaryEl.textContent = `共 ${total} 条`;
    }

    if (pageRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              <p>暂无待处理工单</p>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = pageRows
        .map((t) => {
          const highRisk = isHighRiskTicket(t);
          const nearTimeout = t.waitHours > 18;
          const isSpamReport = t.uniqueDeviceCount === 1 && t.totalReportCount >= 3;
          const priorCount = (t.priorOffenses || []).length;

          const prioBadge = highRisk
            ? '<span class="pill pill-red">高危红线</span>'
            : '<span class="pill pill-gray">普通</span>';

          const waitHtml = nearTimeout
            ? `<span class="sla-wait-urgent">已等待 ${t.waitHours}h · 即将超时</span>`
            : `<span class="sla-wait-text">已等待 ${t.waitHours}h</span>`;

          const spamTagHtml = isSpamReport
            ? '<span class="pill pill-orange pill-mini">疑似刷举报</span>'
            : '';

          const historyHtml = priorCount > 0
            ? `<span class="pill pill-orange">前科 ${priorCount} 次</span>`
            : '<span style="color:var(--text-3);font-size:12px;">无前科</span>';

          return `
            <tr class="${nearTimeout ? 'row-urgent' : ''}" data-ticket-id="${escapeHtml(t.ticketId)}">
              <td>
                <div class="ticket-id-cell">
                  <span class="ticket-code">${escapeHtml(t.ticketId)}</span>
                  <button type="button" class="copy-btn" data-copy-text="${escapeHtml(t.ticketId)}" data-tooltip="复制工单号" aria-label="复制工单号">${COPY_SVG}</button>
                </div>
              </td>
              <td>
                <div class="sla-cell">
                  ${prioBadge}
                  ${waitHtml}
                </div>
              </td>
              <td>${renderTargetCellHtml(t, true)}</td>
              <td>${renderReasonCellHtml(t)}</td>
              <td>
                <div class="freq-cell">
                  <span class="freq-main">${t.uniqueDeviceCount} 台独立设备</span>
                  <div class="freq-sub-row">
                    <span class="freq-sub">共 ${t.totalReportCount} 次举报</span>
                    ${spamTagHtml}
                  </div>
                </div>
              </td>
              <td>${historyHtml}</td>
              <td>
                <div class="time-pair">
                  <span><span class="time-pair-label">首：</span>${escapeHtml(formatShortMdHm(t.firstReportAt))}</span>
                  <span><span class="time-pair-label">新：</span>${escapeHtml(formatShortMdHm(t.latestReportAt))}</span>
                </div>
              </td>
              <td>
                <div class="action-group">
                  <button type="button" class="link-btn" data-review-ticket="${escapeHtml(t.ticketId)}">审核处置</button>
                  <span class="action-divider" aria-hidden="true"></span>
                  <button type="button" class="link-btn neutral" data-quick-dismiss="${escapeHtml(t.ticketId)}">快速驳回</button>
                  <span class="action-divider" aria-hidden="true"></span>
                  ${renderRelatedLinkBtnHtml(t.deviceId)}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    if (pageInfoEl) {
      pageInfoEl.textContent = total === 0
        ? '共 0 条工单'
        : `共 ${total} 条工单，当前显示第 ${startIdx + 1} - ${Math.min(total, startIdx + pageRows.length)} 条`;
    }

    if (pagesEl) {
      let html = `<button type="button" class="page-btn" data-t1-page="${appState.t1Page - 1}" ${appState.t1Page <= 1 ? 'disabled' : ''}>上一页</button>`;
      for (let p = 1; p <= totalPages; p++) {
        html += `<button type="button" class="page-btn ${p === appState.t1Page ? 'active' : ''}" data-t1-page="${p}">${p}</button>`;
      }
      html += `<button type="button" class="page-btn" data-t1-page="${appState.t1Page + 1}" ${appState.t1Page >= totalPages ? 'disabled' : ''}>下一页</button>`;
      pagesEl.innerHTML = html;
    }
  }

  /* =========================================================================
     TAB 2: Processed Records Table (3 Action Buttons)
     ========================================================================= */
  function getFilteredProcessedTickets() {
    const f = appState.t2Filter;
    const qTarget = (f.targetId || '').trim().toLowerCase();
    const qReporter = (f.reporterUid || '').trim().toLowerCase();
    const qOp = (f.operator || '').trim().toLowerCase();
    const startDt = parseDateTime(f.startTime);
    const endDt = parseDateTime(f.endTime);

    return processedTickets.filter((t) => {
      if (qTarget) {
        const hitTarget = String(t.targetId || '').toLowerCase().includes(qTarget);
        const hitHost = String(t.hostUid || '').toLowerCase().includes(qTarget);
        const hitName = String(t.targetName || '').toLowerCase().includes(qTarget);
        if (!hitTarget && !hitHost && !hitName) return false;
      }
      if (qReporter) {
        const hitRep = (t.reporters || []).some((r) => String(r.uid || '').toLowerCase().includes(qReporter));
        if (!hitRep) return false;
      }
      if (f.result && t.disposition && t.disposition.resultCategory !== f.result) return false;
      if (qOp && (!t.disposition || !String(t.disposition.operator || '').toLowerCase().includes(qOp))) {
        return false;
      }
      if (startDt || endDt) {
        const dt = parseDateTime(t.disposition && t.disposition.processedAt);
        if (!dt) return false;
        if (startDt && dt.getTime() < startDt.getTime()) return false;
        if (endDt && dt.getTime() > endDt.getTime() + 59999) return false;
      }
      return true;
    });
  }

  function renderProcessedTable() {
    const tbody = document.getElementById('processed-table-body');
    const summaryEl = document.getElementById('t2-summary-text');
    const pageInfoEl = document.getElementById('t2-pagination-info');
    const pagesEl = document.getElementById('t2-pagination-pages');
    if (!tbody) return;

    const filtered = getFilteredProcessedTickets();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / appState.t2PageSize));
    if (appState.t2Page > totalPages) appState.t2Page = totalPages;

    const startIdx = (appState.t2Page - 1) * appState.t2PageSize;
    const pageRows = filtered.slice(startIdx, startIdx + appState.t2PageSize);

    if (summaryEl) {
      summaryEl.textContent = `共 ${total} 条`;
    }

    if (pageRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <p>暂无已处理记录</p>
            </div>
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = pageRows
        .map((t) => {
          const disp = t.disposition || {};
          const isDismissed = disp.resultCategory === 'dismissed';
          const isSevere = disp.conclusionCode === 'account_ban' || disp.deviceBanned;
          const badgeCls = isDismissed ? 'pill-gray' : (isSevere ? 'pill-red' : 'pill-orange');
          const badgeText = isDismissed ? '未违规驳回' : '已处罚';
          const hasRecheck = Array.isArray(disp.recheckLogs) && disp.recheckLogs.length > 0;
          const noteText = disp.internalNote && disp.internalNote.trim() ? disp.internalNote.trim() : '—';

          return `
            <tr data-processed-id="${escapeHtml(t.ticketId)}">
              <td>
                <div class="ticket-id-cell">
                  <span class="ticket-code">${escapeHtml(t.ticketId)}</span>
                  <button type="button" class="copy-btn" data-copy-text="${escapeHtml(t.ticketId)}" data-tooltip="复制工单号" aria-label="复制工单号">${COPY_SVG}</button>
                </div>
              </td>
              <td>${renderTargetCellHtml(t, false)}</td>
              <td>${renderReasonCellHtml(t)}</td>
              <td>
                <div class="freq-cell">
                  <span class="freq-main">${t.uniqueDeviceCount} 台独立设备</span>
                  <span class="freq-sub">共 ${t.totalReportCount} 次举报</span>
                </div>
              </td>
              <td>
                <div class="verdict-cell">
                  <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                    <span class="pill ${badgeCls}">${badgeText}</span>
                    ${hasRecheck ? '<span class="pill pill-blue pill-mini">已改判</span>' : ''}
                  </div>
                  <span class="verdict-detail">${escapeHtml(disp.summaryText || '-')}</span>
                </div>
              </td>
              <td>
                <div class="note-clamp ${disp.internalNote ? '' : 'is-empty'}" data-tooltip="${escapeHtml(noteText)}">${escapeHtml(noteText)}</div>
              </td>
              <td>
                <div class="operator-time-cell">
                  <span class="operator-time-name">${escapeHtml(disp.operator || CURRENT_OPERATOR)}</span>
                  <span class="operator-time-ts">${escapeHtml(disp.processedAt || '-')}</span>
                </div>
              </td>
              <td>
                <div class="action-group">
                  <button type="button" class="link-btn" data-view-ticket="${escapeHtml(t.ticketId)}">查看详情</button>
                  <span class="action-divider" aria-hidden="true"></span>
                  <button type="button" class="link-btn warn" data-recheck-ticket="${escapeHtml(t.ticketId)}">复核改判</button>
                  <span class="action-divider" aria-hidden="true"></span>
                  ${renderRelatedLinkBtnHtml(t.deviceId)}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    if (pageInfoEl) {
      pageInfoEl.textContent = total === 0
        ? '共 0 条记录'
        : `共 ${total} 条记录，当前显示第 ${startIdx + 1} - ${Math.min(total, startIdx + pageRows.length)} 条`;
    }

    if (pagesEl) {
      let html = `<button type="button" class="page-btn" data-t2-page="${appState.t2Page - 1}" ${appState.t2Page <= 1 ? 'disabled' : ''}>上一页</button>`;
      for (let p = 1; p <= totalPages; p++) {
        html += `<button type="button" class="page-btn ${p === appState.t2Page ? 'active' : ''}" data-t2-page="${p}">${p}</button>`;
      }
      html += `<button type="button" class="page-btn" data-t2-page="${appState.t2Page + 1}" ${appState.t2Page >= totalPages ? 'disabled' : ''}>下一页</button>`;
      pagesEl.innerHTML = html;
    }
  }

  /* =========================================================================
     Quick Dismiss Confirm Modal (Tab 1 快速驳回)
     ========================================================================= */
  function openQuickDismissModal(ticketId) {
    const ticket = pendingTickets.find((t) => t.ticketId === ticketId);
    if (!ticket) return;
    appState.quickDismiss = {
      open: true,
      ticketId,
      note: '',
      error: ''
    };
    renderQuickDismissModal(ticket);
    const backdrop = document.getElementById('quick-dismiss-backdrop');
    if (backdrop) {
      backdrop.classList.add('open');
      backdrop.setAttribute('aria-hidden', 'false');
    }
    const ta = document.getElementById('qd-note-input');
    if (ta) setTimeout(() => ta.focus(), 50);
  }

  function renderQuickDismissModal(ticket) {
    const bodyEl = document.getElementById('quick-dismiss-body');
    if (!bodyEl) return;
    const tm = getTargetTypeMeta(ticket.targetType);
    const qd = appState.quickDismiss;

    bodyEl.innerHTML = `
      <div class="quick-dismiss-summary">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="mono" style="font-weight:600;">${escapeHtml(ticket.ticketId)}</span>
          <span class="type-tag ${tm.cls}">[${tm.label}]</span>
          <span style="font-weight:600;">${escapeHtml(ticket.targetId)}</span>
          <span style="color:var(--text-2);">${escapeHtml(ticket.targetName)}</span>
        </div>
        <div style="color:var(--text-3);font-size:12px;">
          举报原因：${escapeHtml(ticket.primaryReason)} ｜ ${ticket.uniqueDeviceCount} 台独立设备 / 共 ${ticket.totalReportCount} 次举报
        </div>
      </div>

      <div class="form-field">
        <label class="form-label is-required" for="qd-note-input">驳回备注</label>
        <textarea
          id="qd-note-input"
          class="control-textarea ${qd.error ? 'is-invalid' : ''}"
          maxlength="200"
          placeholder="请输入未违规驳回原因（仅后台留档）"
        >${escapeHtml(qd.note)}</textarea>
        <div class="textarea-meta">
          <div class="field-error ${qd.error ? 'visible' : ''}" id="qd-note-error">${escapeHtml(qd.error)}</div>
          <span class="char-counter" id="qd-note-counter">${qd.note.length} / 200</span>
        </div>
      </div>
    `;
  }

  function closeQuickDismissModal() {
    appState.quickDismiss.open = false;
    appState.quickDismiss.ticketId = null;
    const backdrop = document.getElementById('quick-dismiss-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
  }

  function confirmQuickDismiss() {
    const qd = appState.quickDismiss;
    const idx = pendingTickets.findIndex((t) => t.ticketId === qd.ticketId);
    if (idx === -1) return;

    const trimmed = (qd.note || '').trim();
    if (!trimmed) {
      qd.error = '请输入驳回备注';
      const inputEl = document.getElementById('qd-note-input');
      const errEl = document.getElementById('qd-note-error');
      if (inputEl) inputEl.classList.add('is-invalid');
      if (errEl) {
        errEl.textContent = qd.error;
        errEl.classList.add('visible');
      }
      return;
    }

    const [removed] = pendingTickets.splice(idx, 1);
    kpiMetrics.todayProcessed += 1;
    kpiMetrics.slaTotal += 1;
    if (removed.waitHours <= 24) kpiMetrics.slaCompliant += 1;

    removed.disposition = {
      resultCategory: 'dismissed',
      conclusionCode: 'dismiss',
      summaryText: '未违规驳回',
      standardReason: '—',
      deviceBanned: false,
      resetProfile: false,
      internalNote: trimmed,
      operator: CURRENT_OPERATOR,
      processedAt: nextProcessedTime(),
      recheckLogs: []
    };
    processedTickets.unshift(removed);

    closeQuickDismissModal();
    syncAllViews();
    showToast(`工单 ${removed.ticketId} 已快速驳回并移入「已处理记录」`, 'success');
  }

  /* =========================================================================
     780px Right Drawer: 审核与处置 / 详情只读 / 复核改判
     ========================================================================= */
  function findTicketById(ticketId) {
    const p = pendingTickets.find((t) => t.ticketId === ticketId);
    if (p) return { ticket: p, source: 'pending' };
    const r = processedTickets.find((t) => t.ticketId === ticketId);
    if (r) return { ticket: r, source: 'processed' };
    return null;
  }

  function createInitialFormState(ticket, isRecheck) {
    const prev = isRecheck && ticket.disposition ? ticket.disposition : null;
    return {
      conclusion: '',
      restrictTypes: [],
      restrictDuration: '',
      banDuration: '',
      roomActionType: '',
      roomBanDuration: '',
      resetProfile: false,
      standardReason: (prev && prev.standardReason && prev.standardReason !== '—') ? prev.standardReason : (ticket.primaryReason || ''),
      banDevice: false,
      unbanDeviceOnRevoke: Boolean(prev && prev.deviceBanned),
      internalNote: '',
      errors: {}
    };
  }

  function openReviewDrawer(ticketId, mode, recheckOrigin) {
    const found = findTicketById(ticketId);
    if (!found) return;
    const ticket = found.ticket;
    let resolvedMode = 'action';
    if (mode === 'recheck' && found.source === 'processed') {
      resolvedMode = 'recheck';
    } else if (mode === 'readonly' || found.source === 'processed') {
      resolvedMode = 'readonly';
    }

    appState.drawer.open = true;
    appState.drawer.mode = resolvedMode;
    appState.drawer.recheckOrigin = recheckOrigin || 'drawer';
    appState.drawer.ticketId = ticketId;
    appState.drawer.historyExpanded = false;
    appState.drawer.form = resolvedMode === 'readonly' ? null : createInitialFormState(ticket, resolvedMode === 'recheck');

    renderDrawer();

    const backdrop = document.getElementById('drawer-backdrop');
    if (backdrop) {
      backdrop.classList.add('open');
      backdrop.setAttribute('aria-hidden', 'false');
    }
    if (resolvedMode === 'recheck') {
      const db = document.getElementById('drawer-body');
      if (db) setTimeout(() => { db.scrollTop = db.scrollHeight; }, 30);
    }
    if (window.AnnotationEditor && window.AnnotationEditor.refresh) {
      window.AnnotationEditor.refresh();
    }
  }

  function switchDrawerToRecheck() {
    const found = findTicketById(appState.drawer.ticketId);
    if (!found || found.source !== 'processed') return;
    appState.drawer.mode = 'recheck';
    appState.drawer.recheckOrigin = 'drawer';
    appState.drawer.form = createInitialFormState(found.ticket, true);
    renderDrawer();
    const db = document.getElementById('drawer-body');
    if (db) setTimeout(() => { db.scrollTop = db.scrollHeight; }, 30);
  }

  function closeReviewDrawer() {
    appState.drawer.open = false;
    appState.drawer.ticketId = null;
    appState.drawer.form = null;
    const backdrop = document.getElementById('drawer-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    if (window.AnnotationEditor && window.AnnotationEditor.refresh) {
      window.AnnotationEditor.refresh();
    }
  }

  function getSubjectUid(ticket) {
    return ticket.targetType === 'room' && ticket.hostUid ? ticket.hostUid : ticket.targetId;
  }

  function getNormalActiveOtherAccounts(ticket, dev) {
    if (!dev || dev.isInvalid) return [];
    const subjectUid = getSubjectUid(ticket);
    return (dev.relatedAccounts || []).filter(
      (acc) => acc.uid !== subjectUid && acc.accountStatus === '正常' && acc.activeIn30d
    );
  }

  function renderEvidenceSnapshotHtml(ticket) {
    const ev = ticket.evidence || {};
    let bodyHtml = '';

    if (ticket.targetType === 'message') {
      const msgs = ev.messages || [];
      bodyHtml = `
        <div class="chat-stream">
          ${msgs
            .map(
              (m) => `
              <div class="chat-msg ${m.isReported ? 'is-reported' : ''}">
                <div class="chat-msg-head">
                  <span class="chat-sender">
                    <span>${escapeHtml(m.sender)}</span>
                    <span class="chat-uid">UID: ${escapeHtml(m.uid)}</span>
                    ${m.isReported ? '<span class="pill pill-red pill-mini">被举报消息</span>' : ''}
                  </span>
                  <span class="chat-ts">${escapeHtml(m.time)}</span>
                </div>
                <div class="chat-text">${escapeHtml(m.text)}</div>
                ${m.trNote ? `<div class="chat-tr-note">${escapeHtml(m.trNote)}</div>` : ''}
              </div>
            `
            )
            .join('')}
        </div>
      `;
    } else if (ticket.targetType === 'room') {
      const mics = ev.onMicUsers || [];
      bodyHtml = `
        <div class="room-snap-grid">
          <div class="room-snap-cover">${ev.coverSvg || ''}</div>
          <div class="room-snap-meta">
            <div class="room-snap-title">${escapeHtml(ev.roomTitle || ticket.targetName)} <span class="mono" style="color:var(--text-3);font-weight:400;">(${escapeHtml(ticket.targetId)})</span></div>
            <div class="room-snap-notice"><strong>房间公告：</strong>${escapeHtml(ev.roomNotice || '无公告')}</div>
          </div>
        </div>
        <div class="mic-list-wrap">
          <span class="mic-list-label">举报瞬间在麦用户（${mics.length} 人）</span>
          <div class="mic-chips">
            ${mics
              .map(
                (u) => `
                <span class="mic-chip ${u.isHost ? 'is-host' : ''}">
                  <span>${escapeHtml(u.seat)}</span>
                  <span class="mono">${escapeHtml(u.uid)}</span>
                  <span>${escapeHtml(u.nickname)}</span>
                </span>
              `
              )
              .join('')}
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="user-snap-box">
          <div><span class="meta-k">固化昵称：</span><strong>${escapeHtml(ev.nickname || ticket.targetName)}</strong></div>
          <div><span class="meta-k">地区 / 语言：</span><span>${escapeHtml(ev.region || ticket.region || '-')}</span></div>
          <div class="user-snap-bio"><span class="meta-k">个人简介：</span><span style="color:var(--text-1);">${escapeHtml(ev.bio || '无简介')}</span></div>
        </div>
      `;
    }

    const typeTitle =
      ticket.targetType === 'message'
        ? (ev.channelLabel || '聊天上下文快照')
        : ticket.targetType === 'room'
          ? '语音房快照'
          : '用户资料快照';

    return `
      <div class="evidence-box">
        <div class="evidence-head">
          <span>${escapeHtml(typeTitle)}</span>
          <span class="evidence-time num">快照时间：${escapeHtml(ev.capturedAt || ticket.firstReportAt)}</span>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderReportersTableHtml(ticket) {
    const reps = ticket.reporters || [];
    const devCounts = {};
    reps.forEach((r) => {
      devCounts[r.deviceId] = (devCounts[r.deviceId] || 0) + 1;
    });

    return `
      <div class="reporter-section">
        <div class="reporter-head-row">
          <span class="reporter-sub-title">举报人明细</span>
        </div>

        <div class="table-wrap">
          <table class="data-table reporter-table">
            <thead>
              <tr>
                <th style="width:14%;">举报人 UID</th>
                <th style="width:24%;">举报设备号</th>
                <th style="width:22%;">所选原因</th>
                <th style="width:26%;">补充说明</th>
                <th style="width:14%;">提交时间</th>
              </tr>
            </thead>
            <tbody>
              ${reps
                .map((r) => {
                  const isDup = devCounts[r.deviceId] >= 2;
                  const shortDev = formatDeviceShort(r.deviceId);
                  return `
                    <tr class="${isDup ? 'row-dup-device' : ''}">
                      <td class="mono">${escapeHtml(r.uid)}</td>
                      <td>
                        <div class="rep-dev-stack">
                          <span class="device-code" data-tooltip="${escapeHtml(r.deviceId)}">${escapeHtml(shortDev)}</span>
                          ${isDup ? '<span class="pill pill-orange pill-mini">同设备重复举报</span>' : ''}
                        </div>
                      </td>
                      <td>${escapeHtml(r.reason)}</td>
                      <td style="color:var(--text-2);line-height:1.4;">${escapeHtml(r.note || '-')}</td>
                      <td class="num" style="color:var(--text-3);white-space:nowrap;">${escapeHtml(formatShortMdHm(r.submittedAt))}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderDispositionFormHtml(ticket, dev, isRecheck) {
    const f = appState.drawer.form;
    const prevDisp = isRecheck ? (ticket.disposition || {}) : null;
    const prevWasPunished = Boolean(prevDisp && prevDisp.resultCategory === 'punished');
    const isRoom = ticket.targetType === 'room';
    const isPenalty = Boolean(f.conclusion && f.conclusion !== 'dismiss');
    const isNoteRequired = isRecheck || f.conclusion === 'dismiss';

    const devInvalid = !dev || dev.isInvalid;
    const devStale = Boolean(dev && dev.lastActiveDaysAgo > 30);
    const devBanDisabled = devInvalid || devStale;
    const otherActiveUsers = getNormalActiveOtherAccounts(ticket, dev);
    const devEcho = devInvalid
      ? 'INVALID_EMPTY · 无效设备标识'
      : `${formatDeviceShort(dev.deviceId)} · ${dev.model} · ${dev.lastActiveText}`;

    let devDisabledReason = '';
    if (devInvalid && devStale) {
      devDisabledReason = '最近设备为无效标识 (INVALID_EMPTY) 且超过 30 天无有效设备指纹，不可连带封禁。';
    } else if (devInvalid) {
      devDisabledReason = '最近登录设备号为 INVALID_EMPTY，不可写入设备黑名单。';
    } else if (devStale) {
      devDisabledReason = `最近登录已超过 30 天（${dev.lastActiveDaysAgo}天前），不可连带封禁设备。`;
    }

    let subPanelHtml = '';
    if (f.conclusion === 'dismiss' && isRecheck && prevDisp && prevDisp.deviceBanned && !devInvalid) {
      subPanelHtml = `
        <div class="sub-panel">
          <label class="inline-checkbox-row">
            <input type="checkbox" id="chk-unban-device" ${f.unbanDeviceOnRevoke ? 'checked' : ''}>
            <span>同步解封原连带封禁设备 <span class="mono" style="color:var(--text-2);">(${escapeHtml(formatDeviceShort(dev.deviceId))})</span></span>
          </label>
        </div>
      `;
    } else if (f.conclusion === 'warn') {
      subPanelHtml = `
        <div class="sub-panel">
          <div class="field-hint" style="color:var(--text-2);">下发站内信警告通知。</div>
        </div>
      `;
    } else if (f.conclusion === 'restrict') {
      subPanelHtml = `
        <div class="sub-panel">
          <div class="form-field">
            <span class="form-label is-required">限制功能</span>
            <div class="check-pill-group ${f.errors.restrictTypes ? 'is-group-invalid' : ''}">
              ${RESTRICT_TYPES.map((rt) => {
                const checked = f.restrictTypes.includes(rt.value);
                return `
                  <label class="check-pill">
                    <input type="checkbox" name="restrict-type" value="${rt.value}" ${checked ? 'checked' : ''}>
                    <span>${rt.label}</span>
                  </label>
                `;
              }).join('')}
            </div>
            <div class="field-error ${f.errors.restrictTypes ? 'visible' : ''}">${escapeHtml(f.errors.restrictTypes || '')}</div>
          </div>

          <div class="form-field">
            <span class="form-label is-required">限制时长</span>
            <div class="duration-grid ${f.errors.restrictDuration ? 'is-group-invalid' : ''}">
              ${RESTRICT_DURATIONS.map(
                (d) => `
                  <label class="radio-pill">
                    <input type="radio" name="restrict-duration" value="${d.value}" ${f.restrictDuration === d.value ? 'checked' : ''}>
                    <span>${d.label}</span>
                  </label>
                `
              ).join('')}
            </div>
            <div class="field-error ${f.errors.restrictDuration ? 'visible' : ''}">${escapeHtml(f.errors.restrictDuration || '')}</div>
          </div>
        </div>
      `;
    } else if (f.conclusion === 'account_ban') {
      let falsePosAlertHtml = '';
      if (f.banDevice && !devBanDisabled && otherActiveUsers.length > 0) {
        const u = otherActiveUsers[0];
        falsePosAlertHtml = `
          <div class="alert-bar danger" id="anti-false-positive-alert" role="alert">
            ${WARN_SVG}
            <div>
              <strong>防误伤预警</strong>：该设备近 30 天内还有 <strong>${otherActiveUsers.length} 个正常活跃账号</strong>（UID: <code class="mono">${escapeHtml(u.uid)}</code>，近 7 日活跃 ${u.activeDays7d} 天，累计充值 <strong class="num">${formatUsd(u.rechargeUsd)}</strong>）。封禁设备将导致该正常账号无法在此手机登录，请核实是否为共用/二手设备后再确认是否连带封机。
              <button type="button" class="alert-inline-link" data-open-related="${escapeHtml(dev.deviceId)}">查看关联账号</button>
            </div>
          </div>
        `;
      }

      subPanelHtml = `
        <div class="sub-panel">
          <div class="form-field">
            <span class="form-label is-required">账号封禁时长</span>
            <div class="duration-grid ${f.errors.banDuration ? 'is-group-invalid' : ''}">
              ${BAN_DURATIONS.map(
                (d) => `
                  <label class="radio-pill ${d.value === 'permanent' ? 'is-danger' : ''}">
                    <input type="radio" name="ban-duration" value="${d.value}" ${f.banDuration === d.value ? 'checked' : ''}>
                    <span>${d.label}</span>
                  </label>
                `
              ).join('')}
            </div>
            <div class="field-hint">提交后将作废登录态并调用 IM 强制踢出语聊房</div>
            <div class="field-error ${f.errors.banDuration ? 'visible' : ''}">${escapeHtml(f.errors.banDuration || '')}</div>
          </div>

          <div class="form-field">
            <span class="form-label">设备连带封禁</span>
            <div class="device-ban-box ${f.banDevice && !devBanDisabled ? 'is-checked' : ''} ${devBanDisabled ? 'is-disabled' : ''}">
              <label class="device-ban-label">
                <input
                  type="checkbox"
                  id="chk-ban-device"
                  ${f.banDevice && !devBanDisabled ? 'checked' : ''}
                  ${devBanDisabled ? 'disabled' : ''}
                >
                <span>
                  同时封禁最近登录设备
                  <span class="device-ban-meta mono">（${escapeHtml(devEcho)}）</span>
                </span>
              </label>
              ${devBanDisabled ? `<div class="device-ban-disabled-reason">${escapeHtml(devDisabledReason)}</div>` : ''}
            </div>
            ${falsePosAlertHtml}
          </div>
        </div>
      `;
    } else if (f.conclusion === 'room_action' && isRoom) {
      subPanelHtml = `
        <div class="sub-panel">
          <div class="form-field">
            <span class="form-label is-required">房间处置方式</span>
            <div class="duration-grid ${f.errors.roomActionType ? 'is-group-invalid' : ''}">
              <label class="radio-pill is-warn">
                <input type="radio" name="room-action-type" value="close_room" ${f.roomActionType === 'close_room' ? 'checked' : ''}>
                <span>强制关房</span>
              </label>
              <label class="radio-pill is-danger">
                <input type="radio" name="room-action-type" value="ban_room" ${f.roomActionType === 'ban_room' ? 'checked' : ''}>
                <span>封禁房间</span>
              </label>
            </div>
            <div class="field-error ${f.errors.roomActionType ? 'visible' : ''}">${escapeHtml(f.errors.roomActionType || '')}</div>
          </div>

          ${
            f.roomActionType === 'ban_room'
              ? `
            <div class="form-field">
              <span class="form-label is-required">封禁房间时长</span>
              <div class="duration-grid ${f.errors.roomBanDuration ? 'is-group-invalid' : ''}">
                ${BAN_DURATIONS.map(
                  (d) => `
                    <label class="radio-pill ${d.value === 'permanent' ? 'is-danger' : ''}">
                      <input type="radio" name="room-ban-duration" value="${d.value}" ${f.roomBanDuration === d.value ? 'checked' : ''}>
                      <span>${d.label}</span>
                    </label>
                  `
                ).join('')}
              </div>
              <div class="field-error ${f.errors.roomBanDuration ? 'visible' : ''}">${escapeHtml(f.errors.roomBanDuration || '')}</div>
            </div>
          `
              : ''
          }
        </div>
      `;
    }

    const recheckBannerHtml = isRecheck
      ? `
        <div class="recheck-banner">
          <span>原结论：<strong>${escapeHtml(prevDisp.summaryText || '-')}</strong></span>
          <span class="num" style="color:var(--text-3);">${escapeHtml(prevDisp.operator || '-')} · ${escapeHtml(prevDisp.processedAt || '-')}</span>
        </div>
      `
      : '';

    const dismissOptionLabel = isRecheck && prevWasPunished ? '撤回处罚 / 解封' : '未违规（驳回）';
    const showDismissOption = !isRecheck || prevWasPunished;

    return `
      <div class="form-stack" id="disposition-form">
        ${recheckBannerHtml}

        <div class="form-field">
          <span class="form-label is-required">${isRecheck ? '改判结论' : '处置结论'}</span>
          <div class="conclusion-group ${f.errors.conclusion ? 'is-group-invalid' : ''}">
            ${
              showDismissOption
                ? `
              <label class="radio-pill is-neutral">
                <input type="radio" name="conclusion" value="dismiss" ${f.conclusion === 'dismiss' ? 'checked' : ''}>
                <span>${dismissOptionLabel}</span>
              </label>
            `
                : ''
            }
            <label class="radio-pill is-warn">
              <input type="radio" name="conclusion" value="warn" ${f.conclusion === 'warn' ? 'checked' : ''}>
              <span>仅警告</span>
            </label>
            <label class="radio-pill">
              <input type="radio" name="conclusion" value="restrict" ${f.conclusion === 'restrict' ? 'checked' : ''}>
              <span>功能限制</span>
            </label>
            <label class="radio-pill is-danger">
              <input type="radio" name="conclusion" value="account_ban" ${f.conclusion === 'account_ban' ? 'checked' : ''}>
              <span>账号封禁</span>
            </label>
            ${
              isRoom
                ? `
              <label class="radio-pill is-danger">
                <input type="radio" name="conclusion" value="room_action" ${f.conclusion === 'room_action' ? 'checked' : ''}>
                <span>房间处置</span>
              </label>
            `
                : ''
            }
          </div>
          <div class="field-error ${f.errors.conclusion ? 'visible' : ''}">${escapeHtml(f.errors.conclusion || '')}</div>
        </div>

        ${subPanelHtml}

        ${
          isPenalty
            ? `
          <div class="form-field">
            <label class="inline-checkbox-row">
              <input type="checkbox" id="chk-reset-profile" ${f.resetProfile ? 'checked' : ''}>
              <span>同步重置违规资料（头像 / 昵称 / 房名）</span>
            </label>
          </div>

          <div class="form-field">
            <label class="form-label is-required" for="sel-standard-reason">标准处罚原因分类</label>
            <select id="sel-standard-reason" class="control-select ${f.errors.standardReason ? 'is-invalid' : ''}">
              <option value="">请选择标准处罚原因分类</option>
              ${REPORT_REASONS.map(
                (r) => `<option value="${escapeHtml(r.value)}" ${f.standardReason === r.value ? 'selected' : ''}>${r.isHighRisk ? '[高危] ' : ''}${escapeHtml(r.label)}</option>`
              ).join('')}
            </select>
            <div class="field-hint">映射 C 端多语言封禁/处罚弹窗文案，不会暴露举报人信息</div>
            <div class="field-error ${f.errors.standardReason ? 'visible' : ''}">${escapeHtml(f.errors.standardReason || '')}</div>
          </div>
        `
            : ''
        }

        <div class="form-field">
          <label class="form-label ${isNoteRequired ? 'is-required' : ''}" for="txt-internal-note">${isRecheck ? '复核改判备注' : '内部备注'}</label>
          <textarea
            id="txt-internal-note"
            class="control-textarea ${f.errors.internalNote ? 'is-invalid' : ''}"
            maxlength="200"
            placeholder="${isRecheck ? '请填写复核改判依据（仅后台留档）' : '仅后台留档，严禁透出给 C 端用户'}"
          >${escapeHtml(f.internalNote)}</textarea>
          <div class="textarea-meta">
            <div class="field-error ${f.errors.internalNote ? 'visible' : ''}" id="err-internal-note">${escapeHtml(f.errors.internalNote || '')}</div>
            <span class="char-counter" id="note-char-counter">${f.internalNote.length} / 200</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderReadonlyDispositionHtml(ticket) {
    const d = ticket.disposition || {};
    const isDismissed = d.resultCategory === 'dismissed';
    const logs = Array.isArray(d.recheckLogs) ? d.recheckLogs : [];

    const recheckLogsHtml = logs.length
      ? `
        <div class="recheck-log-section">
          <span class="recheck-log-title">复核日志（${logs.length}）</span>
          <div class="recheck-log-list">
            ${logs
              .map(
                (log) => `
                <div class="recheck-log-item">
                  <div class="recheck-log-top">
                    <span class="recheck-log-change">${escapeHtml(log.fromSummary)} &rarr; ${escapeHtml(log.toSummary)}</span>
                    <span class="recheck-log-meta">${escapeHtml(log.operator)} · ${escapeHtml(log.time)}</span>
                  </div>
                  <div class="recheck-log-reason">备注：${escapeHtml(log.reason)}</div>
                </div>
              `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="readonly-verdict-grid">
        <div class="readonly-verdict-item">
          <span class="meta-k">处理结论与处罚明细</span>
          <span class="meta-v">
            <span class="pill ${isDismissed ? 'pill-gray' : 'pill-red'}" style="margin-right:6px;">${isDismissed ? '未违规驳回' : '已处罚'}</span>
            <strong>${escapeHtml(d.summaryText || '-')}</strong>
          </span>
        </div>
        <div class="readonly-verdict-item">
          <span class="meta-k">标准处罚原因分类</span>
          <span class="meta-v">${escapeHtml(d.standardReason || '—')}</span>
        </div>
        <div class="readonly-verdict-item">
          <span class="meta-k">设备连带封禁 / 资料重置</span>
          <span class="meta-v">${d.deviceBanned ? '已连带封禁设备' : '未封禁设备'} ｜ ${d.resetProfile ? '已重置违规资料' : '未重置资料'}</span>
        </div>
        <div class="readonly-verdict-item">
          <span class="meta-k">处理人与处理时间</span>
          <span class="meta-v num">${escapeHtml(d.operator || '-')} · ${escapeHtml(d.processedAt || '-')}</span>
        </div>
        <div class="readonly-verdict-item span-2">
          <span class="meta-k">内部备注</span>
          <span class="meta-v" style="line-height:1.5;">${escapeHtml(d.internalNote || '—')}</span>
        </div>
      </div>
      ${recheckLogsHtml}
    `;
  }

  function computeActionPreviewText(ticket, isRecheck) {
    const f = appState.drawer.form;
    if (!f || !f.conclusion) return '';
    const prefix = isRecheck ? '改判为：' : '将执行：';
    if (f.conclusion === 'dismiss') {
      if (isRecheck && ticket.disposition && ticket.disposition.resultCategory === 'punished') {
        return prefix + '撤回处罚 / 解封' + (f.unbanDeviceOnRevoke && ticket.disposition.deviceBanned ? ' + 解封设备' : '');
      }
      return prefix + '未违规（驳回）';
    }
    if (f.conclusion === 'warn') {
      return prefix + '仅警告' + (f.resetProfile ? ' + 重置资料' : '');
    }
    if (f.conclusion === 'restrict') {
      const types = RESTRICT_TYPES.filter((r) => f.restrictTypes.includes(r.value)).map((r) => r.label);
      const dur = (RESTRICT_DURATIONS.find((d) => d.value === f.restrictDuration) || {}).label || '待选时长';
      const base = types.length ? types.join('/') : '功能限制';
      return `${prefix}${base} (${dur})` + (f.resetProfile ? ' + 重置资料' : '');
    }
    if (f.conclusion === 'account_ban') {
      const dur = (BAN_DURATIONS.find((d) => d.value === f.banDuration) || {}).label || '待选时长';
      const label = f.banDuration === 'permanent' ? '永久封号' : `账号封禁 ${dur}`;
      return `${prefix}${label}${f.banDevice ? ' + 连带封设备' : ''}${f.resetProfile ? ' + 重置资料' : ''}`;
    }
    if (f.conclusion === 'room_action') {
      if (f.roomActionType === 'close_room') {
        return prefix + '强制关房' + (f.resetProfile ? ' + 重置资料' : '');
      }
      if (f.roomActionType === 'ban_room') {
        const dur = (BAN_DURATIONS.find((d) => d.value === f.roomBanDuration) || {}).label || '待选时长';
        return `${prefix}封禁房间 (${dur})` + (f.resetProfile ? ' + 重置资料' : '');
      }
      return prefix + '房间处置';
    }
    return '';
  }

  function renderDrawer() {
    const found = findTicketById(appState.drawer.ticketId);
    if (!found) return;
    const ticket = found.ticket;
    const mode = appState.drawer.mode; // 'action' | 'readonly' | 'recheck'
    const isReadonly = mode === 'readonly';
    const isRecheck = mode === 'recheck';
    const dev = devices[ticket.deviceId];
    const isInvalidDev = !dev || dev.isInvalid;
    const tm = getTargetTypeMeta(ticket.targetType);
    const highRisk = isHighRiskTicket(ticket);
    const nearTimeout = mode === 'action' && ticket.waitHours > 18;
    const priorList = ticket.priorOffenses || [];
    const initials = (ticket.targetName || 'M').slice(0, 2).toUpperCase();

    const titleEl = document.getElementById('drawer-title');
    const badgesEl = document.getElementById('drawer-header-badges');
    const bodyEl = document.getElementById('drawer-body');
    const footerEl = document.getElementById('drawer-footer');
    if (!bodyEl || !footerEl) return;

    if (titleEl) {
      titleEl.textContent = isReadonly ? '工单详情' : (isRecheck ? '复核改判' : '审核与处置');
    }
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="pill pill-gray mono">${escapeHtml(ticket.ticketId)}</span>
        ${highRisk ? '<span class="pill pill-red">高危红线</span>' : '<span class="pill pill-gray">普通</span>'}
        ${nearTimeout ? `<span class="sla-wait-urgent">已等待 ${ticket.waitHours}h · 即将超时</span>` : ''}
      `;
    }

    const dotCls =
      ticket.liveDot === 'green' ? 'dot-green'
      : ticket.liveDot === 'blue' ? 'dot-blue'
      : ticket.liveDot === 'red' ? 'dot-red'
      : 'dot-gray';

    const relatedBtnHtml = isInvalidDev
      ? `<span class="tooltip-anchor" data-tooltip="无效设备号无法关联溯源">
           <button type="button" class="btn btn-outline btn-sm" disabled>查关联号</button>
         </span>`
      : `<button type="button" class="btn btn-outline btn-sm" data-open-related="${escapeHtml(dev.deviceId)}">查关联号</button>`;

    const historyToggleHtml = priorList.length > 0
      ? `<button type="button" class="history-toggle-btn" id="btn-toggle-history">
           <span>前科 ${priorList.length} 次</span>
           <span>${appState.drawer.historyExpanded ? '▴ 收起' : '▾ 查看摘要'}</span>
         </button>`
      : '<span class="meta-v" style="color:var(--text-3);">无前科</span>';

    const historyExpandHtml = priorList.length > 0
      ? `
        <div class="history-expand-box ${appState.drawer.historyExpanded ? 'open' : ''}" id="history-expand-box">
          ${priorList
            .map(
              (h) => `
              <div class="history-expand-row">
                <span class="history-expand-date">${escapeHtml(h.date)}</span>
                <span class="pill pill-orange pill-mini">${escapeHtml(h.action)}</span>
                <span style="font-weight:500;">${escapeHtml(h.reason)}</span>
                <span style="color:var(--text-2);">— ${escapeHtml(h.note)}</span>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

    const block3Title = isReadonly ? '处置记录' : (isRecheck ? '复核改判' : '处置操作');

    bodyEl.innerHTML = `
      <!-- Block 1: 被举报对象画像与设备联动 -->
      <section
        class="drawer-block annotatable"
        data-spec-key="drawer-profile"
        data-spec-title="抽屉区块 1：被举报对象画像与设备联动"
        data-spec-note="展示对象画像、累计充值、可展开前科摘要与最近活跃设备条，支持点击「查关联号」弹窗查看关联 UID。"
      >
        <div class="drawer-block-head">
          <h3 class="drawer-block-title"><span class="block-index-dot">1</span>被举报对象画像与设备联动</h3>
          <span class="status-badge"><span class="dot ${dotCls}"></span>${escapeHtml(ticket.liveStatus)}</span>
        </div>

        <div class="profile-top">
          <div class="profile-avatar ${ticket.targetType === 'room' ? 'is-room' : ''}">${escapeHtml(initials)}</div>
          <div class="profile-info">
            <div class="profile-name-row">
              <span class="type-tag ${tm.cls}">[${tm.label}]</span>
              <span class="profile-name">${escapeHtml(ticket.targetName)}</span>
              <span class="mono" style="color:var(--text-2);">ID: ${escapeHtml(ticket.targetId)}</span>
              ${
                ticket.targetType === 'room' && ticket.hostUid
                  ? `<span class="pill pill-blue pill-mini">房主 UID: ${escapeHtml(ticket.hostUid)} (${escapeHtml(ticket.hostNickname || '-')})</span>`
                  : ''
              }
            </div>

            <div class="profile-meta-grid">
              <div class="profile-meta-item">
                <span class="meta-k">注册时间</span>
                <span class="meta-v num">${escapeHtml(ticket.registeredAt || '-')}</span>
              </div>
              <div class="profile-meta-item">
                <span class="meta-k">累计充值</span>
                <span class="meta-v num">${formatUsd(ticket.rechargeUsd)}</span>
              </div>
              <div class="profile-meta-item">
                <span class="meta-k">地区</span>
                <span class="meta-v">${escapeHtml(ticket.region || '-')}</span>
              </div>
              <div class="profile-meta-item">
                <span class="meta-k">历史前科</span>
                ${historyToggleHtml}
              </div>
            </div>
          </div>
        </div>

        ${historyExpandHtml}

        <div class="device-linkage-bar">
          <div class="device-linkage-info">
            <div class="device-linkage-line1">
              <span class="device-linkage-label">最近活跃设备</span>
              <span class="device-code ${isInvalidDev ? 'invalid' : ''}" data-tooltip="${escapeHtml(ticket.deviceId)}">${escapeHtml(formatDeviceShort(ticket.deviceId))}</span>
              <button type="button" class="copy-btn" data-copy-text="${escapeHtml(ticket.deviceId)}" data-tooltip="复制完整设备号" aria-label="复制设备号">${COPY_SVG}</button>
              <div class="risk-tags">${renderRiskTagsHtml(dev ? dev.riskTags : ['正常'])}</div>
            </div>
            <div class="device-linkage-line2">
              <span>机型系统：${escapeHtml(dev ? `${dev.platform} / ${dev.model} / ${dev.osVersion}` : '-')}</span>
              <span>｜</span>
              <span>${escapeHtml(dev ? dev.lastActiveText : '-')}</span>
            </div>
          </div>
          ${relatedBtnHtml}
        </div>
      </section>

      <!-- Block 2: 举报证据与明细 -->
      <section
        class="drawer-block annotatable"
        data-spec-key="drawer-evidence"
        data-spec-title="抽屉区块 2：举报证据与明细"
        data-spec-note="仅展示系统自动固化快照与举报人文字补充说明，同设备多次举报高亮橙标。"
      >
        <div class="drawer-block-head">
          <h3 class="drawer-block-title"><span class="block-index-dot">2</span>举报证据与明细</h3>
          <span class="card-sub num">独立设备 ${ticket.uniqueDeviceCount} 台 / 共 ${ticket.totalReportCount} 次举报</span>
        </div>

        ${renderEvidenceSnapshotHtml(ticket)}
        ${renderReportersTableHtml(ticket)}
      </section>

      <!-- Block 3: 处置操作 / 处置记录 / 复核改判 -->
      <section
        class="drawer-block annotatable"
        data-spec-key="drawer-action"
        data-spec-title="抽屉区块 3：处置操作 / 处置记录 / 复核改判"
        data-spec-note="待处理态执行处置并实时流转；已处理态展示处置记录与复核日志，支持切换复核改判。"
      >
        <div class="drawer-block-head">
          <h3 class="drawer-block-title"><span class="block-index-dot">3</span>${block3Title}</h3>
        </div>

        ${isReadonly ? renderReadonlyDispositionHtml(ticket) : renderDispositionFormHtml(ticket, dev, isRecheck)}
      </section>
    `;

    if (isReadonly) {
      footerEl.classList.add('is-right');
      footerEl.innerHTML = `
        <div class="drawer-footer-actions">
          <button type="button" class="btn btn-secondary" id="drawer-cancel-btn">关闭</button>
          <button type="button" class="btn btn-primary" id="drawer-recheck-btn">复核改判</button>
        </div>
      `;
    } else if (isRecheck) {
      footerEl.classList.remove('is-right');
      const preview = computeActionPreviewText(ticket, true);
      footerEl.innerHTML = `
        <div class="drawer-footer-summary" id="drawer-footer-summary">${escapeHtml(preview)}</div>
        <div class="drawer-footer-actions">
          <button type="button" class="btn btn-secondary" id="drawer-cancel-recheck-btn">取消改判</button>
          <button type="button" class="btn btn-primary" id="drawer-submit-btn">确认改判</button>
        </div>
      `;
    } else {
      footerEl.classList.remove('is-right');
      const f = appState.drawer.form;
      const isDangerSubmit = f.conclusion === 'account_ban' || (f.conclusion === 'room_action' && f.roomActionType === 'ban_room');
      footerEl.innerHTML = `
        <div class="drawer-footer-summary" id="drawer-footer-summary">${escapeHtml(computeActionPreviewText(ticket, false))}</div>
        <div class="drawer-footer-actions">
          <button type="button" class="btn btn-secondary" id="drawer-cancel-btn">取消</button>
          <button type="button" class="btn ${isDangerSubmit ? 'btn-danger' : 'btn-primary'}" id="drawer-submit-btn">确认提交</button>
        </div>
      `;
    }
  }

  /* =========================================================================
     Validation & Submission (Action + Recheck Override)
     ========================================================================= */
  function validateField(fieldName) {
    const f = appState.drawer.form;
    if (!f) return true;
    const isRecheck = appState.drawer.mode === 'recheck';
    const isPenalty = Boolean(f.conclusion && f.conclusion !== 'dismiss');

    if (fieldName === 'conclusion') {
      f.errors.conclusion = f.conclusion ? '' : (isRecheck ? '请选择改判结论' : '请选择处置结论');
      return !f.errors.conclusion;
    }
    if (fieldName === 'restrictTypes') {
      f.errors.restrictTypes =
        f.conclusion === 'restrict' && f.restrictTypes.length === 0 ? '请至少勾选一项限制功能' : '';
      return !f.errors.restrictTypes;
    }
    if (fieldName === 'restrictDuration') {
      f.errors.restrictDuration =
        f.conclusion === 'restrict' && !f.restrictDuration ? '请选择限制时长' : '';
      return !f.errors.restrictDuration;
    }
    if (fieldName === 'banDuration') {
      f.errors.banDuration =
        f.conclusion === 'account_ban' && !f.banDuration ? '请选择账号封禁时长' : '';
      return !f.errors.banDuration;
    }
    if (fieldName === 'roomActionType') {
      f.errors.roomActionType =
        f.conclusion === 'room_action' && !f.roomActionType ? '请选择房间处置方式' : '';
      return !f.errors.roomActionType;
    }
    if (fieldName === 'roomBanDuration') {
      f.errors.roomBanDuration =
        f.conclusion === 'room_action' && f.roomActionType === 'ban_room' && !f.roomBanDuration
          ? '请选择封禁房间时长'
          : '';
      return !f.errors.roomBanDuration;
    }
    if (fieldName === 'standardReason') {
      f.errors.standardReason =
        isPenalty && !f.standardReason ? '请选择标准处罚原因分类' : '';
      return !f.errors.standardReason;
    }
    if (fieldName === 'internalNote') {
      const trimmed = (f.internalNote || '').trim();
      if (isRecheck && !trimmed) {
        f.errors.internalNote = '请填写复核改判备注';
      } else if (f.conclusion === 'dismiss' && !trimmed) {
        f.errors.internalNote = '选择未违规（驳回）时，必须填写内部备注';
      } else if (trimmed.length > 200) {
        f.errors.internalNote = '备注不能超过 200 字';
      } else {
        f.errors.internalNote = '';
      }
      return !f.errors.internalNote;
    }
    return true;
  }

  function validateAllDrawerFields() {
    const fields = [
      'conclusion',
      'restrictTypes',
      'restrictDuration',
      'banDuration',
      'roomActionType',
      'roomBanDuration',
      'standardReason',
      'internalNote'
    ];
    let ok = true;
    fields.forEach((name) => {
      if (!validateField(name)) ok = false;
    });
    return ok;
  }

  function buildVerdictSummary(f, applyDeviceBan, isRevokeToDismiss) {
    let summaryText = '';
    if (f.conclusion === 'dismiss') {
      summaryText = isRevokeToDismiss ? '已撤回处罚（改判未违规）' : '未违规驳回';
    } else if (f.conclusion === 'warn') {
      summaryText = '仅警告（站内信）';
    } else if (f.conclusion === 'restrict') {
      const types = RESTRICT_TYPES.filter((r) => f.restrictTypes.includes(r.value)).map((r) => r.label);
      const dur = (RESTRICT_DURATIONS.find((d) => d.value === f.restrictDuration) || {}).label || '';
      summaryText = `${types.join('/')} ${dur}`;
    } else if (f.conclusion === 'account_ban') {
      const dur = (BAN_DURATIONS.find((d) => d.value === f.banDuration) || {}).label || '';
      summaryText = f.banDuration === 'permanent' ? '永久封号' : `封号 ${dur}`;
      if (applyDeviceBan) summaryText += ' + 连带封设备';
    } else if (f.conclusion === 'room_action') {
      if (f.roomActionType === 'close_room') {
        summaryText = '强制关房';
      } else {
        const dur = (BAN_DURATIONS.find((d) => d.value === f.roomBanDuration) || {}).label || '';
        summaryText = `封禁房间 ${dur}`;
      }
    }
    if (f.conclusion !== 'dismiss' && f.resetProfile) {
      summaryText += ' + 重置资料';
    }
    return summaryText;
  }

  function syncDeviceAccountStatus(dev, uid, nextStatus) {
    if (!dev || !Array.isArray(dev.relatedAccounts)) return;
    dev.relatedAccounts.forEach((acc) => {
      if (acc.uid === uid) acc.accountStatus = nextStatus;
    });
  }

  function submitDisposition() {
    if (appState.drawer.mode === 'recheck') {
      submitRecheckOverride();
      return;
    }

    const idx = pendingTickets.findIndex((t) => t.ticketId === appState.drawer.ticketId);
    if (idx === -1) return;
    const ticket = pendingTickets[idx];
    const f = appState.drawer.form;

    if (!validateAllDrawerFields()) {
      renderDrawer();
      const firstErr = document.querySelector('#drawer-body .field-error.visible');
      if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('请完善标红必填项', 'error');
      return;
    }

    const dev = devices[ticket.deviceId];
    const devCanBan = Boolean(dev && !dev.isInvalid && dev.lastActiveDaysAgo <= 30);
    const applyDeviceBan = f.conclusion === 'account_ban' && f.banDevice && devCanBan;
    const summaryText = buildVerdictSummary(f, applyDeviceBan, false);

    kpiMetrics.todayProcessed += 1;
    kpiMetrics.slaTotal += 1;
    if (ticket.waitHours <= 24) kpiMetrics.slaCompliant += 1;

    if (f.conclusion !== 'dismiss') kpiMetrics.todayPunished += 1;
    if (f.conclusion === 'account_ban') {
      kpiMetrics.banAccount += 1;
      syncDeviceAccountStatus(dev, getSubjectUid(ticket), '封禁中');
      if (applyDeviceBan) {
        kpiMetrics.banDevice += 1;
        dev.status = f.banDuration === 'permanent' ? 'perm_banned' : 'temp_banned';
      }
    } else if (f.conclusion === 'restrict') {
      kpiMetrics.restrict += 1;
    }

    const [removed] = pendingTickets.splice(idx, 1);
    removed.liveStatus = f.conclusion === 'account_ban' ? '已封禁' : (f.conclusion === 'room_action' ? '已关房' : removed.liveStatus);
    removed.liveDot = f.conclusion === 'account_ban' ? 'red' : (f.conclusion === 'room_action' ? 'gray' : removed.liveDot);
    removed.disposition = {
      resultCategory: f.conclusion === 'dismiss' ? 'dismissed' : 'punished',
      conclusionCode: f.conclusion,
      summaryText,
      standardReason: f.conclusion === 'dismiss' ? '—' : f.standardReason,
      deviceBanned: applyDeviceBan,
      resetProfile: Boolean(f.conclusion !== 'dismiss' && f.resetProfile),
      internalNote: (f.internalNote || '').trim(),
      operator: CURRENT_OPERATOR,
      processedAt: nextProcessedTime(),
      recheckLogs: []
    };

    processedTickets.unshift(removed);

    closeReviewDrawer();
    syncAllViews();
    showToast(`工单 ${removed.ticketId} 已完成处置（${summaryText}）`, 'success');
  }

  function submitRecheckOverride() {
    const ticket = processedTickets.find((t) => t.ticketId === appState.drawer.ticketId);
    if (!ticket) return;
    const f = appState.drawer.form;

    if (!validateAllDrawerFields()) {
      renderDrawer();
      const firstErr = document.querySelector('#drawer-body .field-error.visible');
      if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('请完善标红必填项', 'error');
      return;
    }

    const prev = ticket.disposition || {};
    const prevWasPunished = prev.resultCategory === 'punished';
    const dev = devices[ticket.deviceId];
    const devCanBan = Boolean(dev && !dev.isInvalid && dev.lastActiveDaysAgo <= 30);
    const applyDeviceBan = f.conclusion === 'account_ban' && f.banDevice && devCanBan;
    const isRevoke = prevWasPunished && f.conclusion === 'dismiss';
    const nextSummary = buildVerdictSummary(f, applyDeviceBan, isRevoke);
    const nowTime = nextProcessedTime();

    // Reverse old KPI impact safely
    if (prev.resultCategory === 'punished') {
      kpiMetrics.todayPunished = Math.max(0, kpiMetrics.todayPunished - 1);
    }
    if (prev.conclusionCode === 'account_ban') {
      kpiMetrics.banAccount = Math.max(0, kpiMetrics.banAccount - 1);
    }
    if (prev.deviceBanned) {
      kpiMetrics.banDevice = Math.max(0, kpiMetrics.banDevice - 1);
    }
    if (prev.conclusionCode === 'restrict') {
      kpiMetrics.restrict = Math.max(0, kpiMetrics.restrict - 1);
    }

    // Apply new KPI & device/account impact
    let finalDeviceBanned = prev.deviceBanned;
    if (f.conclusion === 'dismiss') {
      ticket.liveStatus = '正常';
      ticket.liveDot = 'green';
      syncDeviceAccountStatus(dev, getSubjectUid(ticket), '正常');
      if (prev.deviceBanned && f.unbanDeviceOnRevoke && dev && !dev.isInvalid) {
        dev.status = 'normal';
        finalDeviceBanned = false;
      }
    } else {
      kpiMetrics.todayPunished += 1;
      finalDeviceBanned = applyDeviceBan;
      if (f.conclusion === 'account_ban') {
        kpiMetrics.banAccount += 1;
        ticket.liveStatus = '已封禁';
        ticket.liveDot = 'red';
        syncDeviceAccountStatus(dev, getSubjectUid(ticket), '封禁中');
        if (applyDeviceBan) {
          kpiMetrics.banDevice += 1;
          dev.status = f.banDuration === 'permanent' ? 'perm_banned' : 'temp_banned';
        }
      } else if (f.conclusion === 'restrict') {
        kpiMetrics.restrict += 1;
        ticket.liveStatus = '功能受限';
        ticket.liveDot = 'blue';
      } else if (f.conclusion === 'room_action') {
        ticket.liveStatus = '已关房';
        ticket.liveDot = 'gray';
      }
    }

    const logs = Array.isArray(prev.recheckLogs) ? prev.recheckLogs : [];
    logs.unshift({
      time: nowTime,
      operator: CURRENT_OPERATOR,
      fromSummary: prev.summaryText || '-',
      toSummary: nextSummary,
      reason: (f.internalNote || '').trim()
    });

    ticket.disposition = {
      resultCategory: f.conclusion === 'dismiss' ? 'dismissed' : 'punished',
      conclusionCode: f.conclusion,
      summaryText: nextSummary,
      standardReason: f.conclusion === 'dismiss' ? '—' : f.standardReason,
      deviceBanned: finalDeviceBanned,
      resetProfile: Boolean(f.conclusion !== 'dismiss' && f.resetProfile),
      internalNote: (f.internalNote || '').trim(),
      operator: CURRENT_OPERATOR,
      processedAt: nowTime,
      recheckLogs: logs
    };

    appState.drawer.mode = 'readonly';
    appState.drawer.form = null;
    syncAllViews();
    renderDrawer();
    showToast(`工单 ${ticket.ticketId} 复核改判已生效，已记录复核日志`, 'success');
  }

  /* =========================================================================
     Secondary Modal: 查关联号
     ========================================================================= */
  function openRelatedModal(deviceId) {
    const dev = devices[deviceId];
    if (!dev || dev.isInvalid) {
      showToast('无效设备号无法关联溯源', 'warn');
      return;
    }

    const bodyEl = document.getElementById('related-modal-body');
    const backdrop = document.getElementById('related-modal-backdrop');
    if (!bodyEl || !backdrop) return;

    const statusPill =
      dev.status === 'perm_banned'
        ? '<span class="pill pill-red">永久封禁</span>'
        : dev.status === 'temp_banned'
          ? '<span class="pill pill-orange">临时封禁</span>'
          : '<span class="status-badge"><span class="dot dot-green"></span>正常</span>';

    const accounts = dev.relatedAccounts || [];

    bodyEl.innerHTML = `
      <div class="device-linkage-bar" style="margin:0;">
        <div class="device-linkage-info">
          <div class="device-linkage-line1">
            <span class="device-linkage-label">设备号</span>
            <span class="mono" style="font-weight:600;word-break:break-all;">${escapeHtml(dev.deviceId)}</span>
            <button type="button" class="copy-btn" data-copy-text="${escapeHtml(dev.deviceId)}" data-tooltip="复制完整设备号" aria-label="复制设备号">${COPY_SVG}</button>
          </div>
          <div class="device-linkage-line2">
            <span>机型系统：${escapeHtml(`${dev.platform} / ${dev.model} / ${dev.osVersion}`)}</span>
            <span>｜</span>
            <span>地区：${escapeHtml(dev.region || '-')}</span>
            <span>｜</span>
            <span class="risk-tags">${renderRiskTagsHtml(dev.riskTags)}</span>
          </div>
        </div>
        <div>${statusPill}</div>
      </div>

      <div class="quota-strip">
        <div>
          <span>24小时注册：<strong class="quota-val ${dev.quota.h24 >= 2 ? 'is-full' : ''}">${dev.quota.h24}/2</strong></span>
          <span style="margin:0 8px;color:var(--border-2);">｜</span>
          <span>30天内注册：<strong class="quota-val ${dev.quota.d30 >= 3 ? 'is-full' : ''}">${dev.quota.d30}/3</strong></span>
          <span style="margin:0 8px;color:var(--border-2);">｜</span>
          <span>历史累计注册：<strong class="quota-val ${dev.quota.total >= 5 ? 'is-full' : ''}">${dev.quota.total}/5</strong></span>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table reporter-table">
          <thead>
            <tr>
              <th style="width:15%;">UID</th>
              <th style="width:20%;">昵称</th>
              <th style="width:13%;">关联类型</th>
              <th style="width:14%;">账号状态</th>
              <th style="width:19%;">活跃 / 累计充值</th>
              <th style="width:19%;">最近登录时间</th>
            </tr>
          </thead>
          <tbody>
            ${
              accounts.length === 0
                ? '<tr><td colspan="6"><div class="empty-state" style="padding:22px;"><p>暂无关联账号记录</p></div></td></tr>'
                : accounts
                    .map((acc) => {
                      const accPill =
                        acc.accountStatus === '正常'
                          ? '<span class="status-badge"><span class="dot dot-green"></span>正常</span>'
                          : acc.accountStatus === '封禁中'
                            ? '<span class="pill pill-red">封禁中</span>'
                            : acc.accountStatus === '注销冷静期'
                              ? '<span class="pill pill-orange">注销冷静期</span>'
                              : '<span class="pill pill-gray">' + escapeHtml(acc.accountStatus) + '</span>';
                      return `
                        <tr>
                          <td class="mono" style="font-weight:600;color:var(--primary);">${escapeHtml(acc.uid)}</td>
                          <td>${escapeHtml(acc.nickname)}</td>
                          <td><span class="pill ${acc.relationType === '注册设备' ? 'pill-blue' : 'pill-gray'}">${escapeHtml(acc.relationType)}</span></td>
                          <td>${accPill}</td>
                          <td class="num">近7日活跃 ${acc.activeDays7d}天 · ${formatUsd(acc.rechargeUsd)}</td>
                          <td class="num" style="color:var(--text-3);">${escapeHtml(acc.lastLoginAt)}</td>
                        </tr>
                      `;
                    })
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;

    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeRelatedModal() {
    const backdrop = document.getElementById('related-modal-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
  }

  /* =========================================================================
     Event Binding & Init
     ========================================================================= */
  function populateReasonSelect() {
    const sel = document.getElementById('t1-filter-reason');
    if (!sel) return;
    sel.innerHTML =
      '<option value="">全部原因</option>' +
      REPORT_REASONS.map(
        (r) => `<option value="${escapeHtml(r.value)}">${r.isHighRisk ? '[高危] ' : ''}${escapeHtml(r.label)}</option>`
      ).join('');
  }

  function bindEvents() {
    const riskToggle = document.getElementById('nav-toggle-risk');
    if (riskToggle) {
      riskToggle.addEventListener('click', () => {
        const group = document.getElementById('nav-group-risk');
        if (!group) return;
        const isOpen = group.classList.toggle('open');
        riskToggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    document.querySelectorAll('.nav-placeholder').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hint = btn.getAttribute('data-nav-hint') || '该模块';
        showToast(`当前展示「举报工单」（${hint}未在当前页展开）`, 'info');
      });
    });

    document.querySelectorAll('.kpi-card[data-kpi-action]').forEach((card) => {
      card.addEventListener('click', () => handleKpiClick(card.getAttribute('data-kpi-action')));
    });

    document.querySelectorAll('.page-tab[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    // Tab 1 Filter
    const t1Form = document.getElementById('t1-filter-form');
    if (t1Form) {
      t1Form.addEventListener('submit', (e) => {
        e.preventDefault();
        const startVal = document.getElementById('t1-filter-start').value;
        const endVal = document.getElementById('t1-filter-end').value;
        const errEl = document.getElementById('t1-filter-error');
        const rangeBox = document.getElementById('t1-date-range-box');
        if (startVal && endVal && parseDateTime(startVal) > parseDateTime(endVal)) {
          if (rangeBox) rangeBox.classList.add('is-invalid');
          if (errEl) {
            errEl.textContent = '开始时间不能晚于结束时间';
            errEl.classList.add('visible');
          }
          return;
        }
        if (rangeBox) rangeBox.classList.remove('is-invalid');
        if (errEl) errEl.classList.remove('visible');

        appState.t1Filter.targetType = document.getElementById('t1-filter-type').value;
        appState.t1Filter.targetId = document.getElementById('t1-filter-id').value.trim();
        appState.t1Filter.reason = document.getElementById('t1-filter-reason').value;
        appState.t1Filter.priority = document.getElementById('t1-filter-priority').value;
        appState.t1Filter.startTime = startVal;
        appState.t1Filter.endTime = endVal;
        if (appState.t1Filter.priority !== 'high' && appState.kpiQuickFilter === 'highRisk') {
          appState.kpiQuickFilter = null;
        }
        appState.t1Page = 1;
        renderKpiDashboard();
        renderPendingTable();
      });
    }

    const t1Reset = document.getElementById('btn-t1-reset');
    if (t1Reset) {
      t1Reset.addEventListener('click', () => {
        appState.kpiQuickFilter = null;
        appState.t1Filter = { targetType: '', targetId: '', reason: '', priority: '', startTime: '', endTime: '' };
        appState.t1Page = 1;
        ['t1-filter-type', 't1-filter-id', 't1-filter-reason', 't1-filter-priority', 't1-filter-start', 't1-filter-end'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        const rangeBox = document.getElementById('t1-date-range-box');
        const errEl = document.getElementById('t1-filter-error');
        if (rangeBox) rangeBox.classList.remove('is-invalid');
        if (errEl) errEl.classList.remove('visible');
        renderKpiDashboard();
        renderPendingTable();
      });
    }

    const t1PageSize = document.getElementById('t1-page-size');
    if (t1PageSize) {
      t1PageSize.addEventListener('change', () => {
        appState.t1PageSize = Number(t1PageSize.value) || 20;
        appState.t1Page = 1;
        renderPendingTable();
      });
    }

    // Tab 2 Filter
    const t2Form = document.getElementById('t2-filter-form');
    if (t2Form) {
      t2Form.addEventListener('submit', (e) => {
        e.preventDefault();
        const startVal = document.getElementById('t2-filter-start').value;
        const endVal = document.getElementById('t2-filter-end').value;
        const errEl = document.getElementById('t2-filter-error');
        const rangeBox = document.getElementById('t2-date-range-box');
        if (startVal && endVal && parseDateTime(startVal) > parseDateTime(endVal)) {
          if (rangeBox) rangeBox.classList.add('is-invalid');
          if (errEl) {
            errEl.textContent = '开始时间不能晚于结束时间';
            errEl.classList.add('visible');
          }
          return;
        }
        if (rangeBox) rangeBox.classList.remove('is-invalid');
        if (errEl) errEl.classList.remove('visible');

        appState.t2Filter.targetId = document.getElementById('t2-filter-target-id').value.trim();
        appState.t2Filter.reporterUid = document.getElementById('t2-filter-reporter-uid').value.trim();
        appState.t2Filter.result = document.getElementById('t2-filter-result').value;
        appState.t2Filter.operator = document.getElementById('t2-filter-operator').value.trim();
        appState.t2Filter.startTime = startVal;
        appState.t2Filter.endTime = endVal;
        appState.t2Page = 1;
        renderKpiDashboard();
        renderProcessedTable();
      });
    }

    const t2Reset = document.getElementById('btn-t2-reset');
    if (t2Reset) {
      t2Reset.addEventListener('click', () => {
        appState.t2Filter = { targetId: '', reporterUid: '', result: '', operator: '', startTime: '', endTime: '' };
        appState.t2Page = 1;
        ['t2-filter-target-id', 't2-filter-reporter-uid', 't2-filter-result', 't2-filter-operator', 't2-filter-start', 't2-filter-end'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        const rangeBox = document.getElementById('t2-date-range-box');
        const errEl = document.getElementById('t2-filter-error');
        if (rangeBox) rangeBox.classList.remove('is-invalid');
        if (errEl) errEl.classList.remove('visible');
        renderKpiDashboard();
        renderProcessedTable();
      });
    }

    // Global delegated clicks
    document.addEventListener('click', (e) => {
      if (e.target.closest('#btn-clear-quick')) {
        appState.kpiQuickFilter = null;
        appState.t1Filter.priority = '';
        const prioEl = document.getElementById('t1-filter-priority');
        if (prioEl) prioEl.value = '';
        renderKpiDashboard();
        renderPendingTable();
        return;
      }

      const copyBtn = e.target.closest('[data-copy-text]');
      if (copyBtn) {
        copyText(copyBtn.getAttribute('data-copy-text'));
        return;
      }

      const reviewBtn = e.target.closest('[data-review-ticket], [data-open-ticket]');
      if (reviewBtn) {
        const id = reviewBtn.getAttribute('data-review-ticket') || reviewBtn.getAttribute('data-open-ticket');
        openReviewDrawer(id, 'action');
        return;
      }

      const quickDismissBtn = e.target.closest('[data-quick-dismiss]');
      if (quickDismissBtn) {
        openQuickDismissModal(quickDismissBtn.getAttribute('data-quick-dismiss'));
        return;
      }

      const viewBtn = e.target.closest('[data-view-ticket]');
      if (viewBtn) {
        openReviewDrawer(viewBtn.getAttribute('data-view-ticket'), 'readonly');
        return;
      }

      const recheckBtn = e.target.closest('[data-recheck-ticket]');
      if (recheckBtn) {
        openReviewDrawer(recheckBtn.getAttribute('data-recheck-ticket'), 'recheck', 'table');
        return;
      }

      const relBtn = e.target.closest('[data-open-related]');
      if (relBtn) {
        openRelatedModal(relBtn.getAttribute('data-open-related'));
        return;
      }

      if (e.target.closest('#btn-toggle-history')) {
        appState.drawer.historyExpanded = !appState.drawer.historyExpanded;
        renderDrawer();
        return;
      }

      const t1PageBtn = e.target.closest('[data-t1-page]');
      if (t1PageBtn && !t1PageBtn.disabled) {
        appState.t1Page = Number(t1PageBtn.getAttribute('data-t1-page')) || 1;
        renderPendingTable();
        return;
      }

      const t2PageBtn = e.target.closest('[data-t2-page]');
      if (t2PageBtn && !t2PageBtn.disabled) {
        appState.t2Page = Number(t2PageBtn.getAttribute('data-t2-page')) || 1;
        renderProcessedTable();
        return;
      }

      if (e.target.closest('#drawer-recheck-btn')) {
        switchDrawerToRecheck();
        return;
      }

      if (e.target.closest('#drawer-cancel-recheck-btn')) {
        if (appState.drawer.recheckOrigin === 'table') {
          closeReviewDrawer();
        } else {
          appState.drawer.mode = 'readonly';
          appState.drawer.form = null;
          renderDrawer();
        }
        return;
      }

      if (e.target.closest('#drawer-cancel-btn')) {
        closeReviewDrawer();
        return;
      }

      if (e.target.closest('#drawer-submit-btn')) {
        submitDisposition();
      }
    });

    // Quick Dismiss modal listeners
    const qdBody = document.getElementById('quick-dismiss-body');
    if (qdBody) {
      qdBody.addEventListener('input', (e) => {
        if (e.target.id === 'qd-note-input') {
          appState.quickDismiss.note = e.target.value;
          const cnt = document.getElementById('qd-note-counter');
          if (cnt) cnt.textContent = `${e.target.value.length} / 200`;
          if (e.target.value.trim()) {
            appState.quickDismiss.error = '';
            e.target.classList.remove('is-invalid');
            const err = document.getElementById('qd-note-error');
            if (err) err.classList.remove('visible');
          }
        }
      });
    }

    const qdClose = document.getElementById('quick-dismiss-close');
    const qdCancel = document.getElementById('quick-dismiss-cancel');
    const qdConfirm = document.getElementById('quick-dismiss-confirm');
    const qdBackdrop = document.getElementById('quick-dismiss-backdrop');
    if (qdClose) qdClose.addEventListener('click', closeQuickDismissModal);
    if (qdCancel) qdCancel.addEventListener('click', closeQuickDismissModal);
    if (qdConfirm) qdConfirm.addEventListener('click', confirmQuickDismiss);
    if (qdBackdrop) {
      qdBackdrop.addEventListener('click', (e) => {
        if (e.target === qdBackdrop) closeQuickDismissModal();
      });
    }

    // Drawer form listeners
    const drawerBody = document.getElementById('drawer-body');
    if (drawerBody) {
      drawerBody.addEventListener('change', (e) => {
        const f = appState.drawer.form;
        if (!f) return;
        const t = e.target;

        if (t.name === 'conclusion') {
          f.conclusion = t.value;
          f.errors = {};
          if (f.conclusion !== 'account_ban') f.banDevice = false;
          renderDrawer();
          return;
        }
        if (t.name === 'restrict-type') {
          const val = t.value;
          if (t.checked) {
            if (!f.restrictTypes.includes(val)) f.restrictTypes.push(val);
          } else {
            f.restrictTypes = f.restrictTypes.filter((x) => x !== val);
          }
          validateField('restrictTypes');
          renderDrawer();
          return;
        }
        if (t.name === 'restrict-duration') {
          f.restrictDuration = t.value;
          validateField('restrictDuration');
          renderDrawer();
          return;
        }
        if (t.name === 'ban-duration') {
          f.banDuration = t.value;
          validateField('banDuration');
          renderDrawer();
          return;
        }
        if (t.name === 'room-action-type') {
          f.roomActionType = t.value;
          if (f.roomActionType !== 'ban_room') f.roomBanDuration = '';
          validateField('roomActionType');
          renderDrawer();
          return;
        }
        if (t.name === 'room-ban-duration') {
          f.roomBanDuration = t.value;
          validateField('roomBanDuration');
          renderDrawer();
          return;
        }
        if (t.id === 'chk-ban-device') {
          f.banDevice = t.checked;
          renderDrawer();
          return;
        }
        if (t.id === 'chk-unban-device') {
          f.unbanDeviceOnRevoke = t.checked;
          renderDrawer();
          return;
        }
        if (t.id === 'chk-reset-profile') {
          f.resetProfile = t.checked;
          renderDrawer();
          return;
        }
        if (t.id === 'sel-standard-reason') {
          f.standardReason = t.value;
          validateField('standardReason');
          renderDrawer();
        }
      });

      drawerBody.addEventListener('input', (e) => {
        const f = appState.drawer.form;
        if (!f) return;
        if (e.target.id === 'txt-internal-note') {
          f.internalNote = e.target.value;
          const counter = document.getElementById('note-char-counter');
          if (counter) counter.textContent = `${f.internalNote.length} / 200`;
          if (f.errors.internalNote) {
            validateField('internalNote');
            e.target.classList.toggle('is-invalid', Boolean(f.errors.internalNote));
            const errEl = document.getElementById('err-internal-note');
            if (errEl) {
              errEl.textContent = f.errors.internalNote || '';
              errEl.classList.toggle('visible', Boolean(f.errors.internalNote));
            }
          }
        }
      });

      drawerBody.addEventListener(
        'blur',
        (e) => {
          const f = appState.drawer.form;
          if (!f) return;
          if (e.target.id === 'txt-internal-note') {
            validateField('internalNote');
            e.target.classList.toggle('is-invalid', Boolean(f.errors.internalNote));
            const errEl = document.getElementById('err-internal-note');
            if (errEl) {
              errEl.textContent = f.errors.internalNote || '';
              errEl.classList.toggle('visible', Boolean(f.errors.internalNote));
            }
          } else if (e.target.id === 'sel-standard-reason') {
            validateField('standardReason');
            renderDrawer();
          }
        },
        true
      );
    }

    // Drawer & Related Modal close
    const drawerClose = document.getElementById('drawer-close');
    if (drawerClose) drawerClose.addEventListener('click', closeReviewDrawer);
    const drawerBackdrop = document.getElementById('drawer-backdrop');
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', (e) => {
        if (e.target === drawerBackdrop) closeReviewDrawer();
      });
    }

    const relClose = document.getElementById('related-modal-close');
    const relOk = document.getElementById('related-modal-ok');
    const relBackdrop = document.getElementById('related-modal-backdrop');
    if (relClose) relClose.addEventListener('click', closeRelatedModal);
    if (relOk) relOk.addEventListener('click', closeRelatedModal);
    if (relBackdrop) {
      relBackdrop.addEventListener('click', (e) => {
        if (e.target === relBackdrop) closeRelatedModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (appState.quickDismiss.open) {
        closeQuickDismissModal();
        return;
      }
      const relOpen = document.getElementById('related-modal-backdrop');
      if (relOpen && relOpen.classList.contains('open')) {
        closeRelatedModal();
        return;
      }
      if (appState.drawer.open) {
        closeReviewDrawer();
      }
    });
  }

  function init() {
    populateReasonSelect();
    setupFloatingTooltip();
    bindEvents();
    syncAllViews();
    if (window.AnnotationEditor && window.AnnotationEditor.init) {
      window.AnnotationEditor.init();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
