/* Prototype Annotation Editor — Movable, Resizable, Default ON, Durable annotations.json + Offline HTML Export */
(function () {
  const DRAFT_KEY = 'meyko_voice_room_admin_anno_draft_v1';
  const state = {
    modeOn: true,
    selectedKey: null,
    annotations: {},
    minimized: false
  };

  window.annotationState = state;

  function loadInitialAnnotations() {
    const embedded = window.__EMBEDDED_ANNOTATIONS__;
    if (embedded && typeof embedded === 'object') {
      state.annotations = Object.assign({}, embedded);
      syncDomFromState();
      renderPanelList();
      updateStatus('离线模式（已加载内嵌注释）');
      return;
    }

    // Read temporary draft if any, then prefer server durable annotations.json
    try {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (parsed && typeof parsed === 'object') {
          state.annotations = Object.assign({}, parsed);
        }
      }
    } catch (_e) { /* ignore draft error */ }

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      fetch('/api/annotations')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data === 'object') {
            state.annotations = Object.assign({}, data);
            try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state.annotations)); } catch (_e) {}
            syncDomFromState();
            renderPanelList();
            updateStatus('已同步 annotations.json');
          }
        })
        .catch(() => {
          syncDomFromState();
          renderPanelList();
          updateStatus('本地草稿模式');
        });
    } else {
      syncDomFromState();
      renderPanelList();
      updateStatus('离线预览模式');
    }
  }

  function updateStatus(text) {
    const el = document.getElementById('anno-save-status');
    if (el) el.textContent = text;
  }

  function collectDomModules() {
    const nodes = Array.from(document.querySelectorAll('.annotatable[data-spec-key]'));
    const seen = new Set();
    const list = [];
    nodes.forEach((node) => {
      const key = node.getAttribute('data-spec-key');
      if (!key || seen.has(key)) return;
      seen.add(key);
      const saved = state.annotations[key];
      const title = (saved && saved.title) || node.getAttribute('data-spec-title') || key;
      const note = (saved && saved.note) || node.getAttribute('data-spec-note') || '';
      if (!state.annotations[key]) {
        state.annotations[key] = { title, note };
      }
      list.push({ key, title, note, node });
    });
    return list;
  }

  function syncDomFromState() {
    document.querySelectorAll('.annotatable[data-spec-key]').forEach((node) => {
      const key = node.getAttribute('data-spec-key');
      const item = state.annotations[key];
      if (item) {
        if (typeof item.title === 'string') node.setAttribute('data-spec-title', item.title);
        if (typeof item.note === 'string') node.setAttribute('data-spec-note', item.note);
      }
      node.classList.toggle('anno-selected', state.modeOn && state.selectedKey === key);
    });
  }

  function setAnnotationMode(on) {
    state.modeOn = Boolean(on);
    document.body.classList.toggle('annotation-mode', state.modeOn);
    const cb = document.getElementById('anno-mode-checkbox');
    if (cb) cb.checked = state.modeOn;
    const toggleBtn = document.getElementById('topbar-anno-toggle');
    const toggleLabel = document.getElementById('topbar-anno-label');
    const toggleDot = document.getElementById('topbar-anno-dot');
    if (toggleBtn) toggleBtn.classList.toggle('on', state.modeOn);
    if (toggleLabel) toggleLabel.textContent = state.modeOn ? '注释模式：开' : '注释模式：关';
    if (toggleDot) {
      toggleDot.className = state.modeOn ? 'dot dot-blue' : 'dot dot-gray';
    }
    syncDomFromState();
  }

  function selectModule(key, scrollIntoView) {
    state.selectedKey = state.selectedKey === key ? null : key;
    syncDomFromState();
    renderPanelList();
    if (scrollIntoView && state.selectedKey) {
      const target = document.querySelector(`.annotatable[data-spec-key="${CSS.escape(state.selectedKey)}"]`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function saveModuleAnnotation(key, newTitle, newNote) {
    const cleanTitle = (newTitle || '').trim() || key;
    const cleanNote = (newNote || '').trim();
    state.annotations[key] = { title: cleanTitle, note: cleanNote };
    syncDomFromState();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.annotations));
    } catch (_e) { /* ignore */ }

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      updateStatus('正在保存至 annotations.json...');
      fetch('/api/annotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.annotations)
      })
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(() => {
          updateStatus('已保存 annotations.json · ' + new Date().toLocaleTimeString('zh-CN', { hour12: false }));
          if (window.showAdminToast) window.showAdminToast('注释已写入本地 annotations.json', 'success');
        })
        .catch(() => {
          updateStatus('已暂存草稿（本地写接口不可用）');
          if (window.showAdminToast) window.showAdminToast('已保存到页面状态（离线环境无法写回文件）', 'warn');
        });
    } else {
      updateStatus('已更新离线页面状态');
      if (window.showAdminToast) window.showAdminToast('已更新当前页面注释，可点击导出离线 HTML', 'success');
    }
    renderPanelList();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderPanelList() {
    const listEl = document.getElementById('anno-list');
    const countEl = document.getElementById('anno-count-label');
    if (!listEl) return;
    const modules = collectDomModules();
    if (countEl) countEl.textContent = `当前页可注释模块：${modules.length}`;

    if (modules.length === 0) {
      listEl.innerHTML = '<div class="empty-state" style="padding:20px 8px;"><p>当前视图暂无可注释模块</p></div>';
      return;
    }

    listEl.innerHTML = modules
      .map((m) => {
        const active = state.selectedKey === m.key;
        return `
          <div class="anno-card ${active ? 'active' : ''}" data-anno-card="${escapeHtml(m.key)}">
            <div class="anno-card-head">
              <span class="anno-card-title">${escapeHtml(m.title)}</span>
              <span class="anno-card-key">${escapeHtml(m.key)}</span>
            </div>
            <div class="anno-card-summary">${escapeHtml(m.note || '暂无说明，点击补充产品逻辑注释')}</div>
            ${
              active
                ? `
              <div class="anno-editor-inline">
                <input type="text" class="control-input" data-anno-input-title="${escapeHtml(m.key)}" value="${escapeHtml(m.title)}" placeholder="请输入模块标题">
                <textarea class="control-textarea" data-anno-input-note="${escapeHtml(m.key)}" placeholder="请输入产品逻辑、字段口径、约束条件与联动规则">${escapeHtml(m.note)}</textarea>
                <div class="anno-editor-actions">
                  <button type="button" class="btn btn-secondary btn-sm" data-anno-cancel="${escapeHtml(m.key)}">收起</button>
                  <button type="button" class="btn btn-primary btn-sm" data-anno-save="${escapeHtml(m.key)}">保存注释</button>
                </div>
              </div>
            `
                : ''
            }
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.anno-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.anno-editor-inline')) return;
        const key = card.getAttribute('data-anno-card');
        selectModule(key, true);
      });
    });

    listEl.querySelectorAll('[data-anno-cancel]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.selectedKey = null;
        syncDomFromState();
        renderPanelList();
      });
    });

    listEl.querySelectorAll('[data-anno-save]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-anno-save');
        const titleInput = listEl.querySelector(`[data-anno-input-title="${CSS.escape(key)}"]`);
        const noteInput = listEl.querySelector(`[data-anno-input-note="${CSS.escape(key)}"]`);
        saveModuleAnnotation(key, titleInput ? titleInput.value : '', noteInput ? noteInput.value : '');
      });
    });
  }

  async function exportOfflineHtml() {
    syncDomFromState();
    const btn = document.getElementById('anno-export-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '打包中...';
    }
    try {
      const fetchText = async (path) => {
        const r = await fetch(path);
        if (!r.ok) throw new Error('Fetch failed: ' + path);
        return r.text();
      };

      const [cssText, echartsText, dataText, annoText, appText] = await Promise.all([
        fetchText('css/style.css'),
        fetchText('assets/echarts.min.js'),
        fetchText('js/data.js'),
        fetchText('js/annotations.js'),
        fetchText('js/app.js')
      ]);

      const safeScript = (code) => code.replace(/<\/script>/gi, '<\\/script>');
      const embeddedJson = JSON.stringify(state.annotations, null, 2).replace(/<\/script>/gi, '<\\/script>');

      const cloneDoc = document.documentElement.cloneNode(true);
      // Remove runtime modals/toast content & existing external links/scripts
      cloneDoc.querySelectorAll('link[rel="stylesheet"]').forEach((el) => el.remove());
      cloneDoc.querySelectorAll('script').forEach((el) => el.remove());
      const mainEl = cloneDoc.querySelector('#app-main');
      if (mainEl) mainEl.innerHTML = '';
      const annoListEl = cloneDoc.querySelector('#anno-list');
      if (annoListEl) annoListEl.innerHTML = '';

      const head = cloneDoc.querySelector('head');
      const styleTag = document.createElement('style');
      styleTag.textContent = cssText;
      head.appendChild(styleTag);

      const body = cloneDoc.querySelector('body');
      const embedStateScript = document.createElement('script');
      embedStateScript.textContent = `window.__EMBEDDED_ANNOTATIONS__ = ${embeddedJson};`;
      body.appendChild(embedStateScript);

      [echartsText, dataText, annoText, appText].forEach((code) => {
        const s = document.createElement('script');
        s.textContent = safeScript(code);
        body.appendChild(s);
      });

      const htmlOut = '<!DOCTYPE html>\n' + cloneDoc.outerHTML;
      const blob = new Blob([htmlOut], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meyko-voice-room-admin-offline.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (window.showAdminToast) window.showAdminToast('已导出完整离线 HTML（内嵌最新注释与 ECharts）', 'success');
    } catch (_err) {
      if (window.showAdminToast) window.showAdminToast('离线导出失败，请确认通过本地服务 http://127.0.0.1:4396 打开', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '导出离线 HTML';
      }
    }
  }

  function setupPanelDragAndResize() {
    const panel = document.getElementById('annotation-panel');
    const dragHandle = document.getElementById('anno-drag-handle');
    const resizeHandle = document.getElementById('anno-resize-handle');
    if (!panel || !dragHandle || !resizeHandle) return;

    // Drag panel constrained to viewport
    let dragging = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    dragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      panel.style.right = 'auto';
      panel.style.left = origLeft + 'px';
      panel.style.top = origTop + 'px';
      e.preventDefault();
    });

    // Resize width from left handle
    let resizing = false;
    let rStartX = 0, rOrigW = 0, rOrigLeft = 0;
    resizeHandle.addEventListener('mousedown', (e) => {
      resizing = true;
      const rect = panel.getBoundingClientRect();
      rStartX = e.clientX;
      rOrigW = rect.width;
      rOrigLeft = rect.left;
      panel.style.right = 'auto';
      panel.style.left = rOrigLeft + 'px';
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (dragging) {
        const rect = panel.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - 60);
        const nextLeft = Math.min(maxLeft, Math.max(8, origLeft + (e.clientX - startX)));
        const nextTop = Math.min(maxTop, Math.max(8, origTop + (e.clientY - startY)));
        panel.style.left = nextLeft + 'px';
        panel.style.top = nextTop + 'px';
      } else if (resizing) {
        const dx = rStartX - e.clientX;
        const nextW = Math.min(560, Math.max(280, rOrigW + dx));
        const deltaApplied = nextW - rOrigW;
        const nextLeft = Math.max(8, rOrigLeft - deltaApplied);
        panel.style.width = nextW + 'px';
        panel.style.left = nextLeft + 'px';
      }
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
      resizing = false;
    });
  }

  function setupGlobalIntercept() {
    // Capture-phase intercept: when Annotation Mode is ON, selecting an .annotatable module
    // blocks original clicks/navigation and opens its spec card in the editor instead.
    document.addEventListener(
      'click',
      (e) => {
        if (!state.modeOn) return;
        if (e.target.closest('#annotation-panel')) return;
        if (e.target.closest('#topbar-anno-toggle')) return;
        const mod = e.target.closest('.annotatable[data-spec-key]');
        if (!mod) return;
        e.preventDefault();
        e.stopPropagation();
        const key = mod.getAttribute('data-spec-key');
        if (state.selectedKey !== key) {
          state.selectedKey = key;
        }
        syncDomFromState();
        renderPanelList();
        const panel = document.getElementById('annotation-panel');
        if (panel && panel.classList.contains('minimized')) {
          panel.classList.remove('minimized');
          const minBtn = document.getElementById('anno-minimize-btn');
          if (minBtn) minBtn.textContent = '收起';
        }
      },
      true
    );
  }

  function init() {
    setupPanelDragAndResize();
    setupGlobalIntercept();

    const cb = document.getElementById('anno-mode-checkbox');
    if (cb) {
      cb.addEventListener('change', () => setAnnotationMode(cb.checked));
    }
    const topToggle = document.getElementById('topbar-anno-toggle');
    if (topToggle) {
      topToggle.addEventListener('click', () => setAnnotationMode(!state.modeOn));
    }
    const minBtn = document.getElementById('anno-minimize-btn');
    if (minBtn) {
      minBtn.addEventListener('click', () => {
        const panel = document.getElementById('annotation-panel');
        if (!panel) return;
        const isMin = panel.classList.toggle('minimized');
        minBtn.textContent = isMin ? '展开' : '收起';
      });
    }
    const exportBtn = document.getElementById('anno-export-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', exportOfflineHtml);
    }

    setAnnotationMode(true);
    loadInitialAnnotations();
  }

  window.AnnotationEditor = {
    init,
    refresh() {
      syncDomFromState();
      renderPanelList();
    },
    setMode: setAnnotationMode,
    exportOfflineHtml
  };
})();
