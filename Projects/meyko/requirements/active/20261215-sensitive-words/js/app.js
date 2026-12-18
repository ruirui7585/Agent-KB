/* Meyko MVP Admin — Sensitive Words Slim Multi-Region Prototype */
(function () {
  'use strict';

  const DATA = window.MEYKO_SW_DATA;
  const TODAY_PREFIX = '2026-12-18';
  const DEFAULT_LOG_START = '2026-12-12T00:00';
  const DEFAULT_LOG_END = '2026-12-18T23:59';
  const MAX_IMPORT_ROWS = 2000;

  const state = {
    activeTab: 'words',
    regions: DATA.REGIONS.map(r => ({ ...r })),
    words: DATA.INITIAL_WORDS.map(w => ({ ...w, regions: [...w.regions] })),
    logs: DATA.INITIAL_LOGS.map(l => ({
      ...l,
      effectiveRegions: [...l.effectiveRegions],
      matchedWordIds: [...l.matchedWordIds],
      matchedWords: (l.matchedWords || []).map(mw => ({ ...mw, regions: [...(mw.regions || ['GLOBAL'])] }))
    })),
    nextWordSeq: 10020,

    // Tab 1 state
    wordFilters: { keyword: '', region: '', status: '' },
    wordSortDir: 'desc',
    wordPage: 1,
    wordPageSize: 10,
    selectedWordIds: new Set(),

    // Tab 2 state
    logFilters: { region: '', uid: '', word: '', start: DEFAULT_LOG_START, end: DEFAULT_LOG_END },
    logPage: 1,
    logPageSize: 10,

    // Modals / Drawers state
    editingWordId: null,
    pendingConfirmAction: null,
    importRows: [],
    importEvaluated: [],
    activeLogId: null
  };

  /* =========================================================================
     Helpers & Region Utilities
     ========================================================================= */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nowTimestamp() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${TODAY_PREFIX} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function sceneLabel(key) {
    return DATA.SCENE_LABELS[key] || key;
  }

  function getRegionMeta(code) {
    if (code === 'GLOBAL') return { code: 'GLOBAL', name: '全站通用', status: 'enabled' };
    return state.regions.find(r => r.code === code) || { code, name: code, status: 'disabled' };
  }

  function getEnabledRegionCodes() {
    return state.regions.filter(r => r.status === 'enabled').map(r => r.code);
  }

  function isWordAllRegionsDisabled(word) {
    if (word.regions.includes('GLOBAL')) return false;
    return word.regions.every(code => getRegionMeta(code).status !== 'enabled');
  }

  function renderRegionBadges(regions) {
    if (regions.includes('GLOBAL')) {
      return '<span class="pill pill-teal">全站通用</span>';
    }
    return regions
      .map(code => {
        const meta = getRegionMeta(code);
        if (meta.status !== 'enabled') {
          return `<span class="pill pill-gray">${escHtml(meta.name)}(停用)</span>`;
        }
        const cls = code === 'ID_REGION' ? 'pill-orange' : 'pill-blue';
        return `<span class="pill ${cls}">${escHtml(meta.name)}</span>`;
      })
      .join('');
  }

  function isCrossRegionEvent(scene, userRegion, targetRegion) {
    if (scene !== 'public_chat' && scene !== 'private_chat') return false;
    return Boolean(userRegion && targetRegion && userRegion !== targetRegion);
  }

  function regionsOverlap(regsA, regsB) {
    if (regsA.includes('GLOBAL') || regsB.includes('GLOBAL')) return true;
    return regsA.some(r => regsB.includes(r));
  }

  function showToast(msg, type = 'info') {
    const stack = $('#toast-stack');
    const el = document.createElement('div');
    el.className = `toast-item ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 200);
    }, 2200);
  }

  /* =========================================================================
     LTR Normalization & Highlight Engine (Used for dedup & log highlighting)
     ========================================================================= */
  const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/;
  const PUNCT_NOISE_RE = /[.\-_*~`'"+/\\|!@#$%^&()[\]{}:;,?<>]/;
  const SPACE_RE = /\s/;

  function normalizeWithMap(raw) {
    const chars = [];
    const rawIdx = [];
    for (let i = 0; i < raw.length; i++) {
      if (ZERO_WIDTH_RE.test(raw[i])) continue;
      const folded = raw[i].normalize('NFKC').toLowerCase();
      for (let j = 0; j < folded.length; j++) {
        chars.push(folded[j]);
        rawIdx.push(i);
      }
    }
    return { text: chars.join(''), map: rawIdx };
  }

  function normalizeSimple(raw) {
    return normalizeWithMap(String(raw || '').trim()).text;
  }

  function stripPunctOnlyWithMap(normObj) {
    const chars = [];
    const rawIdx = [];
    for (let i = 0; i < normObj.text.length; i++) {
      const ch = normObj.text[i];
      if (!PUNCT_NOISE_RE.test(ch)) {
        chars.push(ch);
        rawIdx.push(normObj.map[i]);
      }
    }
    return { text: chars.join(''), map: rawIdx };
  }

  function collapseSingleCharSpacesWithMap(punctObj) {
    const tokens = [];
    let i = 0;
    const txt = punctObj.text;
    while (i < txt.length) {
      if (SPACE_RE.test(txt[i])) {
        const start = i;
        while (i < txt.length && SPACE_RE.test(txt[i])) i++;
        tokens.push({ type: 'space', start, end: i });
      } else {
        const start = i;
        while (i < txt.length && !SPACE_RE.test(txt[i])) i++;
        tokens.push({ type: 'word', start, end: i, len: i - start });
      }
    }

    const chars = [];
    const rawIdx = [];
    for (let t = 0; t < tokens.length; t++) {
      const tok = tokens[t];
      if (tok.type === 'space') {
        const prev = tokens[t - 1];
        const next = tokens[t + 1];
        if (prev && next && prev.type === 'word' && next.type === 'word' && prev.len === 1 && next.len === 1) {
          continue;
        }
        chars.push(' ');
        rawIdx.push(punctObj.map[tok.start]);
      } else {
        for (let k = tok.start; k < tok.end; k++) {
          chars.push(txt[k]);
          rawIdx.push(punctObj.map[k]);
        }
      }
    }
    return { text: chars.join(''), map: rawIdx };
  }

  function stripAllNoiseWithMap(normObj) {
    const chars = [];
    const rawIdx = [];
    for (let i = 0; i < normObj.text.length; i++) {
      const ch = normObj.text[i];
      if (!PUNCT_NOISE_RE.test(ch) && !SPACE_RE.test(ch)) {
        chars.push(ch);
        rawIdx.push(normObj.map[i]);
      }
    }
    return { text: chars.join(''), map: rawIdx };
  }

  function mergeRanges(ranges) {
    if (!ranges.length) return [];
    const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
    const out = [sorted[0].slice()];
    for (let i = 1; i < sorted.length; i++) {
      const prev = out[out.length - 1];
      if (sorted[i][0] <= prev[1]) prev[1] = Math.max(prev[1], sorted[i][1]);
      else out.push(sorted[i].slice());
    }
    return out;
  }

  function findHighlightRanges(rawText, candidateWords) {
    const norm = normalizeWithMap(rawText);
    const singleRun = collapseSingleCharSpacesWithMap(stripPunctOnlyWithMap(norm));
    const compact = stripAllNoiseWithMap(norm);
    const ranges = [];

    for (const w of candidateWords) {
      const wNorm = normalizeSimple(w.word);
      if (!wNorm) continue;

      let pos = 0;
      while ((pos = norm.text.indexOf(wNorm, pos)) !== -1) {
        ranges.push([norm.map[pos], norm.map[pos + wNorm.length - 1] + 1]);
        pos += wNorm.length;
      }
      const wNoPunct = stripPunctOnlyWithMap({ text: wNorm, map: [] }).text;
      const wCompact = stripAllNoiseWithMap({ text: wNorm, map: [] }).text;
      if (wNoPunct.length >= 3) {
        let ppos = 0;
        while ((ppos = singleRun.text.indexOf(wNoPunct, ppos)) !== -1) {
          ranges.push([singleRun.map[ppos], singleRun.map[ppos + wNoPunct.length - 1] + 1]);
          ppos += wNoPunct.length;
        }
      }
      if (wCompact.length >= 5) {
        let cpos = 0;
        while ((cpos = compact.text.indexOf(wCompact, cpos)) !== -1) {
          ranges.push([compact.map[cpos], compact.map[cpos + wCompact.length - 1] + 1]);
          cpos += wCompact.length;
        }
      }
    }
    return mergeRanges(ranges);
  }

  function highlightRawText(rawText, ranges) {
    if (!ranges.length) return escHtml(rawText);
    let html = '';
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start > cursor) html += escHtml(rawText.slice(cursor, start));
      html += `<mark class="hit-mark">${escHtml(rawText.slice(start, end))}</mark>`;
      cursor = end;
    }
    if (cursor < rawText.length) html += escHtml(rawText.slice(cursor));
    return html;
  }

  function wordsConflict(wordA, regsA, wordB, regsB) {
    return regionsOverlap(regsA, regsB) && normalizeSimple(wordA) === normalizeSimple(wordB);
  }

  function findFirstConflict(wordText, regions, excludeId = null) {
    return state.words.find(w => !(excludeId && w.id === excludeId) && wordsConflict(w.word, w.regions, wordText, regions)) || null;
  }

  const BASE_TZ_OFFSET_HOURS = 7; // Global baseline UTC+7 for log sorting, filtering & today badge

  function tzToIsoOffset(tz) {
    const m = String(tz || 'UTC+7').match(/^UTC([+-])(\d{1,2})(?::?(\d{2}))?$/i);
    if (!m) return '+07:00';
    return `${m[1]}${m[2].padStart(2, '0')}:${(m[3] || '00').padStart(2, '0')}`;
  }

  function parseLogEpochMs(hitTime, tz) {
    return Date.parse(`${String(hitTime).replace(' ', 'T')}${tzToIsoOffset(tz)}`);
  }

  function parseFilterEpochMs(dtLocal, isEnd) {
    const suffix = isEnd ? ':59' : ':00';
    return Date.parse(`${dtLocal}${suffix}+07:00`);
  }

  function epochToBaseDatePrefix(ms) {
    const shifted = new Date(ms + BASE_TZ_OFFSET_HOURS * 3600 * 1000);
    return shifted.toISOString().slice(0, 10);
  }

  /* =========================================================================
     Header Badges
     ========================================================================= */
  function updateHeaderBadges() {
    $('#words-enabled-badge').textContent = state.words.filter(w => w.status === 'enabled' && !isWordAllRegionsDisabled(w)).length;
    $('#logs-today-badge').textContent = state.logs.filter(
      l => epochToBaseDatePrefix(parseLogEpochMs(l.hitTime, l.timezone)) === TODAY_PREFIX
    ).length;
  }

  /* =========================================================================
     ADM01: Tab 1 Sensitive Words Table
     ========================================================================= */
  function getFilteredWords() {
    const f = state.wordFilters;
    const kw = f.keyword.trim().toLowerCase();
    const dir = state.wordSortDir === 'asc' ? 1 : -1;
    return state.words
      .filter(w => {
        if (kw && !w.word.toLowerCase().includes(kw) && !w.id.toLowerCase().includes(kw)) return false;
        if (f.region) {
          if (f.region === 'GLOBAL') {
            if (!w.regions.includes('GLOBAL')) return false;
          } else if (!w.regions.includes('GLOBAL') && !w.regions.includes(f.region)) {
            return false;
          }
        }
        if (f.status === 'enabled' && (w.status !== 'enabled' || isWordAllRegionsDisabled(w))) return false;
        if (f.status === 'disabled' && w.status === 'enabled' && !isWordAllRegionsDisabled(w)) return false;
        return true;
      })
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt) * dir);
  }

  function renderWordsTable() {
    const filtered = getFilteredWords();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.wordPageSize));
    if (state.wordPage > totalPages) state.wordPage = totalPages;

    const start = (state.wordPage - 1) * state.wordPageSize;
    const rows = filtered.slice(start, start + state.wordPageSize);
    $('#words-page-info').textContent = `共 ${total} 条，第 ${state.wordPage} / ${totalPages} 页`;

    const tbody = $('#words-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">暂无数据</div></td></tr>';
    } else {
      tbody.innerHTML = rows
        .map(w => {
          const checked = state.selectedWordIds.has(w.id) ? 'checked' : '';
          const regDisabled = isWordAllRegionsDisabled(w);
          return `
            <tr class="${w.status === 'disabled' || regDisabled ? 'is-disabled' : ''}">
              <td><input type="checkbox" class="word-row-check" data-id="${w.id}" ${checked} aria-label="选择 ${escHtml(w.word)}"></td>
              <td class="mono">${escHtml(w.id)}</td>
              <td><span class="word-text">${escHtml(w.word)}</span></td>
              <td><div class="region-tags">${renderRegionBadges(w.regions)}</div></td>
              <td>
                ${
                  regDisabled
                    ? '<span class="pill pill-gray">大区已停用</span>'
                    : `<label class="switch-wrap">
                         <input type="checkbox" class="switch-input word-status-toggle" data-id="${w.id}" ${w.status === 'enabled' ? 'checked' : ''}>
                         <span class="switch-track"></span>
                         <span class="switch-label">${w.status === 'enabled' ? '启用' : '停用'}</span>
                       </label>`
                }
              </td>
              <td>
                <div class="operator-time-cell">
                  <span class="operator-time-name">${escHtml(w.operator)}</span>
                  <span class="operator-time-ts">${escHtml(w.updatedAt.slice(5))}</span>
                </div>
              </td>
              <td>
                <div class="action-group">
                  <button type="button" class="link-btn" data-edit-word="${w.id}">编辑</button>
                  <span class="action-divider"></span>
                  <button type="button" class="link-btn danger" data-delete-word="${w.id}">删除</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    const pageIds = rows.map(r => r.id);
    $('#words-check-all').checked = pageIds.length > 0 && pageIds.every(id => state.selectedWordIds.has(id));
    $('#words-selected-count').textContent = state.selectedWordIds.size;
    $('#words-batch-bar').classList.toggle('visible', state.selectedWordIds.size > 0);

    const sortBtn = $('#sort-updatedAt');
    $('.up', sortBtn).classList.toggle('active', state.wordSortDir === 'asc');
    $('.down', sortBtn).classList.toggle('active', state.wordSortDir === 'desc');

    renderPagination('#words-pagination', state.wordPage, totalPages, p => {
      state.wordPage = p;
      renderWordsTable();
    });
    updateHeaderBadges();
  }

  /* =========================================================================
     ADM02: Tab 2 Intercept Logs Table
     ========================================================================= */
  function validateLogDateRange() {
    let startVal = $('#lf-start').value;
    let endVal = $('#lf-end').value;
    const box = $('#lf-date-box');
    const errEl = $('#logs-filter-error');
    box.classList.remove('is-invalid');
    errEl.classList.remove('visible');
    errEl.textContent = '';

    if (!startVal && !endVal) {
      startVal = DEFAULT_LOG_START;
      endVal = DEFAULT_LOG_END;
      $('#lf-start').value = startVal;
      $('#lf-end').value = endVal;
    } else if (!startVal || !endVal) {
      box.classList.add('is-invalid');
      errEl.textContent = '请同时选择开始和结束时间';
      errEl.classList.add('visible');
      return false;
    }

    const sMs = parseFilterEpochMs(startVal, false);
    const eMs = parseFilterEpochMs(endVal, true);
    if (sMs > eMs) {
      box.classList.add('is-invalid');
      errEl.textContent = '开始时间不能晚于结束时间';
      errEl.classList.add('visible');
      return false;
    }
    if ((eMs - sMs) / (1000 * 60 * 60 * 24) > 90) {
      box.classList.add('is-invalid');
      errEl.textContent = '单次查询时间跨度最长不超过 90 天';
      errEl.classList.add('visible');
      return false;
    }
    return true;
  }

  function getFilteredLogs() {
    const f = state.logFilters;
    const uidQ = f.uid.trim();
    const wordQ = f.word.trim().toLowerCase();
    const startMs = f.start ? parseFilterEpochMs(f.start, false) : -Infinity;
    const endMs = f.end ? parseFilterEpochMs(f.end, true) : Infinity;

    return state.logs
      .filter(l => {
        if (f.region) {
          if (f.region === 'CROSS') {
            if (!isCrossRegionEvent(l.scene, l.userRegion, l.targetRegion)) return false;
          } else if (l.userRegion !== f.region && l.targetRegion !== f.region) {
            return false;
          }
        }
        if (uidQ && !l.uid.includes(uidQ)) return false;
        const logMs = parseLogEpochMs(l.hitTime, l.timezone);
        if (logMs < startMs || logMs > endMs) return false;
        if (wordQ && !(l.matchedWords || []).some(w => w.word.toLowerCase().includes(wordQ))) return false;
        return true;
      })
      .sort((a, b) => parseLogEpochMs(b.hitTime, b.timezone) - parseLogEpochMs(a.hitTime, a.timezone));
  }

  function getLiveWordState(wordId) {
    const live = state.words.find(w => w.id === wordId);
    if (!live) return 'deleted';
    if (isWordAllRegionsDisabled(live)) return 'region_disabled';
    return live.status;
  }

  function renderLogsTable() {
    const filtered = getFilteredLogs();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.logPageSize));
    if (state.logPage > totalPages) state.logPage = totalPages;

    const start = (state.logPage - 1) * state.logPageSize;
    const rows = filtered.slice(start, start + state.logPageSize);
    $('#logs-page-info').textContent = `共 ${total} 条，第 ${state.logPage} / ${totalPages} 页`;

    const tbody = $('#logs-tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">暂无数据</div></td></tr>';
    } else {
      tbody.innerHTML = rows
        .map(l => {
          const snaps = l.matchedWords || [];
          const highlighted = highlightRawText(l.rawText, findHighlightRanges(l.rawText, snaps));
          const isCross = isCrossRegionEvent(l.scene, l.userRegion, l.targetRegion);
          const showTargetRegion = l.scene !== 'nickname' && l.scene !== 'bio';

          const wordPills = snaps
            .map(w => {
              const liveSt = getLiveWordState(w.id);
              const pillCls = liveSt === 'enabled' ? 'pill-red' : 'pill-gray';
              const suffix =
                liveSt === 'disabled' ? '（已停用）' : liveSt === 'region_disabled' ? '（大区停用）' : liveSt === 'deleted' ? '（已删）' : '';
              return `<span class="pill ${pillCls}">${escHtml(w.word)}${suffix}</span>`;
            })
            .join(' ');

          const firstEnabled = snaps.find(w => getLiveWordState(w.id) === 'enabled');
          const allDeleted = snaps.length > 0 && snaps.every(w => getLiveWordState(w.id) === 'deleted');
          const disableLabel = firstEnabled ? '停用该词' : allDeleted ? '词条已删' : '已停用';

          return `
            <tr>
              <td>
                <div class="operator-time-cell">
                  <span class="cell-time">${escHtml(l.hitTime)}</span>
                  <span class="tz-tag">${escHtml(l.timezone || 'UTC+7')}</span>
                </div>
              </td>
              <td>
                <div class="user-cell">
                  <button type="button" class="uid-link" data-related-device="${escHtml(l.deviceId)}" data-related-uid="${escHtml(l.uid)}">${escHtml(l.uid)}</button>
                  <span class="user-nick" title="${escHtml(l.nickname)}">${escHtml(l.nickname)}</span>
                  <div class="region-sub-row">
                    ${renderRegionBadges([l.userRegion])}
                  </div>
                </div>
              </td>
              <td>
                <div class="scene-room-cell">
                  <div class="region-sub-row">
                    <span class="pill pill-gray">${escHtml(sceneLabel(l.scene))}</span>
                    ${isCross ? '<span class="pill pill-red">跨区</span>' : ''}
                  </div>
                  ${
                    showTargetRegion || l.roomId
                      ? `<div class="region-sub-row">
                           ${showTargetRegion ? renderRegionBadges([l.targetRegion]) : ''}
                           ${l.roomId ? `<span class="room-id-sub">${escHtml(l.roomId)}</span>` : ''}
                         </div>`
                      : ''
                  }
                </div>
              </td>
              <td><div class="raw-preview">${highlighted}</div></td>
              <td><div class="scene-tags">${wordPills}</div></td>
              <td>
                <div class="action-group">
                  <button type="button" class="link-btn" data-view-log="${l.logId}">详情</button>
                  <span class="action-divider"></span>
                  <button type="button" class="link-btn warn" data-quick-disable="${firstEnabled ? firstEnabled.id : ''}" ${firstEnabled ? '' : 'disabled'}>${disableLabel}</button>
                  <span class="action-divider"></span>
                  <button type="button" class="link-btn" data-related-device="${escHtml(l.deviceId)}" data-related-uid="${escHtml(l.uid)}">查关联号</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    renderPagination('#logs-pagination', state.logPage, totalPages, p => {
      state.logPage = p;
      renderLogsTable();
    });
    updateHeaderBadges();
  }

  function renderPagination(containerSel, current, totalPages, onPage) {
    const el = $(containerSel);
    const btns = [`<button type="button" class="page-btn" data-p="${current - 1}" ${current <= 1 ? 'disabled' : ''}>上一页</button>`];
    for (let i = 1; i <= totalPages; i++) {
      btns.push(`<button type="button" class="page-btn num ${i === current ? 'active' : ''}" data-p="${i}">${i}</button>`);
    }
    btns.push(`<button type="button" class="page-btn" data-p="${current + 1}" ${current >= totalPages ? 'disabled' : ''}>下一页</button>`);
    el.innerHTML = btns.join('');
    $$('.page-btn', el).forEach(b => {
      b.addEventListener('click', () => {
        const p = Number(b.dataset.p);
        if (p >= 1 && p <= totalPages && p !== current) onPage(p);
      });
    });
  }

  /* =========================================================================
     ADM03: Add / Edit Sensitive Word Modal
     ========================================================================= */
  function buildRegionCheckboxes(selectedCodes) {
    const grid = $('#fm-regions-grid');
    const enabled = state.regions.filter(r => r.status === 'enabled');
    const boundDisabled = selectedCodes
      .filter(code => code !== 'GLOBAL' && getRegionMeta(code).status !== 'enabled')
      .map(code => getRegionMeta(code));

    grid.innerHTML = [
      ...enabled.map(r => {
        const checked = selectedCodes.includes(r.code);
        return `
          <label class="check-card ${checked ? 'checked' : ''}">
            <input type="checkbox" name="fm-regions" value="${r.code}" ${checked ? 'checked' : ''}>
            <span>${escHtml(r.name)}</span>
          </label>
        `;
      }),
      ...boundDisabled.map(r => `
        <label class="check-card checked" style="opacity:0.65;cursor:not-allowed;">
          <input type="checkbox" name="fm-regions" value="${escHtml(r.code)}" checked disabled>
          <span>${escHtml(r.name)}(停用)</span>
        </label>
      `)
    ].join('');
    $$('input[name="fm-regions"]:not(:disabled)', grid).forEach(cb => {
      cb.addEventListener('change', () => {
        cb.closest('.check-card').classList.toggle('checked', cb.checked);
        $('#err-fm-regions').classList.remove('visible');
      });
    });
  }

  function syncRegionModeUI() {
    const mode = $('input[name="fm-region-mode"]:checked').value;
    $('#fm-regions-grid').classList.toggle('is-global-locked', mode === 'GLOBAL');
    $('#err-fm-regions').classList.remove('visible');
  }

  function openWordModal(wordId = null) {
    state.editingWordId = wordId;
    const existing = wordId ? state.words.find(w => w.id === wordId) : null;

    $('#modal-word-title').textContent = existing ? `编辑敏感词 · ${existing.id}` : '新增敏感词';
    $('#fm-word-id').value = existing ? existing.id : '';
    $('#fm-word').value = existing ? existing.word : '';
    $('#fm-word-counter').textContent = `${$('#fm-word').value.length} / 50`;

    const isGlobal = !existing || existing.regions.includes('GLOBAL');
    $(`input[name="fm-region-mode"][value="${isGlobal ? 'GLOBAL' : 'SPECIFIC'}"]`).checked = true;
    buildRegionCheckboxes(isGlobal ? [] : existing.regions);
    syncRegionModeUI();

    $('#fm-status').checked = existing ? existing.status === 'enabled' : true;
    $('#fm-status-label').textContent = $('#fm-status').checked ? '启用' : '停用';

    $('#fm-word').classList.remove('is-invalid');
    $('#err-fm-word').classList.remove('visible');
    $('#err-fm-regions').classList.remove('visible');

    $('#modal-word').classList.add('open');
    setTimeout(() => $('#fm-word').focus(), 40);
  }

  function saveWordModal() {
    const rawWord = $('#fm-word').value.trim();
    const regionMode = $('input[name="fm-region-mode"]:checked').value;
    const regions = regionMode === 'GLOBAL' ? ['GLOBAL'] : $$('input[name="fm-regions"]:checked').map(cb => cb.value);
    const status = $('#fm-status').checked ? 'enabled' : 'disabled';

    let hasErr = false;
    const wordErr = $('#err-fm-word');
    const regErr = $('#err-fm-regions');
    $('#fm-word').classList.remove('is-invalid');
    wordErr.classList.remove('visible');
    regErr.classList.remove('visible');

    if (!regions.length) {
      regErr.textContent = '请至少勾选 1 个大区';
      regErr.classList.add('visible');
      hasErr = true;
    }

    const stripped = stripAllNoiseWithMap(normalizeWithMap(rawWord)).text;
    if (!rawWord) {
      wordErr.textContent = '请输入敏感词';
      wordErr.classList.add('visible');
      $('#fm-word').classList.add('is-invalid');
      hasErr = true;
    } else if (rawWord.length > 50) {
      wordErr.textContent = '不可超过 50 字符';
      wordErr.classList.add('visible');
      $('#fm-word').classList.add('is-invalid');
      hasErr = true;
    } else if (!stripped) {
      wordErr.textContent = '不可为纯空白或纯符号';
      wordErr.classList.add('visible');
      $('#fm-word').classList.add('is-invalid');
      hasErr = true;
    } else if (regions.length) {
      const dup = findFirstConflict(rawWord, regions, state.editingWordId);
      if (dup) {
        const dupRegText = dup.regions.map(c => getRegionMeta(c).name).join('/');
        wordErr.textContent = `与「${dup.word}」（${dup.id} · ${dupRegText}）大区冲突`;
        wordErr.classList.add('visible');
        $('#fm-word').classList.add('is-invalid');
        hasErr = true;
      }
    }

    if (hasErr) return;

    if (state.editingWordId) {
      const target = state.words.find(w => w.id === state.editingWordId);
      if (target) {
        Object.assign(target, { word: rawWord, regions, status, operator: '林敏', updatedAt: nowTimestamp() });
      }
      showToast('已更新', 'success');
    } else {
      state.words.unshift({
        id: `SW${state.nextWordSeq++}`,
        word: rawWord,
        regions,
        status,
        operator: '林敏',
        updatedAt: nowTimestamp()
      });
      state.wordPage = 1;
      showToast('已新增敏感词', 'success');
    }

    closeModal('modal-word');
    renderWordsTable();
    renderLogsTable();
  }

  /* =========================================================================
     ADM04: Batch Import Modal (Add + Skip Duplicates Only, 2-col UTF-8 CSV)
     ========================================================================= */
  function resetImportState() {
    state.importRows = [];
    state.importEvaluated = [];
    $('#import-file-name').textContent = '点击或拖拽 CSV 文件上传';
    $('#import-preview-section').style.display = 'none';
    $('#btn-confirm-import').disabled = true;
  }

  function openImportModal() {
    $('#import-file-input').value = '';
    resetImportState();
    $('#modal-import').classList.add('open');
  }

  function evaluateImportPreview() {
    let addCount = 0;
    let skipCount = 0;
    let errCount = 0;
    const acceptedInBatch = [];

    const validRegions = new Set(['GLOBAL', ...getEnabledRegionCodes()]);

    const evaluated = state.importRows.map((row, idx) => {
      const rowNo = idx + 2;
      const raw = String(row.word || '').trim();
      const rawRegions = Array.isArray(row.regions) ? row.regions : [];

      const stripped = stripAllNoiseWithMap(normalizeWithMap(raw)).text;
      if (!raw || raw.length > 50 || !stripped) {
        errCount++;
        return { rowNo, word: raw || '(空)', regions: rawRegions, status: 'error', msg: '词条为空、超50字或纯符号' };
      }
      const invalidRegs = rawRegions.filter(r => !validRegions.has(r));
      if (!rawRegions.length || invalidRegs.length > 0) {
        errCount++;
        return { rowNo, word: raw, regions: rawRegions, status: 'error', msg: `非法大区编码「${invalidRegs.join('|') || '空'}」` };
      }
      if (rawRegions.includes('GLOBAL') && rawRegions.length > 1) {
        errCount++;
        return { rowNo, word: raw, regions: rawRegions, status: 'error', msg: 'GLOBAL 不可与具体大区混填' };
      }

      const batchDup = acceptedInBatch.find(b => wordsConflict(b.word, b.regions, raw, rawRegions));
      if (batchDup) {
        skipCount++;
        return { rowNo, word: raw, regions: rawRegions, status: 'skip', msg: `与第 ${batchDup.rowNo} 行冲突，跳过` };
      }

      const dup = findFirstConflict(raw, rawRegions);
      if (dup) {
        skipCount++;
        return { rowNo, word: raw, regions: rawRegions, status: 'skip', msg: `已存在 ${dup.id}，跳过` };
      }

      acceptedInBatch.push({ rowNo, word: raw, regions: rawRegions });
      addCount++;
      return { rowNo, word: raw, regions: rawRegions, status: 'add', msg: '待新增' };
    });

    state.importEvaluated = evaluated;
    $('#imp-stat-valid').textContent = addCount;
    $('#imp-stat-dup').textContent = skipCount;
    $('#imp-stat-err').textContent = errCount;
    $('#btn-confirm-import').disabled = addCount === 0;

    $('#import-preview-tbody').innerHTML = evaluated
      .map(r => {
        const pillCls = r.status === 'add' ? 'pill-green' : r.status === 'error' ? 'pill-red' : 'pill-orange';
        const regDisplay = r.regions.length ? r.regions.map(c => getRegionMeta(c).name).join(' / ') : '-';
        return `
          <tr>
            <td class="mono">${r.rowNo}</td>
            <td class="mono">${escHtml(r.word)}</td>
            <td>${escHtml(regDisplay)}</td>
            <td><span class="pill ${pillCls}">${escHtml(r.msg)}</span></td>
          </tr>
        `;
      })
      .join('');
    $('#import-preview-section').style.display = 'flex';
  }

  function parseCsvLine(line) {
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  }

  function handleImportFile(file) {
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type && !file.type.includes('csv') && !file.type.includes('text')) {
      resetImportState();
      showToast('仅支持 UTF-8 CSV 文件', 'error');
      return;
    }
    const displayLabel = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    const reader = new FileReader();
    reader.onload = ev => {
      if (parseCsvFile(String(ev.target.result || ''))) {
        $('#import-file-name').textContent = displayLabel;
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  function parseCsvFile(text) {
    if (text.includes('\uFFFD')) {
      resetImportState();
      showToast('检测到非 UTF-8 乱码，请重新保存为 UTF-8 CSV', 'error');
      return false;
    }
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 2) {
      resetImportState();
      showToast('CSV 文件为空或缺少数据行', 'error');
      return false;
    }
    const header = parseCsvLine(lines[0]).map(h => h.toLowerCase());
    const expected = ['word', 'regions'];
    if (header.length !== expected.length || expected.some((h, idx) => header[idx] !== h)) {
      resetImportState();
      showToast('表头不符，须为 word,regions', 'error');
      return false;
    }
    if (lines.length - 1 > MAX_IMPORT_ROWS) {
      resetImportState();
      showToast(`单次最多导入 ${MAX_IMPORT_ROWS} 条，请拆分后重试`, 'error');
      return false;
    }

    const parsed = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      const rawRegs = (cols[1] || '').trim();
      parsed.push({
        word: cols[0] || '',
        regions: rawRegs ? Array.from(new Set(rawRegs.split('|').map(s => s.trim().toUpperCase()).filter(Boolean))) : []
      });
    }
    state.importRows = parsed;
    evaluateImportPreview();
    return true;
  }

  function commitImport() {
    let added = 0;
    for (const r of state.importEvaluated) {
      if (r.status === 'add') {
        state.words.unshift({
          id: `SW${state.nextWordSeq++}`,
          word: r.word,
          regions: [...r.regions],
          status: 'enabled',
          operator: '林敏',
          updatedAt: nowTimestamp()
        });
        added++;
      }
    }
    closeModal('modal-import');
    state.wordPage = 1;
    renderWordsTable();
    renderLogsTable();
    showToast(`已导入 ${added} 条敏感词`, 'success');
  }

  function downloadCsv(filename, content) {
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportWordsCsv() {
    const rows = getFilteredWords();
    const header = '词条ID,敏感词,生效大区,状态,操作人,更新时间';
    const body = rows.map(w =>
      [
        w.id,
        `"${w.word.replace(/"/g, '""')}"`,
        `"${w.regions.join('|')}"`,
        isWordAllRegionsDisabled(w) ? '大区已停用' : w.status === 'enabled' ? '启用' : '停用',
        w.operator,
        w.updatedAt
      ].join(',')
    );
    downloadCsv(`meyko-sensitive-words-${TODAY_PREFIX}.csv`, [header, ...body].join('\n'));
    showToast(`已导出 ${rows.length} 条`, 'success');
  }

  function downloadImportTemplate() {
    const csv = [
      'word,regions',
      'maxwin,ID_REGION',
      'maya topup,EN_REGION',
      'snapchat_vip,GLOBAL',
      'gago,EN_REGION'
    ].join('\n');
    downloadCsv('meyko-sensitive-words-template.csv', csv);
    showToast('已下载导入模板', 'success');
  }

  /* =========================================================================
     ADM05: Log Detail Drawer & Related Accounts Modal
     ========================================================================= */
  function openLogDetail(logId) {
    const log = state.logs.find(l => l.logId === logId);
    if (!log) return;
    state.activeLogId = logId;

    const snaps = log.matchedWords || [];
    const highlighted = highlightRawText(log.rawText, findHighlightRanges(log.rawText, snaps));
    const isCross = isCrossRegionEvent(log.scene, log.userRegion, log.targetRegion);
    const isProfileScene = log.scene === 'nickname' || log.scene === 'bio';
    const targetRegionMetaItem = isProfileScene
      ? ''
      : `<div class="meta-item"><span class="meta-label">${log.scene === 'private_chat' ? '接收方大区' : '房间大区'}</span><span class="meta-val">${renderRegionBadges([log.targetRegion])}</span></div>`;

    $('#drawer-log-title').textContent = `命中详情 · ${log.logId}`;
    $('#log-detail-body').innerHTML = `
      <div class="detail-box">
        <div class="detail-box-title">
          <span>基本信息</span>
          ${isCross ? '<span class="pill pill-red">跨区</span>' : ''}
        </div>
        <div class="meta-grid">
          <div class="meta-item"><span class="meta-label">触发用户</span><span class="meta-val mono">${escHtml(log.uid)} · ${escHtml(log.nickname)}</span></div>
          <div class="meta-item"><span class="meta-label">命中时间</span><span class="meta-val mono">${escHtml(log.hitTime)} <span class="tz-tag">${escHtml(log.timezone || 'UTC+7')}</span></span></div>
          <div class="meta-item"><span class="meta-label">用户大区</span><span class="meta-val">${renderRegionBadges([log.userRegion])}</span></div>
          ${targetRegionMetaItem}
          <div class="meta-item"><span class="meta-label">场景 / 房间 ID</span><span class="meta-val">${escHtml(sceneLabel(log.scene))} · <span class="mono">${log.roomId || '-'}</span></span></div>
          <div class="meta-item"><span class="meta-label">设备号</span><span class="meta-val mono">${escHtml(log.deviceId)}</span></div>
          <div class="meta-item"><span class="meta-label">校验大区</span><div class="region-tags">${(log.effectiveRegions || []).map(c => renderRegionBadges([c])).join('')}</div></div>
        </div>
      </div>

      <div class="detail-box">
        <div class="detail-box-title"><span>提交原文</span></div>
        <div class="detail-text-block">${highlighted}</div>
      </div>

      <div class="detail-box">
        <div class="detail-box-title"><span>命中词条（${snaps.length}）</span></div>
        <div class="matched-word-list">
          ${snaps
            .map(w => {
              const liveSt = getLiveWordState(w.id);
              const statusText =
                liveSt === 'enabled' ? '启用中' : liveSt === 'disabled' ? '已停用' : liveSt === 'region_disabled' ? '大区已停用' : '词条已删';
              const statusPill = liveSt === 'enabled' ? 'pill-green' : 'pill-gray';
              const isEnabled = liveSt === 'enabled';
              return `
                <div class="matched-word-row">
                  <div class="matched-word-info">
                    <span class="mono">${escHtml(w.id)}</span>
                    <span class="word-text">${escHtml(w.word)}</span>
                    ${renderRegionBadges(w.regions || ['GLOBAL'])}
                    <span class="pill ${statusPill}">${statusText}</span>
                  </div>
                  <button type="button" class="btn ${isEnabled ? 'btn-danger-outline' : 'btn-secondary'} btn-sm" data-detail-disable="${w.id}" ${isEnabled ? '' : 'disabled'}>
                    ${isEnabled ? '停用该词' : statusText}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    $('#log-detail-footer').innerHTML = `
      <button type="button" class="btn btn-outline" id="btn-detail-related" data-related-device="${escHtml(log.deviceId)}" data-related-uid="${escHtml(log.uid)}">查关联号</button>
      <button type="button" class="btn btn-secondary" data-close-drawer="drawer-log-detail">关闭</button>
    `;

    $('#drawer-log-detail').classList.add('open');
  }

  function openRelatedAccounts(deviceId, uid) {
    const logItem = state.logs.find(l => l.uid === uid) || {};
    const accounts = DATA.DEVICE_ACCOUNTS[deviceId] || [
      { uid, nickname: logItem.nickname || 'User', region: logItem.userRegion || 'EN_REGION', status: '正常', lastActive: TODAY_PREFIX + ' 14:00:00' }
    ];
    $('#related-body').innerHTML = `
      <div class="detail-box">
        <div class="meta-grid">
          <div class="meta-item"><span class="meta-label">设备号</span><span class="meta-val mono">${escHtml(deviceId)}</span></div>
          <div class="meta-item"><span class="meta-label">关联账号数</span><span class="meta-val num">${accounts.length}</span></div>
        </div>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:20%;">UID</th>
            <th style="width:26%;">昵称</th>
            <th style="width:18%;">大区</th>
            <th style="width:16%;">状态</th>
            <th style="width:20%;">最近活跃</th>
          </tr>
        </thead>
        <tbody>
          ${accounts
            .map(a => `
              <tr>
                <td class="mono">${escHtml(a.uid)}</td>
                <td>${escHtml(a.nickname)}</td>
                <td>${renderRegionBadges([a.region || 'EN_REGION'])}</td>
                <td><span class="pill ${a.status === '正常' ? 'pill-green' : 'pill-red'}">${escHtml(a.status)}</span></td>
                <td class="cell-time">${escHtml(a.lastActive.slice(5))}</td>
              </tr>
            `)
            .join('')}
        </tbody>
      </table>
    `;
    $('#modal-related').classList.add('open');
  }

  function disableWordById(wordId, fromSource = '') {
    const target = state.words.find(w => w.id === wordId);
    if (!target || target.status === 'disabled' || isWordAllRegionsDisabled(target)) return;
    target.status = 'disabled';
    target.operator = '林敏';
    target.updatedAt = nowTimestamp();
    renderWordsTable();
    renderLogsTable();
    if (fromSource === 'detail' && state.activeLogId) openLogDetail(state.activeLogId);
    showToast(`已停用「${target.word}」`, 'success');
  }

  /* =========================================================================
     Navigation, Filters & Event Binding
     ========================================================================= */
  function switchTab(tab) {
    state.activeTab = tab;
    $$('.page-tab').forEach(btn => {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    $('#tab-pane-words').classList.toggle('active', tab === 'words');
    $('#tab-pane-logs').classList.toggle('active', tab === 'logs');
  }

  function closeModal(id) {
    $(`#${id}`).classList.remove('open');
  }

  function openConfirm(title, html, onConfirm) {
    $('#confirm-title').textContent = title;
    $('#confirm-body').innerHTML = html;
    state.pendingConfirmAction = onConfirm;
    $('#modal-confirm').classList.add('open');
  }

  function syncLogFilterInputs() {
    $('#lf-region').value = state.logFilters.region;
    $('#lf-uid').value = state.logFilters.uid;
    $('#lf-word').value = state.logFilters.word;
    $('#lf-start').value = state.logFilters.start;
    $('#lf-end').value = state.logFilters.end;
    $('#lf-date-box').classList.remove('is-invalid');
    $('#logs-filter-error').classList.remove('visible');
  }

  function renderDynamicRegionSelects() {
    const allOpts = state.regions
      .map(r => `<option value="${escHtml(r.code)}">${escHtml(r.name)}${r.status !== 'enabled' ? ' (停用)' : ''}</option>`)
      .join('');
    $('#wf-region').innerHTML = `<option value="">全部</option><option value="GLOBAL">全站通用</option>${allOpts}`;
    $('#lf-region').innerHTML = `<option value="">全部</option>${allOpts}<option value="CROSS">跨区</option>`;
  }

  function bindEvents() {
    $('#nav-toggle-risk').addEventListener('click', () => {
      const open = $('#nav-group-risk').classList.toggle('open');
      $('#nav-toggle-risk').setAttribute('aria-expanded', String(open));
    });
    $$('.nav-placeholder').forEach(btn => {
      btn.addEventListener('click', () => showToast(btn.dataset.navHint));
    });
    $$('.page-tab').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Tab 1
    $('#words-filter-form').addEventListener('submit', e => {
      e.preventDefault();
      state.wordFilters = {
        keyword: $('#wf-keyword').value,
        region: $('#wf-region').value,
        status: $('#wf-status').value
      };
      state.wordPage = 1;
      renderWordsTable();
    });
    $('#btn-words-reset').addEventListener('click', () => {
      $('#words-filter-form').reset();
      state.wordFilters = { keyword: '', region: '', status: '' };
      state.wordPage = 1;
      renderWordsTable();
    });
    $('#words-page-size').addEventListener('change', e => {
      state.wordPageSize = Number(e.target.value);
      state.wordPage = 1;
      renderWordsTable();
    });
    $('#sort-updatedAt').addEventListener('click', () => {
      state.wordSortDir = state.wordSortDir === 'desc' ? 'asc' : 'desc';
      renderWordsTable();
    });

    $('#btn-open-add').addEventListener('click', () => openWordModal(null));
    $('#btn-open-import').addEventListener('click', openImportModal);
    $('#btn-export-words').addEventListener('click', exportWordsCsv);

    $('#words-check-all').addEventListener('change', e => {
      $$('.word-row-check').forEach(cb => {
        if (e.target.checked) state.selectedWordIds.add(cb.dataset.id);
        else state.selectedWordIds.delete(cb.dataset.id);
      });
      renderWordsTable();
    });
    $('#btn-clear-selection').addEventListener('click', () => {
      state.selectedWordIds.clear();
      renderWordsTable();
    });
    $('#btn-batch-enable').addEventListener('click', () => {
      let n = 0;
      state.words.forEach(w => {
        if (state.selectedWordIds.has(w.id) && w.status !== 'enabled' && !isWordAllRegionsDisabled(w)) {
          w.status = 'enabled';
          w.operator = '林敏';
          w.updatedAt = nowTimestamp();
          n++;
        }
      });
      state.selectedWordIds.clear();
      renderWordsTable();
      renderLogsTable();
      showToast(`已启用 ${n} 条`, 'success');
    });
    $('#btn-batch-disable').addEventListener('click', () => {
      let n = 0;
      state.words.forEach(w => {
        if (state.selectedWordIds.has(w.id) && w.status !== 'disabled' && !isWordAllRegionsDisabled(w)) {
          w.status = 'disabled';
          w.operator = '林敏';
          w.updatedAt = nowTimestamp();
          n++;
        }
      });
      state.selectedWordIds.clear();
      renderWordsTable();
      renderLogsTable();
      showToast(`已停用 ${n} 条`, 'success');
    });
    $('#btn-batch-delete').addEventListener('click', () => {
      const ids = Array.from(state.selectedWordIds);
      openConfirm(
        '批量删除敏感词',
        `<div class="alert-bar danger">确认删除已选中的 <strong>${ids.length}</strong> 条敏感词？</div>`,
        () => {
          state.words = state.words.filter(w => !state.selectedWordIds.has(w.id));
          state.selectedWordIds.clear();
          renderWordsTable();
          renderLogsTable();
          showToast(`已删除 ${ids.length} 条`, 'success');
        }
      );
    });

    $('#words-tbody').addEventListener('click', e => {
      const editBtn = e.target.closest('[data-edit-word]');
      if (editBtn) return openWordModal(editBtn.dataset.editWord);
      const delBtn = e.target.closest('[data-delete-word]');
      if (delBtn) {
        const w = state.words.find(x => x.id === delBtn.dataset.deleteWord);
        if (!w) return;
        return openConfirm(
          '删除敏感词',
          `<div class="alert-bar danger">确认删除敏感词 <strong>${escHtml(w.word)}</strong>？</div>`,
          () => {
            state.words = state.words.filter(x => x.id !== w.id);
            state.selectedWordIds.delete(w.id);
            renderWordsTable();
            renderLogsTable();
            showToast(`已删除「${w.word}」`, 'success');
          }
        );
      }
    });
    $('#words-tbody').addEventListener('change', e => {
      const cb = e.target.closest('.word-row-check');
      if (cb) {
        if (cb.checked) state.selectedWordIds.add(cb.dataset.id);
        else state.selectedWordIds.delete(cb.dataset.id);
        renderWordsTable();
        return;
      }
      const toggle = e.target.closest('.word-status-toggle');
      if (toggle) {
        const w = state.words.find(x => x.id === toggle.dataset.id);
        if (w) {
          w.status = toggle.checked ? 'enabled' : 'disabled';
          w.operator = '林敏';
          w.updatedAt = nowTimestamp();
          renderWordsTable();
          renderLogsTable();
          showToast(`已${w.status === 'enabled' ? '启用' : '停用'}「${w.word}」`, 'success');
        }
      }
    });

    // Tab 2
    $('#logs-filter-form').addEventListener('submit', e => {
      e.preventDefault();
      if (!validateLogDateRange()) return;
      state.logFilters = {
        region: $('#lf-region').value,
        uid: $('#lf-uid').value,
        word: $('#lf-word').value,
        start: $('#lf-start').value,
        end: $('#lf-end').value
      };
      state.logPage = 1;
      renderLogsTable();
    });
    $('#btn-logs-reset').addEventListener('click', () => {
      state.logFilters = { region: '', uid: '', word: '', start: DEFAULT_LOG_START, end: DEFAULT_LOG_END };
      syncLogFilterInputs();
      state.logPage = 1;
      renderLogsTable();
    });
    $('#logs-page-size').addEventListener('change', e => {
      state.logPageSize = Number(e.target.value);
      state.logPage = 1;
      renderLogsTable();
    });
    $('#logs-tbody').addEventListener('click', e => {
      const viewBtn = e.target.closest('[data-view-log]');
      if (viewBtn) return openLogDetail(viewBtn.dataset.viewLog);
      const disBtn = e.target.closest('[data-quick-disable]');
      if (disBtn && !disBtn.disabled && disBtn.dataset.quickDisable) return disableWordById(disBtn.dataset.quickDisable, 'logs');
      const relBtn = e.target.closest('[data-related-device]');
      if (relBtn) return openRelatedAccounts(relBtn.dataset.relatedDevice, relBtn.dataset.relatedUid);
    });

    // ADM03
    $('#word-form').addEventListener('submit', e => {
      e.preventDefault();
      saveWordModal();
    });
    $$('input[name="fm-region-mode"]').forEach(r => r.addEventListener('change', syncRegionModeUI));
    $('#fm-word').addEventListener('input', e => {
      $('#fm-word-counter').textContent = `${e.target.value.length} / 50`;
    });
    $('#fm-status').addEventListener('change', e => {
      $('#fm-status-label').textContent = e.target.checked ? '启用' : '停用';
    });
    $('#btn-save-word').addEventListener('click', saveWordModal);

    // ADM04
    $('#btn-download-template').addEventListener('click', downloadImportTemplate);
    $('#btn-load-sample-import').addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      $('#import-file-name').textContent = 'sample-import.csv';
      state.importRows = DATA.SAMPLE_IMPORT_ROWS.map(r => ({ ...r, regions: [...r.regions] }));
      evaluateImportPreview();
    });
    $('#import-file-input').addEventListener('change', e => handleImportFile(e.target.files[0]));
    const dropzone = $('#import-dropzone');
    dropzone.addEventListener('dragover', e => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleImportFile(file);
    });
    $('#btn-confirm-import').addEventListener('click', commitImport);

    // ADM05
    $('#log-detail-body').addEventListener('click', e => {
      const btn = e.target.closest('[data-detail-disable]');
      if (btn && !btn.disabled) disableWordById(btn.dataset.detailDisable, 'detail');
    });
    $('#log-detail-footer').addEventListener('click', e => {
      const rel = e.target.closest('[data-related-device]');
      if (rel) openRelatedAccounts(rel.dataset.relatedDevice, rel.dataset.relatedUid);
    });

    // Confirm & close
    $('#btn-confirm-ok').addEventListener('click', () => {
      const fn = state.pendingConfirmAction;
      closeModal('modal-confirm');
      state.pendingConfirmAction = null;
      if (typeof fn === 'function') fn();
    });
    $$('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.closeModal)));
    $$('[data-close-drawer]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.closeDrawer)));
    $$('.modal-backdrop, .overlay-backdrop').forEach(el => {
      el.addEventListener('click', e => {
        if (e.target === el) el.classList.remove('open');
      });
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') $$('.modal-backdrop.open, .overlay-backdrop.open').forEach(el => el.classList.remove('open'));
    });
  }

  function init() {
    renderDynamicRegionSelects();
    syncLogFilterInputs();
    bindEvents();
    renderWordsTable();
    renderLogsTable();
  }

  init();
})();
