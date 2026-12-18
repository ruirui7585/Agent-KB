/* Prototype Annotation Editor (Movable, Resizable, Durable Local Persistence & Offline Export) */
(function (global) {
  'use strict';

  const DRAFT_STORAGE_KEY = 'meyko_store_console_anno_draft_v1';
  const MODULE_ORDER = [
    'gp-dashboard-flow',
    'gp-one-time-list',
    'gp-product-editor',
    'gp-order-management',
    'gp-rtdn-setup',
    'gp-promo-codes',
    'gp-license-testing',
    'asc-iap-list',
    'asc-iap-detail',
    'asc-order-lookup',
    'asc-server-notifications',
    'asc-version-attach',
    'asc-integrations-sandbox',
    'asc-business-agreements',
    'prd-mapping-matrix'
  ];

  const annotationState = {};
  global.annotationState = annotationState;

  let annotationMode = true; // Default Annotation Mode: ON
  let selectedKey = null;
  let panelDragged = false;

  const panel = document.getElementById('annotationPanel');
  const dragHandle = document.getElementById('annoDragHandle');
  const collapseBtn = document.getElementById('annoCollapseBtn');
  const togglePanelTopBtn = document.getElementById('toggleAnnoPanelBtn');
  const simModeQuickBtn = document.getElementById('simModeQuickBtn');
  const modeToggleBtn = document.getElementById('annoModeToggleBtn');
  const modeDescEl = document.getElementById('annoModeDesc');
  const listEl = document.getElementById('annoModuleList');
  const selectedKeyEl = document.getElementById('annoSelectedKey');
  const titleInput = document.getElementById('annoTitleInput');
  const noteInput = document.getElementById('annoNoteInput');
  const saveBtn = document.getElementById('annoSaveBtn');
  const exportBtn = document.getElementById('annoExportBtn');
  const statusEl = document.getElementById('annoPersistStatus');

  function updateDockedClass() {
    const collapsed = panel && panel.classList.contains('collapsed');
    document.body.classList.toggle('anno-panel-docked', !collapsed && !panelDragged);
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function mergeState(source) {
    if (!source || typeof source !== 'object') return;
    Object.keys(source).forEach((key) => {
      const entry = source[key];
      if (entry && typeof entry === 'object') {
        annotationState[key] = {
          title: typeof entry.title === 'string' ? entry.title : (annotationState[key]?.title || key),
          note: typeof entry.note === 'string' ? entry.note : (annotationState[key]?.note || '')
        };
      }
    });
  }

  function harvestDomDefaults() {
    document.querySelectorAll('.annotatable[data-spec-key]').forEach((el) => {
      const key = el.getAttribute('data-spec-key');
      if (!key) return;
      if (!annotationState[key]) {
        annotationState[key] = {
          title: el.getAttribute('data-spec-title') || key,
          note: el.getAttribute('data-spec-note') || ''
        };
      }
    });
  }

  function syncDom() {
    harvestDomDefaults();
    document.querySelectorAll('.annotatable[data-spec-key]').forEach((el) => {
      const key = el.getAttribute('data-spec-key');
      const data = annotationState[key];
      if (data) {
        el.setAttribute('data-spec-title', data.title);
        el.setAttribute('data-spec-note', data.note);
      }
      el.classList.toggle('anno-selected', Boolean(annotationMode && key === selectedKey));
    });
    renderModuleList();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderModuleList() {
    if (!listEl) return;
    const keys = Array.from(new Set([...MODULE_ORDER, ...Object.keys(annotationState)]));
    listEl.innerHTML = keys
      .filter((k) => annotationState[k])
      .map((k) => {
        const active = k === selectedKey ? 'active' : '';
        const title = annotationState[k].title || k;
        return `<button type="button" class="anno-list-item ${active}" data-anno-jump="${k}">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(title)}</span>
        </button>`;
      })
      .join('');

    listEl.querySelectorAll('[data-anno-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-anno-jump');
        if (global.MEYKO_CONSOLE && typeof global.MEYKO_CONSOLE.navigateToModule === 'function') {
          global.MEYKO_CONSOLE.navigateToModule(key);
        }
        selectModule(key);
      });
    });
  }

  function selectModule(key) {
    if (!key) return;
    selectedKey = key;
    const entry = annotationState[key] || { title: key, note: '' };
    annotationState[key] = entry;
    if (selectedKeyEl) selectedKeyEl.textContent = key;
    if (titleInput) titleInput.value = entry.title;
    if (noteInput) noteInput.value = entry.note;
    syncDom();
  }

  function setAnnotationMode(enabled) {
    annotationMode = Boolean(enabled);
    document.body.classList.toggle('annotation-mode', annotationMode);
    if (modeToggleBtn) {
      modeToggleBtn.classList.toggle('on', annotationMode);
      modeToggleBtn.classList.toggle('off', !annotationMode);
      modeToggleBtn.textContent = annotationMode ? '注释模式：开' : '注释模式：关';
    }
    if (simModeQuickBtn) {
      simModeQuickBtn.classList.toggle('active', annotationMode);
      simModeQuickBtn.textContent = annotationMode ? '模式：注释（点此切为操作模式）' : '模式：交互操作（可输入 SKU/订单号）';
    }
    if (modeDescEl) {
      modeDescEl.innerHTML = annotationMode
        ? '当前为<strong>注释模式</strong>（拦截原点击）。点右侧按钮或顶栏切为<strong>操作模式</strong>即可输入 SKU、查订单号与体验全部表单。'
        : '当前为<strong>交互操作模式</strong>：可自由输入 SKU、生成/查询 GPA 与 Apple 订单号、试算抽成与演练退款。';
    }
    syncDom();
  }

  function handleCaptureClick(e) {
    if (!annotationMode) return;
    if (panel && panel.contains(e.target)) return;
    const simBar = document.getElementById('simBar');
    if (simBar && simBar.contains(e.target)) return;

    const targetModule = e.target.closest('.annotatable[data-spec-key]');
    if (!targetModule) return;

    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();

    const key = targetModule.getAttribute('data-spec-key');
    selectModule(key);
    if (panel && panel.classList.contains('collapsed')) {
      panel.classList.remove('collapsed');
      if (collapseBtn) collapseBtn.textContent = '收起';
      updateDockedClass();
    }
    if (global.MEYKO_CONSOLE) {
      global.MEYKO_CONSOLE.showToast('注释模式已选中该模块；如需输入 SKU / 查订单号，点顶栏或右侧「注释模式：关」即可操作');
    }
  }

  function saveDraftToLocalStorage() {
    if (!selectedKey) return;
    try {
      const drafts = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || '{}');
      drafts[selectedKey] = { title: titleInput.value, note: noteInput.value };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
      setStatus('草稿已暂存（点击保存持久化至 annotations.json）');
    } catch (_e) { /* ignore */ }
  }

  function clearDraftFromLocalStorage(key) {
    try {
      const drafts = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || '{}');
      delete drafts[key];
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
    } catch (_e) { /* ignore */ }
  }

  async function saveCurrentAnnotation() {
    if (!selectedKey) {
      if (global.MEYKO_CONSOLE) global.MEYKO_CONSOLE.showToast('请先选中一个可注释模块');
      return;
    }
    annotationState[selectedKey] = {
      title: titleInput.value.trim() || selectedKey,
      note: noteInput.value
    };
    syncDom();
    clearDraftFromLocalStorage(selectedKey);

    const embeddedEl = document.getElementById('embedded-annotations');
    if (embeddedEl) embeddedEl.textContent = JSON.stringify(annotationState, null, 2);

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      setStatus('正在写入 annotations.json...');
      try {
        const resp = await fetch('/api/annotations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(annotationState)
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        setStatus(`已保存至 annotations.json (${new Date().toLocaleTimeString()})`);
        if (global.MEYKO_CONSOLE) global.MEYKO_CONSOLE.showToast('注释已保存至本地 annotations.json');
      } catch (_err) {
        setStatus('本地接口不可用（已更新 DOM，可导出离线 HTML）');
      }
    } else {
      setStatus('离线模式：已更新 DOM');
    }
  }

  async function loadPersistedAnnotations() {
    try {
      const emb = document.getElementById('embedded-annotations');
      if (emb && emb.textContent.trim()) mergeState(JSON.parse(emb.textContent));
    } catch (_e) { /* ignore */ }

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const resp = await fetch('/api/annotations', { cache: 'no-store' });
        if (resp.ok) {
          mergeState(await resp.json());
          setStatus('已从 annotations.json 加载');
        }
      } catch (_e) {
        setStatus('使用内嵌注释');
      }
    } else {
      setStatus('离线单文件模式');
    }

    harvestDomDefaults();
    syncDom();
    selectModule('gp-one-time-list');
  }

  async function exportOfflineHtml() {
    if (selectedKey && titleInput && noteInput) {
      annotationState[selectedKey] = { title: titleInput.value.trim() || selectedKey, note: noteInput.value };
      syncDom();
    }
    setStatus('正在打包离线 HTML...');
    async function tryFetch(path, fallbackSelector) {
      try {
        const r = await fetch(path, { cache: 'no-store' });
        if (r.ok) return await r.text();
      } catch (_e) { /* ignore */ }
      const el = fallbackSelector ? document.querySelector(fallbackSelector) : null;
      return el ? el.textContent : '';
    }
    const cssText = await tryFetch('css/style.css', 'style[data-inline-export="css"]');
    const dataJs = await tryFetch('js/data.js', 'script[data-inline-export="data"]');
    const appJs = await tryFetch('js/app.js', 'script[data-inline-export="app"]');
    const annoJs = await tryFetch('js/annotations.js', 'script[data-inline-export="annotations"]');

    const cloneDoc = document.documentElement.cloneNode(true);
    const cloneModal = cloneDoc.querySelector('#modalBackdrop');
    if (cloneModal) cloneModal.classList.remove('open');
    const cloneToast = cloneDoc.querySelector('#toastEl');
    if (cloneToast) cloneToast.classList.remove('show');
    cloneDoc.querySelectorAll('.annotatable[data-spec-key]').forEach((el) => {
      const k = el.getAttribute('data-spec-key');
      if (annotationState[k]) {
        el.setAttribute('data-spec-title', annotationState[k].title);
        el.setAttribute('data-spec-note', annotationState[k].note);
      }
    });
    const cloneEmbed = cloneDoc.querySelector('#embedded-annotations');
    if (cloneEmbed) cloneEmbed.textContent = JSON.stringify(annotationState, null, 2);

    const linkEl = cloneDoc.querySelector('link[href="css/style.css"]');
    if (linkEl && cssText) {
      const styleTag = document.createElement('style');
      styleTag.setAttribute('data-inline-export', 'css');
      styleTag.textContent = cssText;
      linkEl.replaceWith(styleTag);
    }
    [
      { sel: 'script[src="js/data.js"]', code: dataJs, tag: 'data' },
      { sel: 'script[src="js/app.js"]', code: appJs, tag: 'app' },
      { sel: 'script[src="js/annotations.js"]', code: annoJs, tag: 'annotations' }
    ].forEach(({ sel, code, tag }) => {
      const sEl = cloneDoc.querySelector(sel);
      if (sEl && code) {
        const inlineScript = document.createElement('script');
        inlineScript.setAttribute('data-inline-export', tag);
        inlineScript.textContent = code.replace(/<\/script>/gi, '<\\/script>');
        sEl.replaceWith(inlineScript);
      }
    });

    const fullHtml = '<!DOCTYPE html>\n' + cloneDoc.outerHTML;
    const filename = `meyko-store-console-mock-annotated-${new Date().toISOString().slice(0, 10)}.html`;
    if (global.MEYKO_CONSOLE) {
      global.MEYKO_CONSOLE.downloadTextFile(filename, fullHtml, 'text/html;charset=utf-8');
      global.MEYKO_CONSOLE.showToast(`已导出离线 HTML：${filename}`);
    }
    setStatus(`已导出 ${filename}`);
  }

  function initDragging() {
    if (!panel || !dragHandle) return;
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;
    dragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      panelDragged = true;
      updateDockedClass();
      const rect = panel.getBoundingClientRect();
      panel.style.right = 'auto';
      panel.style.left = rect.left + 'px';
      panel.style.top = rect.top + 'px';
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
      const maxY = Math.max(42, window.innerHeight - 48);
      panel.style.left = Math.min(Math.max(0, e.clientX - offsetX), maxX) + 'px';
      panel.style.top = Math.min(Math.max(42, e.clientY - offsetY), maxY) + 'px';
    });
    window.addEventListener('mouseup', () => { dragging = false; });
  }

  function init() {
    document.addEventListener('click', handleCaptureClick, true);
    initDragging();

    if (modeToggleBtn) modeToggleBtn.addEventListener('click', () => setAnnotationMode(!annotationMode));
    if (simModeQuickBtn) simModeQuickBtn.addEventListener('click', () => setAnnotationMode(!annotationMode));

    const toggleCollapse = () => {
      const collapsed = panel.classList.toggle('collapsed');
      if (collapseBtn) collapseBtn.textContent = collapsed ? '展开' : '收起';
      if (togglePanelTopBtn) togglePanelTopBtn.classList.toggle('active', !collapsed);
      updateDockedClass();
    };
    if (collapseBtn) collapseBtn.addEventListener('click', toggleCollapse);
    if (togglePanelTopBtn) togglePanelTopBtn.addEventListener('click', toggleCollapse);

    if (titleInput) titleInput.addEventListener('input', saveDraftToLocalStorage);
    if (noteInput) noteInput.addEventListener('input', saveDraftToLocalStorage);
    if (saveBtn) saveBtn.addEventListener('click', saveCurrentAnnotation);
    if (exportBtn) exportBtn.addEventListener('click', exportOfflineHtml);

    setAnnotationMode(true);
    updateDockedClass();
    loadPersistedAnnotations();
  }

  global.MEYKO_ANNOTATIONS = {
    annotationState,
    syncDom,
    selectModule,
    setAnnotationMode,
    saveCurrentAnnotation,
    exportOfflineHtml
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
