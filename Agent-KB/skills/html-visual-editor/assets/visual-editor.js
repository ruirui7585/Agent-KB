/**
 * HTML Visual Editor + Auto-Save + Vercel Auto-Deploy Runtime
 * Supports:
 * 1. Direct text editing (500ms debounce + blur auto-save), preserving child tags on mixed nodes
 * 2. Style & visibility tweaking (color, bg, font-size, padding, margin, radius, hide/restore)
 * 3. Free mouse drag positioning & sibling order up/down + z-index (including scaled iframes)
 * 4. Image replacement (click upload or drag-drop -> saves to assets/images/ relative path)
 * 5. Dual persistence: direct clean writeback to static .html + visual-edits.json for JS-rendered / multi-iframe prototypes
 * 6. Strict public read-only guard (disabled on non-local hostnames per COMMON_UI_RULES.md §10)
 */
(function () {
  "use strict";

  // 1. Public Read-Only Guard: Only run on local environments
  function isLocalEnvironment() {
    var proto = window.location.protocol;
    var host = window.location.hostname;
    if (proto === "file:") return true;
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".local")) {
      return true;
    }
    return false;
  }

  if (!isLocalEnvironment()) return;

  // Never mount duplicate editor instances inside iframes; parent window orchestrates same-origin iframes
  if (window.self !== window.top) return;

  if (window.__HTML_VISUAL_EDITOR_LOADED__) return;
  window.__HTML_VISUAL_EDITOR_LOADED__ = true;

  var CONFIG = Object.assign(
    {
      sourceUrl: "/__visual_editor/source",
      saveUrl: "/__visual_editor/save",
      editsUrl: "/__visual_editor/edits",
      savePatchUrl: "/__visual_editor/save-patch",
      uploadUrl: "/__visual_editor/upload-image",
      deployUrl: "/__visual_editor/deploy",
      deployStatusUrl: "/__visual_editor/deploy-status",
      deployConfigUrl: "/__visual_editor/deploy-config",
      daemonBaseUrl: "http://127.0.0.1:4199",
      debounceMs: 500,
      defaultActive: true,
      collapsed: false,
    },
    window.HTMLVisualEditorConfig || {}
  );

  var DYNAMIC_CONTAINER_IDS = new Set([
    "board",
    "phone",
    "app",
    "states",
    "scene-title",
    "scene-note",
    "caption",
    "run",
  ]);

  var docStates = new WeakMap();
  var boundDocs = new Set();
  var pendingStaticDocs = new Set();
  var touchedDynamicPaths = new Set();
  var origByScopeSelector = new Map();
  var editedTextMap = new WeakMap();
  var protectedTextMap = new WeakMap();
  var textObserverByDoc = new WeakMap();
  var isApplyingEditorText = false;
  var inlineEditStartText = new WeakMap();
  var removedDynamicOps = [];

  var state = {
    active: Boolean(CONFIG.defaultActive),
    dragMode: true,
    textTool: false,
    showHidden: false,
    collapsed: Boolean(CONFIG.collapsed),
    selectedEl: null,
    hoverEl: null,
    serverAvailable: false,
    autoDeployEnabled: true,
    hasVercelProject: true,
    projectHttpUrl: "",
    hasCrossOriginIframe: false,
    deployStatus: "idle",
    prodUrl: "",
    deployPollTimer: null,
    fileHandle: null,
    visualEdits: { version: "1.0", updatedAt: null, scopes: {} },
    dirtyDynamic: false,
    dirtySelected: false,
    lockAspectRatio: false,
    aspectRatio: 1,
    saveTimer: null,
    saveInFlight: false,
    saveQueued: false,
    saveQueuedReason: "",
    savePromise: null,
    history: [],
    historyIndex: -1,
    suppressHistory: false,
    isDraggingElement: false,
    isResizingElement: false,
    isComposing: false,
    copiedElement: null,
  };

  var STORAGE_KEY = "ve_autosave_draft::" + (window.location.href || window.location.pathname || "index.html");
  var COPIED_STORAGE_KEY = "ve_copied_clipboard::" + (window.location.origin || "local");
  var toastTimer = null;
  var lastHandledCopyAt = 0;
  var pasteEventSeq = 0;
  var suppressNextClickUntil = 0;
  var lastCopiedElRef = null;
  var isInternalExecCopy = false;
  var IS_MAC_PLATFORM = typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent || "");

  function isShortcutKey(e, letter, codeName) {
    if (!e) return false;
    if (e.code === codeName) return true;
    if (typeof e.key === "string") {
      var k = e.key.toLowerCase();
      if (k === letter) return true;
      var ctrlCharCode = letter.charCodeAt(0) - 96;
      if (ctrlCharCode >= 1 && ctrlCharCode <= 26 && e.key.length === 1 && e.key.charCodeAt(0) === ctrlCharCode) {
        return true;
      }
    }
    if (typeof e.keyCode === "number" && e.keyCode === letter.toUpperCase().charCodeAt(0)) return true;
    return false;
  }

  function isFileMode() {
    return window.location.protocol === "file:";
  }

  function buildApiUrl(endpoint) {
    var url = endpoint;
    if (isFileMode() && url.indexOf("http") !== 0) {
      url = CONFIG.daemonBaseUrl + url;
    }
    if (isFileMode()) {
      var sep = url.indexOf("?") === -1 ? "?" : "&";
      url += sep + "fileUrl=" + encodeURIComponent(window.location.href.split("#")[0]);
    } else if (window.location.pathname && window.location.pathname.indexOf("/__project/") === 0 && url.indexOf("pagePath=") === -1) {
      var sepP = url.indexOf("?") === -1 ? "?" : "&";
      url += sepP + "pagePath=" + encodeURIComponent(window.location.pathname);
    }
    return url;
  }

  var bridgeSeq = 0;
  function apiFetch(endpoint, options) {
    var targetUrl = buildApiUrl(endpoint);
    var opts = options || {};
    if (window.__VE_EXTENSION_BRIDGE__) {
      return new Promise(function (resolve, reject) {
        var reqId = "ve_req_" + (++bridgeSeq) + "_" + Date.now();
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          window.removeEventListener("message", onMsg);
          reject(new Error("扩展通信超时，请确认通用保存服务(4199)已启动或刷新页面"));
        }, 10000);
        function onMsg(event) {
          if (event.source !== window || !event.data || !event.data.__veBridgeResponse || event.data.id !== reqId) return;
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          window.removeEventListener("message", onMsg);
          if (event.data.error) {
            reject(new Error(event.data.error));
            return;
          }
          var textVal = event.data.text || "";
          resolve({
            ok: Boolean(event.data.ok),
            status: event.data.status || 200,
            text: function () { return Promise.resolve(textVal); },
            json: function () { return Promise.resolve(JSON.parse(textVal || "{}")); },
          });
        }
        window.addEventListener("message", onMsg);
        window.postMessage(
          {
            __veBridgeRequest: true,
            id: reqId,
            url: targetUrl,
            method: opts.method || "GET",
            headers: opts.headers || {},
            body: typeof opts.body === "string" ? opts.body : null,
            bodyBase64: opts.bodyBase64 || null,
          },
          "*"
        );
      });
    }
    return fetch(targetUrl, opts);
  }

  function isEditorOrAnnotationNode(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.id === "ve-editor-root" || (el.closest && el.closest("#ve-editor-root"))) return true;
    if (el.id === "ve-toast" || (el.closest && el.closest("#ve-toast"))) return true;
    if (el.id === "ve-resize-overlay" || (el.closest && el.closest("#ve-resize-overlay"))) return true;
    if (el.id === "ve-runtime-style" || el.id === "ve-runtime-script" || el.id === "ve-resize-overlay-style") return true;
    if (
      el.closest &&
      (el.closest(".annotation-panel") ||
        el.closest(".pa-root") ||
        el.closest(".pa-panel") ||
        el.closest(".pa-popover") ||
        el.closest(".pa-marker") ||
        el.closest(".sa-panel") ||
        el.closest("[data-annotation-runtime]"))
    ) {
      return true;
    }
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    if (tag === "html" || tag === "body" || tag === "head" || tag === "script" || tag === "style" || tag === "link" || tag === "meta") {
      return true;
    }
    return false;
  }

  function getDocScale(doc) {
    var win = doc && doc.defaultView;
    if (!win || win === window || !win.frameElement) return 1;
    var fe = win.frameElement;
    var rect = fe.getBoundingClientRect();
    var w = fe.offsetWidth || parseFloat(window.getComputedStyle(fe).width) || rect.width;
    return w > 0 ? rect.width / w : 1;
  }

  function normalizePathname(rawPath) {
    var decoded = decodeURIComponent(String(rawPath || "/"));
    if (!decoded || decoded === "/") return "/index.html";
    return decoded.startsWith("/") ? decoded : "/" + decoded;
  }

  function getDocScope(doc) {
    var docWin = (doc && doc.defaultView) || window;
    var ds = docStates.get(doc);
    var pathname = (ds && ds.pathname) || normalizePathname(docWin.location.pathname);
    var activeTab = doc.querySelector("#states button.active[data-go]");
    var scene = activeTab
      ? activeTab.getAttribute("data-go")
      : new URLSearchParams(docWin.location.search).get("scene");
    if (scene) return pathname + "?scene=" + scene;
    return pathname;
  }

  function computeRelativeAssetPath(docPathname, rootRelativePath) {
    var cleanDoc = normalizePathname(docPathname).replace(/^\/+/, "");
    var docParts = cleanDoc.split("/");
    docParts.pop(); // directory parts of html file
    var targetParts = String(rootRelativePath || "").replace(/^\.?\/+/, "").split("/");
    while (docParts.length > 0 && targetParts.length > 0 && docParts[0] === targetParts[0]) {
      docParts.shift();
      targetParts.shift();
    }
    var ups = docParts.map(function () { return ".."; });
    var rel = ups.concat(targetParts).join("/");
    return rel.startsWith(".") ? rel : "./" + rel;
  }

  function buildStableSelector(el, doc) {
    if (!el || el.nodeType !== 1) return "";
    var body = doc.body;
    if (el.id && doc.querySelectorAll("#" + CSS.escape(el.id)).length === 1) {
      return "#" + CSS.escape(el.id);
    }
    var parts = [];
    var curr = el;
    while (curr && curr !== body && curr.parentElement) {
      if (curr.id && doc.querySelectorAll("#" + CSS.escape(curr.id)).length === 1) {
        parts.unshift("#" + CSS.escape(curr.id));
        break;
      }
      var parent = curr.parentElement;
      var tag = curr.tagName.toLowerCase();
      var veAddedNoTr = curr.hasAttribute("data-ve-added-notranslate");
      var classes = Array.from(curr.classList || []).filter(function (c) {
        if (c === "notranslate" && veAddedNoTr) return false;
        return c.indexOf("ve-") !== 0 && c.indexOf("sa-") !== 0 && c !== "active";
      });
      var siblings = Array.from(parent.children).filter(function (s) {
        return !isEditorOrAnnotationNode(s);
      });
      var seg = tag;
      if (classes.length > 0) {
        var clsSel = tag + "." + classes.map(function (c) { return CSS.escape(c); }).join(".");
        var sameClsCount = siblings.filter(function (s) {
          return s.tagName === curr.tagName && classes.every(function (c) { return s.classList.contains(c); });
        }).length;
        if (sameClsCount === 1) {
          seg = clsSel;
        } else {
          var sameTagIdx = siblings.filter(function (s) { return s.tagName === curr.tagName; }).indexOf(curr) + 1;
          seg = clsSel + ":nth-of-type(" + sameTagIdx + ")";
        }
      } else {
        var sameTagSibs = siblings.filter(function (s) { return s.tagName === curr.tagName; });
        if (sameTagSibs.length > 1) {
          seg = tag + ":nth-of-type(" + (sameTagSibs.indexOf(curr) + 1) + ")";
        }
      }
      parts.unshift(seg);
      curr = parent;
    }
    if (parts.length > 0 && parts[0].charAt(0) !== "#") {
      parts.unshift("body");
    }
    return parts.join(" > ");
  }

  function isSkippableLiveSibling(sib, parent, body, rawDoc) {
    if (!sib || sib.nodeType !== 1) return true;
    if (sib.getAttribute("data-ve-draft") === "1") return true;
    if (sib.hasAttribute("data-ve-created-op")) return true;
    if (sib.getAttribute("data-ve-ui") === "1") return true;
    if (isEditorOrAnnotationNode(sib)) return true;
    if (parent === body) {
      if (sib.shadowRoot) return true;
      if (sib.tagName && sib.tagName.indexOf("-") !== -1 && (!rawDoc || !rawDoc.querySelector(sib.tagName.toLowerCase()))) return true;
      if (sib.classList && sib.classList.contains("skiptranslate")) return true;
      if (sib.id && rawDoc && !rawDoc.getElementById(sib.id)) return true;
    }
    return false;
  }

  function getStableClassList(el) {
    if (!el || !el.classList) return [];
    return Array.from(el.classList).filter(function (c) {
      return c && c.indexOf("ve-") !== 0 && c.indexOf("sa-") !== 0 && c !== "active" && c !== "is-active" && c !== "open" && c !== "notranslate";
    });
  }

  function isElementIdentityCompatible(liveEl, srcEl) {
    if (!liveEl || !srcEl) return false;
    if (liveEl.tagName.toLowerCase() !== srcEl.tagName.toLowerCase()) return false;
    if (liveEl.id && srcEl.id && liveEl.id !== srcEl.id) return false;
    if (liveEl.id && !srcEl.id) return false;
    var liveCls = getStableClassList(liveEl);
    var srcCls = getStableClassList(srcEl);
    if (liveCls.length > 0 && srcCls.length > 0) {
      var shared = liveCls.some(function (c) { return srcCls.indexOf(c) !== -1; });
      if (!shared) return false;
    }
    return true;
  }

  function resolveSourceElement(el, ds) {
    if (!el || !ds || !ds.rawSourceDoc || el.nodeType !== 1) return null;
    var doc = el.ownerDocument;
    var rawDoc = ds.rawSourceDoc;
    if (!doc || !doc.body || !rawDoc.body) return null;
    if (el === doc.body) return rawDoc.body;
    if (!doc.body.contains(el)) return null;
    if (el.getAttribute("data-ve-draft") === "1" || el.hasAttribute("data-ve-created-op")) return null;

    var check = el;
    while (check && check !== doc.body) {
      if (check.id && DYNAMIC_CONTAINER_IDS.has(check.id)) return null;
      if (check.hasAttribute("data-ve-created-op")) return null;
      check = check.parentElement;
    }

    // Anchor at nearest ancestor (or self) with a unique id matching rawSourceDoc
    var rawAnchor = rawDoc.body;
    var path = [];
    var curr = el;
    while (curr && curr !== doc.body && curr.parentElement) {
      if (curr.id) {
        var rawById = rawDoc.getElementById(curr.id);
        if (rawById && rawById.tagName.toLowerCase() === curr.tagName.toLowerCase()) {
          var escId = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(curr.id) : curr.id;
          if (doc.querySelectorAll("#" + escId).length === 1 && rawDoc.querySelectorAll("#" + escId).length === 1) {
            rawAnchor = rawById;
            break;
          }
        }
      }
      var parent = curr.parentElement;
      var index = 0;
      var foundIdx = -1;
      for (var i = 0; i < parent.children.length; i++) {
        var sib = parent.children[i];
        if (isSkippableLiveSibling(sib, parent, doc.body, rawDoc)) continue;
        if (sib === curr) {
          foundIdx = index;
          break;
        }
        index++;
      }
      if (foundIdx === -1) return null;
      path.unshift(foundIdx);
      curr = parent;
    }

    var rawCurr = rawAnchor;
    for (var p = 0; p < path.length; p++) {
      var targetIdx = path[p];
      var count = 0;
      var found = null;
      for (var j = 0; j < rawCurr.children.length; j++) {
        var child = rawCurr.children[j];
        if (isEditorOrAnnotationNode(child)) continue;
        if (count === targetIdx) {
          found = child;
          break;
        }
        count++;
      }
      if (!found) return null;
      rawCurr = found;
    }

    if (rawCurr === rawDoc.body && el !== doc.body) return null;
    if (!isElementIdentityCompatible(el, rawCurr)) return null;
    return rawCurr;
  }

  function isStaticElement(el, ds) {
    return Boolean(resolveSourceElement(el, ds));
  }

  function rgbToHex(rgb) {
    if (!rgb) return "#000000";
    if (rgb.charAt(0) === "#") {
      return rgb.length === 4
        ? "#" + rgb[1] + rgb[1] + rgb[2] + rgb[2] + rgb[3] + rgb[3]
        : rgb.slice(0, 7);
    }
    var m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!m) return "#000000";
    var r = ("0" + parseInt(m[1], 10).toString(16)).slice(-2);
    var g = ("0" + parseInt(m[2], 10).toString(16)).slice(-2);
    var b = ("0" + parseInt(m[3], 10).toString(16)).slice(-2);
    return "#" + r + g + b;
  }

  var NON_TEXT_TAGS = new Set([
    "img", "input", "textarea", "select", "iframe", "canvas", "video", "audio", "br", "hr",
    "svg", "g", "path", "circle", "ellipse", "rect", "polygon", "polyline", "line",
    "defs", "lineargradient", "radialgradient", "stop", "use", "symbol", "clippath", "mask"
  ]);

  function normalizeSelectableTarget(el) {
    if (!el || el.nodeType !== 1) return el;
    if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.tagName.toLowerCase() !== "svg") {
      var svgRoot = el.closest ? el.closest("svg") : null;
      if (svgRoot) return svgRoot;
    }
    return el;
  }

  function containsCJK(str) {
    return /[\u3400-\u9fff]/.test(String(str || ""));
  }

  function isTranslatorWrappedLeaf(el, ds) {
    if (!el || el.nodeType !== 1 || el.children.length === 0) return false;
    var allFont = Array.from(el.children).every(function (c) {
      return c.tagName && c.tagName.toLowerCase() === "font";
    });
    if (!allFont || !ds || !ds.rawSourceDoc || !el.ownerDocument || !el.ownerDocument.body) return false;
    var srcEl = resolveSourceElement(el, ds);
    return Boolean(srcEl && srcEl.children.length === 0);
  }

  function hasDirectTextEditability(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName.toLowerCase();
    if (NON_TEXT_TAGS.has(tag) || el.namespaceURI === "http://www.w3.org/2000/svg") {
      return false;
    }
    if (editedTextMap.has(el)) return true;
    if (el.children.length === 0) return true;
    var doc = el.ownerDocument;
    if (doc && isTranslatorWrappedLeaf(el, docStates.get(doc))) return true;
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) {
        return true;
      }
    }
    return false;
  }

  function getDirectTextNodesArray(el) {
    var vals = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3) {
        vals.push(el.childNodes[i].nodeValue);
      }
    }
    return vals;
  }

  function getDirectText(el) {
    if (!el) return "";
    if (el.children.length === 0) return el.textContent || "";
    return getDirectTextNodesArray(el).join("");
  }

  function setDirectText(el, val) {
    if (!el) return;
    if (el.children.length === 0) {
      el.textContent = val;
      return;
    }
    var textNodes = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3) textNodes.push(el.childNodes[i]);
    }
    if (textNodes.length > 0) {
      textNodes[0].nodeValue = val;
      for (var j = 1; j < textNodes.length; j++) {
        textNodes[j].nodeValue = "";
      }
    } else {
      el.insertBefore(el.ownerDocument.createTextNode(val), el.firstChild);
    }
  }

  function markTransientNoTranslate(el) {
    if (!el || el.nodeType !== 1) return;
    if (!el.hasAttribute("data-ve-orig-translate")) {
      el.setAttribute(
        "data-ve-orig-translate",
        el.hasAttribute("translate") ? el.getAttribute("translate") : "__none__"
      );
    }
    el.setAttribute("translate", "no");
    if (!el.classList.contains("notranslate")) {
      el.classList.add("notranslate");
      el.setAttribute("data-ve-added-notranslate", "1");
    }
  }

  function buildProtectedTextChunks(val) {
    var str = String(val == null ? "" : val);
    if (!str) return [""];
    var chunks = [];
    var re = /[A-Za-z]{2,}/g;
    var last = 0;
    var m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) chunks.push(str.slice(last, m.index));
      var word = m[0];
      for (var i = 0; i < word.length; i++) {
        chunks.push(word.charAt(i));
      }
      last = m.index + word.length;
    }
    if (last < str.length) chunks.push(str.slice(last));
    return chunks.length ? chunks : [str];
  }

  function writeProtectedTextToLiveEl(el, val, allowSplit) {
    if (!el || !el.ownerDocument) return;
    var doc = el.ownerDocument;
    var str = String(val == null ? "" : val);
    markTransientNoTranslate(el);
    isApplyingEditorText = true;
    try {
      var isPureTextHost =
        el.children.length === 0 ||
        (protectedTextMap.has(el) && protectedTextMap.get(el).isLeaf) ||
        isTranslatorWrappedLeaf(el, docStates.get(doc));
      var shouldSplit = Boolean(allowSplit && str.length > 0 && /[A-Za-z]{2,}/.test(str));
      if (isPureTextHost) {
        if (shouldSplit) {
          var chunks = buildProtectedTextChunks(str);
          var frag = doc.createDocumentFragment();
          for (var i = 0; i < chunks.length; i++) {
            frag.appendChild(doc.createTextNode(chunks[i]));
          }
          el.textContent = "";
          el.appendChild(frag);
        } else {
          el.textContent = str;
        }
      } else {
        var directTextNodes = [];
        for (var k = 0; k < el.childNodes.length; k++) {
          if (el.childNodes[k].nodeType === 3) directTextNodes.push(el.childNodes[k]);
        }
        var anchor = directTextNodes.length > 0 ? directTextNodes[0] : el.firstChild;
        var chunksMixed = shouldSplit ? buildProtectedTextChunks(str) : [str];
        var fragMixed = doc.createDocumentFragment();
        for (var m = 0; m < chunksMixed.length; m++) {
          fragMixed.appendChild(doc.createTextNode(chunksMixed[m]));
        }
        el.insertBefore(fragMixed, anchor || null);
        for (var r = 0; r < directTextNodes.length; r++) {
          directTextNodes[r].remove();
        }
      }
      var obs = textObserverByDoc.get(doc);
      if (obs && typeof obs.takeRecords === "function") obs.takeRecords();
    } finally {
      isApplyingEditorText = false;
    }
  }

  function ensureProtectedTextObserver(doc) {
    if (!doc || !doc.body || textObserverByDoc.has(doc)) return;
    var obs = new MutationObserver(function (mutations) {
      if (isApplyingEditorText || state.isComposing) return;
      var checked = new Set();
      for (var i = 0; i < mutations.length; i++) {
        var t = mutations[i].target;
        var el = t && t.nodeType === 1 ? t : (t && t.parentElement ? t.parentElement : null);
        while (el && el !== doc.body) {
          if (protectedTextMap.has(el)) {
            checked.add(el);
            break;
          }
          el = el.parentElement;
        }
      }
      checked.forEach(function (el) {
        var info = protectedTextMap.get(el);
        if (!info) return;
        var currentText = info.isLeaf ? (el.textContent || "") : getDirectText(el);
        var leafWasWrapped = info.isLeaf && el.children.length > 0;
        if (currentText === info.value && !leafWasWrapped) return;

        var now = Date.now();
        if (!info.windowStart || now - info.windowStart > 2000) {
          info.windowStart = now;
          info.restoreCount = 0;
        }
        info.restoreCount += 1;
        if (info.restoreCount > 6) {
          if (!info.warned) {
            info.warned = true;
            setSaveStatus("error", "检测到翻译插件反复改写文字（原文件已锁定英文，建议本页关闭翻译扩展）");
          }
          return;
        }
        var isFocusedInline = doc.activeElement === el && el.hasAttribute("contenteditable");
        writeProtectedTextToLiveEl(el, info.value, !isFocusedInline);
        if (state.selectedEl === el) {
          var ta = document.getElementById("ve-prop-text");
          if (ta && document.activeElement !== ta && ta.value !== info.value) {
            ta.value = info.value;
          }
          updateResizeOverlay();
        }
      });
    });
    obs.observe(doc.body, { childList: true, subtree: true, characterData: true });
    textObserverByDoc.set(doc, obs);
  }

  function recordEditedText(el, val, allowSplit) {
    if (!el) return;
    var doc = el.ownerDocument;
    var ds = doc ? docStates.get(doc) : null;
    var isLeaf = editedTextMap.has(el)
      ? editedTextMap.get(el).isLeaf
      : (el.children.length === 0 || isTranslatorWrappedLeaf(el, ds));
    var str = String(val == null ? "" : val);
    editedTextMap.set(el, { isLeaf: isLeaf, value: str });
    protectedTextMap.set(el, {
      value: str,
      isLeaf: isLeaf,
      restoreCount: 0,
      windowStart: 0,
      warned: false,
    });
    if (doc) ensureProtectedTextObserver(doc);
    if (allowSplit !== null) {
      writeProtectedTextToLiveEl(el, str, Boolean(allowSplit));
    } else {
      markTransientNoTranslate(el);
    }
  }

  function getTrueSourceText(el) {
    if (!el) return "";
    if (editedTextMap.has(el)) {
      return editedTextMap.get(el).value;
    }
    var doc = el.ownerDocument;
    var ds = docStates.get(doc);
    if (ds) {
      var srcEl = resolveSourceElement(el, ds);
      if (srcEl) {
        var srcText = getDirectText(srcEl);
        var liveText = getDirectText(el);
        if (isTranslatorWrappedLeaf(el, ds) || (srcText !== liveText && !containsCJK(srcText) && containsCJK(liveText))) {
          return srcText;
        }
        return liveText;
      }
    }
    if (doc) {
      var scope = getDocScope(doc);
      var scopeData = state.visualEdits && state.visualEdits.scopes && state.visualEdits.scopes[scope];
      var sel = buildStableSelector(el, doc);
      var patch = scopeData && scopeData.patches && sel ? scopeData.patches[sel] : null;
      if (patch) {
        var patchStr = typeof patch.text === "string"
          ? patch.text
          : (Array.isArray(patch.textNodes) ? patch.textNodes.join("") : null);
        var liveDyn = getDirectText(el);
        if (patchStr !== null && patchStr !== liveDyn && !containsCJK(patchStr) && containsCJK(liveDyn)) {
          return patchStr;
        }
      }
    }
    return getDirectText(el);
  }

  function getElementLabel(el) {
    if (!el) return "未选中元素";
    var tag = el.tagName.toLowerCase();
    var id = el.id ? "#" + el.id : "";
    var cls = "";
    if (el.classList && el.classList.length > 0) {
      cls = "." + Array.from(el.classList).slice(0, 2).join(".");
    }
    var prefix = el.ownerDocument !== document ? "[画面] " : "";
    return prefix + tag + id + cls;
  }

  function captureOrigIfNeeded(el, doc, scope, selector) {
    var key = scope + "::" + selector;
    if (origByScopeSelector.has(key)) return;
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    origByScopeSelector.set(key, {
      doc: doc,
      scope: scope,
      selector: selector,
      text: el.children.length === 0 ? el.textContent : null,
      textNodes: el.children.length > 0 ? getDirectTextNodesArray(el) : null,
      styleAttr: el.getAttribute("style"),
      hidden: el.getAttribute("data-ve-hidden") === "true",
      tx: el.getAttribute("data-ve-tx"),
      ty: el.getAttribute("data-ve-ty"),
      scale: el.getAttribute("data-ve-scale"),
      src: tag === "img" ? el.getAttribute("src") : null,
      svgHtml: tag === "svg" ? el.innerHTML : null,
      svgAttrs: tag === "svg" ? {
        viewBox: el.getAttribute("viewBox"),
        fill: el.getAttribute("fill"),
        stroke: el.getAttribute("stroke"),
        "stroke-width": el.getAttribute("stroke-width"),
        "stroke-linecap": el.getAttribute("stroke-linecap"),
        "stroke-linejoin": el.getAttribute("stroke-linejoin"),
      } : null,
    });
  }

  function ensureScopeEdits(scope) {
    if (!state.visualEdits || typeof state.visualEdits !== "object") {
      state.visualEdits = { version: "1.0", updatedAt: null, scopes: {} };
    }
    if (!state.visualEdits.scopes) state.visualEdits.scopes = {};
    if (!state.visualEdits.scopes[scope]) {
      state.visualEdits.scopes[scope] = { patches: {}, ops: [], reorders: [] };
    }
    if (!Array.isArray(state.visualEdits.scopes[scope].ops)) {
      state.visualEdits.scopes[scope].ops = [];
    }
    return state.visualEdits.scopes[scope];
  }

  function applyElementTransform(el) {
    if (!el) return;
    var tx = parseFloat(el.getAttribute("data-ve-tx") || "0") || 0;
    var ty = parseFloat(el.getAttribute("data-ve-ty") || "0") || 0;
    var sc = parseFloat(el.getAttribute("data-ve-scale") || "1");
    if (isNaN(sc) || sc <= 0) sc = 1;
    var parts = [];
    if (tx !== 0 || ty !== 0) parts.push("translate(" + tx + "px, " + ty + "px)");
    if (sc !== 1) parts.push("scale(" + sc + ")");
    el.style.transform = parts.join(" ");
  }

  var PATCH_STYLE_PROPS = [
    "width",
    "height",
    "color",
    "backgroundColor",
    "fontSize",
    "fontWeight",
    "textAlign",
    "display",
    "justifyContent",
    "alignItems",
    "borderRadius",
    "padding",
    "margin",
    "position",
    "left",
    "top",
    "right",
    "bottom",
    "zIndex",
    "transform",
    "transformOrigin",
    "backgroundImage",
    "backgroundSize",
    "backgroundRepeat",
    "backgroundPosition",
    "whiteSpace",
    "lineHeight",
    "minWidth",
    "isolation",
    "objectFit",
    "opacity",
  ];

  function hasPendingDynamicEdits(editsObj) {
    if (!editsObj || typeof editsObj !== "object" || !editsObj.scopes) return false;
    return Object.keys(editsObj.scopes).some(function (k) {
      var s = editsObj.scopes[k];
      if (!s || typeof s !== "object") return false;
      var hasPatches = s.patches && Object.keys(s.patches).length > 0;
      var hasOps = Array.isArray(s.ops) && s.ops.length > 0;
      var hasReorders = Array.isArray(s.reorders) && s.reorders.length > 0;
      return hasPatches || hasOps || hasReorders;
    });
  }

  function pushApplyDataToDoc(doc, editsObj, options) {
    if (!doc || !doc.defaultView || typeof doc.defaultView.__VE_APPLY_DATA__ !== "function") return;
    var ds = docStates.get(doc);
    var hint = ds && ds.pathname ? ds.pathname : "";
    doc.defaultView.__VE_APPLY_DATA__(editsObj, hint, options);
  }

  function clearStaleDynamicPatch(liveEl, doc, ds) {
    if (!state.visualEdits || !state.visualEdits.scopes) return;
    var scope = getDocScope(doc);
    var scopeData = state.visualEdits.scopes[scope];
    if (!scopeData || !scopeData.patches) return;
    var removedAny = false;
    var exactSel = buildStableSelector(liveEl, doc);
    Object.keys(scopeData.patches).forEach(function (sel) {
      var matched = sel === exactSel;
      if (!matched) {
        try { matched = doc.querySelector(sel) === liveEl; } catch (e) {}
      }
      if (matched) {
        delete scopeData.patches[sel];
        removedAny = true;
      }
    });
    if (removedAny) {
      state.dirtyDynamic = true;
      touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
      pushApplyDataToDoc(doc, state.visualEdits);
    }
  }

  // Sync an edited element either to static rawSourceDoc OR to dynamic visualEdits
  function syncElementChange(liveEl) {
    if (!liveEl || !liveEl.ownerDocument) return;
    if (liveEl.getAttribute("data-ve-draft") === "1") {
      if (!commitDraftTextElement(liveEl)) return;
      return;
    }
    var doc = liveEl.ownerDocument;
    var ds = docStates.get(doc);
    var srcEl = ds ? resolveSourceElement(liveEl, ds) : null;

    if (srcEl) {
      var liveStyle = liveEl.getAttribute("style");
      if (liveStyle && liveStyle.trim()) {
        srcEl.setAttribute("style", liveStyle);
      } else {
        srcEl.removeAttribute("style");
      }

      if (liveEl.hasAttribute("data-ve-hidden")) {
        srcEl.setAttribute("data-ve-hidden", "true");
        srcEl.style.display = "none";
      } else {
        srcEl.removeAttribute("data-ve-hidden");
      }

      ["data-ve-tx", "data-ve-ty", "data-ve-scale", "data-ve-image-src"].forEach(function (attr) {
        if (liveEl.hasAttribute(attr)) {
          srcEl.setAttribute(attr, liveEl.getAttribute(attr));
        } else {
          srcEl.removeAttribute(attr);
        }
      });

      if (liveEl.hasAttribute("data-ve-image-src") && liveEl.children.length === srcEl.children.length) {
        for (var ci = 0; ci < liveEl.children.length; ci++) {
          if (liveEl.children[ci].style.display === "none") {
            srcEl.children[ci].style.display = "none";
          }
        }
      }

      if (liveEl.tagName.toLowerCase() === "img") {
        if (liveEl.getAttribute("src")) srcEl.setAttribute("src", liveEl.getAttribute("src"));
        if (liveEl.getAttribute("alt") != null) srcEl.setAttribute("alt", liveEl.getAttribute("alt"));
      }

      if (editedTextMap.has(liveEl)) {
        var editedStatic = editedTextMap.get(liveEl);
        if (editedStatic.isLeaf || srcEl.children.length === 0) {
          srcEl.textContent = editedStatic.value;
        } else {
          setDirectText(srcEl, editedStatic.value);
        }
      }

      clearStaleDynamicPatch(liveEl, doc, ds);
      pendingStaticDocs.add(doc);
      return;
    }

    // Dynamic JS-rendered element -> upsert patch into state.visualEdits
    var scope = getDocScope(doc);
    var selector = buildStableSelector(liveEl, doc);
    if (!selector) return;

    captureOrigIfNeeded(liveEl, doc, scope, selector);
    var scopeEdits = ensureScopeEdits(scope);
    var patch = scopeEdits.patches[selector] || {};

    if (editedTextMap.has(liveEl) && hasDirectTextEditability(liveEl)) {
      var editedDyn = editedTextMap.get(liveEl);
      if (editedDyn.isLeaf) {
        patch.text = editedDyn.value;
        delete patch.textNodes;
      } else {
        patch.textNodes = [editedDyn.value];
        delete patch.text;
      }
    }

    var styleObj = {};
    PATCH_STYLE_PROPS.forEach(function (prop) {
      if (liveEl.style[prop]) styleObj[prop] = liveEl.style[prop];
    });
    if (Object.keys(styleObj).length > 0) {
      patch.style = styleObj;
    } else {
      delete patch.style;
    }

    if (liveEl.getAttribute("data-ve-hidden") === "true") {
      patch.hidden = true;
    } else if (patch.hidden) {
      patch.hidden = false;
    }

    if (liveEl.hasAttribute("data-ve-tx") || liveEl.hasAttribute("data-ve-ty")) {
      patch.tx = liveEl.getAttribute("data-ve-tx") || "0";
      patch.ty = liveEl.getAttribute("data-ve-ty") || "0";
    } else {
      delete patch.tx;
      delete patch.ty;
    }

    if (liveEl.hasAttribute("data-ve-scale")) {
      patch.scale = liveEl.getAttribute("data-ve-scale");
    } else {
      delete patch.scale;
    }

    if (liveEl.tagName.toLowerCase() === "img" && liveEl.getAttribute("src")) {
      patch.imageSrc = liveEl.getAttribute("src");
    } else if (liveEl.hasAttribute("data-ve-image-src")) {
      patch.imageSrc = liveEl.getAttribute("data-ve-image-src");
    }

    scopeEdits.patches[selector] = patch;
    state.dirtyDynamic = true;
    touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
    pushApplyDataToDoc(doc, state.visualEdits);
  }

  function cleanDocumentTree(doc) {
    var transientSelectors = [
      "#ve-editor-root",
      "#ve-toast",
      "#ve-resize-overlay",
      "#ve-resize-overlay-style",
      "#ve-runtime-style",
      "#ve-runtime-script",
      "script[data-ve-injected]",
      "link[data-ve-injected]",
      "[data-ve-draft='1']",
      "[data-ve-ui='1']",
    ];
    transientSelectors.forEach(function (sel) {
      doc.querySelectorAll(sel).forEach(function (n) {
        n.remove();
      });
    });

    var transientAttrs = [
      "data-ve-hover",
      "data-ve-selected",
      "data-ve-mode",
      "data-ve-drag",
      "data-ve-text-tool",
      "data-ve-show-hidden",
      "data-ve-draft",
      "data-ve-placeholder",
      "contenteditable",
      "spellcheck",
    ];
    doc.querySelectorAll("*").forEach(function (el) {
      if (el.hasAttribute("data-ve-orig-translate")) {
        var origTr = el.getAttribute("data-ve-orig-translate");
        if (origTr === "__none__") el.removeAttribute("translate");
        else el.setAttribute("translate", origTr);
        el.removeAttribute("data-ve-orig-translate");
      }
      if (el.hasAttribute("data-ve-added-notranslate")) {
        el.classList.remove("notranslate");
        el.removeAttribute("data-ve-added-notranslate");
      }
      transientAttrs.forEach(function (attr) {
        el.removeAttribute(attr);
      });
      Array.from(el.attributes || []).forEach(function (attr) {
        if (attr.name.indexOf("data-ve-op-") === 0 || attr.name.indexOf("data-ve-reordered-") === 0) {
          el.removeAttribute(attr.name);
        }
      });
      if (el.getAttribute("style") === "") {
        el.removeAttribute("style");
      }
    });
    if (typeof doc.normalize === "function") {
      doc.normalize();
    }
  }

  function serializeCleanHTML(doc) {
    var targetDocRef = doc || document;
    var ds = docStates.get(targetDocRef);
    var targetDoc = ds && ds.rawSourceDoc ? ds.rawSourceDoc.cloneNode(true) : targetDocRef.cloneNode(true);
    cleanDocumentTree(targetDoc);
    var doctype = (ds && ds.rawDoctype) || "<!DOCTYPE html>";
    var htmlStr = targetDoc.documentElement ? targetDoc.documentElement.outerHTML : "";
    return doctype + "\n" + htmlStr + "\n";
  }

  function pushHistorySnapshot() {
    if (state.suppressHistory) return;
    var snap = {
      topHtml: serializeCleanHTML(document),
      visualEdits: JSON.stringify(state.visualEdits || { version: "1.0", scopes: {} }),
    };
    var prev = state.historyIndex >= 0 ? state.history[state.historyIndex] : null;
    if (prev && prev.topHtml === snap.topHtml && prev.visualEdits === snap.visualEdits) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 40) {
      state.history.shift();
    } else {
      state.historyIndex++;
    }
    updateUndoRedoButtons();
  }

  function setSaveStatus(type, text) {
    var el = document.getElementById("ve-status-text");
    if (!el) return;
    el.className = "ve-status-text " + (type ? "ve-" + type : "");
    el.textContent = text;
  }

  function showToast(message, variant) {
    var host = document.documentElement || document.body;
    if (!host) return;
    var toast = document.getElementById("ve-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ve-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      host.appendChild(toast);
    }
    toast.textContent = String(message || "");
    toast.classList.remove("ve-toast-error");
    if (variant === "error") toast.classList.add("ve-toast-error");
    void toast.offsetWidth;
    toast.classList.add("ve-toast-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove("ve-toast-visible");
    }, 2200);
  }

  function formatTime(isoStr) {
    var d = isoStr ? new Date(isoStr) : new Date();
    var hh = ("0" + d.getHours()).slice(-2);
    var mm = ("0" + d.getMinutes()).slice(-2);
    var ss = ("0" + d.getSeconds()).slice(-2);
    return hh + ":" + mm + ":" + ss;
  }

  function applyDeployStateToUI(deploy) {
    if (!deploy) return;
    if (typeof deploy.enabled === "boolean") state.autoDeployEnabled = deploy.enabled;
    if (typeof deploy.hasVercelProject === "boolean") state.hasVercelProject = deploy.hasVercelProject;
    if (deploy.status) state.deployStatus = deploy.status;
    state.prodUrl = deploy.prodUrl || "";

    var bar = document.getElementById("ve-deploy-bar");
    var textEl = document.getElementById("ve-deploy-text");
    var linkEl = document.getElementById("ve-deploy-link");
    var toggleBtn = document.getElementById("ve-toggle-autodeploy");
    if (!bar || !textEl) return;

    if (toggleBtn) {
      toggleBtn.textContent = state.autoDeployEnabled ? "自动发布: 开" : "自动发布: 关";
    }

    var hidePrematureLink = deploy.status === "deploying" && !deploy.lastDeployedAt;
    if (state.prodUrl && !hidePrematureLink && linkEl) {
      linkEl.href = state.prodUrl;
      linkEl.style.display = "inline";
    } else if (linkEl) {
      linkEl.style.display = "none";
    }

    if (!state.hasVercelProject && !state.autoDeployEnabled && deploy.status === "idle") {
      textEl.textContent = "☁️ 未关联 Vercel（点「🚀 立即同步公网」首次发布）";
      stopDeployStatusPolling();
      return;
    }

    if (!state.autoDeployEnabled && deploy.status === "idle") {
      textEl.textContent = "☁️ Vercel 自动发布已关闭";
      stopDeployStatusPolling();
      return;
    }

    if (deploy.status === "scheduled") {
      textEl.textContent = "⏳ 停顿 6s 后自动部署至 Vercel 公网...";
      startDeployStatusPolling();
    } else if (deploy.status === "deploying") {
      textEl.textContent = "🚀 正在自动部署到 Vercel 公网...";
      startDeployStatusPolling();
    } else if (deploy.status === "deployed") {
      textEl.textContent = "🌐 已同步 Vercel 公网 ✓ (" + formatTime(deploy.lastDeployedAt) + ")";
      stopDeployStatusPolling();
    } else if (deploy.status === "error") {
      textEl.textContent = "⚠️ 公网部署异常: " + (deploy.lastError || "请检查 Vercel 登录状态");
      stopDeployStatusPolling();
    } else {
      textEl.textContent = "☁️ 改完自动同步 Vercel 公网 (已开启)";
      stopDeployStatusPolling();
    }
  }

  function startDeployStatusPolling() {
    if (state.deployPollTimer || !state.serverAvailable) return;
    state.deployPollTimer = setInterval(async function () {
      try {
        var res = await apiFetch(CONFIG.deployStatusUrl, { cache: "no-store" });
        if (res.ok) {
          var data = await res.json();
          applyDeployStateToUI(data);
        }
      } catch (e) {
        // ignore transient poll error
      }
    }, 1500);
  }

  function stopDeployStatusPolling() {
    if (state.deployPollTimer) {
      clearInterval(state.deployPollTimer);
      state.deployPollTimer = null;
    }
  }

  async function triggerManualDeployNow() {
    await performSaveNow("pre-manual-deploy");
    if (!state.serverAvailable) {
      setSaveStatus("error", "未连接本地服务，无法调用 Vercel CLI");
      return;
    }
    try {
      var res = await apiFetch(CONFIG.deployUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isFileMode() ? { fileUrl: window.location.href.split("#")[0] } : {}),
      });
      if (res.ok) {
        var data = await res.json();
        applyDeployStateToUI(data);
      }
    } catch (err) {
      setSaveStatus("error", "触发部署失败: " + err.message);
    }
  }

  async function toggleAutoDeployConfig() {
    var nextVal = !state.autoDeployEnabled;
    state.autoDeployEnabled = nextVal;
    if (!state.serverAvailable) return;
    try {
      var res = await apiFetch(CONFIG.deployConfigUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: nextVal,
          fileUrl: isFileMode() ? window.location.href.split("#")[0] : undefined,
        }),
      });
      if (res.ok) {
        var data = await res.json();
        applyDeployStateToUI(data);
      }
    } catch (e) {
      // ignore
    }
  }

  function saveAndNotify(reason, okMessage) {
    return performSaveNow(reason).then(function (ok) {
      if (ok && okMessage) {
        setSaveStatus("saved", okMessage);
      }
      return ok;
    });
  }

  function clearLocalDraftBanner() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    var wrap = document.getElementById("ve-draft-restore-wrap");
    if (wrap) wrap.classList.add("ve-hidden");
  }

  function currentPagePathParam() {
    return window.location.pathname && window.location.pathname.indexOf("/__project/") === 0
      ? window.location.pathname
      : undefined;
  }

  async function executeSavePass(reason, explicitReason) {
    var cleanTopHtml = serializeCleanHTML(document);
    if (reason !== "undo-redo") {
      pushHistorySnapshot();
    }

    if (state.serverAvailable) {
      var docsToSave = Array.from(pendingStaticDocs);
      pendingStaticDocs.clear();
      var saveDynamicNow = Boolean(state.dirtyDynamic);
      state.dirtyDynamic = false;

      if (docsToSave.length === 0 && !saveDynamicNow) {
        if (explicitReason) {
          docsToSave.push(document);
        } else {
          return false;
        }
      }

      setSaveStatus("saving", "正在保存...");
      var savedDynamic = !saveDynamicNow;
      var remainingDocs = docsToSave.slice();

      try {
        var latestDeploy = null;

        // 1. Persist dynamic patches first so /save knows whether to preserve ve-apply.js
        if (saveDynamicNow) {
          var patchRes = await apiFetch(CONFIG.savePatchUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              edits: state.visualEdits,
              htmlPaths: Array.from(touchedDynamicPaths),
              pagePath: currentPagePathParam(),
              fileUrl: isFileMode() ? window.location.href.split("#")[0] : undefined,
              reason: reason || "auto-patch",
            }),
          });
          var patchData = await patchRes.json();
          if (!patchRes.ok || !patchData || !patchData.ok) {
            throw new Error((patchData && patchData.error) || "保存动态补丁失败");
          }
          savedDynamic = true;
          if (patchData.deploy) latestDeploy = patchData.deploy;
        }

        // 2. Persist any modified static HTML documents
        for (var i = 0; i < docsToSave.length; i++) {
          var targetDoc = docsToSave[i];
          var ds = docStates.get(targetDoc);
          var docPath = ds ? ds.pathname : normalizePathname(window.location.pathname);
          var htmlStr = serializeCleanHTML(targetDoc);
          var res = await apiFetch(CONFIG.saveUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              path: docPath,
              pagePath: currentPagePathParam(),
              fileUrl: isFileMode() ? window.location.href.split("#")[0] : undefined,
              html: htmlStr,
              reason: reason || "auto",
            }),
          });
          var data = await res.json();
          if (!res.ok || !data || !data.ok) {
            throw new Error((data && data.error) || "保存接口返回错误");
          }
          remainingDocs.shift();
          if (data.deploy) latestDeploy = data.deploy;
        }

        clearLocalDraftBanner();
        setSaveStatus("saved", "已自动保存 ✓ (" + formatTime() + ")");
        if (latestDeploy) applyDeployStateToUI(latestDeploy);
        return true;
      } catch (err) {
        remainingDocs.forEach(function (d) { pendingStaticDocs.add(d); });
        if (!savedDynamic) state.dirtyDynamic = true;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            updatedAt: new Date().toISOString(),
            pathname: window.location.pathname,
            html: cleanTopHtml,
            edits: state.visualEdits,
          }));
        } catch (eDraft) {}
        setSaveStatus("error", "保存失败(已留草稿): " + err.message);
        var deployTextEl = document.getElementById("ve-deploy-text");
        if (deployTextEl) {
          deployTextEl.textContent = "⚠️ 本地服务连接中断，未触发公网同步（请重试）";
        }
        stopDeployStatusPolling();
        return false;
      }
    }

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          updatedAt: new Date().toISOString(),
          pathname: window.location.pathname,
          html: cleanTopHtml,
          edits: state.visualEdits,
        })
      );
    } catch (e) {
      // ignore storage quota errors
    }

    if (state.fileHandle) {
      setSaveStatus("saving", "正在写入本地文件...");
      try {
        var writable = await state.fileHandle.createWritable();
        await writable.write(cleanTopHtml);
        await writable.close();
        pendingStaticDocs.clear();
        clearLocalDraftBanner();
        if (hasPendingDynamicEdits(state.visualEdits)) {
          setSaveStatus("warn", "⚠️ 已写回静态 HTML，动态区改动需启动编辑服务保存");
        } else {
          setSaveStatus("saved", "已自动写回本地文件 ✓ (" + formatTime() + ")");
        }
        return true;
      } catch (err) {
        setSaveStatus("error", "文件写入失败，请重新点「绑定本地文件」");
        return false;
      }
    }

    setSaveStatus("warn", "⚠️ 未连保存服务，仅暂存浏览器（点「绑定本地文件」或启动编辑服务）");
    return false;
  }

  async function performSaveNow(reason) {
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    if (state.selectedEl && state.dirtySelected) {
      syncElementChange(state.selectedEl);
      state.dirtySelected = false;
    }
    var explicitReason =
      reason === "manual-button" ||
      reason === "pre-manual-deploy" ||
      reason === "shortcut-save" ||
      reason === "bind-file" ||
      reason === "undo-redo";
    if (!explicitReason && pendingStaticDocs.size === 0 && !state.dirtyDynamic) {
      return false;
    }

    if (state.saveInFlight) {
      state.saveQueued = true;
      state.saveQueuedReason = reason || "queued";
      return state.savePromise || false;
    }

    state.saveInFlight = true;
    var passPromise = executeSavePass(reason, explicitReason);
    state.savePromise = passPromise;
    var ok = false;
    try {
      ok = await passPromise;
    } finally {
      state.saveInFlight = false;
      if (state.savePromise === passPromise) state.savePromise = null;
    }

    if (state.saveQueued) {
      var nextReason = state.saveQueuedReason || "queued";
      state.saveQueued = false;
      state.saveQueuedReason = "";
      return performSaveNow(nextReason);
    }
    return ok;
  }

  function scheduleAutoSave(reason) {
    if (state.selectedEl) {
      if (state.selectedEl.getAttribute("data-ve-draft") === "1" && !getDirectText(state.selectedEl).trim()) {
        return;
      }
      state.dirtySelected = true;
      syncElementChange(state.selectedEl);
    }
    setSaveStatus("saving", "编辑中 (0.5s 后自动保存)...");
    if (state.saveTimer) clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(function () {
      performSaveNow(reason || "debounce");
    }, CONFIG.debounceMs);
  }

  async function bindLocalHtmlFile() {
    if (!window.showSaveFilePicker) {
      alert("当前浏览器不支持直接绑定本地文件，请使用「导出 HTML」或通过 visual-edit-server 启动。");
      return;
    }
    try {
      var suggestedName = (window.location.pathname.split("/").pop() || "index.html").replace(/[^a-zA-Z0-9._-]/g, "_");
      state.fileHandle = await window.showSaveFilePicker({
        suggestedName: suggestedName || "index.html",
        types: [{ description: "HTML 文件", accept: { "text/html": [".html", ".htm"] } }],
      });
      await performSaveNow("bind-file");
    } catch (err) {
      if (err && err.name !== "AbortError") {
        setSaveStatus("error", "绑定文件取消或失败");
      }
    }
  }

  function exportCleanHtmlDownload() {
    if (state.selectedEl) syncElementChange(state.selectedEl);
    var cleanHtml = serializeCleanHTML(document);
    var blob = new Blob([cleanHtml], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var fileName = window.location.pathname.split("/").pop() || "index.html";
    if (!fileName.endsWith(".html") && !fileName.endsWith(".htm")) fileName = "index.html";
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    if (hasPendingDynamicEdits(state.visualEdits)) {
      setSaveStatus("warn", "⚠️ 已导出静态 HTML，不含动态区 visual-edits.json 补丁");
      showToast("已导出静态 HTML（动态区改动需启动编辑服务保存）");
    } else {
      setSaveStatus("saved", "已导出 HTML 文件 ✓");
    }
  }

  function updateHiddenCountUI() {
    var count = 0;
    boundDocs.forEach(function (doc) {
      if (!doc.defaultView || doc.defaultView.closed) return;
      count += doc.querySelectorAll("*[data-ve-hidden='true']").length;
    });
    var btn = document.getElementById("ve-toggle-show-hidden");
    if (btn) {
      btn.textContent = (state.showHidden ? "隐藏已屏蔽项" : "显示已隐藏项") + " (" + count + ")";
      btn.classList.toggle("ve-btn-active", state.showHidden);
    }
  }

  function updateUndoRedoButtons() {
    var undoBtn = document.getElementById("ve-btn-undo");
    var redoBtn = document.getElementById("ve-btn-redo");
    if (undoBtn) undoBtn.disabled = state.historyIndex <= 0;
    if (redoBtn) redoBtn.disabled = state.historyIndex >= state.history.length - 1;
  }

  function syncModeAttrsToAllDocs() {
    boundDocs.forEach(function (doc) {
      if (!doc.documentElement) return;
      doc.documentElement.setAttribute("data-ve-mode", state.active ? "on" : "off");
      doc.documentElement.setAttribute("data-ve-drag", state.dragMode ? "on" : "off");
      doc.documentElement.setAttribute("data-ve-text-tool", state.textTool && state.active ? "on" : "off");
      doc.documentElement.setAttribute("data-ve-show-hidden", state.showHidden ? "on" : "off");
    });
    updateResizeOverlay();
  }

  var OVERLAY_STYLE_TEXT = [
    "#ve-resize-overlay{position:fixed!important;pointer-events:none!important;z-index:2147483635!important;border:1.5px solid #10b981!important;box-sizing:border-box!important;display:none;}",
    "#ve-resize-overlay.ve-resize-visible{display:block!important;}",
    "#ve-resize-overlay .ve-resize-handle{position:absolute!important;width:9px!important;height:9px!important;background:#fff!important;border:1.5px solid #10b981!important;border-radius:2px!important;box-shadow:0 1px 3px rgba(0,0,0,.35)!important;pointer-events:auto!important;box-sizing:border-box!important;}",
    "#ve-resize-overlay .ve-rh-nw{top:-5px!important;left:-5px!important;cursor:nwse-resize!important;}",
    "#ve-resize-overlay .ve-rh-n{top:-5px!important;left:50%!important;transform:translateX(-50%)!important;cursor:ns-resize!important;}",
    "#ve-resize-overlay .ve-rh-ne{top:-5px!important;right:-5px!important;cursor:nesw-resize!important;}",
    "#ve-resize-overlay .ve-rh-e{top:50%!important;right:-5px!important;transform:translateY(-50%)!important;cursor:ew-resize!important;}",
    "#ve-resize-overlay .ve-rh-se{bottom:-5px!important;right:-5px!important;cursor:nwse-resize!important;}",
    "#ve-resize-overlay .ve-rh-s{bottom:-5px!important;left:50%!important;transform:translateX(-50%)!important;cursor:ns-resize!important;}",
    "#ve-resize-overlay .ve-rh-sw{bottom:-5px!important;left:-5px!important;cursor:nesw-resize!important;}",
    "#ve-resize-overlay .ve-rh-w{top:50%!important;left:-5px!important;transform:translateY(-50%)!important;cursor:ew-resize!important;}",
  ].join("\n");

  var resizeEl = null;
  var resizeHandle = "";
  var resizeStartScreenX = 0;
  var resizeStartScreenY = 0;
  var resizeBaseW = 0;
  var resizeBaseH = 0;
  var resizeBaseTx = 0;
  var resizeBaseTy = 0;
  var resizeDocScale = 1;
  var resizeElScale = 1;
  var resizeExtraW = 0;
  var resizeExtraH = 0;
  var resizeDisplay = "";
  var resizeAspect = 1;

  function ensureResizeOverlayForDoc(doc) {
    if (!doc || !doc.body) return null;
    if (doc !== document && !doc.getElementById("ve-resize-overlay-style")) {
      var st = doc.createElement("style");
      st.id = "ve-resize-overlay-style";
      st.textContent = OVERLAY_STYLE_TEXT;
      (doc.head || doc.documentElement).appendChild(st);
    }
    var overlay = doc.getElementById("ve-resize-overlay");
    if (!overlay) {
      overlay = doc.createElement("div");
      overlay.id = "ve-resize-overlay";
      ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(function (dir) {
        var h = doc.createElement("div");
        h.className = "ve-resize-handle ve-rh-" + dir;
        h.setAttribute("data-ve-handle", dir);
        overlay.appendChild(h);
      });
      overlay.addEventListener(
        "mousedown",
        function (e) {
          var handleEl = e.target && e.target.closest ? e.target.closest(".ve-resize-handle") : null;
          if (!handleEl) return;
          e.preventDefault();
          e.stopPropagation();
          startResizeFromHandle(e, handleEl);
        },
        true
      );
      doc.body.appendChild(overlay);
    }
    return overlay;
  }

  function hideResizeOverlay(exceptDoc) {
    boundDocs.forEach(function (d) {
      if (exceptDoc && d === exceptDoc) return;
      var ov = d.getElementById && d.getElementById("ve-resize-overlay");
      if (ov) ov.classList.remove("ve-resize-visible");
    });
  }

  function updateResizeOverlay() {
    if (!state.active || !state.selectedEl || !state.selectedEl.ownerDocument) {
      hideResizeOverlay(null);
      return;
    }
    var el = state.selectedEl;
    if (el.getAttribute("data-ve-hidden") === "true" && !state.showHidden) {
      hideResizeOverlay(null);
      return;
    }
    var doc = el.ownerDocument;
    hideResizeOverlay(doc);
    var overlay = ensureResizeOverlayForDoc(doc);
    if (!overlay) return;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) {
      overlay.classList.remove("ve-resize-visible");
      return;
    }
    overlay.style.left = Math.round(rect.left) + "px";
    overlay.style.top = Math.round(rect.top) + "px";
    overlay.style.width = Math.max(8, Math.round(rect.width)) + "px";
    overlay.style.height = Math.max(8, Math.round(rect.height)) + "px";
    overlay.classList.add("ve-resize-visible");
  }

  function startResizeFromHandle(e, handleEl) {
    if (!state.active || !state.selectedEl) return;
    var el = state.selectedEl;
    var doc = el.ownerDocument;
    var win = doc.defaultView || window;
    var cs = win.getComputedStyle(el);
    var rect = el.getBoundingClientRect();

    resizeEl = el;
    resizeHandle = handleEl.getAttribute("data-ve-handle") || "se";
    resizeDocScale = getDocScale(doc);
    resizeElScale = parseFloat(el.getAttribute("data-ve-scale") || "1");
    if (isNaN(resizeElScale) || resizeElScale <= 0) resizeElScale = 1;

    // Inside an iframe, rect is already in iframe-local CSS px (only divide by el's own data-ve-scale)
    resizeBaseW = Math.max(12, rect.width / (resizeElScale || 1));
    resizeBaseH = Math.max(12, rect.height / (resizeElScale || 1));
    resizeAspect = resizeBaseW / (resizeBaseH || 1);
    state.aspectRatio = resizeAspect;
    resizeBaseTx = parseFloat(el.getAttribute("data-ve-tx") || "0") || 0;
    resizeBaseTy = parseFloat(el.getAttribute("data-ve-ty") || "0") || 0;
    resizeDisplay = cs.display;

    if (cs.boxSizing === "border-box") {
      resizeExtraW = 0;
      resizeExtraH = 0;
    } else {
      resizeExtraW =
        (parseFloat(cs.paddingLeft) || 0) +
        (parseFloat(cs.paddingRight) || 0) +
        (parseFloat(cs.borderLeftWidth) || 0) +
        (parseFloat(cs.borderRightWidth) || 0);
      resizeExtraH =
        (parseFloat(cs.paddingTop) || 0) +
        (parseFloat(cs.paddingBottom) || 0) +
        (parseFloat(cs.borderTopWidth) || 0) +
        (parseFloat(cs.borderBottomWidth) || 0);
    }

    resizeStartScreenX = e.screenX;
    resizeStartScreenY = e.screenY;
    state.isResizingElement = true;
  }

  function selectElement(el) {
    if (el && isEditorOrAnnotationNode(el)) return;
    if (state.selectedEl && state.selectedEl !== el) {
      var prevEl = state.selectedEl;
      if (state.isComposing && prevEl.hasAttribute("contenteditable")) {
        state.isComposing = false;
        var prevCompVal = getDirectText(prevEl);
        recordEditedText(prevEl, prevCompVal, null);
        state.dirtySelected = true;
      }
      prevEl.removeAttribute("data-ve-selected");
      prevEl.removeAttribute("contenteditable");
      if (prevEl.getAttribute("data-ve-draft") === "1") {
        var draftRes = discardOrCommitDraftText(prevEl);
        if (draftRes === "committed") {
          state.dirtySelected = false;
          performSaveNow("add-text");
        } else {
          state.dirtySelected = false;
        }
      } else {
        if (protectedTextMap.has(prevEl)) {
          writeProtectedTextToLiveEl(prevEl, protectedTextMap.get(prevEl).value, true);
        }
        if (state.dirtySelected) {
          syncElementChange(prevEl);
          state.dirtySelected = false;
        }
      }
    }

    state.selectedEl = el;
    state.dirtySelected = false;
    state.isComposing = false;
    if (!el) {
      populateInspectorUI(null);
      hideResizeOverlay(null);
      return;
    }

    el.setAttribute("data-ve-selected", "true");

    // Inline contenteditable on pure leaf text elements (mixed text+child elements edit cleanly via panel textarea)
    if (state.active && !state.dragMode && hasDirectTextEditability(el) && el.children.length === 0) {
      inlineEditStartText.set(el, getDirectText(el));
      el.setAttribute("contenteditable", "plaintext-only");
      el.setAttribute("spellcheck", "false");
      try { el.focus({ preventScroll: true }); } catch (e) {}
    } else {
      el.removeAttribute("contenteditable");
      var elDoc = el.ownerDocument || document;
      var elWin = elDoc.defaultView || window;
      [elDoc, document].forEach(function (d) {
        if (!d || !d.activeElement || d.activeElement === el) return;
        var aTag = d.activeElement.tagName ? d.activeElement.tagName.toLowerCase() : "";
        if (
          aTag === "input" ||
          aTag === "textarea" ||
          aTag === "select" ||
          d.activeElement.isContentEditable ||
          d.activeElement.hasAttribute("contenteditable")
        ) {
          try { d.activeElement.blur(); } catch (eBlurSel) {}
        }
      });
      try {
        var curSel = elWin.getSelection ? elWin.getSelection() : null;
        if (curSel && !curSel.isCollapsed) {
          var anchorEl = curSel.anchorNode && (curSel.anchorNode.nodeType === 1 ? curSel.anchorNode : curSel.anchorNode.parentElement);
          if (!anchorEl || !isEditorOrAnnotationNode(anchorEl)) {
            curSel.removeAllRanges();
          }
        }
      } catch (eSelClear) {}
      try { elWin.focus(); } catch (eWinFocus) {}
    }

    populateInspectorUI(el);
    updateResizeOverlay();
  }

  function populateInspectorUI(el) {
    var tagBadge = document.getElementById("ve-selected-tag");
    var emptyHint = document.getElementById("ve-empty-hint");
    var inspectorWrap = document.getElementById("ve-inspector-controls");
    if (!tagBadge || !inspectorWrap) return;

    if (!el) {
      tagBadge.textContent = "未选中";
      emptyHint.style.display = "block";
      inspectorWrap.style.display = "none";
      return;
    }

    emptyHint.style.display = "none";
    inspectorWrap.style.display = "flex";

    var doc = el.ownerDocument;
    var win = doc.defaultView || window;
    var cs = win.getComputedStyle(el);
    var curZLabel = el.style.zIndex || (cs.zIndex && cs.zIndex !== "auto" ? cs.zIndex : "auto");
    tagBadge.textContent = getElementLabel(el) + " · z:" + curZLabel;

    var textArea = document.getElementById("ve-prop-text");
    var textSection = document.getElementById("ve-section-text");
    if (hasDirectTextEditability(el)) {
      textSection.classList.remove("ve-hidden");
      textArea.value = getTrueSourceText(el);
    } else {
      textSection.classList.add("ve-hidden");
      textArea.value = "";
    }

    document.getElementById("ve-prop-color-picker").value = rgbToHex(cs.color);
    document.getElementById("ve-prop-color-hex").value = rgbToHex(cs.color);

    var bgHex =
      cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent"
        ? "#ffffff"
        : rgbToHex(cs.backgroundColor);
    document.getElementById("ve-prop-bg-picker").value = bgHex;
    document.getElementById("ve-prop-bg-hex").value =
      cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent"
        ? "transparent"
        : bgHex;

    document.getElementById("ve-prop-fontsize").value = parseInt(cs.fontSize, 10) || 14;
    document.getElementById("ve-prop-padding").value = el.style.padding || cs.padding || "";
    document.getElementById("ve-prop-margin").value = el.style.margin || cs.margin || "";
    document.getElementById("ve-prop-radius").value = parseInt(cs.borderRadius, 10) || 0;

    // Typography quick buttons (Bold / Align / Vertical Center)
    var fwNum = parseInt(cs.fontWeight, 10) || (cs.fontWeight === "bold" ? 700 : 400);
    var boldBtn = document.getElementById("ve-btn-bold");
    if (boldBtn) boldBtn.classList.toggle("ve-btn-active", fwNum >= 600);

    var ta = (el.style.textAlign || cs.textAlign || "").toLowerCase();
    var alignNorm = ta === "center" ? "center" : (ta === "right" || ta === "end" ? "right" : (ta === "left" || ta === "start" ? "left" : ""));
    var alignLeftBtn = document.getElementById("ve-btn-align-left");
    var alignCenterBtn = document.getElementById("ve-btn-align-center");
    var alignRightBtn = document.getElementById("ve-btn-align-right");
    if (alignLeftBtn) alignLeftBtn.classList.toggle("ve-btn-active", alignNorm === "left");
    if (alignCenterBtn) alignCenterBtn.classList.toggle("ve-btn-active", alignNorm === "center");
    if (alignRightBtn) alignRightBtn.classList.toggle("ve-btn-active", alignNorm === "right");

    var vcenterBtn = document.getElementById("ve-btn-vcenter");
    if (vcenterBtn) {
      var isColVC = cs.display.indexOf("flex") !== -1 && cs.flexDirection.indexOf("column") === 0;
      var isVCentered =
        cs.display.indexOf("flex") !== -1 &&
        (isColVC ? cs.justifyContent === "center" : cs.alignItems === "center");
      vcenterBtn.classList.toggle("ve-btn-active", isVCentered);
    }

    // Geometry W / H & Proportional Scale % (getBoundingClientRect inside iframe is already in iframe-local CSS px)
    var elScale = parseFloat(el.getAttribute("data-ve-scale") || "1");
    if (isNaN(elScale) || elScale <= 0) elScale = 1;
    var rect = el.getBoundingClientRect();
    var visualW = Math.max(0, Math.round(rect.width / (elScale || 1)));
    var visualH = Math.max(0, Math.round(rect.height / (elScale || 1)));
    if (visualW > 0 && visualH > 0) state.aspectRatio = visualW / visualH;

    var wInput = document.getElementById("ve-prop-width");
    var hInput = document.getElementById("ve-prop-height");
    var lockBtn = document.getElementById("ve-btn-lock-ratio");
    var scaleRange = document.getElementById("ve-prop-scale-range");
    var scaleNum = document.getElementById("ve-prop-scale-num");
    if (wInput) wInput.value = visualW;
    if (hInput) hInput.value = visualH;
    if (lockBtn) {
      lockBtn.classList.toggle("ve-btn-active", state.lockAspectRatio);
      lockBtn.textContent = state.lockAspectRatio ? "🔒 等比: 开" : "🔓 等比: 关";
    }
    var scalePct = Math.round(elScale * 100);
    if (scaleRange) scaleRange.value = Math.min(250, Math.max(25, scalePct));
    if (scaleNum) scaleNum.value = scalePct;

    var hideBtn = document.getElementById("ve-btn-hide-toggle");
    var isHidden = el.getAttribute("data-ve-hidden") === "true";
    hideBtn.textContent = isHidden ? "👁 恢复" : "🙈 隐藏";
    hideBtn.className = isHidden ? "ve-btn ve-btn-sm ve-btn-active" : "ve-btn ve-btn-sm ve-btn-danger";

    var isImg = el.tagName.toLowerCase() === "img";
    var currentSrc = isImg
      ? el.getAttribute("src") || ""
      : (cs.backgroundImage && cs.backgroundImage !== "none"
          ? (cs.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/) || [])[1] || ""
          : "");
    document.getElementById("ve-prop-img-src").value = currentSrc;
  }

  function moveSelectedSibling(direction) {
    var el = state.selectedEl;
    if (!el || !el.parentElement) return;
    var doc = el.ownerDocument;
    var ds = docStates.get(doc);

    var srcEl = ds ? resolveSourceElement(el, ds) : null;
    if (srcEl) {
      if (direction === "up") {
        var prev = el.previousElementSibling;
        while (prev && isEditorOrAnnotationNode(prev)) prev = prev.previousElementSibling;
        if (!prev) return;
        el.parentElement.insertBefore(el, prev);
        var srcPrev = srcEl.previousElementSibling;
        while (srcPrev && isEditorOrAnnotationNode(srcPrev)) srcPrev = srcPrev.previousElementSibling;
        if (srcEl.parentElement && srcPrev) {
          srcEl.parentElement.insertBefore(srcEl, srcPrev);
        }
      } else {
        var next = el.nextElementSibling;
        while (next && isEditorOrAnnotationNode(next)) next = next.nextElementSibling;
        if (!next) return;
        el.parentElement.insertBefore(next, el);
        var srcNext = srcEl.nextElementSibling;
        while (srcNext && isEditorOrAnnotationNode(srcNext)) srcNext = srcNext.nextElementSibling;
        if (srcEl.parentElement && srcNext) {
          srcEl.parentElement.insertBefore(srcNext, srcEl);
        }
      }
      pendingStaticDocs.add(doc);
      updateResizeOverlay();
      performSaveNow("reorder-" + direction);
      return;
    }

    // Dynamic sibling reorder
    var targetSibling = null;
    if (direction === "up") {
      targetSibling = el.previousElementSibling;
      while (targetSibling && isEditorOrAnnotationNode(targetSibling)) targetSibling = targetSibling.previousElementSibling;
      if (!targetSibling) return;
    } else {
      targetSibling = el.nextElementSibling;
      while (targetSibling && isEditorOrAnnotationNode(targetSibling)) targetSibling = targetSibling.nextElementSibling;
      if (!targetSibling) return;
    }

    var scope = getDocScope(doc);
    var scopeEdits = ensureScopeEdits(scope);
    var oldSelEl = buildStableSelector(el, doc);
    var oldSelOther = buildStableSelector(targetSibling, doc);

    if (direction === "up") {
      el.parentElement.insertBefore(el, targetSibling);
    } else {
      el.parentElement.insertBefore(targetSibling, el);
    }

    var newSelEl = buildStableSelector(el, doc);
    var newSelOther = buildStableSelector(targetSibling, doc);

    // Remap any existing patches on swapped siblings so post-reorder patches match
    var oldElPatch = scopeEdits.patches[oldSelEl];
    var oldOtherPatch = scopeEdits.patches[oldSelOther];
    if (oldElPatch) delete scopeEdits.patches[oldSelEl];
    if (oldOtherPatch) delete scopeEdits.patches[oldSelOther];
    if (oldElPatch) scopeEdits.patches[newSelEl] = oldElPatch;
    if (oldOtherPatch) scopeEdits.patches[newSelOther] = oldOtherPatch;

    var reorderOpIdx = scopeEdits.ops.length;
    el.setAttribute("data-ve-op-" + reorderOpIdx, "1");
    scopeEdits.ops.push({ type: "reorder", selector: oldSelEl, direction: direction });
    state.dirtyDynamic = true;
    touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
    updateResizeOverlay();
    performSaveNow("reorder-" + direction);
  }

  function assignUniqueCloneIds(rootNode, targetDoc, suffix, forcedMap) {
    if (!rootNode || !targetDoc) return {};
    var usedMap = forcedMap || {};
    var nodesWithId = [];
    if (rootNode.id) nodesWithId.push(rootNode);
    rootNode.querySelectorAll("[id]").forEach(function (n) { nodesWithId.push(n); });
    nodesWithId.forEach(function (n) {
      var oldId = n.id;
      if (usedMap[oldId]) {
        n.id = usedMap[oldId];
        return;
      }
      var candidate = oldId + "-" + suffix;
      var counter = 1;
      while (targetDoc.getElementById(candidate)) {
        counter += 1;
        candidate = oldId + "-" + suffix + "-" + counter;
      }
      usedMap[oldId] = candidate;
      n.id = candidate;
    });
    return usedMap;
  }

  function stripTransientAttrsFromClone(node) {
    if (!node || node.nodeType !== 1) return;
    var removeTransient = function (el) {
      if (el.hasAttribute("data-ve-orig-translate")) {
        var origTr = el.getAttribute("data-ve-orig-translate");
        if (origTr === "__none__") el.removeAttribute("translate");
        else el.setAttribute("translate", origTr);
        el.removeAttribute("data-ve-orig-translate");
      }
      if (el.hasAttribute("data-ve-added-notranslate")) {
        el.classList.remove("notranslate");
        el.removeAttribute("data-ve-added-notranslate");
      }
      el.removeAttribute("data-ve-selected");
      el.removeAttribute("data-ve-hover");
      el.removeAttribute("data-ve-draft");
      el.removeAttribute("data-ve-placeholder");
      el.removeAttribute("data-ve-created-op");
      el.removeAttribute("contenteditable");
      el.removeAttribute("spellcheck");
      Array.from(el.attributes || []).forEach(function (attr) {
        if (attr.name.indexOf("data-ve-op-") === 0 || attr.name.indexOf("data-ve-reordered-") === 0) {
          el.removeAttribute(attr.name);
        }
      });
    };
    removeTransient(node);
    if (node.querySelectorAll) {
      node.querySelectorAll("*").forEach(removeTransient);
    }
    if (typeof node.normalize === "function") {
      node.normalize();
    }
  }

  var ARTBOARD_SELECTOR =
    ".phone-frame, .artboard, .device-frame, .mobile-frame, [data-ve-artboard]";

  function findPrototypeRoot(el) {
    if (!el || !el.ownerDocument) return document.body;
    var doc = el.ownerDocument;
    if (el.matches && el.matches(ARTBOARD_SELECTOR)) return el;
    var inside = el.closest ? el.closest(ARTBOARD_SELECTOR) : null;
    if (inside) return inside;
    if (el.querySelector) {
      var childBoard = el.querySelector(ARTBOARD_SELECTOR);
      if (childBoard) return childBoard;
    }
    if (el.parentElement && el.parentElement.querySelector) {
      var sibBoard = el.parentElement.querySelector(ARTBOARD_SELECTOR);
      if (sibBoard) return sibBoard;
    }
    return doc.body || el.parentElement;
  }

  function isOuterLayoutWrapper(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    if (tag === "body" || tag === "html" || tag === "main") return true;
    if (el.matches && el.matches(".frames-row, .frame-unit, .board-section, .workspace-shell")) return true;
    if (el.querySelector && (!el.closest || !el.closest(ARTBOARD_SELECTOR)) && el.querySelector(ARTBOARD_SELECTOR)) {
      return true;
    }
    return false;
  }

  function isArtboardVisibleInViewport(root) {
    if (!root || !root.ownerDocument) return false;
    var doc = root.ownerDocument;
    var vh = window.innerHeight || 800;
    var vw = window.innerWidth || 1200;
    var r =
      doc === document
        ? root.getBoundingClientRect()
        : doc.defaultView && doc.defaultView.frameElement
          ? doc.defaultView.frameElement.getBoundingClientRect()
          : root.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 40 && r.top < vh - 40 && r.right > 40 && r.left < vw - 40;
  }

  function findDefaultVisibleArtboard() {
    var docs = [document];
    boundDocs.forEach(function (d) {
      if (d !== document) docs.push(d);
    });
    for (var d = 0; d < docs.length; d++) {
      var boards = Array.from(docs[d].querySelectorAll(ARTBOARD_SELECTOR));
      for (var i = 0; i < boards.length; i++) {
        if (isArtboardVisibleInViewport(boards[i])) return boards[i];
      }
      if (boards.length > 0) return boards[0];
    }
    return document.body;
  }

  function computeMaxZIndex(root) {
    if (!root || !root.ownerDocument) return 0;
    var win = root.ownerDocument.defaultView || window;
    var maxZ = 0;
    var all = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (isEditorOrAnnotationNode(node)) continue;
      var zStr = node.style.zIndex || win.getComputedStyle(node).zIndex;
      var zNum = parseInt(zStr, 10);
      if (!isNaN(zNum) && zNum > maxZ && zNum < 2147483000) {
        maxZ = zNum;
      }
    }
    return maxZ;
  }

  function findArtboardAtRect(doc, rect) {
    if (!doc || !rect) return null;
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var boards = Array.from(doc.querySelectorAll(ARTBOARD_SELECTOR));
    for (var i = 0; i < boards.length; i++) {
      var r = boards[i].getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        return boards[i];
      }
    }
    return null;
  }

  function bringSelectedToPrototypeTop() {
    var el = state.selectedEl;
    if (!el || !el.parentElement) return;
    var doc = el.ownerDocument;
    if (!doc || el === doc.body || el === doc.documentElement || isEditorOrAnnotationNode(el)) return;

    var elRectInitial = el.getBoundingClientRect();
    var root = findPrototypeRoot(el);
    if (el !== root && !isOuterLayoutWrapper(el)) {
      var hitBoard = findArtboardAtRect(doc, elRectInitial);
      if (hitBoard) {
        root = hitBoard;
      } else if (root && root.matches && root.matches(ARTBOARD_SELECTOR)) {
        var rBounds = root.getBoundingClientRect();
        var cx0 = elRectInitial.left + elRectInitial.width / 2;
        var cy0 = elRectInitial.top + elRectInitial.height / 2;
        if (cx0 < rBounds.left || cx0 > rBounds.right || cy0 < rBounds.top || cy0 > rBounds.bottom) {
          root = doc.querySelector(".canvas-main") || doc.body;
        }
      }
    }
    if (!root) return;
    var win = doc.defaultView || window;

    // If the artboard root itself is selected, just bump its z-index
    if (el === root) {
      var csRootSelf = win.getComputedStyle(el);
      if (csRootSelf.position === "static") el.style.position = "relative";
      var nextRootZ = Math.max(10, (parseInt(csRootSelf.zIndex, 10) || 0) + 1);
      el.style.zIndex = String(nextRootZ);
      state.dirtySelected = true;
      populateInspectorUI(el);
      updateResizeOverlay();
      saveAndNotify("bring-to-front", "已提升画板层级 z:" + nextRootZ + " ✓");
      return;
    }

    var ds = docStates.get(doc);
    var elRect = el.getBoundingClientRect();
    var rootRect = root.getBoundingClientRect();
    var rootCs = win.getComputedStyle(root);
    if (rootCs.position === "static") {
      root.style.position = "relative";
      syncElementChange(root);
    }

    var elScale = parseFloat(el.getAttribute("data-ve-scale") || "1");
    if (isNaN(elScale) || elScale <= 0) elScale = 1;
    var unscaledW = elRect.width / elScale;
    var unscaledH = elRect.height / elScale;
    var offsetLeftFix = (unscaledW - elRect.width) / 2;
    var offsetTopFix = (unscaledH - elRect.height) / 2;

    var scrollLeft = root === doc.body ? 0 : root.scrollLeft;
    var scrollTop = root === doc.body ? 0 : root.scrollTop;
    var leftPx = Math.round(elRect.left - rootRect.left - (root.clientLeft || 0) + scrollLeft - offsetLeftFix);
    var topPx = Math.round(elRect.top - rootRect.top - (root.clientTop || 0) + scrollTop - offsetTopFix);
    var nextZ = Math.max(999, computeMaxZIndex(root) + 1);

    // Capture source nodes BEFORE moving DOM nodes
    var srcEl = ds ? resolveSourceElement(el, ds) : null;
    var srcRoot = ds ? resolveSourceElement(root, ds) : null;
    var isStatic = Boolean(srcEl && srcRoot);

    // Dynamic ops metadata BEFORE moving
    var scope = !isStatic ? getDocScope(doc) : null;
    var oldSelEl = !isStatic ? buildStableSelector(el, doc) : "";
    var rootSel = !isStatic ? buildStableSelector(root, doc) : "";
    var oldParent = el.parentElement;
    var beforePairs = [];
    if (!isStatic && oldParent) {
      Array.from(oldParent.children)
        .filter(function (s) { return !isEditorOrAnnotationNode(s) && s !== el; })
        .forEach(function (sib) {
          beforePairs.push([sib, buildStableSelector(sib, doc)]);
        });
    }

    var tag = el.tagName.toLowerCase();
    var csEl = win.getComputedStyle(el);
    var isLeafSingleLine =
      el.children.length === 0 &&
      (csEl.whiteSpace === "nowrap" || (unscaledH > 0 && unscaledH <= 42));
    if (tag !== "svg" && tag !== "img" && !el.style.width && unscaledW > 0) {
      if (isLeafSingleLine) {
        el.style.whiteSpace = "nowrap";
      } else {
        el.style.width = Math.ceil(unscaledW) + "px";
      }
    }
    el.removeAttribute("data-ve-tx");
    el.removeAttribute("data-ve-ty");
    applyElementTransform(el);
    el.style.position = "absolute";
    el.style.left = leftPx + "px";
    el.style.top = topPx + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.margin = "0";
    el.style.zIndex = String(nextZ);

    var needsMove = el.parentElement !== root || el !== root.lastElementChild;
    if (needsMove) {
      root.appendChild(el);
    }

    if (isStatic) {
      if (srcEl && srcRoot && needsMove) {
        srcRoot.appendChild(srcEl);
      }
      syncElementChange(el);
      pendingStaticDocs.add(doc);
    } else if (scope && oldSelEl && rootSel) {
      var scopeEdits = ensureScopeEdits(scope);
      if (needsMove) {
        var shiftedPatches = {};
        beforePairs.forEach(function (pair) {
          var newSibSel = buildStableSelector(pair[0], doc);
          if (pair[1] && newSibSel && pair[1] !== newSibSel && scopeEdits.patches[pair[1]]) {
            shiftedPatches[newSibSel] = scopeEdits.patches[pair[1]];
            delete scopeEdits.patches[pair[1]];
          }
        });
        Object.keys(shiftedPatches).forEach(function (k) {
          scopeEdits.patches[k] = shiftedPatches[k];
        });
        if (scopeEdits.patches[oldSelEl]) {
          var movedPatch = scopeEdits.patches[oldSelEl];
          delete scopeEdits.patches[oldSelEl];
          var newMovedSel = buildStableSelector(el, doc);
          if (newMovedSel) scopeEdits.patches[newMovedSel] = movedPatch;
        }
        var opIdx = scopeEdits.ops.length;
        el.setAttribute("data-ve-op-" + opIdx, "1");
        scopeEdits.ops.push({
          type: "promoteTop",
          selector: oldSelEl,
          rootSelector: rootSel,
          left: leftPx + "px",
          top: topPx + "px",
          zIndex: String(nextZ),
        });
      }
      syncElementChange(el);
      state.dirtyDynamic = true;
      touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
    }

    state.dirtySelected = false;
    populateInspectorUI(el);
    updateResizeOverlay();
    saveAndNotify("bring-to-front", "已置于当前页面最顶层 (z:" + nextZ + ") ✓");
    showToast("已置于当前页面最顶层 (z:" + nextZ + ")");
  }

  function duplicateSelectedElement() {
    var el = state.selectedEl;
    if (!el || !el.parentElement) return;
    var doc = el.ownerDocument;
    if (!doc || el === doc.body || el === doc.documentElement || isEditorOrAnnotationNode(el)) return;
    var elTag = el.tagName ? el.tagName.toLowerCase() : "";
    if (elTag === "svg" || elTag === "img" || Boolean(getSingleVisibleIconChild(el))) {
      if (copySelectedElement(null) && state.copiedElement) {
        pasteCopiedElementPayload(state.copiedElement);
        showToast("已复制图标图层 ✓（独立悬浮可叠加，不挤占原位置）");
      }
      return;
    }
    var ds = docStates.get(doc);

    var srcEl = ds ? resolveSourceElement(el, ds) : null;
    if (srcEl) {
      var staticSuffix = "copy-" + Date.now().toString(36).slice(-4);

      var liveClone = el.cloneNode(true);
      stripTransientAttrsFromClone(liveClone);
      var idMap = assignUniqueCloneIds(liveClone, doc, staticSuffix, null);

      var origCs = (doc.defaultView || window).getComputedStyle(el);
      if (origCs.position === "absolute" || origCs.position === "fixed") {
        var curTx = parseFloat(liveClone.getAttribute("data-ve-tx") || "0") || 0;
        var curTy = parseFloat(liveClone.getAttribute("data-ve-ty") || "0") || 0;
        liveClone.setAttribute("data-ve-tx", String(curTx + 14));
        liveClone.setAttribute("data-ve-ty", String(curTy + 14));
        applyElementTransform(liveClone);
        var origZ = parseInt(origCs.zIndex, 10);
        if (!isNaN(origZ)) liveClone.style.zIndex = String(origZ + 1);
      }

      el.parentElement.insertBefore(liveClone, el.nextElementSibling);

      if (srcEl && srcEl.parentElement) {
        var srcClone = srcEl.cloneNode(true);
        stripTransientAttrsFromClone(srcClone);
        assignUniqueCloneIds(srcClone, ds.rawSourceDoc, staticSuffix, idMap);
        srcEl.parentElement.insertBefore(srcClone, srcEl.nextElementSibling);
      }

      if (editedTextMap.has(el)) {
        var editedOrigStatic = editedTextMap.get(el);
        editedTextMap.set(liveClone, Object.assign({}, editedOrigStatic));
        protectedTextMap.set(liveClone, {
          value: editedOrigStatic.value,
          isLeaf: editedOrigStatic.isLeaf,
          restoreCount: 0,
          windowStart: 0,
          warned: false,
        });
        ensureProtectedTextObserver(doc);
        writeProtectedTextToLiveEl(liveClone, editedOrigStatic.value, true);
      }

      syncElementChange(liveClone);
      pendingStaticDocs.add(doc);
      selectElement(liveClone);
      updateHiddenCountUI();
      saveAndNotify("duplicate", "已复制组件 ✓（点「⬆ 最顶层」可浮在页面最上方）");
      return;
    }

    // Dynamic JS-rendered element duplicate
    var scope = getDocScope(doc);
    var scopeEdits = ensureScopeEdits(scope);
    var parent = el.parentElement;
    var oldSelEl = buildStableSelector(el, doc);
    if (!oldSelEl) return;

    var siblingsBefore = Array.from(parent.children).filter(function (s) {
      return !isEditorOrAnnotationNode(s);
    });
    var beforePairs = siblingsBefore.map(function (sib) {
      return [sib, buildStableSelector(sib, doc)];
    });

    var opIdx = scopeEdits.ops.length;
    var suffix = "copy" + (opIdx + 1);
    var clone = el.cloneNode(true);
    stripTransientAttrsFromClone(clone);
    assignUniqueCloneIds(clone, doc, suffix, null);
    parent.insertBefore(clone, el.nextElementSibling);

    // Remap shifted sibling patches after inserting clone
    var shiftedPatches = {};
    beforePairs.forEach(function (pair) {
      var sib = pair[0];
      var oldSibSel = pair[1];
      var newSibSel = buildStableSelector(sib, doc);
      if (oldSibSel && newSibSel && oldSibSel !== newSibSel && scopeEdits.patches[oldSibSel]) {
        shiftedPatches[newSibSel] = scopeEdits.patches[oldSibSel];
        delete scopeEdits.patches[oldSibSel];
      }
    });
    Object.keys(shiftedPatches).forEach(function (k) {
      scopeEdits.patches[k] = shiftedPatches[k];
    });

    clone.setAttribute("data-ve-op-" + opIdx, "1");
    clone.setAttribute("data-ve-created-op", String(opIdx));
    scopeEdits.ops.push({ type: "duplicate", selector: oldSelEl, suffix: suffix });

    var newSelEl = buildStableSelector(el, doc);
    var cloneSel = buildStableSelector(clone, doc);
    if (cloneSel) {
      var srcPatch = scopeEdits.patches[newSelEl] || scopeEdits.patches[oldSelEl];
      if (srcPatch) {
        scopeEdits.patches[cloneSel] = JSON.parse(JSON.stringify(srcPatch));
      }
    }

    selectElement(clone);
    if (editedTextMap.has(el)) {
      var editedOrigDyn = editedTextMap.get(el);
      editedTextMap.set(clone, Object.assign({}, editedOrigDyn));
      protectedTextMap.set(clone, {
        value: editedOrigDyn.value,
        isLeaf: editedOrigDyn.isLeaf,
        restoreCount: 0,
        windowStart: 0,
        warned: false,
      });
      ensureProtectedTextObserver(doc);
      writeProtectedTextToLiveEl(clone, editedOrigDyn.value, true);
    }
    syncElementChange(clone);
    state.dirtyDynamic = true;
    touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
    updateHiddenCountUI();
    performSaveNow("duplicate");
  }

  function deleteSelectedElement() {
    var el = state.selectedEl;
    if (!el || !el.parentElement) return;
    var doc = el.ownerDocument;
    if (
      !doc ||
      el === doc.body ||
      el === doc.documentElement ||
      isEditorOrAnnotationNode(el) ||
      (el.matches && el.matches(".workspace-shell, .canvas-main, #board-sidebar"))
    ) {
      setSaveStatus("error", "页面主框架不可直接删除");
      return;
    }

    if (el.getAttribute("data-ve-draft") === "1") {
      el.removeAttribute("data-ve-draft");
      el.removeAttribute("data-ve-placeholder");
      editedTextMap.delete(el);
      protectedTextMap.delete(el);
      el.remove();
      state.selectedEl = null;
      state.dirtySelected = false;
      populateInspectorUI(null);
      hideResizeOverlay(null);
      updateHiddenCountUI();
      showToast("已取消新建文本");
      return;
    }

    var ds = docStates.get(doc);
    var srcEl = ds ? resolveSourceElement(el, ds) : null;
    if (srcEl) {
      clearStaleDynamicPatch(el, doc, ds);
      editedTextMap.delete(el);
      protectedTextMap.delete(el);
      el.remove();
      if (srcEl && srcEl.parentElement) {
        srcEl.remove();
      }
      pendingStaticDocs.add(doc);
      selectElement(null);
      updateHiddenCountUI();
      saveAndNotify("delete", "已删除组件 ✓（可按 ⌘Z 撤销）");
      return;
    }

    // Dynamic JS-rendered element delete
    var scope = getDocScope(doc);
    var scopeEdits = ensureScopeEdits(scope);
    var oldSelEl = buildStableSelector(el, doc);
    var parent = el.parentElement;
    var nextSib = el.nextSibling;
    var beforePairs = [];
    if (parent) {
      Array.from(parent.children)
        .filter(function (s) { return !isEditorOrAnnotationNode(s) && s !== el; })
        .forEach(function (sib) {
          beforePairs.push([sib, buildStableSelector(sib, doc)]);
        });
    }

    var survivingSibs = parent ? Array.from(parent.children).filter(function (c) { return c !== el; }) : [];
    editedTextMap.delete(el);
    protectedTextMap.delete(el);
    el.remove();

    if (oldSelEl) {
      delete scopeEdits.patches[oldSelEl];
      var shiftedPatches = {};
      beforePairs.forEach(function (pair) {
        var newSibSel = buildStableSelector(pair[0], doc);
        if (pair[1] && newSibSel && pair[1] !== newSibSel && scopeEdits.patches[pair[1]]) {
          shiftedPatches[newSibSel] = scopeEdits.patches[pair[1]];
          delete scopeEdits.patches[pair[1]];
        }
      });
      Object.keys(shiftedPatches).forEach(function (k) {
        scopeEdits.patches[k] = shiftedPatches[k];
      });
      var removeOpIdx = scopeEdits.ops.length;
      scopeEdits.ops.push({ type: "remove", selector: oldSelEl });
      if (doc.defaultView && typeof doc.defaultView.__VE_MARK_REMOVED__ === "function" && parent) {
        doc.defaultView.__VE_MARK_REMOVED__(scope, removeOpIdx, oldSelEl, parent, survivingSibs);
      }
      if (parent) {
        removedDynamicOps.push({
          doc: doc,
          scope: scope,
          opIdx: removeOpIdx,
          parent: parent,
          nextSibling: nextSib,
          node: el,
        });
        if (removedDynamicOps.length > 40) removedDynamicOps.shift();
      }
    }

    state.dirtyDynamic = true;
    touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
    selectElement(null);
    updateHiddenCountUI();
    saveAndNotify("delete", "已删除组件 ✓（可按 ⌘Z 撤销）");
  }

  async function uploadImageFileToProject(file, docPathname) {
    if (state.serverAvailable) {
      var uploadOpts = {
        method: "POST",
        headers: {
          "Content-Type": file.type || "image/png",
          "X-Filename": encodeURIComponent(file.name || "image.png"),
        },
      };
      if (window.__VE_EXTENSION_BRIDGE__) {
        uploadOpts.bodyBase64 = await new Promise(function (resolve) {
          var reader = new FileReader();
          reader.onload = function () {
            var s = String(reader.result || "");
            resolve(s.indexOf(",") !== -1 ? s.split(",")[1] : s);
          };
          reader.readAsDataURL(file);
        });
      } else {
        uploadOpts.body = file;
      }
      var res = await apiFetch(CONFIG.uploadUrl, uploadOpts);
      var data = await res.json();
      if (res.ok && data && data.ok && (data.rootRelativePath || data.src)) {
        return data.rootRelativePath
          ? computeRelativeAssetPath(docPathname, data.rootRelativePath)
          : data.src;
      }
      throw new Error((data && data.error) || "图片上传失败");
    }
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.readAsDataURL(file);
    });
  }

  async function handleImageFileUpload(file, targetEl) {
    var el = targetEl || state.selectedEl;
    if (!el || !file) return;
    var doc = el.ownerDocument;
    var ds = docStates.get(doc);
    var docPathname = ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname);

    setSaveStatus("saving", "正在上传替换图片...");
    var newSrc = "";
    try {
      newSrc = await uploadImageFileToProject(file, docPathname);
    } catch (err) {
      setSaveStatus("error", "图片上传失败: " + err.message);
      return;
    }

    applyImageSrcToElement(el, newSrc);
  }

  function applyImageSrcToElement(el, newSrc) {
    if (!el || !newSrc) return;
    var tag = el.tagName.toLowerCase();
    if (tag === "img") {
      el.setAttribute("src", newSrc);
    } else {
      el.style.backgroundImage = 'url("' + newSrc + '")';
      if (!el.style.backgroundSize) el.style.backgroundSize = tag === "svg" ? "contain" : "cover";
      if (!el.style.backgroundRepeat) el.style.backgroundRepeat = "no-repeat";
      if (!el.style.backgroundPosition) el.style.backgroundPosition = "center";
      el.setAttribute("data-ve-image-src", newSrc);
      if (tag === "svg") {
        Array.from(el.children).forEach(function (c) { c.style.display = "none"; });
      } else if (el.children.length === 1 && el.children[0].tagName.toLowerCase() === "svg") {
        el.children[0].style.display = "none";
      }
    }
    var srcInput = document.getElementById("ve-prop-img-src");
    if (srcInput) srcInput.value = newSrc;
    state.dirtySelected = true;
    syncElementChange(el);
    performSaveNow("replace-image");
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  var SVG_COPY_ATTRS = ["viewBox", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"];

  function parseAndSanitizeSvg(rawText, targetDoc) {
    if (!rawText || typeof rawText !== "string") return null;
    var match = rawText.match(/<svg\b[\s\S]*?<\/svg>/i);
    if (!match) return null;
    var svgCode = match[0];
    if (!/\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svgCode)) {
      svgCode = svgCode.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    var parsedSvg = null;
    try {
      var xmlDoc = new DOMParser().parseFromString(svgCode, "image/svg+xml");
      if (xmlDoc && !xmlDoc.querySelector("parsererror") && xmlDoc.documentElement && xmlDoc.documentElement.tagName.toLowerCase() === "svg") {
        parsedSvg = xmlDoc.documentElement;
      }
    } catch (e) {
      parsedSvg = null;
    }
    if (!parsedSvg) {
      try {
        var htmlDoc = new DOMParser().parseFromString(svgCode, "text/html");
        parsedSvg = htmlDoc ? htmlDoc.querySelector("svg") : null;
      } catch (e2) {
        parsedSvg = null;
      }
    }
    if (!parsedSvg) return null;

    var doc = targetDoc || document;
    var imported = doc.importNode(parsedSvg, true);
    imported.querySelectorAll("script,foreignObject,iframe,object,embed").forEach(function (bad) {
      bad.remove();
    });

    var sanitizeNode = function (node) {
      if (!node || node.nodeType !== 1) return;
      Array.from(node.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var val = String(attr.value || "").trim();
        if (name.indexOf("on") === 0 || name.indexOf("data-ve-") === 0 || name === "contenteditable" || name === "spellcheck") {
          node.removeAttribute(attr.name);
        } else if ((name === "href" || name === "xlink:href") && /^javascript:/i.test(val)) {
          node.removeAttribute(attr.name);
        }
      });
    };
    sanitizeNode(imported);
    imported.querySelectorAll("*").forEach(sanitizeNode);

    if (!imported.getAttribute("viewBox")) {
      var rawW = parseFloat(imported.getAttribute("width"));
      var rawH = parseFloat(imported.getAttribute("height"));
      if (!isNaN(rawW) && rawW > 0 && !isNaN(rawH) && rawH > 0) {
        imported.setAttribute("viewBox", "0 0 " + rawW + " " + rawH);
      } else {
        imported.setAttribute("viewBox", "0 0 24 24");
      }
    }

    // Deduplicate internal <defs>/<clipPath>/<linearGradient> IDs against host document
    var idNodes = imported.querySelectorAll("[id]");
    if (idNodes.length > 0) {
      var idSuffix = "-ve" + Date.now().toString(36).slice(-4);
      var idMap = {};
      idNodes.forEach(function (n) {
        var oldId = n.getAttribute("id");
        if (oldId && doc.getElementById(oldId)) {
          var nextId = oldId + idSuffix;
          idMap[oldId] = nextId;
          n.setAttribute("id", nextId);
        }
      });
      var remappedKeys = Object.keys(idMap);
      if (remappedKeys.length > 0) {
        var updateRefs = function (el) {
          Array.from(el.attributes || []).forEach(function (attr) {
            var v = attr.value;
            if (!v) return;
            var changed = v;
            remappedKeys.forEach(function (oldId) {
              var nextId = idMap[oldId];
              changed = changed.replace(new RegExp("url\\(#" + oldId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\)", "g"), "url(#" + nextId + ")");
              if (changed === "#" + oldId) changed = "#" + nextId;
            });
            if (changed !== v) el.setAttribute(attr.name, changed);
          });
        };
        updateRefs(imported);
        imported.querySelectorAll("*").forEach(updateRefs);
      }
    }
    return imported;
  }

  function serializeCleanSvgForClipboard(svgEl) {
    if (!svgEl || !svgEl.ownerDocument) return "";
    var doc = svgEl.ownerDocument;
    var clone = svgEl.cloneNode(true);
    stripTransientAttrsFromClone(clone);
    clone.removeAttribute("data-ve-tx");
    clone.removeAttribute("data-ve-ty");
    clone.removeAttribute("data-ve-scale");
    clone.style.position = "";
    clone.style.left = "";
    clone.style.top = "";
    clone.style.right = "";
    clone.style.bottom = "";
    clone.style.margin = "";
    clone.style.zIndex = "";
    clone.style.transform = "";
    if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", SVG_NS);

    // Resolve <use href="#symbol-id"> sprites into self-contained standalone SVG
    var uses = Array.from(clone.querySelectorAll("use"));
    uses.forEach(function (useEl) {
      var ref = useEl.getAttribute("href") || useEl.getAttribute("xlink:href") || "";
      if (ref.charAt(0) === "#") {
        var sym = doc.getElementById(ref.slice(1));
        if (sym) {
          if (!clone.getAttribute("viewBox") && sym.getAttribute("viewBox")) {
            clone.setAttribute("viewBox", sym.getAttribute("viewBox"));
          }
          var frag = doc.createDocumentFragment();
          Array.from(sym.childNodes).forEach(function (ch) {
            frag.appendChild(ch.cloneNode(true));
          });
          useEl.replaceWith(frag);
        }
      }
    });

    var cs = (doc.defaultView || window).getComputedStyle(svgEl);
    var rect = svgEl.getBoundingClientRect();
    var visualW = Math.round(rect.width || parseFloat(cs.width) || 0);
    var visualH = Math.round(rect.height || parseFloat(cs.height) || 0);
    if (!clone.style.color && cs.color) {
      clone.style.color = cs.color;
    }
    if (visualW > 0) {
      if (!clone.getAttribute("width")) clone.setAttribute("width", String(visualW));
      if (clone.style.width) clone.style.width = visualW + "px";
    }
    if (visualH > 0) {
      if (!clone.getAttribute("height")) clone.setAttribute("height", String(visualH));
      if (clone.style.height) clone.style.height = visualH + "px";
    }
    if (!clone.getAttribute("fill") && cs.fill === "none") clone.setAttribute("fill", "none");
    if (!clone.getAttribute("stroke") && cs.stroke && cs.stroke !== "none") {
      clone.setAttribute("stroke", "currentColor");
      if (!clone.getAttribute("stroke-width") && cs.strokeWidth) {
        clone.setAttribute("stroke-width", cs.strokeWidth);
      }
      if (!clone.getAttribute("stroke-linecap") && cs.strokeLinecap && cs.strokeLinecap !== "butt") {
        clone.setAttribute("stroke-linecap", cs.strokeLinecap);
      }
      if (!clone.getAttribute("stroke-linejoin") && cs.strokeLinejoin && cs.strokeLinejoin !== "miter") {
        clone.setAttribute("stroke-linejoin", cs.strokeLinejoin);
      }
    }
    return new XMLSerializer().serializeToString(clone);
  }

  function getSingleVisibleIconChild(el) {
    if (!el || el.nodeType !== 1) return null;
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) return null;
    }
    var visible = Array.from(el.children || []).filter(function (c) {
      return !isEditorOrAnnotationNode(c) &&
        c.getAttribute("data-ve-hidden") !== "true" &&
        c.style.display !== "none";
    });
    if (visible.length === 1) {
      var tag = visible[0].tagName.toLowerCase();
      if (tag === "svg" || tag === "img") return visible[0];
    }
    return null;
  }

  function isPlaceholderOrEmptyContainer(el) {
    if (!el || el.nodeType !== 1) return false;
    var visibleChildren = Array.from(el.children || []).filter(function (c) {
      return !isEditorOrAnnotationNode(c) &&
        c.getAttribute("data-ve-hidden") !== "true" &&
        c.style.display !== "none";
    });
    if (visibleChildren.length > 0) return false;
    var txt = (el.textContent || "").trim();
    return txt === "" || /^\[?\s*(icon|ico|图标|img|image|avatar|logo)\s*\]?$/i.test(txt);
  }

  function computePastedIconSize(containerEl) {
    var rect = containerEl.getBoundingClientRect();
    if (rect.height > 0 && rect.height <= 44 && rect.width > 0) {
      return Math.max(14, Math.min(20, Math.round(rect.height * 0.55)));
    }
    if (rect.width > 0 && rect.height > 0 && isPlaceholderOrEmptyContainer(containerEl)) {
      return Math.max(16, Math.min(48, Math.round(Math.min(rect.width, rect.height) * 0.5)));
    }
    return 18;
  }

  function replaceSvgElementWithParsed(targetSvg, pastedSvg) {
    var doc = targetSvg.ownerDocument;
    var ds = docStates.get(doc);
    targetSvg.style.backgroundImage = "";
    targetSvg.removeAttribute("data-ve-image-src");

    var applySvgAttrsAndChildren = function (dest, src, preserveDestStyleAndClass) {
      SVG_COPY_ATTRS.forEach(function (attr) {
        var val = src.getAttribute(attr);
        if (val != null && val !== "") dest.setAttribute(attr, val);
        else if (!preserveDestStyleAndClass) dest.removeAttribute(attr);
      });
      if (!preserveDestStyleAndClass) {
        if (src.getAttribute("width")) dest.setAttribute("width", src.getAttribute("width"));
        if (src.getAttribute("height")) dest.setAttribute("height", src.getAttribute("height"));
      }
      dest.innerHTML = "";
      Array.from(src.childNodes).forEach(function (ch) {
        dest.appendChild(dest.ownerDocument.importNode(ch, true));
      });
    };

    var hasHostClassOrSize = Boolean(
      targetSvg.getAttribute("class") ||
      targetSvg.style.width ||
      targetSvg.style.height ||
      (targetSvg.getAttribute("width") && targetSvg.getAttribute("height"))
    );
    applySvgAttrsAndChildren(targetSvg, pastedSvg, hasHostClassOrSize);

    var srcEl = ds ? resolveSourceElement(targetSvg, ds) : null;
    if (srcEl) {
      applySvgAttrsAndChildren(srcEl, pastedSvg, hasHostClassOrSize);
      srcEl.style.backgroundImage = "";
      srcEl.removeAttribute("data-ve-image-src");
      pendingStaticDocs.add(doc);
      syncElementChange(targetSvg);
    } else {
      var scope = getDocScope(doc);
      var selector = buildStableSelector(targetSvg, doc);
      if (selector) {
        captureOrigIfNeeded(targetSvg, doc, scope, selector);
        var scopeEdits = ensureScopeEdits(scope);
        var patch = scopeEdits.patches[selector] || {};
        patch.svgHtml = targetSvg.innerHTML;
        var svgAttrs = {};
        SVG_COPY_ATTRS.forEach(function (attr) {
          svgAttrs[attr] = targetSvg.getAttribute(attr);
        });
        patch.svgAttrs = svgAttrs;
        delete patch.imageSrc;
        scopeEdits.patches[selector] = patch;
        state.dirtyDynamic = true;
        touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
        syncElementChange(targetSvg);
      }
    }

    selectElement(targetSvg);
    performSaveNow("paste-icon");
  }

  function insertIconNodeIntoContainer(containerEl, iconNode, isPlaceholder) {
    var doc = containerEl.ownerDocument;
    var ds = docStates.get(doc);
    var insertAsOverlay = !isPlaceholder;
    var targetContainer = insertAsOverlay ? findPrototypeRoot(containerEl) : containerEl;

    if (insertAsOverlay) {
      var rootWin = doc.defaultView || window;
      var rootCs = rootWin.getComputedStyle(targetContainer);
      if (rootCs.position === "static") {
        targetContainer.style.position = "relative";
        syncElementChange(targetContainer);
      }
      var leftPx = 24;
      var topPx = 96;
      if (containerEl && containerEl !== targetContainer && !isOuterLayoutWrapper(containerEl) && targetContainer.contains(containerEl)) {
        var rRect = targetContainer.getBoundingClientRect();
        var cRect = containerEl.getBoundingClientRect();
        var sLeft = targetContainer === doc.body ? 0 : targetContainer.scrollLeft;
        var sTop = targetContainer === doc.body ? 0 : targetContainer.scrollTop;
        leftPx = Math.max(0, Math.round(cRect.left - rRect.left - (targetContainer.clientLeft || 0) + sLeft));
        topPx = Math.max(0, Math.round(cRect.top - rRect.top - (targetContainer.clientTop || 0) + sTop));
      }
      var nextTopZ = Math.max(999, computeMaxZIndex(targetContainer) + 1);
      iconNode.style.position = "absolute";
      iconNode.style.left = leftPx + "px";
      iconNode.style.top = topPx + "px";
      iconNode.style.zIndex = String(nextTopZ);
      iconNode.style.margin = "0";
      targetContainer.appendChild(iconNode);
    } else if (isPlaceholder) {
      editedTextMap.delete(targetContainer);
      protectedTextMap.delete(targetContainer);
      targetContainer.textContent = "";
      targetContainer.appendChild(iconNode);
    } else {
      if (editedTextMap.has(targetContainer)) {
        editedTextMap.get(targetContainer).isLeaf = false;
      }
      if (protectedTextMap.has(targetContainer)) {
        protectedTextMap.get(targetContainer).isLeaf = false;
      }
      if (!iconNode.style.position) iconNode.style.position = "relative";
      if (!iconNode.style.zIndex) iconNode.style.zIndex = "10";
      targetContainer.insertBefore(iconNode, targetContainer.firstChild);
    }

    var srcContainer = ds ? resolveSourceElement(targetContainer, ds) : null;
    if (srcContainer) {
      var srcIcon = ds.rawSourceDoc.importNode(iconNode, true);
      stripTransientAttrsFromClone(srcIcon);
      if (insertAsOverlay) {
        srcContainer.appendChild(srcIcon);
      } else if (isPlaceholder) {
        srcContainer.textContent = "";
        srcContainer.appendChild(srcIcon);
      } else {
        srcContainer.insertBefore(srcIcon, srcContainer.firstChild);
      }
      pendingStaticDocs.add(doc);
    } else {
      var scope = getDocScope(doc);
      var containerSel = buildStableSelector(targetContainer, doc);
      if (containerSel) {
        var scopeEdits = ensureScopeEdits(scope);
        var opIdx = scopeEdits.ops.length;
        var cleanClone = iconNode.cloneNode(true);
        stripTransientAttrsFromClone(cleanClone);
        var cleanHtml = cleanClone.outerHTML || new XMLSerializer().serializeToString(cleanClone);
        iconNode.setAttribute("data-ve-op-" + opIdx, "1");
        iconNode.setAttribute("data-ve-created-op", String(opIdx));
        scopeEdits.ops.push({
          type: "insertIcon",
          selector: containerSel,
          position: insertAsOverlay ? "append" : (isPlaceholder ? "replace" : "prepend"),
          html: cleanHtml,
        });
        state.dirtyDynamic = true;
        touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname));
        pushApplyDataToDoc(doc, state.visualEdits);
      }
    }

    selectElement(iconNode);
    saveAndNotify("paste-icon", insertAsOverlay ? "已粘贴到画板最顶层 ✓（可直接拖拽摆放）" : "");
  }

  function applyPastedSvgToTarget(targetEl, rawSvgText) {
    if (!targetEl) return false;
    var doc = targetEl.ownerDocument;
    var parsedSvg = parseAndSanitizeSvg(rawSvgText, doc);
    if (!parsedSvg) return false;

    var isPlaceholder = isPlaceholderOrEmptyContainer(targetEl);
    var size = computePastedIconSize(targetEl);
    parsedSvg.removeAttribute("width");
    parsedSvg.removeAttribute("height");
    parsedSvg.style.width = size + "px";
    parsedSvg.style.height = size + "px";
    parsedSvg.style.flexShrink = "0";
    parsedSvg.style.display = "inline-block";
    parsedSvg.style.verticalAlign = "middle";
    insertIconNodeIntoContainer(targetEl, parsedSvg, isPlaceholder);
    return true;
  }

  async function applyPastedImageFileToTarget(targetEl, file) {
    if (!targetEl || !file) return false;
    var doc = targetEl.ownerDocument;
    var ds = docStates.get(doc);
    var docPathname = ds ? ds.pathname : normalizePathname(doc.defaultView.location.pathname);

    setSaveStatus("saving", "正在上传粘贴的图标/图片...");
    var newSrc = "";
    try {
      newSrc = await uploadImageFileToProject(file, docPathname);
    } catch (err) {
      setSaveStatus("error", "图标上传失败: " + err.message);
      return false;
    }

    var tag = targetEl.tagName.toLowerCase();
    if (tag === "img") {
      applyImageSrcToElement(targetEl, newSrc);
      return true;
    }

    var singleIcon = getSingleVisibleIconChild(targetEl);
    if (singleIcon) {
      applyImageSrcToElement(singleIcon, newSrc);
      selectElement(singleIcon);
      return true;
    }

    if (tag === "svg") {
      if (ds && isStaticElement(targetEl, ds)) {
        var rect = targetEl.getBoundingClientRect();
        var w = Math.max(12, Math.round(rect.width || 16));
        var h = Math.max(12, Math.round(rect.height || 16));
        var imgEl = doc.createElement("img");
        imgEl.setAttribute("src", newSrc);
        imgEl.setAttribute("alt", "icon");
        if (targetEl.getAttribute("class")) imgEl.setAttribute("class", targetEl.getAttribute("class"));
        imgEl.style.width = w + "px";
        imgEl.style.height = h + "px";
        imgEl.style.objectFit = "contain";
        imgEl.style.display = "inline-block";
        imgEl.style.flexShrink = "0";
        var srcSvg = resolveSourceElement(targetEl, ds);
        targetEl.replaceWith(imgEl);
        if (srcSvg) {
          var srcImg = ds.rawSourceDoc.importNode(imgEl, true);
          srcSvg.replaceWith(srcImg);
          pendingStaticDocs.add(doc);
        }
        state.selectedEl = null;
        state.dirtySelected = false;
        selectElement(imgEl);
        performSaveNow("paste-icon");
      } else {
        applyImageSrcToElement(targetEl, newSrc);
      }
      return true;
    }

    var isPlaceholder = isPlaceholderOrEmptyContainer(targetEl);
    var size = computePastedIconSize(targetEl);
    var newImg = doc.createElement("img");
    newImg.setAttribute("src", newSrc);
    newImg.setAttribute("alt", "icon");
    newImg.style.width = size + "px";
    newImg.style.height = size + "px";
    newImg.style.objectFit = "contain";
    newImg.style.display = "inline-block";
    newImg.style.flexShrink = "0";
    newImg.style.verticalAlign = "middle";
    insertIconNodeIntoContainer(targetEl, newImg, isPlaceholder);
    return true;
  }

  function dataUrlToBlob(dataUrl) {
    try {
      var parts = String(dataUrl).split(",");
      if (parts.length < 2) return null;
      var mimeMatch = parts[0].match(/data:([^;]+)(;base64)?/i);
      var mime = mimeMatch ? mimeMatch[1] : "image/png";
      var isBase64 = Boolean(mimeMatch && mimeMatch[2]);
      if (isBase64) {
        var bin = atob(parts[1]);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: mime });
      }
      return new Blob([decodeURIComponent(parts[1])], { type: mime });
    } catch (e) {
      return null;
    }
  }

  function extractIconPayloadFromDataTransfer(dt) {
    if (!dt) return null;
    var svgText = "";
    var htmlStr = "";
    var plainStr = "";
    try {
      if (dt.types && Array.from(dt.types).indexOf("image/svg+xml") !== -1) {
        svgText = dt.getData("image/svg+xml") || "";
      }
    } catch (e) {}
    try { plainStr = dt.getData("text/plain") || ""; } catch (e) {}
    try { htmlStr = dt.getData("text/html") || ""; } catch (e) {}

    if (svgText && /<svg\b[\s\S]*?<\/svg>/i.test(svgText)) {
      return { kind: "svg", svgText: svgText };
    }
    if (plainStr && /<svg\b[\s\S]*?<\/svg>/i.test(plainStr)) {
      return { kind: "svg", svgText: plainStr };
    }
    if (htmlStr && /<svg\b[\s\S]*?<\/svg>/i.test(htmlStr)) {
      return { kind: "svg", svgText: htmlStr };
    }

    var files = dt.files ? Array.from(dt.files) : [];
    for (var i = 0; i < files.length; i++) {
      if (files[i] && files[i].type && files[i].type.indexOf("image/") === 0) {
        return { kind: "file", file: files[i] };
      }
    }
    if (dt.items) {
      for (var j = 0; j < dt.items.length; j++) {
        var item = dt.items[j];
        if (item.kind === "file" && item.type && item.type.indexOf("image/") === 0) {
          var f = item.getAsFile();
          if (f) return { kind: "file", file: f };
        }
      }
    }

    if (htmlStr) {
      var imgMatch = htmlStr.match(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
      if (imgMatch && imgMatch[1]) {
        if (imgMatch[1].indexOf("data:image/") === 0) {
          var blob = dataUrlToBlob(imgMatch[1]);
          if (blob) return { kind: "file", file: blob };
        }
        return { kind: "imgSrc", src: imgMatch[1] };
      }
    }
    return null;
  }

  async function pasteIconPayloadToSelected(payload) {
    if (!payload) return false;
    var resolved = resolveTargetPageAndRootForPaste();
    var target = resolved.target;
    if (!target || isOuterLayoutWrapper(target)) {
      target = resolved.root || findDefaultVisibleArtboard();
    }
    if (!target) {
      setSaveStatus("error", "未找到可粘贴的目标画板");
      showToast("未找到可粘贴的目标画板", "error");
      return false;
    }
    if (payload.kind === "svg") {
      if (payload.file) {
        var txt = await payload.file.text();
        return applyPastedSvgToTarget(target, txt);
      }
      return applyPastedSvgToTarget(target, payload.svgText);
    }
    if (payload.kind === "file") {
      if (payload.file && payload.file.type === "image/svg+xml") {
        var svgContent = await payload.file.text();
        return applyPastedSvgToTarget(target, svgContent);
      }
      return applyPastedImageFileToTarget(target, payload.file);
    }
    if (payload.kind === "imgSrc" && payload.src) {
      var targetTag = target.tagName ? target.tagName.toLowerCase() : "";
      if (targetTag === "img" || getSingleVisibleIconChild(target) || !isOuterLayoutWrapper(target)) {
        applyImageSrcToElement(target, payload.src);
        return true;
      }
      var newImg = target.ownerDocument.createElement("img");
      newImg.setAttribute("src", payload.src);
      newImg.setAttribute("alt", "icon");
      newImg.style.width = "24px";
      newImg.style.height = "24px";
      newImg.style.objectFit = "contain";
      insertIconNodeIntoContainer(target, newImg, false);
      return true;
    }
    return false;
  }

  async function pasteIconFromNavigatorClipboard() {
    if (!state.selectedEl) {
      var fallbackBoard = findDefaultVisibleArtboard();
      if (fallbackBoard) selectElement(fallbackBoard);
    }
    if (navigator.clipboard && typeof navigator.clipboard.read === "function") {
      try {
        var items = await navigator.clipboard.read();
        for (var i = 0; i < items.length; i++) {
          var item = items[i];
          if (item.types.indexOf("image/svg+xml") !== -1) {
            var svgBlob = await item.getType("image/svg+xml");
            if (await pasteIconPayloadToSelected({ kind: "svg", file: svgBlob })) return;
          }
          if (item.types.indexOf("text/plain") !== -1) {
            var txtBlob = await item.getType("text/plain");
            var txt = await txtBlob.text();
            if (/<svg\b[\s\S]*?<\/svg>/i.test(txt)) {
              if (await pasteIconPayloadToSelected({ kind: "svg", svgText: txt })) return;
            }
          }
          if (item.types.indexOf("text/html") !== -1) {
            var htmlBlob = await item.getType("text/html");
            var htmlStr = await htmlBlob.text();
            if (/<svg\b[\s\S]*?<\/svg>/i.test(htmlStr)) {
              if (await pasteIconPayloadToSelected({ kind: "svg", svgText: htmlStr })) return;
            }
          }
          var imgType = item.types.find(function (t) { return t.indexOf("image/") === 0; });
          if (imgType) {
            var imgBlob = await item.getType(imgType);
            if (await pasteIconPayloadToSelected({ kind: "file", file: imgBlob })) return;
          }
        }
        setSaveStatus("error", "剪贴板中未检测到 SVG 图标或图片，可直接选中目标元素按 ⌘V");
        return;
      } catch (e) {
        // Fallback to readText below
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
      try {
        var text = await navigator.clipboard.readText();
        if (/<svg\b[\s\S]*?<\/svg>/i.test(text)) {
          await pasteIconPayloadToSelected({ kind: "svg", svgText: text });
          return;
        }
      } catch (e2) {
        // permission denied
      }
    }
    var localCopied = readCopiedPayload();
    if (localCopied) {
      pasteCopiedElementPayload(localCopied);
      return;
    }
    setSaveStatus("error", "请点击目标元素后直接按 ⌘V / Ctrl+V 粘贴图标或图片");
  }

  function inlineSvgUsesInSubtree(rootEl, srcDoc) {
    if (!rootEl || !srcDoc) return;
    var svgs = [];
    if (rootEl.tagName && rootEl.tagName.toLowerCase() === "svg") svgs.push(rootEl);
    if (rootEl.querySelectorAll) {
      rootEl.querySelectorAll("svg").forEach(function (s) { svgs.push(s); });
    }
    svgs.forEach(function (svg) {
      var uses = Array.from(svg.querySelectorAll("use"));
      uses.forEach(function (useEl) {
        var ref = useEl.getAttribute("href") || useEl.getAttribute("xlink:href") || "";
        if (ref.charAt(0) !== "#") return;
        var sym = srcDoc.getElementById(ref.slice(1));
        if (!sym) return;
        if (!svg.getAttribute("viewBox") && sym.getAttribute("viewBox")) {
          svg.setAttribute("viewBox", sym.getAttribute("viewBox"));
        }
        var frag = srcDoc.createDocumentFragment();
        Array.from(sym.childNodes).forEach(function (ch) {
          frag.appendChild(ch.cloneNode(true));
        });
        useEl.replaceWith(frag);
      });
    });
  }

  function snapshotPortableVisualStyles(srcEl, cloneEl, doc, isRootNode) {
    if (!srcEl || !cloneEl || srcEl.nodeType !== 1 || cloneEl.nodeType !== 1) return;
    var tag = srcEl.tagName ? srcEl.tagName.toLowerCase() : "";
    if (srcEl.namespaceURI === "http://www.w3.org/2000/svg" && tag !== "svg") return;
    var win = doc.defaultView || window;
    var cs = win.getComputedStyle(srcEl);
    if (!cloneEl.style.color && cs.color) cloneEl.style.color = cs.color;
    if (!cloneEl.style.fontSize && cs.fontSize) cloneEl.style.fontSize = cs.fontSize;
    if (!cloneEl.style.fontWeight && cs.fontWeight && cs.fontWeight !== "400" && cs.fontWeight !== "normal") {
      cloneEl.style.fontWeight = cs.fontWeight;
    }
    if (!cloneEl.style.lineHeight && cs.lineHeight && cs.lineHeight !== "normal") {
      cloneEl.style.lineHeight = cs.lineHeight;
    }
    if (
      !cloneEl.style.backgroundColor &&
      cs.backgroundColor &&
      cs.backgroundColor !== "rgba(0, 0, 0, 0)" &&
      cs.backgroundColor !== "transparent"
    ) {
      cloneEl.style.backgroundColor = cs.backgroundColor;
    }
    if (!cloneEl.style.borderRadius && cs.borderRadius && cs.borderRadius !== "0px") {
      cloneEl.style.borderRadius = cs.borderRadius;
    }
    if (!cloneEl.style.padding && cs.padding && cs.padding !== "0px") {
      cloneEl.style.padding = cs.padding;
    }
    if (!cloneEl.style.border && cs.borderTopWidth && parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none") {
      cloneEl.style.borderTop = cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor;
    }
    if (!cloneEl.style.borderRight && cs.borderRightWidth && parseFloat(cs.borderRightWidth) > 0 && cs.borderRightStyle !== "none") {
      cloneEl.style.borderRight = cs.borderRightWidth + " " + cs.borderRightStyle + " " + cs.borderRightColor;
    }
    if (!cloneEl.style.borderBottom && cs.borderBottomWidth && parseFloat(cs.borderBottomWidth) > 0 && cs.borderBottomStyle !== "none") {
      cloneEl.style.borderBottom = cs.borderBottomWidth + " " + cs.borderBottomStyle + " " + cs.borderBottomColor;
    }
    if (!cloneEl.style.borderLeft && cs.borderLeftWidth && parseFloat(cs.borderLeftWidth) > 0 && cs.borderLeftStyle !== "none") {
      cloneEl.style.borderLeft = cs.borderLeftWidth + " " + cs.borderLeftStyle + " " + cs.borderLeftColor;
    }
    if (!cloneEl.style.boxShadow && cs.boxShadow && cs.boxShadow !== "none") {
      cloneEl.style.boxShadow = cs.boxShadow;
    }
    if (!cloneEl.style.display && (cs.display === "flex" || cs.display === "inline-flex" || cs.display === "grid" || cs.display === "inline-block")) {
      cloneEl.style.display = cs.display;
      if (cs.display === "flex" || cs.display === "inline-flex" || cs.display === "grid") {
        if (!cloneEl.style.flexDirection && cs.flexDirection && cs.flexDirection !== "row") {
          cloneEl.style.flexDirection = cs.flexDirection;
        }
        if (!cloneEl.style.alignItems && cs.alignItems && cs.alignItems !== "normal") {
          cloneEl.style.alignItems = cs.alignItems;
        }
        if (!cloneEl.style.justifyContent && cs.justifyContent && cs.justifyContent !== "normal") {
          cloneEl.style.justifyContent = cs.justifyContent;
        }
        if (!cloneEl.style.gap && cs.gap && cs.gap !== "normal" && cs.gap !== "0px") {
          cloneEl.style.gap = cs.gap;
        }
      }
    }
    if (tag === "svg") {
      if (!cloneEl.getAttribute("xmlns")) cloneEl.setAttribute("xmlns", SVG_NS);
      if (!cloneEl.getAttribute("width") && cs.width && parseFloat(cs.width) > 0) {
        cloneEl.setAttribute("width", String(Math.round(parseFloat(cs.width))));
      }
      if (!cloneEl.getAttribute("height") && cs.height && parseFloat(cs.height) > 0) {
        cloneEl.setAttribute("height", String(Math.round(parseFloat(cs.height))));
      }
      if (!cloneEl.getAttribute("fill") && cs.fill === "none") cloneEl.setAttribute("fill", "none");
      if (!cloneEl.getAttribute("stroke") && cs.stroke && cs.stroke !== "none") {
        cloneEl.setAttribute("stroke", "currentColor");
        if (!cloneEl.getAttribute("stroke-width") && cs.strokeWidth) {
          cloneEl.setAttribute("stroke-width", cs.strokeWidth);
        }
        if (!cloneEl.getAttribute("stroke-linecap") && cs.strokeLinecap && cs.strokeLinecap !== "butt") {
          cloneEl.setAttribute("stroke-linecap", cs.strokeLinecap);
        }
        if (!cloneEl.getAttribute("stroke-linejoin") && cs.strokeLinejoin && cs.strokeLinejoin !== "miter") {
          cloneEl.setAttribute("stroke-linejoin", cs.strokeLinejoin);
        }
      }
    }
    if (isRootNode && !cloneEl.style.boxSizing && cs.boxSizing) {
      cloneEl.style.boxSizing = cs.boxSizing;
    }
    var srcKids = srcEl.children || [];
    var cloneKids = cloneEl.children || [];
    if (srcKids.length === cloneKids.length) {
      for (var i = 0; i < srcKids.length; i++) {
        snapshotPortableVisualStyles(srcKids[i], cloneKids[i], doc, false);
      }
    }
  }

  function saveCopiedPayload(payload, sourceEl) {
    state.copiedElement = payload;
    lastCopiedElRef = sourceEl || null;
    try {
      localStorage.setItem(COPIED_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function readCopiedPayload() {
    var localParsed = null;
    try {
      var raw = localStorage.getItem(COPIED_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.html) {
          localParsed = parsed;
        }
      }
    } catch (e) {}
    if (localParsed && (!state.copiedElement || (localParsed.copiedAt || 0) >= (state.copiedElement.copiedAt || 0))) {
      state.copiedElement = localParsed;
      return localParsed;
    }
    return state.copiedElement || null;
  }

  function buildVeClipboardHtml(payload) {
    var kindAttr = payload && payload.kind ? ' data-ve-kind="' + String(payload.kind).replace(/"/g, "&quot;") + '"' : "";
    var wAttr = payload && payload.width ? ' data-ve-w="' + Math.round(payload.width) + '"' : "";
    var hAttr = payload && payload.height ? ' data-ve-h="' + Math.round(payload.height) + '"' : "";
    var slAttr = payload && payload.isSingleLine ? ' data-ve-single-line="1"' : "";
    return '<div data-ve-clipboard="1"' + kindAttr + wAttr + hAttr + slAttr + ">" + (payload ? payload.html : "") + "</div>";
  }

  function extractVeClipboardPayload(rawHtml, plainStr) {
    if (!rawHtml || rawHtml.indexOf("data-ve-clipboard=") === -1) return null;
    try {
      var tpl = document.createElement("template");
      tpl.innerHTML = rawHtml;
      var box = tpl.content.querySelector("[data-ve-clipboard]");
      if (!box) return null;
      var inner = box.innerHTML.trim();
      if (!inner) return null;
      var kind = box.getAttribute("data-ve-kind") || (/^<svg[\s>]/i.test(inner) ? "svg" : "component");
      var w = parseInt(box.getAttribute("data-ve-w") || "0", 10) || 0;
      var h = parseInt(box.getAttribute("data-ve-h") || "0", 10) || 0;
      var isSingleLine = box.getAttribute("data-ve-single-line") === "1";
      var cachedCopied = readCopiedPayload();
      if (cachedCopied && (cachedCopied.html === inner || (kind === "svg" && cachedCopied.kind === "svg" && plainStr && cachedCopied.plainText === plainStr))) {
        return cachedCopied;
      }
      var res = {
        kind: kind,
        html: inner,
        plainText: plainStr || inner,
        isSingleLine: isSingleLine,
      };
      if (kind === "svg") res.svgText = (plainStr && /^<svg[\s>]/i.test(plainStr.trim())) ? plainStr.trim() : inner;
      if (w > 0) res.width = w;
      if (h > 0) res.height = h;
      return res;
    } catch (e) {
      return null;
    }
  }

  function writePayloadViaExecCopy(payload, doc) {
    var targetDoc = doc || document;
    if (!targetDoc || !targetDoc.body || typeof targetDoc.execCommand !== "function") return false;
    var win = targetDoc.defaultView || window;
    var wrote = false;
    var onCopyIntercept = function (ev) {
      if (!ev.clipboardData) return;
      ev.clipboardData.setData("text/html", buildVeClipboardHtml(payload));
      ev.clipboardData.setData("text/plain", payload.plainText || payload.html);
      ev.preventDefault();
      if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
      else ev.stopPropagation();
      wrote = true;
    };
    var tempSpan = targetDoc.createElement("span");
    tempSpan.setAttribute("data-ve-ui", "1");
    tempSpan.textContent = payload.plainText || payload.html || " ";
    tempSpan.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;white-space:pre;";
    tempSpan.style.setProperty("user-select", "text", "important");
    tempSpan.style.setProperty("-webkit-user-select", "text", "important");
    targetDoc.body.appendChild(tempSpan);

    var sel = win.getSelection ? win.getSelection() : null;
    var savedRanges = [];
    if (sel) {
      for (var i = 0; i < sel.rangeCount; i++) {
        try { savedRanges.push(sel.getRangeAt(i).cloneRange()); } catch (eSaveR) {}
      }
      try {
        sel.removeAllRanges();
        var range = targetDoc.createRange();
        range.selectNodeContents(tempSpan);
        sel.addRange(range);
      } catch (eAddR) {}
    }

    isInternalExecCopy = true;
    win.addEventListener("copy", onCopyIntercept, true);
    try {
      targetDoc.execCommand("copy");
    } catch (errExec) {
      // ignore
    } finally {
      win.removeEventListener("copy", onCopyIntercept, true);
      isInternalExecCopy = false;
      if (sel) {
        try {
          sel.removeAllRanges();
          for (var j = 0; j < savedRanges.length; j++) {
            sel.addRange(savedRanges[j]);
          }
        } catch (eRestoreR) {}
      }
      if (tempSpan.parentNode) tempSpan.parentNode.removeChild(tempSpan);
    }
    return wrote;
  }

  function copySelectedElement(clipboardDataOpt) {
    var el = state.selectedEl;
    if (!el || isEditorOrAnnotationNode(el) || isOuterLayoutWrapper(el)) return false;
    var doc = el.ownerDocument;
    if (!doc || el === doc.body || el === doc.documentElement) return false;
    if (el.matches && el.matches(".workspace-shell, .canvas-main, #board-sidebar")) return false;

    var tag = el.tagName.toLowerCase();
    var payload = null;
    var toastMsg = "";

    if (tag === "svg") {
      var svgStr = serializeCleanSvgForClipboard(el);
      if (!svgStr) return false;
      var svgRect = el.getBoundingClientRect();
      payload = {
        kind: "svg",
        tag: "svg",
        label: getElementLabel(el),
        svgText: svgStr,
        html: svgStr,
        plainText: svgStr,
        width: Math.max(10, Math.round(svgRect.width || 18)),
        height: Math.max(10, Math.round(svgRect.height || 18)),
        copiedAt: Date.now(),
      };
      toastMsg = "已复制 SVG 图标 ✓（可按 Ctrl/⌘+V 粘贴）";
    } else if (tag === "img" && el.getAttribute("src")) {
      var src = el.getAttribute("src");
      var imgRect = el.getBoundingClientRect();
      var imgW = Math.max(12, Math.round(imgRect.width || 24));
      var imgH = Math.max(12, Math.round(imgRect.height || 24));
      var imgHtml = '<img src="' + src.replace(/"/g, "&quot;") + '" alt="icon" style="width:' + imgW + "px;height:" + imgH + 'px;object-fit:contain;" />';
      payload = {
        kind: "imgSrc",
        tag: "img",
        label: getElementLabel(el),
        src: src,
        html: imgHtml,
        plainText: src,
        width: imgW,
        height: imgH,
        copiedAt: Date.now(),
      };
      toastMsg = "已复制图片 ✓（可按 Ctrl/⌘+V 粘贴）";
    } else {
      var win = doc.defaultView || window;
      var rect = el.getBoundingClientRect();
      var elScale = parseFloat(el.getAttribute("data-ve-scale") || "1");
      if (isNaN(elScale) || elScale <= 0) elScale = 1;
      var unscaledW = Math.ceil(rect.width / elScale);
      var unscaledH = Math.ceil(rect.height / elScale);

      var clone = el.cloneNode(true);
      stripTransientAttrsFromClone(clone);
      inlineSvgUsesInSubtree(clone, doc);
      snapshotPortableVisualStyles(el, clone, doc, true);
      if (editedTextMap.has(el)) {
        var editedVal = editedTextMap.get(el).value;
        if (editedTextMap.get(el).isLeaf || clone.children.length === 0) {
          clone.textContent = editedVal;
        } else {
          setDirectText(clone, editedVal);
        }
      }
      clone.removeAttribute("data-ve-tx");
      clone.removeAttribute("data-ve-ty");
      clone.style.position = "";
      clone.style.left = "";
      clone.style.top = "";
      clone.style.right = "";
      clone.style.bottom = "";
      clone.style.margin = "";
      clone.style.zIndex = "";
      applyElementTransform(clone);

      var cs = win.getComputedStyle(el);
      var isPureText = el.children.length === 0 && hasDirectTextEditability(el);
      var isSingleLine = isPureText && (cs.whiteSpace === "nowrap" || (unscaledH > 0 && unscaledH <= 42));
      var cleanHtml = clone.outerHTML || new XMLSerializer().serializeToString(clone);
      var plainText = (getTrueSourceText(el) || clone.textContent || "").trim() || cleanHtml;
      var preview = plainText.replace(/\s+/g, " ").slice(0, 14);
      if (plainText.length > 14) preview += "…";

      payload = {
        kind: isPureText ? "text" : "component",
        tag: tag,
        label: getElementLabel(el),
        html: cleanHtml,
        plainText: plainText,
        isSingleLine: isSingleLine,
        width: unscaledW,
        height: unscaledH,
        copiedAt: Date.now(),
      };
      toastMsg = isPureText
        ? "已复制文本「" + (preview || tag) + "」✓（按 Ctrl/⌘+V 粘贴）"
        : "已复制组件「" + payload.label + "」✓（按 Ctrl/⌘+V 粘贴）";
    }

    if (clipboardDataOpt) {
      clipboardDataOpt.setData("text/html", buildVeClipboardHtml(payload));
      clipboardDataOpt.setData("text/plain", payload.plainText || payload.html);
      payload.syncedToSystemClipboard = true;
    } else {
      var copiedViaExec = writePayloadViaExecCopy(payload, doc);
      payload.syncedToSystemClipboard = Boolean(copiedViaExec);
      if (!copiedViaExec && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(payload.plainText || payload.html).catch(function () {});
      }
    }
    saveCopiedPayload(payload, el);
    lastHandledCopyAt = Date.now();

    showToast(toastMsg);
    return true;
  }

  function resolveTargetPageAndRootForPaste() {
    var target = state.selectedEl;
    if (target) {
      var selRoot = findPrototypeRoot(target);
      if (selRoot && !isArtboardVisibleInViewport(selRoot)) {
        var visibleBoard = findDefaultVisibleArtboard();
        if (visibleBoard) target = visibleBoard;
      }
    } else {
      target = findDefaultVisibleArtboard();
    }
    if (!target) return { target: null, root: null };
    var root = findPrototypeRoot(target);
    return { target: target, root: root || target };
  }

  function pasteCopiedElementPayload(payload) {
    if (!payload || !payload.html) return false;
    var resolved = resolveTargetPageAndRootForPaste();
    var target = resolved.target;
    var root = resolved.root;
    if (!root || !root.ownerDocument) {
      showToast("未找到可粘贴的目标页面", "error");
      return false;
    }

    var doc = root.ownerDocument;
    var win = doc.defaultView || window;
    var ds = docStates.get(doc);
    var pastedNode = null;
    if (payload.kind === "svg") {
      pastedNode = parseAndSanitizeSvg(payload.svgText || payload.html, doc);
      if (pastedNode) {
        if (!pastedNode.style.width) pastedNode.style.width = (payload.width || 18) + "px";
        if (!pastedNode.style.height) pastedNode.style.height = (payload.height || 18) + "px";
        pastedNode.style.display = "inline-block";
        pastedNode.style.flexShrink = "0";
      }
    } else {
      var tpl = doc.createElement("template");
      tpl.innerHTML = String(payload.html).replace(/<script[\s\S]*?<\/script>/gi, "").trim();
      pastedNode = tpl.content ? tpl.content.firstElementChild : null;
    }
    if (!pastedNode) return false;

    stripTransientAttrsFromClone(pastedNode);
    assignUniqueCloneIds(pastedNode, doc, "paste-" + Date.now().toString(36).slice(-4), null);

    var rootCs = win.getComputedStyle(root);
    if (rootCs.position === "static") {
      root.style.position = "relative";
      syncElementChange(root);
    }

    var rootRect = root.getBoundingClientRect();
    var scrollLeft = root === doc.body ? 0 : root.scrollLeft;
    var scrollTop = root === doc.body ? 0 : root.scrollTop;
    var leftPx = 24;
    var topPx = root === doc.body ? Math.round((win.scrollY || 0) + 96) : 96;

    if (target && target !== root && !isOuterLayoutWrapper(target) && root.contains(target)) {
      var tRect = target.getBoundingClientRect();
      var sameAsSource = lastCopiedElRef === target;
      leftPx = Math.round(tRect.left - rootRect.left - (root.clientLeft || 0) + scrollLeft + (sameAsSource ? 14 : 0));
      topPx = Math.round(tRect.top - rootRect.top - (root.clientTop || 0) + scrollTop + (sameAsSource ? 14 : 0));
    }
    var maxLeft = Math.max(0, (root.clientWidth || 393) - 28);
    leftPx = Math.max(0, Math.min(maxLeft, leftPx));
    topPx = Math.max(0, topPx);

    var nextTopZ = Math.max(999, computeMaxZIndex(root) + 1);
    pastedNode.style.position = "absolute";
    pastedNode.style.left = leftPx + "px";
    pastedNode.style.top = topPx + "px";
    pastedNode.style.right = "auto";
    pastedNode.style.bottom = "auto";
    pastedNode.style.margin = "0";
    pastedNode.style.zIndex = String(nextTopZ);
    if (payload.kind === "text" && payload.isSingleLine) {
      pastedNode.style.whiteSpace = "nowrap";
    } else if (payload.kind === "component" && !pastedNode.style.width && payload.width > 0) {
      pastedNode.style.width = Math.min(root.clientWidth || payload.width, payload.width) + "px";
    }

    root.appendChild(pastedNode);

    var srcRoot = ds ? resolveSourceElement(root, ds) : null;
    if (srcRoot) {
      var srcClone = ds.rawSourceDoc.importNode(pastedNode, true);
      stripTransientAttrsFromClone(srcClone);
      srcRoot.appendChild(srcClone);
      pendingStaticDocs.add(doc);
    } else {
      var scope = getDocScope(doc);
      var rootSel = buildStableSelector(root, doc);
      if (rootSel) {
        var scopeEdits = ensureScopeEdits(scope);
        var opIdx = scopeEdits.ops.length;
        var cleanClone = pastedNode.cloneNode(true);
        stripTransientAttrsFromClone(cleanClone);
        var cleanHtml = cleanClone.outerHTML || new XMLSerializer().serializeToString(cleanClone);
        pastedNode.setAttribute("data-ve-op-" + opIdx, "1");
        pastedNode.setAttribute("data-ve-created-op", String(opIdx));
        scopeEdits.ops.push({
          type: "insertHtml",
          selector: rootSel,
          position: "append",
          html: cleanHtml,
        });
        state.dirtyDynamic = true;
        touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(win.location.pathname));
        pushApplyDataToDoc(doc, state.visualEdits);
      }
    }

    lastCopiedElRef = pastedNode;
    selectElement(pastedNode);
    var pasteMsg = "已粘贴到当前页面最顶层 (z:" + nextTopZ + ") ✓";
    saveAndNotify("paste-element", pasteMsg);
    showToast("已粘贴到当前页面最顶层 (z:" + nextTopZ + ")");
    return true;
  }

  var addTextCascadeCount = 0;

  function detectDefaultTextColorForRoot(root, win) {
    try {
      var curr = root;
      while (curr && curr.nodeType === 1) {
        var bg = win.getComputedStyle(curr).backgroundColor || "";
        var m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (m) {
          var alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
          if (alpha > 0.25) {
            var lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
            return lum < 0.45 ? "#ffffff" : "#111827";
          }
        }
        curr = curr.parentElement;
      }
    } catch (e) {}
    return "#111827";
  }

  function setTextToolActive(on) {
    var next = Boolean(on && state.active);
    if (state.textTool === next) return;
    state.textTool = next;
    syncModeAttrsToAllDocs();
    var btn = document.getElementById("ve-btn-add-text");
    if (btn) {
      btn.textContent = next ? "✕ 取消新增文本 (点击画板落字)" : "＋ 新增文本 (T)";
      btn.classList.toggle("ve-btn-active", next);
      btn.classList.toggle("ve-btn-primary", !next);
    }
    if (next) {
      showToast("文本模式：点击画板任意位置添加文字（按 Esc 取消）");
    }
  }

  function commitDraftTextElement(el) {
    if (!el || el.getAttribute("data-ve-draft") !== "1") return false;
    var val = getDirectText(el);
    if (!val || !val.trim()) return false;
    var root = el.parentElement;
    var doc = el.ownerDocument;
    if (!root || !doc) return false;
    var win = doc.defaultView || window;
    var ds = docStates.get(doc);

    el.removeAttribute("data-ve-draft");
    el.removeAttribute("data-ve-placeholder");
    recordEditedText(el, val, null);

    var srcRoot = ds ? resolveSourceElement(root, ds) : null;
    if (srcRoot) {
      var srcClone = ds.rawSourceDoc.importNode(el, true);
      stripTransientAttrsFromClone(srcClone);
      srcClone.textContent = val;
      srcRoot.appendChild(srcClone);
      pendingStaticDocs.add(doc);
    } else {
      var scope = getDocScope(doc);
      var rootSel = buildStableSelector(root, doc);
      if (rootSel) {
        var scopeEdits = ensureScopeEdits(scope);
        var opIdx = scopeEdits.ops.length;
        var cleanClone = el.cloneNode(true);
        stripTransientAttrsFromClone(cleanClone);
        cleanClone.textContent = val;
        var cleanHtml = cleanClone.outerHTML || new XMLSerializer().serializeToString(cleanClone);
        el.setAttribute("data-ve-op-" + opIdx, "1");
        el.setAttribute("data-ve-created-op", String(opIdx));
        scopeEdits.ops.push({
          type: "insertHtml",
          selector: rootSel,
          position: "append",
          html: cleanHtml,
        });
        state.dirtyDynamic = true;
        touchedDynamicPaths.add(ds ? ds.pathname : normalizePathname(win.location.pathname));
        pushApplyDataToDoc(doc, state.visualEdits);
      }
    }
    return true;
  }

  function discardOrCommitDraftText(el) {
    if (!el || el.getAttribute("data-ve-draft") !== "1") return "none";
    if (commitDraftTextElement(el)) return "committed";
    el.removeAttribute("data-ve-draft");
    el.removeAttribute("data-ve-placeholder");
    editedTextMap.delete(el);
    protectedTextMap.delete(el);
    if (el.parentNode) el.remove();
    if (state.selectedEl === el) {
      state.selectedEl = null;
      state.dirtySelected = false;
      populateInspectorUI(null);
      hideResizeOverlay(null);
    }
    return "discarded";
  }

  function findArtboardAtPoint(doc, clientX, clientY) {
    if (!doc || typeof clientX !== "number" || typeof clientY !== "number") return null;
    var boards = Array.from(doc.querySelectorAll(ARTBOARD_SELECTOR));
    for (var i = 0; i < boards.length; i++) {
      var r = boards[i].getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return boards[i];
      }
    }
    return null;
  }

  function enterInlineTextEdit(el, selectAll) {
    if (!el || !el.ownerDocument) return;
    if (!hasDirectTextEditability(el) || el.children.length > 0) return;
    var doc = el.ownerDocument;
    var win = doc.defaultView || window;
    inlineEditStartText.set(el, getDirectText(el));
    el.setAttribute("contenteditable", "plaintext-only");
    el.setAttribute("spellcheck", "false");
    try { el.focus({ preventScroll: true }); } catch (e) {}
    if (selectAll && doc.createRange && win.getSelection) {
      try {
        var range = doc.createRange();
        range.selectNodeContents(el);
        var sel = win.getSelection();
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (eSel) {}
    }
  }

  function addNewTextElement(opts) {
    var options = opts || {};
    if (!state.active) {
      var activeBtn = document.getElementById("ve-toggle-active");
      if (activeBtn) activeBtn.click();
    }

    var target = null;
    var root = null;
    var hasPoint = typeof options.clientX === "number" && typeof options.clientY === "number";
    if (options.hitTarget || hasPoint) {
      var hit = options.hitTarget || null;
      var hitDoc = options.doc || (hit && hit.ownerDocument) || document;
      var hitBoard = hasPoint ? findArtboardAtPoint(hitDoc, options.clientX, options.clientY) : null;
      if (hitBoard) {
        root = hitBoard;
      } else if (hit && hit.closest && hit.closest(ARTBOARD_SELECTOR)) {
        root = hit.closest(ARTBOARD_SELECTOR);
      } else if (hit && hit.matches && hit.matches(".canvas-main, .frames-row, .board-section")) {
        root = hit;
      } else {
        root = hitDoc.querySelector(".canvas-main") || hitDoc.body;
      }
      target = hit;
    } else {
      var resolved = resolveTargetPageAndRootForPaste();
      target = resolved.target;
      root = resolved.root;
    }
    if (!root || !root.ownerDocument) {
      showToast("未找到可新增文本的目标页面", "error");
      return false;
    }

    var doc = root.ownerDocument;
    var win = doc.defaultView || window;

    var rootCs = win.getComputedStyle(root);
    if (rootCs.position === "static") {
      root.style.position = "relative";
      syncElementChange(root);
    }

    var rootRect = root.getBoundingClientRect();
    var scrollLeft = root === doc.body ? 0 : root.scrollLeft;
    var scrollTop = root === doc.body ? 0 : root.scrollTop;
    var leftPx = 24;
    var topPx = root === doc.body ? Math.round((win.scrollY || 0) + 120) : 120;

    if (hasPoint) {
      leftPx = Math.round(options.clientX - rootRect.left - (root.clientLeft || 0) + scrollLeft - 4);
      topPx = Math.round(options.clientY - rootRect.top - (root.clientTop || 0) + scrollTop - 11);
    } else {
      var cascadeOffset = (addTextCascadeCount % 5) * 16;
      addTextCascadeCount += 1;
      leftPx = 24 + cascadeOffset;
      topPx = (root === doc.body ? Math.round((win.scrollY || 0) + 120) : 120) + cascadeOffset;
      if (target && target !== root && !isOuterLayoutWrapper(target) && root.contains(target)) {
        var tRect = target.getBoundingClientRect();
        leftPx = Math.round(tRect.left - rootRect.left - (root.clientLeft || 0) + scrollLeft);
        topPx = Math.round(tRect.bottom - rootRect.top - (root.clientTop || 0) + scrollTop + 8);
      }
    }

    var maxLeft = Math.max(8, (root.clientWidth || 393) - 60);
    leftPx = Math.max(8, Math.min(maxLeft, leftPx));
    topPx = Math.max(8, topPx);

    var nextTopZ = Math.max(999, computeMaxZIndex(root) + 1);
    var defaultColor = detectDefaultTextColorForRoot(target || root, win);

    var textNode = doc.createElement("div");
    textNode.id = "txt-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5);
    textNode.textContent = "";
    textNode.setAttribute("data-ve-draft", "1");
    textNode.setAttribute("data-ve-placeholder", "输入文字...");
    textNode.style.position = "absolute";
    textNode.style.left = leftPx + "px";
    textNode.style.top = topPx + "px";
    textNode.style.right = "auto";
    textNode.style.bottom = "auto";
    textNode.style.margin = "0";
    textNode.style.padding = "2px 6px";
    textNode.style.minWidth = "24px";
    textNode.style.minHeight = "20px";
    textNode.style.fontSize = "14px";
    textNode.style.fontWeight = "500";
    textNode.style.lineHeight = "1.4";
    textNode.style.color = defaultColor;
    textNode.style.whiteSpace = "pre-wrap";
    textNode.style.zIndex = String(nextTopZ);

    root.appendChild(textNode);

    selectElement(textNode);
    enterInlineTextEdit(textNode, false);
    setSaveStatus("saving", "正在输入新文本…（空内容离开自动取消）");
    return true;
  }

  function flushPendingEditToHistory() {
    var hadPending = Boolean(state.saveTimer || state.dirtySelected || pendingStaticDocs.size > 0 || state.dirtyDynamic);
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    if (state.selectedEl && state.dirtySelected) {
      syncElementChange(state.selectedEl);
      state.dirtySelected = false;
    }
    if (hadPending) {
      pushHistorySnapshot();
    }
  }

  function performUndo() {
    flushPendingEditToHistory();
    if (state.historyIndex > 0) {
      applyHistorySnapshot(state.historyIndex - 1, "undo");
      return true;
    }
    showToast("已到最早一步，无法继续撤回");
    return false;
  }

  function performRedo() {
    if (state.historyIndex < state.history.length - 1) {
      applyHistorySnapshot(state.historyIndex + 1, "redo");
      return true;
    }
    showToast("已是最新一步，无法重做");
    return false;
  }

  function applyHistorySnapshot(index, actionLabel) {
    if (index < 0 || index >= state.history.length) return;
    state.suppressHistory = true;
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    var savedScrollX = window.scrollX || 0;
    var savedScrollY = window.scrollY || 0;
    var snap = state.history[index];
    state.historyIndex = index;

    // Restore static top-level HTML
    var parser = new DOMParser();
    var parsed = parser.parseFromString(snap.topHtml, "text/html");
    var topDs = docStates.get(document);
    var prevRaw = topDs && topDs.rawSourceDoc;
    var canRebuildStaticBody = false;
    function isForeignRuntimeBodyChild(child) {
      if (!child || child.nodeType !== 1) return false;
      var t = child.tagName ? child.tagName.toLowerCase() : "";
      if (isEditorOrAnnotationNode(child) || t === "script") return true;
      if (child.shadowRoot) return true;
      if (child.id) {
        var inPrev = prevRaw && prevRaw.body && Boolean(prevRaw.getElementById(child.id));
        var inParsed = parsed && parsed.body && Boolean(parsed.getElementById(child.id));
        if (!inPrev && !inParsed) return true;
      }
      return false;
    }

    if (prevRaw && prevRaw.body && parsed.body && document.body && !document.querySelector("iframe")) {
      var prevBodyCount = Array.from(prevRaw.body.children).filter(function (c) {
        return !isEditorOrAnnotationNode(c) && c.tagName && c.tagName.toLowerCase() !== "script";
      }).length;
      var livePageChildren = Array.from(document.body.children).filter(function (c) {
        return !isForeignRuntimeBodyChild(c);
      });
      var rawElCount = prevRaw.body.querySelectorAll("*").length;
      var livePageElCount = 0;
      livePageChildren.forEach(function (c) {
        livePageElCount += 1 + (c.querySelectorAll ? c.querySelectorAll("*").length : 0);
      });
      if (prevBodyCount > 0 && rawElCount >= livePageElCount * 0.4) {
        canRebuildStaticBody = true;
      }
    }
    if (topDs) topDs.rawSourceDoc = parsed.cloneNode(true);

    var hadDynamicBefore = hasPendingDynamicEdits(state.visualEdits);
    // Restore dynamic visualEdits state from snapshot
    try {
      state.visualEdits = JSON.parse(snap.visualEdits || '{"version":"1.0","scopes":{}}');
    } catch (e) {
      state.visualEdits = { version: "1.0", scopes: {} };
    }

    if (canRebuildStaticBody && parsed.body && document.body) {
      var preservedNodes = [];
      Array.from(document.body.children).forEach(function (child) {
        if (isForeignRuntimeBodyChild(child)) {
          preservedNodes.push(child);
        }
      });
      Array.from(document.body.children).forEach(function (child) {
        if (!isForeignRuntimeBodyChild(child)) {
          child.remove();
        }
      });
      var anchor = preservedNodes[0] || null;
      Array.from(parsed.body.children).forEach(function (child) {
        var t = child.tagName ? child.tagName.toLowerCase() : "";
        if (isEditorOrAnnotationNode(child) || t === "script") return;
        document.body.insertBefore(document.importNode(child, true), anchor);
      });
    } else {
      // Restore dynamically removed elements when rolling back before their remove op
      for (var r = removedDynamicOps.length - 1; r >= 0; r--) {
        var rem = removedDynamicOps[r];
        if (!rem || !rem.doc || !rem.parent || !rem.node) continue;
        var remScopeData = state.visualEdits.scopes && state.visualEdits.scopes[rem.scope];
        var remOpLen = remScopeData && Array.isArray(remScopeData.ops) ? remScopeData.ops.length : 0;
        if (rem.opIdx >= remOpLen && !rem.node.isConnected && rem.parent.isConnected) {
          if (rem.nextSibling && rem.nextSibling.parentNode === rem.parent) {
            rem.parent.insertBefore(rem.node, rem.nextSibling);
          } else {
            rem.parent.appendChild(rem.node);
          }
        }
      }

      // Remove dynamic clones/insertions created by ops beyond snapshot length
      boundDocs.forEach(function (doc) {
        var scope = getDocScope(doc);
        var scopeData = state.visualEdits.scopes && state.visualEdits.scopes[scope];
        var opLen = scopeData && Array.isArray(scopeData.ops) ? scopeData.ops.length : 0;
        doc.querySelectorAll("*").forEach(function (el) {
          Array.from(el.attributes || []).forEach(function (attr) {
            if (attr.name.indexOf("data-ve-op-") === 0) {
              var idx = parseInt(attr.name.slice("data-ve-op-".length), 10);
              if (!isNaN(idx) && idx >= opLen) {
                if (el.parentElement) el.remove();
              }
            }
          });
        });
      });

      // Reset all tracked dynamic elements back to their original pre-edit baseline before re-applying snapshot patches
      origByScopeSelector.forEach(function (orig) {
        if (orig.doc && orig.doc.defaultView && !orig.doc.defaultView.closed) {
          var liveEl = null;
          try { liveEl = orig.doc.querySelector(orig.selector); } catch (e) {}
          if (liveEl) {
            if (orig.text !== null && liveEl.children.length === 0) liveEl.textContent = orig.text;
            else if (orig.textNodes !== null) setDirectText(liveEl, orig.textNodes.join(""));
            if (orig.styleAttr) liveEl.setAttribute("style", orig.styleAttr);
            else liveEl.removeAttribute("style");
            if (orig.hidden) liveEl.setAttribute("data-ve-hidden", "true");
            else liveEl.removeAttribute("data-ve-hidden");
            if (orig.tx != null) liveEl.setAttribute("data-ve-tx", orig.tx);
            else liveEl.removeAttribute("data-ve-tx");
            if (orig.ty != null) liveEl.setAttribute("data-ve-ty", orig.ty);
            else liveEl.removeAttribute("data-ve-ty");
            if (orig.scale != null) liveEl.setAttribute("data-ve-scale", orig.scale);
            else liveEl.removeAttribute("data-ve-scale");
            if (orig.src !== null && liveEl.tagName.toLowerCase() === "img") liveEl.setAttribute("src", orig.src);
            if (orig.svgHtml !== null && liveEl.tagName.toLowerCase() === "svg") {
              if (orig.svgAttrs) {
                Object.keys(orig.svgAttrs).forEach(function (attr) {
                  var val = orig.svgAttrs[attr];
                  if (val == null) liveEl.removeAttribute(attr);
                  else liveEl.setAttribute(attr, val);
                });
              }
              liveEl.innerHTML = orig.svgHtml;
            }
          }
        }
      });
    }

    editedTextMap = new WeakMap();
    protectedTextMap = new WeakMap();
    selectElement(null);

    boundDocs.forEach(function (doc) {
      pushApplyDataToDoc(doc, state.visualEdits, { resetRemoved: true });
    });

    try { window.scrollTo(savedScrollX, savedScrollY); } catch (eScroll) {}

    if (hadDynamicBefore || hasPendingDynamicEdits(state.visualEdits)) {
      state.dirtyDynamic = true;
    }
    pendingStaticDocs.add(document);
    updateHiddenCountUI();
    updateUndoRedoButtons();
    state.suppressHistory = false;
    performSaveNow("undo-redo");
    var tipText = actionLabel === "redo"
      ? "已重做 ↷ (" + state.historyIndex + "/" + (state.history.length - 1) + ")"
      : "已撤回 ↶ (" + state.historyIndex + "/" + (state.history.length - 1) + ")";
    showToast(tipText);
  }

  function mountEditorUI() {
    if (document.getElementById("ve-editor-root")) return;

    var root = document.createElement("div");
    root.id = "ve-editor-root";
    root.setAttribute("translate", "no");
    root.classList.add("notranslate");
    if (state.active) root.classList.add("ve-active");
    if (state.collapsed) root.classList.add("ve-collapsed");

    root.innerHTML = [
      '<div class="ve-header" id="ve-drag-header">',
      '  <div class="ve-title-wrap">',
      '    <span class="ve-dot"></span>',
      '    <span>静态可视化编辑</span>',
      "  </div>",
      '  <div class="ve-header-actions">',
      '    <button type="button" class="ve-switch-btn" id="ve-toggle-active">' +
        (state.active ? "编辑中: 开" : "编辑: 关") +
        "</button>",
      '    <button type="button" class="ve-icon-btn" id="ve-toggle-collapse" title="收起/展开面板">' +
        (state.collapsed ? "▸" : "▾") +
        "</button>",
      "  </div>",
      "</div>",
      '<div class="ve-status-bar">',
      '  <span class="ve-status-text ve-saved" id="ve-status-text">就绪 · 改动自动保存</span>',
      '  <div style="display:flex;gap:4px;">',
      '    <button type="button" class="ve-icon-btn" id="ve-btn-undo" title="撤销 (Cmd+Z)">↶</button>',
      '    <button type="button" class="ve-icon-btn" id="ve-btn-redo" title="重做 (Cmd+Shift+Z)">↷</button>',
      "  </div>",
      "</div>",
      '<div class="ve-deploy-bar" id="ve-deploy-bar">',
      '  <span id="ve-deploy-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">☁️ 改完自动同步 Vercel 公网</span>',
      '  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">',
      '    <a id="ve-deploy-link" class="ve-deploy-link" href="#" target="_blank" rel="noopener" style="display:none;">打开公网 ↗</a>',
      '    <button type="button" class="ve-btn" id="ve-toggle-autodeploy" style="padding:2px 6px !important;font-size:10px !important;">自动发布: 开</button>',
      "  </div>",
      "</div>",
      '<div class="ve-body">',
      '  <div id="ve-draft-restore-wrap" class="ve-section ve-hidden" style="border:1px solid rgba(251,191,36,0.45);background:rgba(251,191,36,0.08);border-radius:8px;padding:8px;">',
      '    <div class="ve-hint" id="ve-draft-restore-text" style="color:#fde68a !important;">检测到上次未落盘的浏览器草稿</div>',
      '    <div class="ve-row" style="margin-top:6px;">',
      '      <button type="button" class="ve-btn ve-btn-active" id="ve-btn-restore-draft" style="flex:1;">恢复草稿</button>',
      '      <button type="button" class="ve-btn" id="ve-btn-discard-draft" style="flex:1;">忽略</button>',
      "    </div>",
      "  </div>",
      '  <div id="ve-iframe-bridge-wrap" class="ve-section ve-hidden">',
      '    <div class="ve-hint">当前通过本地文件打开且包含多画面(iframe)，浏览器禁止跨画板直接编辑。</div>',
      '    <button type="button" class="ve-btn ve-btn-primary" id="ve-btn-open-http">⚡ 一键切到完整可编辑模式</button>',
      "  </div>",
      '  <div class="ve-row">',
      '    <button type="button" class="ve-btn ve-btn-primary" id="ve-btn-add-text" style="flex:1;" title="按 T 键后单击画板任意位置添加文本，或直接双击画板空白处">＋ 新增文本 (T)</button>',
      "  </div>",
      '  <div class="ve-row">',
      '    <button type="button" class="ve-btn ve-btn-active" id="ve-toggle-drag" style="flex:1;" title="开启后可用鼠标直接拖拽元素位置">✥ 鼠标拖拽挪位: 开</button>',
      '    <button type="button" class="ve-btn" id="ve-toggle-show-hidden" style="flex:1;">显示已隐藏项 (0)</button>',
      "  </div>",
      '  <div id="ve-empty-hint" class="ve-section">',
      '    <div class="ve-hint">💡 <b>操作指南：</b><br/>1. 按 <b>T</b> 后单击画板（或<b>双击空白处</b>）直接新建文字，双击已有文字原地修改（停顿 0.5 秒自动保存）；<br/>2. 选中元素按 <b>⌘/Ctrl+C</b> 复制、<b>⌘/Ctrl+V</b> 粘贴，也支持直接粘贴外部 SVG/图片；<br/>3. 停手 6 秒后自动部署 Vercel（可在上方开关）。</div>',
      "  </div>",
      '  <div id="ve-inspector-controls" style="display:none;flex-direction:column;gap:10px;">',
      '    <div class="ve-section">',
      '      <div class="ve-section-title">',
      '        <span>当前选中元素</span>',
      '        <span class="ve-tag-badge" id="ve-selected-tag">div</span>',
      "      </div>",
      '      <div class="ve-grid-3">',
      '        <button type="button" class="ve-btn" id="ve-btn-select-parent" title="选中父级容器">↑ 父容器</button>',
      '        <button type="button" class="ve-btn" id="ve-btn-move-up" title="在同级元素中上移一位">↑ 上移顺序</button>',
      '        <button type="button" class="ve-btn" id="ve-btn-move-down" title="在同级元素中下移一位">↓ 下移顺序</button>',
      "      </div>",
      '      <div class="ve-grid-4">',
      '        <button type="button" class="ve-btn ve-btn-sm ve-btn-active" id="ve-btn-bring-front" title="脱离原父级遮挡，按当前位置放到手机画板最顶层 (z:999+)">⬆ 最顶层</button>',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-z-up" title="提升同级层级 z-index +1">层级 +1</button>',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-z-down" title="降低同级层级 z-index -1">层级 -1</button>',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-reset-pos" title="重置拖拽偏移位置">重置位置</button>',
      "      </div>",
      '      <div class="ve-grid-3">',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-duplicate" title="在同级后方复制一份当前组件 (⌘/Ctrl+D)">📋 复制</button>',
      '        <button type="button" class="ve-btn ve-btn-sm ve-btn-danger" id="ve-btn-hide-toggle">🙈 隐藏</button>',
      '        <button type="button" class="ve-btn ve-btn-sm ve-btn-danger" id="ve-btn-delete" title="直接删除选中组件或图标 (Delete / Backspace)">🗑 删除</button>',
      "      </div>",
      "    </div>",
      '    <div class="ve-section" id="ve-section-geometry">',
      '      <div class="ve-section-title"><span>尺寸与缩放 (拖拽边框 8 点也可缩放)</span></div>',
      '      <div class="ve-grid-2">',
      '        <div class="ve-field">',
      "          <label>W 宽度 (px)</label>",
      '          <input type="number" id="ve-prop-width" min="4" max="9999" step="1" />',
      "        </div>",
      '        <div class="ve-field">',
      "          <label>H 高度 (px)</label>",
      '          <input type="number" id="ve-prop-height" min="4" max="9999" step="1" />',
      "        </div>",
      "      </div>",
      '      <div class="ve-grid-2">',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-lock-ratio" title="锁定时按比例同步 W 与 H">🔓 等比: 关</button>',
      '        <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-reset-size" title="恢复默认宽高与缩放">↺ 重置尺寸</button>',
      "      </div>",
      '      <div class="ve-field">',
      "        <label>等比缩放 Scale (%)</label>",
      '        <div class="ve-color-wrap">',
      '          <input type="range" id="ve-prop-scale-range" min="25" max="250" step="5" value="100" style="flex:1;" />',
      '          <input type="number" id="ve-prop-scale-num" min="10" max="500" step="5" value="100" style="width:58px !important;flex:0 0 58px;" />',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-reset-scale" style="width:auto !important;padding:4px 7px !important;" title="恢复 100%">100%</button>',
      "        </div>",
      "      </div>",
      "    </div>",
      '    <div class="ve-section" id="ve-section-text">',
      '      <div class="ve-section-title"><span>文案内容 (也可直接在页面打字)</span></div>',
      '      <textarea id="ve-prop-text" placeholder="输入文案内容..."></textarea>',
      "    </div>",
      '    <div class="ve-section">',
      '      <div class="ve-section-title"><span>样式微调 (颜色 / 排版 / 间距)</span></div>',
      '      <div class="ve-grid-2">',
      '        <div class="ve-field">',
      "          <label>文字颜色</label>",
      '          <div class="ve-color-wrap">',
      '            <input type="color" id="ve-prop-color-picker" value="#000000" />',
      '            <input type="text" id="ve-prop-color-hex" value="#000000" />',
      "          </div>",
      "        </div>",
      '        <div class="ve-field">',
      "          <label>背景颜色</label>",
      '          <div class="ve-color-wrap">',
      '            <input type="color" id="ve-prop-bg-picker" value="#ffffff" />',
      '            <input type="text" id="ve-prop-bg-hex" value="transparent" />',
      "          </div>",
      "        </div>",
      "      </div>",
      '      <div class="ve-grid-2">',
      '        <div class="ve-field">',
      "          <label>字号 (px)</label>",
      '          <input type="number" id="ve-prop-fontsize" min="8" max="120" step="1" />',
      "        </div>",
      '        <div class="ve-field">',
      "          <label>圆角 (px)</label>",
      '          <input type="number" id="ve-prop-radius" min="0" max="999" step="1" />',
      "        </div>",
      "      </div>",
      '      <div class="ve-field">',
      "        <label>排版 (加粗 / 对齐 / 居中)</label>",
      '        <div class="ve-grid-5">',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-bold" title="字体加粗 / 常规"><strong>B</strong> 加粗</button>',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-align-left" title="左对齐">左</button>',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-align-center" title="水平居中">居中</button>',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-align-right" title="右对齐">右</button>',
      '          <button type="button" class="ve-btn ve-btn-sm" id="ve-btn-vcenter" title="上下左右居中 (Flex)">↕居中</button>',
      "        </div>",
      "      </div>",
      '      <div class="ve-grid-2">',
      '        <div class="ve-field">',
      "          <label>内边距 (Padding)</label>",
      '          <input type="text" id="ve-prop-padding" placeholder="如 8px 12px" />',
      "        </div>",
      '        <div class="ve-field">',
      "          <label>外边距 (Margin)</label>",
      '          <input type="text" id="ve-prop-margin" placeholder="如 0 0 12px 0" />',
      "        </div>",
      "      </div>",
      "    </div>",
      '    <div class="ve-section" id="ve-section-image">',
      '      <div class="ve-section-title"><span>图片 / 图标替换 (支持拖拽或 ⌘V 粘贴)</span></div>',
      '      <div class="ve-row">',
      '        <input type="text" id="ve-prop-img-src" placeholder="./assets/images/..." style="flex:1;" />',
      '        <button type="button" class="ve-btn ve-btn-primary" id="ve-btn-upload-img">上传换图</button>',
      '        <input type="file" id="ve-file-input" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none !important;" />',
      "      </div>",
      '      <div class="ve-row">',
      '        <button type="button" class="ve-btn ve-btn-active" id="ve-btn-paste-icon" style="flex:1;" title="将剪贴板复制的 SVG / 截图 / 图片图标粘贴到当前选中元素 (⌘/Ctrl+V)">📋 粘贴图标 / 图片 (⌘V)</button>',
      "      </div>",
      "    </div>",
      "  </div>",
      '  <div class="ve-row" style="padding-top:2px;">',
      '    <button type="button" class="ve-btn ve-btn-primary" id="ve-btn-save-now" style="flex:1;">💾 立即保存</button>',
      '    <button type="button" class="ve-btn ve-btn-active" id="ve-btn-deploy-now" style="flex:1;" title="立即将最新本地修改发布到 Vercel 生产环境">🚀 立即同步公网</button>',
      "  </div>",
      '  <div class="ve-row">',
      '    <button type="button" class="ve-btn" id="ve-btn-bind-file" style="flex:1;" title="无本地服务时，绑定本地 .html 文件实现静默直存">📂 绑定本地文件</button>',
      '    <button type="button" class="ve-btn" id="ve-btn-export-html" style="flex:1;" title="下载完整纯净的 HTML 文件">⬇ 导出 HTML</button>',
      "  </div>",
      "</div>",
    ].join("\n");

    document.body.appendChild(root);
    syncModeAttrsToAllDocs();
    bindPanelEvents(root);
    updateHiddenCountUI();
    updateUndoRedoButtons();
  }

  function bindPanelEvents(root) {
    var header = document.getElementById("ve-drag-header");
    var panelDragging = false;
    var startX = 0, startY = 0, origLeft = 16, origTop = 16;

    header.addEventListener("mousedown", function (e) {
      if (e.target.closest("button")) return;
      panelDragging = true;
      var rect = root.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      e.preventDefault();
    });

    window.addEventListener("mousemove", function (e) {
      if (!panelDragging) return;
      var nx = Math.max(4, Math.min(window.innerWidth - 120, origLeft + (e.clientX - startX)));
      var ny = Math.max(4, Math.min(window.innerHeight - 48, origTop + (e.clientY - startY)));
      root.style.left = nx + "px";
      root.style.top = ny + "px";
      root.style.right = "auto";
    });

    window.addEventListener("mouseup", function () { panelDragging = false; });

    document.getElementById("ve-toggle-active").addEventListener("click", function () {
      state.active = !state.active;
      root.classList.toggle("ve-active", state.active);
      this.textContent = state.active ? "编辑中: 开" : "编辑: 关";
      if (state.active && state.collapsed) {
        state.collapsed = false;
        root.classList.remove("ve-collapsed");
        document.getElementById("ve-toggle-collapse").textContent = "▾";
      }
      syncModeAttrsToAllDocs();
      if (!state.active) {
        setTextToolActive(false);
        if (state.hoverEl) state.hoverEl.removeAttribute("data-ve-hover");
        selectElement(null);
      }
    });

    document.getElementById("ve-toggle-collapse").addEventListener("click", function () {
      state.collapsed = !state.collapsed;
      root.classList.toggle("ve-collapsed", state.collapsed);
      this.textContent = state.collapsed ? "▸" : "▾";
    });

    var openHttpBtn = document.getElementById("ve-btn-open-http");
    if (openHttpBtn) {
      openHttpBtn.addEventListener("click", function () {
        if (state.projectHttpUrl) window.location.href = state.projectHttpUrl;
      });
    }

    window.__VE_TOGGLE_PANEL__ = function () {
      var btn = document.getElementById("ve-toggle-active");
      if (btn) btn.click();
    };

    var restoreDraftBtn = document.getElementById("ve-btn-restore-draft");
    if (restoreDraftBtn) {
      restoreDraftBtn.addEventListener("click", function () {
        try {
          var rawDraft = localStorage.getItem(STORAGE_KEY);
          if (!rawDraft) { clearLocalDraftBanner(); return; }
          var draft = JSON.parse(rawDraft);
          if (draft && typeof draft.html === "string" && draft.html.trim()) {
            state.history.push({
              topHtml: draft.html,
              visualEdits: JSON.stringify(draft.edits || { version: "1.0", scopes: {} }),
            });
            applyHistorySnapshot(state.history.length - 1, "redo");
            showToast("已恢复上次未落盘草稿（请确认保存）");
          }
        } catch (e) {
          showToast("恢复草稿失败", "error");
        }
        var wrap = document.getElementById("ve-draft-restore-wrap");
        if (wrap) wrap.classList.add("ve-hidden");
      });
    }
    var discardDraftBtn = document.getElementById("ve-btn-discard-draft");
    if (discardDraftBtn) {
      discardDraftBtn.addEventListener("click", function () {
        clearLocalDraftBanner();
        showToast("已忽略旧草稿");
      });
    }

    var addTextBtn = document.getElementById("ve-btn-add-text");
    if (addTextBtn) {
      addTextBtn.addEventListener("click", function () {
        if (state.textTool) {
          setTextToolActive(false);
          return;
        }
        addNewTextElement({ draft: true });
      });
    }

    document.getElementById("ve-toggle-drag").addEventListener("click", function () {
      state.dragMode = !state.dragMode;
      this.textContent = state.dragMode ? "✥ 鼠标拖拽挪位: 开" : "✥ 鼠标拖拽挪位: 关";
      this.classList.toggle("ve-btn-active", state.dragMode);
      syncModeAttrsToAllDocs();
      if (state.selectedEl) {
        if (state.dragMode) {
          state.selectedEl.removeAttribute("contenteditable");
        } else if (hasDirectTextEditability(state.selectedEl) && state.selectedEl.children.length === 0) {
          state.selectedEl.setAttribute("contenteditable", "plaintext-only");
        }
      }
    });

    document.getElementById("ve-toggle-show-hidden").addEventListener("click", function () {
      state.showHidden = !state.showHidden;
      syncModeAttrsToAllDocs();
      updateHiddenCountUI();
    });

    document.getElementById("ve-btn-select-parent").addEventListener("click", function () {
      if (!state.selectedEl) return;
      var parent = state.selectedEl.parentElement;
      var doc = state.selectedEl.ownerDocument;
      if (!parent || parent === doc.body || isEditorOrAnnotationNode(parent) || (parent.matches && parent.matches(".workspace-shell, .canvas-main"))) {
        showToast("已到达当前画板最外层容器");
        return;
      }
      selectElement(parent);
      var label = getElementLabel(parent);
      if (parent.matches && parent.matches(ARTBOARD_SELECTOR)) {
        showToast("已选中父容器：手机画板 (" + label + ")");
      } else {
        showToast("已选中父容器：" + label);
      }
    });

    document.getElementById("ve-btn-move-up").addEventListener("click", function () { moveSelectedSibling("up"); });
    document.getElementById("ve-btn-move-down").addEventListener("click", function () { moveSelectedSibling("down"); });

    document.getElementById("ve-btn-bring-front").addEventListener("click", function () {
      bringSelectedToPrototypeTop();
    });

    document.getElementById("ve-btn-z-up").addEventListener("click", function () {
      if (!state.selectedEl) return;
      var win = state.selectedEl.ownerDocument.defaultView || window;
      var cs = win.getComputedStyle(state.selectedEl);
      if (cs.position === "static") state.selectedEl.style.position = "relative";
      var curZ = parseInt(state.selectedEl.style.zIndex || cs.zIndex, 10) || 0;
      var nextZ = curZ + 1;
      state.selectedEl.style.zIndex = String(nextZ);
      state.dirtySelected = true;
      populateInspectorUI(state.selectedEl);
      updateResizeOverlay();
      saveAndNotify("z-index", "层级已升至 z:" + nextZ + " ✓（跨盒遮挡请点「⬆ 最顶层」）");
    });

    document.getElementById("ve-btn-z-down").addEventListener("click", function () {
      if (!state.selectedEl) return;
      var doc = state.selectedEl.ownerDocument;
      var win = doc.defaultView || window;
      var cs = win.getComputedStyle(state.selectedEl);
      if (cs.position === "static") state.selectedEl.style.position = "relative";
      var curZ = parseInt(state.selectedEl.style.zIndex || cs.zIndex, 10) || 0;
      var nextZ = curZ - 1;
      if (nextZ < 0) {
        var root = findPrototypeRoot(state.selectedEl);
        if (root && root !== doc.body && !root.style.isolation) {
          root.style.isolation = "isolate";
          syncElementChange(root);
        }
      }
      state.selectedEl.style.zIndex = String(nextZ);
      state.dirtySelected = true;
      populateInspectorUI(state.selectedEl);
      updateResizeOverlay();
      saveAndNotify("z-index", "层级已降至 z:" + nextZ + " ✓");
    });

    document.getElementById("ve-btn-reset-pos").addEventListener("click", function () {
      if (!state.selectedEl) return;
      state.selectedEl.removeAttribute("data-ve-tx");
      state.selectedEl.removeAttribute("data-ve-ty");
      applyElementTransform(state.selectedEl);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("reset-position");
    });

    document.getElementById("ve-btn-duplicate").addEventListener("click", function () {
      duplicateSelectedElement();
    });

    document.getElementById("ve-btn-delete").addEventListener("click", function () {
      deleteSelectedElement();
    });

    document.getElementById("ve-btn-hide-toggle").addEventListener("click", function () {
      var el = state.selectedEl;
      if (!el) return;
      var isHidden = el.getAttribute("data-ve-hidden") === "true";
      if (isHidden) {
        el.removeAttribute("data-ve-hidden");
        if (el.style.display === "none") el.style.display = "";
      } else {
        el.setAttribute("data-ve-hidden", "true");
        el.style.display = "none";
      }
      updateHiddenCountUI();
      populateInspectorUI(el);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("visibility");
    });

    var textArea = document.getElementById("ve-prop-text");
    textArea.addEventListener("input", function () {
      if (!state.selectedEl || !hasDirectTextEditability(state.selectedEl)) return;
      recordEditedText(state.selectedEl, this.value, true);
      updateResizeOverlay();
      scheduleAutoSave("panel-text");
    });
    textArea.addEventListener("blur", function () {
      if (state.saveTimer) performSaveNow("panel-text-blur");
    });

    function bindStyleInput(id, applyFn) {
      var input = document.getElementById(id);
      if (!input) return;
      input.addEventListener("input", function () {
        if (!state.selectedEl) return;
        applyFn(state.selectedEl, this.value);
        updateResizeOverlay();
        scheduleAutoSave("style-" + id);
      });
      input.addEventListener("change", function () {
        if (!state.selectedEl) return;
        applyFn(state.selectedEl, this.value);
        updateResizeOverlay();
        state.dirtySelected = true;
        performSaveNow("style-" + id);
      });
    }

    function applyExplicitBoxSize(el, targetW, targetH) {
      var win = el.ownerDocument.defaultView || window;
      var cs = win.getComputedStyle(el);
      if (cs.display === "inline") {
        el.style.display = "inline-block";
        cs = win.getComputedStyle(el);
      }
      var isBB = cs.boxSizing === "border-box";
      if (targetW != null && !isNaN(targetW) && targetW > 0) {
        var extraW = isBB
          ? 0
          : (parseFloat(cs.paddingLeft) || 0) +
            (parseFloat(cs.paddingRight) || 0) +
            (parseFloat(cs.borderLeftWidth) || 0) +
            (parseFloat(cs.borderRightWidth) || 0);
        el.style.width = Math.max(4, Math.round(targetW - extraW)) + "px";
      }
      if (targetH != null && !isNaN(targetH) && targetH > 0) {
        var extraH = isBB
          ? 0
          : (parseFloat(cs.paddingTop) || 0) +
            (parseFloat(cs.paddingBottom) || 0) +
            (parseFloat(cs.borderTopWidth) || 0) +
            (parseFloat(cs.borderBottomWidth) || 0);
        el.style.height = Math.max(4, Math.round(targetH - extraH)) + "px";
      }
    }

    bindStyleInput("ve-prop-width", function (el, val) {
      var wVal = parseFloat(val);
      if (isNaN(wVal) || wVal <= 0) return;
      var hVal = null;
      if (state.lockAspectRatio && state.aspectRatio > 0) {
        hVal = Math.max(4, Math.round(wVal / state.aspectRatio));
        var hInput = document.getElementById("ve-prop-height");
        if (hInput) hInput.value = hVal;
      }
      applyExplicitBoxSize(el, wVal, hVal);
    });

    bindStyleInput("ve-prop-height", function (el, val) {
      var hVal = parseFloat(val);
      if (isNaN(hVal) || hVal <= 0) return;
      var wVal = null;
      if (state.lockAspectRatio && state.aspectRatio > 0) {
        wVal = Math.max(4, Math.round(hVal * state.aspectRatio));
        var wInput = document.getElementById("ve-prop-width");
        if (wInput) wInput.value = wVal;
      }
      applyExplicitBoxSize(el, wVal, hVal);
    });

    document.getElementById("ve-btn-lock-ratio").addEventListener("click", function () {
      state.lockAspectRatio = !state.lockAspectRatio;
      this.classList.toggle("ve-btn-active", state.lockAspectRatio);
      this.textContent = state.lockAspectRatio ? "🔒 等比: 开" : "🔓 等比: 关";
      if (state.selectedEl && state.lockAspectRatio) {
        var w = parseFloat(document.getElementById("ve-prop-width").value) || 0;
        var h = parseFloat(document.getElementById("ve-prop-height").value) || 0;
        if (w > 0 && h > 0) state.aspectRatio = w / h;
      }
    });

    document.getElementById("ve-btn-reset-size").addEventListener("click", function () {
      var el = state.selectedEl;
      if (!el) return;
      el.style.width = "";
      el.style.height = "";
      el.removeAttribute("data-ve-scale");
      applyElementTransform(el);
      populateInspectorUI(el);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("reset-size");
    });

    function applyScalePct(el, rawVal) {
      var pct = parseFloat(rawVal);
      if (isNaN(pct) || pct <= 0) return;
      pct = Math.max(10, Math.min(500, pct));
      var rangeEl = document.getElementById("ve-prop-scale-range");
      var numEl = document.getElementById("ve-prop-scale-num");
      if (rangeEl) rangeEl.value = Math.min(250, Math.max(25, Math.round(pct)));
      if (numEl) numEl.value = Math.round(pct);
      if (Math.round(pct) === 100) {
        el.removeAttribute("data-ve-scale");
      } else {
        el.setAttribute("data-ve-scale", (pct / 100).toFixed(2).replace(/\.?0+$/, ""));
      }
      applyElementTransform(el);
      updateResizeOverlay();
    }

    bindStyleInput("ve-prop-scale-range", applyScalePct);
    bindStyleInput("ve-prop-scale-num", applyScalePct);

    document.getElementById("ve-btn-reset-scale").addEventListener("click", function () {
      var el = state.selectedEl;
      if (!el) return;
      applyScalePct(el, 100);
      state.dirtySelected = true;
      performSaveNow("reset-scale");
    });

    document.getElementById("ve-btn-bold").addEventListener("click", function () {
      var el = state.selectedEl;
      if (!el) return;
      var cs = (el.ownerDocument.defaultView || window).getComputedStyle(el);
      var fw = parseInt(cs.fontWeight, 10) || (cs.fontWeight === "bold" ? 700 : 400);
      el.style.fontWeight = fw >= 600 ? "400" : "700";
      populateInspectorUI(el);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("font-bold");
    });

    function applyHorizontalAlign(align) {
      var el = state.selectedEl;
      if (!el) return;
      var cs = (el.ownerDocument.defaultView || window).getComputedStyle(el);
      el.style.textAlign = align;
      if (cs.display.indexOf("flex") !== -1) {
        var flexVal = align === "center" ? "center" : (align === "right" ? "flex-end" : "flex-start");
        if (cs.flexDirection.indexOf("column") === 0) {
          el.style.alignItems = flexVal;
        } else {
          el.style.justifyContent = flexVal;
        }
      }
      populateInspectorUI(el);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("align-" + align);
    }

    document.getElementById("ve-btn-align-left").addEventListener("click", function () { applyHorizontalAlign("left"); });
    document.getElementById("ve-btn-align-center").addEventListener("click", function () { applyHorizontalAlign("center"); });
    document.getElementById("ve-btn-align-right").addEventListener("click", function () { applyHorizontalAlign("right"); });

    document.getElementById("ve-btn-vcenter").addEventListener("click", function () {
      var el = state.selectedEl;
      if (!el) return;
      var cs = (el.ownerDocument.defaultView || window).getComputedStyle(el);
      var isFlex = cs.display.indexOf("flex") !== -1;
      var isCol = isFlex && cs.flexDirection.indexOf("column") === 0;
      if (isCol) {
        if (cs.justifyContent === "center" && el.style.justifyContent === "center") {
          el.style.justifyContent = "";
        } else {
          el.style.justifyContent = "center";
        }
      } else {
        var isVC = isFlex && cs.alignItems === "center";
        if (isVC && el.style.alignItems === "center") {
          el.style.alignItems = "";
          if (el.style.display === "flex") el.style.display = "";
        } else {
          if (!isFlex) el.style.display = "flex";
          el.style.alignItems = "center";
          if (!el.style.justifyContent && cs.justifyContent === "normal") {
            el.style.justifyContent = "center";
          }
          if (!el.style.textAlign) el.style.textAlign = "center";
        }
      }
      populateInspectorUI(el);
      updateResizeOverlay();
      state.dirtySelected = true;
      performSaveNow("vertical-center");
    });

    bindStyleInput("ve-prop-color-picker", function (el, val) {
      el.style.color = val;
      document.getElementById("ve-prop-color-hex").value = val;
    });
    bindStyleInput("ve-prop-color-hex", function (el, val) {
      el.style.color = val;
      if (/^#[0-9a-f]{6}$/i.test(val)) document.getElementById("ve-prop-color-picker").value = val;
    });
    bindStyleInput("ve-prop-bg-picker", function (el, val) {
      el.style.backgroundColor = val;
      document.getElementById("ve-prop-bg-hex").value = val;
    });
    bindStyleInput("ve-prop-bg-hex", function (el, val) {
      el.style.backgroundColor = val;
      if (/^#[0-9a-f]{6}$/i.test(val)) document.getElementById("ve-prop-bg-picker").value = val;
    });
    bindStyleInput("ve-prop-fontsize", function (el, val) {
      if (val) el.style.fontSize = val + "px";
    });
    bindStyleInput("ve-prop-radius", function (el, val) {
      if (val !== "") el.style.borderRadius = val + "px";
    });
    bindStyleInput("ve-prop-padding", function (el, val) { el.style.padding = val; });
    bindStyleInput("ve-prop-margin", function (el, val) { el.style.margin = val; });

    var fileInput = document.getElementById("ve-file-input");
    document.getElementById("ve-btn-upload-img").addEventListener("click", function () {
      fileInput.value = "";
      fileInput.click();
    });
    fileInput.addEventListener("change", function () {
      if (this.files && this.files[0]) handleImageFileUpload(this.files[0], state.selectedEl);
    });
    document.getElementById("ve-prop-img-src").addEventListener("change", function () {
      if (state.selectedEl && this.value.trim()) applyImageSrcToElement(state.selectedEl, this.value.trim());
    });
    document.getElementById("ve-btn-paste-icon").addEventListener("click", function () {
      pasteIconFromNavigatorClipboard();
    });

    document.getElementById("ve-btn-undo").addEventListener("click", function () {
      performUndo();
    });
    document.getElementById("ve-btn-redo").addEventListener("click", function () {
      performRedo();
    });
    document.getElementById("ve-btn-save-now").addEventListener("click", function () { performSaveNow("manual-button"); });
    document.getElementById("ve-btn-deploy-now").addEventListener("click", function () { triggerManualDeployNow(); });
    document.getElementById("ve-toggle-autodeploy").addEventListener("click", function () { toggleAutoDeployConfig(); });
    document.getElementById("ve-btn-bind-file").addEventListener("click", function () { bindLocalHtmlFile(); });
    document.getElementById("ve-btn-export-html").addEventListener("click", function () { exportCleanHtmlDownload(); });
  }

  // Shared drag state across top window & iframe windows
  var dragEl = null;
  var dragStartScreenX = 0, dragStartScreenY = 0, baseTx = 0, baseTy = 0, dragScale = 1;
  var dragMoved = false;

  function handleDragMove(e) {
    if (resizeEl && state.isResizingElement) {
      var scaleTotal = (resizeDocScale * resizeElScale) || 1;
      var dx = (e.screenX - resizeStartScreenX) / scaleTotal;
      var dy = (e.screenY - resizeStartScreenY) / scaleTotal;
      var hasE = resizeHandle.indexOf("e") !== -1;
      var hasW = resizeHandle.indexOf("w") !== -1;
      var hasS = resizeHandle.indexOf("s") !== -1;
      var hasN = resizeHandle.indexOf("n") !== -1;
      var isCorner = (hasE || hasW) && (hasN || hasS);
      var locked = Boolean(state.lockAspectRatio || e.shiftKey);

      var newW = resizeBaseW;
      var newH = resizeBaseH;
      if (hasE) newW = resizeBaseW + dx;
      if (hasW) newW = resizeBaseW - dx;
      if (hasS) newH = resizeBaseH + dy;
      if (hasN) newH = resizeBaseH - dy;

      if (locked && resizeAspect > 0) {
        if (isCorner) {
          if (Math.abs(dy) > Math.abs(dx)) newW = newH * resizeAspect;
          else newH = newW / resizeAspect;
        } else if (hasE || hasW) {
          newH = newW / resizeAspect;
        } else if (hasN || hasS) {
          newW = newH * resizeAspect;
        }
      }

      newW = Math.max(12, Math.round(newW));
      newH = Math.max(12, Math.round(newH));

      if (resizeDisplay === "inline") {
        resizeEl.style.display = "inline-block";
      }
      if (hasE || hasW || locked) {
        resizeEl.style.width = Math.max(4, Math.round(newW - resizeExtraW)) + "px";
      }
      if (hasN || hasS || locked) {
        resizeEl.style.height = Math.max(4, Math.round(newH - resizeExtraH)) + "px";
      }
      if (hasW) {
        resizeEl.setAttribute("data-ve-tx", String(Math.round(resizeBaseTx + (resizeBaseW - newW))));
      }
      if (hasN) {
        resizeEl.setAttribute("data-ve-ty", String(Math.round(resizeBaseTy + (resizeBaseH - newH))));
      }
      if (hasW || hasN) {
        applyElementTransform(resizeEl);
      }

      var wIn = document.getElementById("ve-prop-width");
      var hIn = document.getElementById("ve-prop-height");
      if (wIn && (hasE || hasW || locked)) wIn.value = newW;
      if (hIn && (hasN || hasS || locked)) hIn.value = newH;
      updateResizeOverlay();
      return;
    }

    if (!dragEl || !state.isDraggingElement) return;
    var dx = e.screenX - dragStartScreenX;
    var dy = e.screenY - dragStartScreenY;
    if (!dragMoved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    dragMoved = true;
    var nx = Math.round(baseTx + dx / dragScale);
    var ny = Math.round(baseTy + dy / dragScale);
    dragEl.setAttribute("data-ve-tx", String(nx));
    dragEl.setAttribute("data-ve-ty", String(ny));
    applyElementTransform(dragEl);
    updateResizeOverlay();
  }

  function handleDragEnd() {
    if (resizeEl && state.isResizingElement) {
      var targetResizeEl = resizeEl;
      state.isResizingElement = false;
      resizeEl = null;
      state.dirtySelected = true;
      syncElementChange(targetResizeEl);
      populateInspectorUI(targetResizeEl);
      updateResizeOverlay();
      performSaveNow("resize-handle");
      return;
    }
    if (!dragEl || !state.isDraggingElement) return;
    state.isDraggingElement = false;
    var moved = dragMoved;
    dragMoved = false;
    if (!moved) {
      dragEl = null;
      return;
    }
    var finishedEl = dragEl;
    dragEl = null;
    if (!isOuterLayoutWrapper(finishedEl)) {
      var parentBoard = finishedEl.closest ? finishedEl.closest(ARTBOARD_SELECTOR) : null;
      var elRect = finishedEl.getBoundingClientRect();
      var hitBoard = findArtboardAtRect(finishedEl.ownerDocument, elRect);
      if (
        (parentBoard && finishedEl !== parentBoard && hitBoard !== parentBoard) ||
        (!parentBoard && hitBoard)
      ) {
        state.selectedEl = finishedEl;
        bringSelectedToPrototypeTop();
        return;
      }
    }
    state.dirtySelected = true;
    syncElementChange(finishedEl);
    updateResizeOverlay();
    performSaveNow("drag-move");
  }

  function handleKeyDown(e) {
    if (!state.active) return;
    var isMod = e.metaKey || e.ctrlKey;
    var doc = e.target && e.target.ownerDocument ? e.target.ownerDocument : document;
    var activeEl = doc.activeElement;
    var activeTag = activeEl ? activeEl.tagName.toLowerCase() : "";
    if (isMod && !e.altKey && isShortcutKey(e, "s", "KeyS")) {
      e.preventDefault();
      performSaveNow("shortcut-save");
    } else if (isMod && !e.altKey && isShortcutKey(e, "d", "KeyD")) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      e.preventDefault();
      duplicateSelectedElement();
    } else if (isMod && !e.altKey && isShortcutKey(e, "z", "KeyZ")) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) {
        var initialEditableText = inlineEditStartText.get(activeEl);
        var currentEditableText = getDirectText(activeEl);
        if (initialEditableText === undefined || currentEditableText !== initialEditableText) {
          return;
        }
        activeEl.removeAttribute("contenteditable");
        try { activeEl.blur(); } catch (eBlur) {}
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        performRedo();
      } else {
        performUndo();
      }
    } else if (isMod && !e.altKey && !e.shiftKey && isShortcutKey(e, "c", "KeyC")) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && activeEl.closest && activeEl.closest(".annotation-panel, .pa-root, .pa-panel, .sa-panel")) return;
      var docWin = doc.defaultView || window;
      var sel = docWin.getSelection ? docWin.getSelection() : null;
      if (activeEl && activeEl.closest && activeEl.closest("#ve-editor-root") && sel && !sel.isCollapsed) return;
      if (
        sel &&
        !sel.isCollapsed &&
        activeEl &&
        (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))
      ) {
        return;
      }
      if (state.selectedEl) {
        if (copySelectedElement(null)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    } else if (isMod && !e.altKey && !e.shiftKey && isShortcutKey(e, "v", "KeyV")) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) return;
      if (e.ctrlKey && !e.metaKey && IS_MAC_PLATFORM) {
        e.preventDefault();
        e.stopPropagation();
        pasteEventSeq += 1;
        var copiedItem = readCopiedPayload();
        if (copiedItem) {
          pasteCopiedElementPayload(copiedItem);
        } else {
          pasteIconFromNavigatorClipboard();
        }
      } else {
        var seqBeforePaste = pasteEventSeq;
        setTimeout(function () {
          if (!state.active || pasteEventSeq !== seqBeforePaste) return;
          var fallbackItem = readCopiedPayload();
          if (fallbackItem) {
            pasteEventSeq += 1;
            pasteCopiedElementPayload(fallbackItem);
          }
        }, 60);
      }
    } else if (!isMod && !e.altKey && !e.shiftKey && isShortcutKey(e, "t", "KeyT")) {
      if (state.isComposing) return;
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) return;
      if (activeEl && activeEl.closest && activeEl.closest(".annotation-panel, .pa-root, .pa-panel, .sa-panel")) return;
      e.preventDefault();
      e.stopPropagation();
      setTextToolActive(!state.textTool);
    } else if (isMod && !e.altKey && e.key === "Enter" && activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) {
      e.preventDefault();
      e.stopPropagation();
      try { activeEl.blur(); } catch (eBlurEnter) {}
    } else if (e.key === "Escape") {
      if (state.textTool) {
        setTextToolActive(false);
        return;
      }
      var editingEl = (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable")))
        ? activeEl
        : (state.selectedEl && state.selectedEl.hasAttribute("contenteditable") ? state.selectedEl : null);
      if (editingEl && !isEditorOrAnnotationNode(editingEl)) {
        if (state.isComposing) {
          state.isComposing = false;
          recordEditedText(editingEl, getDirectText(editingEl), null);
          state.dirtySelected = true;
        }
        editingEl.removeAttribute("contenteditable");
        try { editingEl.blur(); } catch (eBlurEsc) {}
        if (editingEl.getAttribute("data-ve-draft") === "1") {
          var escDraft = discardOrCommitDraftText(editingEl);
          if (escDraft === "committed") {
            state.dirtySelected = false;
            performSaveNow("add-text");
          }
        } else if (state.saveTimer || state.dirtySelected) {
          performSaveNow("inline-text-esc");
        }
        updateResizeOverlay();
        return;
      }
      selectElement(null);
    } else if (!isMod && (e.key === "Delete" || e.key === "Backspace")) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) return;
      if (state.selectedEl) {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedElement();
      }
    } else if (
      !isMod &&
      !e.altKey &&
      (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight")
    ) {
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
      if (activeEl && (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))) return;
      if (state.selectedEl && !isEditorOrAnnotationNode(state.selectedEl)) {
        e.preventDefault();
        e.stopPropagation();
        var step = e.shiftKey ? 10 : 1;
        var dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        var dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        var el = state.selectedEl;
        var curTx = parseFloat(el.getAttribute("data-ve-tx") || "0") || 0;
        var curTy = parseFloat(el.getAttribute("data-ve-ty") || "0") || 0;
        el.setAttribute("data-ve-tx", String(Math.round(curTx + dx)));
        el.setAttribute("data-ve-ty", String(Math.round(curTy + dy)));
        applyElementTransform(el);
        updateResizeOverlay();
        scheduleAutoSave("keyboard-nudge");
      }
    }
  }

  function attachDocumentListeners(doc) {
    if (!doc || boundDocs.has(doc)) return;
    boundDocs.add(doc);
    var docWin = doc.defaultView || window;

    if (doc.documentElement) {
      doc.documentElement.setAttribute("data-ve-mode", state.active ? "on" : "off");
      doc.documentElement.setAttribute("data-ve-drag", state.dragMode ? "on" : "off");
      doc.documentElement.setAttribute("data-ve-show-hidden", state.showHidden ? "on" : "off");
    }
    if (doc.body && (doc.body.hasAttribute("data-ve-scale") || doc.body.hasAttribute("data-ve-tx") || doc.body.hasAttribute("data-ve-ty"))) {
      doc.body.removeAttribute("data-ve-scale");
      doc.body.removeAttribute("data-ve-tx");
      doc.body.removeAttribute("data-ve-ty");
      doc.body.style.transform = "";
    }

    doc.addEventListener(
      "mouseover",
      function (e) {
        if (!state.active || state.isDraggingElement || state.isResizingElement) return;
        var target = normalizeSelectableTarget(e.target);
        if (isEditorOrAnnotationNode(target)) return;
        if (state.hoverEl && state.hoverEl !== target) {
          state.hoverEl.removeAttribute("data-ve-hover");
        }
        state.hoverEl = target;
        target.setAttribute("data-ve-hover", "true");
      },
      true
    );

    doc.addEventListener(
      "mouseout",
      function (e) {
        var target = normalizeSelectableTarget(e.target);
        if (state.hoverEl && state.hoverEl === target) {
          state.hoverEl.removeAttribute("data-ve-hover");
          state.hoverEl = null;
        }
      },
      true
    );

    doc.addEventListener(
      "click",
      function (e) {
        if (!state.active) return;
        if (Date.now() < suppressNextClickUntil) {
          suppressNextClickUntil = 0;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        var target = normalizeSelectableTarget(e.target);
        if (isEditorOrAnnotationNode(target)) return;

        var tag = target.tagName ? target.tagName.toLowerCase() : "";
        var alreadyEditable =
          target === state.selectedEl &&
          target.hasAttribute("contenteditable") &&
          tag !== "a" &&
          tag !== "button";

        if (!alreadyEditable) {
          e.preventDefault();
        }
        e.stopPropagation();
        selectElement(target);
      },
      true
    );

    doc.addEventListener(
      "compositionstart",
      function (e) {
        if (!state.active) return;
        if (e.target === state.selectedEl) {
          state.isComposing = true;
        }
      },
      true
    );

    doc.addEventListener(
      "compositionend",
      function (e) {
        if (!state.active) return;
        var target = e.target;
        if (isEditorOrAnnotationNode(target)) return;
        if (target === state.selectedEl) {
          state.isComposing = false;
          var val = getDirectText(target);
          recordEditedText(target, val, null);
          var textArea = document.getElementById("ve-prop-text");
          if (textArea) textArea.value = val;
          updateResizeOverlay();
          scheduleAutoSave("inline-text");
        }
      },
      true
    );

    doc.addEventListener(
      "input",
      function (e) {
        if (!state.active) return;
        var target = e.target;
        if (isEditorOrAnnotationNode(target)) return;
        if (target === state.selectedEl) {
          var val = getDirectText(target);
          if (!state.isComposing) {
            recordEditedText(target, val, null);
          }
          var textArea = document.getElementById("ve-prop-text");
          if (textArea) textArea.value = val;
          updateResizeOverlay();
          scheduleAutoSave("inline-text");
        }
      },
      true
    );

    doc.addEventListener(
      "dblclick",
      function (e) {
        if (!state.active) return;
        var rawTarget = normalizeSelectableTarget(e.target);
        if (!rawTarget || rawTarget.nodeType !== 1) return;
        if (
          rawTarget.id === "ve-editor-root" ||
          (rawTarget.closest && rawTarget.closest("#ve-editor-root, #ve-toast, #ve-resize-overlay, .annotation-panel, .pa-root, .pa-panel, .pa-popover, .sa-panel, [data-annotation-runtime]"))
        ) {
          return;
        }
        var target = rawTarget === doc.documentElement ? doc.body : rawTarget;
        if (!isEditorOrAnnotationNode(target) && hasDirectTextEditability(target) && target.children.length === 0) {
          e.preventDefault();
          e.stopPropagation();
          selectElement(target);
          enterInlineTextEdit(target, false);
          return;
        }
        var tTag = target.tagName ? target.tagName.toLowerCase() : "";
        var isInteractiveControl = tTag === "button" || tTag === "a" || NON_TEXT_TAGS.has(tTag) || target.namespaceURI === "http://www.w3.org/2000/svg";
        var isBlankContainer =
          target === doc.body ||
          (!isEditorOrAnnotationNode(target) && !isInteractiveControl && target.children.length > 0 && !hasDirectTextEditability(target));
        if (isBlankContainer) {
          e.preventDefault();
          e.stopPropagation();
          addNewTextElement({ doc: doc, clientX: e.clientX, clientY: e.clientY, hitTarget: target, draft: true });
        }
      },
      true
    );

    doc.addEventListener(
      "focusout",
      function (e) {
        if (!state.active) return;
        var target = e.target;
        if (isEditorOrAnnotationNode(target)) return;
        if (target === state.selectedEl) {
          if (state.isComposing) {
            state.isComposing = false;
            var committedVal = getDirectText(target);
            recordEditedText(target, committedVal, null);
            state.dirtySelected = true;
            var taBlur = document.getElementById("ve-prop-text");
            if (taBlur) taBlur.value = committedVal;
          }
          if (target.getAttribute("data-ve-draft") === "1") {
            var resDraft = discardOrCommitDraftText(target);
            if (resDraft === "discarded") {
              if (state.saveTimer) {
                clearTimeout(state.saveTimer);
                state.saveTimer = null;
              }
              setSaveStatus(state.serverAvailable ? "saved" : "warn", state.serverAvailable ? "已取消空文本 · 就绪" : "⚠️ 离线模式（未连保存服务）");
              return;
            }
            if (resDraft === "committed") {
              state.dirtySelected = false;
              performSaveNow("add-text");
            }
          }
          if (protectedTextMap.has(target) && e.relatedTarget !== target) {
            writeProtectedTextToLiveEl(target, protectedTextMap.get(target).value, true);
          }
          if (state.saveTimer || state.dirtySelected) {
            performSaveNow("inline-text-blur");
          }
          if (state.dragMode && target.hasAttribute("contenteditable")) {
            target.removeAttribute("contenteditable");
          }
        }
      },
      true
    );

    doc.addEventListener(
      "mousedown",
      function (e) {
        if (!state.active || e.button !== 0) return;
        var target = normalizeSelectableTarget(e.target);
        if (state.textTool && target && target.nodeType === 1) {
          if (
            target.id === "ve-editor-root" ||
            (target.closest && target.closest("#ve-editor-root, #ve-toast, #ve-resize-overlay"))
          ) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          suppressNextClickUntil = Date.now() + 300;
          setTextToolActive(false);
          addNewTextElement({
            doc: doc,
            clientX: e.clientX,
            clientY: e.clientY,
            hitTarget: target === doc.documentElement ? doc.body : target,
            draft: true,
          });
          return;
        }
        suppressNextClickUntil = 0;
        if (isEditorOrAnnotationNode(target)) return;
        if (!state.dragMode && !e.altKey) return;
        if (target === state.selectedEl && target.hasAttribute("contenteditable") && !e.altKey) return;

        if (doc.activeElement && doc.activeElement !== target && typeof doc.activeElement.blur === "function") {
          var prevActiveTag = doc.activeElement.tagName ? doc.activeElement.tagName.toLowerCase() : "";
          if (
            prevActiveTag === "input" ||
            prevActiveTag === "textarea" ||
            prevActiveTag === "select" ||
            doc.activeElement.isContentEditable ||
            doc.activeElement.hasAttribute("contenteditable")
          ) {
            try { doc.activeElement.blur(); } catch (errBlur) {}
          }
        }
        if (document.activeElement && document.activeElement !== target && typeof document.activeElement.blur === "function") {
          var topActiveTag = document.activeElement.tagName ? document.activeElement.tagName.toLowerCase() : "";
          if (topActiveTag === "input" || topActiveTag === "textarea" || topActiveTag === "select") {
            try { document.activeElement.blur(); } catch (errTopBlur) {}
          }
        }
        try { (doc.defaultView || window).focus(); } catch (errFocus) {}
        selectElement(target);
        dragEl = target;
        dragScale = getDocScale(doc);
        state.isDraggingElement = true;
        dragMoved = false;
        dragStartScreenX = e.screenX;
        dragStartScreenY = e.screenY;
        baseTx = parseFloat(dragEl.getAttribute("data-ve-tx") || "0") || 0;
        baseTy = parseFloat(dragEl.getAttribute("data-ve-ty") || "0") || 0;
        e.preventDefault();
        e.stopPropagation();
      },
      true
    );

    docWin.addEventListener("mousemove", handleDragMove, true);
    docWin.addEventListener("mouseup", handleDragEnd, true);
    docWin.addEventListener("scroll", updateResizeOverlay, true);
    doc.addEventListener("scroll", updateResizeOverlay, true);
    docWin.addEventListener("resize", updateResizeOverlay, true);
    doc.addEventListener("keydown", handleKeyDown, true);

    doc.addEventListener(
      "dragover",
      function (e) {
        if (!state.active) return;
        if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).indexOf("Files") !== -1) {
          e.preventDefault();
        }
      },
      true
    );

    doc.addEventListener(
      "drop",
      function (e) {
        if (!state.active) return;
        var files = e.dataTransfer && e.dataTransfer.files;
        if (!files || !files.length) return;
        var file = files[0];
        if (!file.type || file.type.indexOf("image/") !== 0) return;
        var target = normalizeSelectableTarget(e.target);
        if (isEditorOrAnnotationNode(target)) return;
        e.preventDefault();
        e.stopPropagation();
        selectElement(target);
        handleImageFileUpload(file, target);
      },
      true
    );

    doc.addEventListener(
      "copy",
      function (e) {
        if (isInternalExecCopy) return;
        if (!state.active || !state.selectedEl) return;
        if (state.selectedEl.ownerDocument !== doc && doc !== document) return;
        var activeEl = doc.activeElement;
        var activeTag = activeEl ? activeEl.tagName.toLowerCase() : "";
        if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
        if (activeEl && activeEl.closest && activeEl.closest(".annotation-panel, .pa-root, .pa-panel, .sa-panel")) return;
        var sel = docWin.getSelection ? docWin.getSelection() : null;
        if (activeEl && activeEl.closest && activeEl.closest("#ve-editor-root") && sel && !sel.isCollapsed) return;
        if (
          sel &&
          !sel.isCollapsed &&
          activeEl &&
          (activeEl.isContentEditable || activeEl.hasAttribute("contenteditable"))
        ) {
          return;
        }
        if (Date.now() - lastHandledCopyAt < 250 && state.copiedElement) {
          if (e.clipboardData) {
            e.clipboardData.setData("text/html", buildVeClipboardHtml(state.copiedElement));
            e.clipboardData.setData("text/plain", state.copiedElement.plainText || state.copiedElement.html);
            e.preventDefault();
            e.stopPropagation();
          }
          return;
        }

        if (copySelectedElement(e.clipboardData)) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true
    );

    doc.addEventListener(
      "paste",
      function (e) {
        if (!state.active) return;
        var activeEl = doc.activeElement;
        var activeTag = activeEl ? activeEl.tagName.toLowerCase() : "";
        if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;
        if (
          e.target &&
          e.target.closest &&
          e.target.closest(".annotation-panel, .pa-root, .pa-panel, .pa-popover, .sa-panel")
        ) {
          return;
        }

        var dt = e.clipboardData;
        var rawHtml = "";
        var plainStr = "";
        try { rawHtml = (dt && dt.getData("text/html")) || ""; } catch (errH) {}
        try { plainStr = (dt && dt.getData("text/plain")) || ""; } catch (errP) {}

        var isInlineTextActive = Boolean(activeEl && activeEl.hasAttribute("contenteditable"));
        var vePayload = extractVeClipboardPayload(rawHtml, plainStr);
        if (vePayload && !isInlineTextActive) {
          e.preventDefault();
          e.stopPropagation();
          pasteEventSeq += 1;
          pasteCopiedElementPayload(vePayload);
          return;
        }

        var payload = extractIconPayloadFromDataTransfer(dt);
        if (payload) {
          if (isInlineTextActive && payload.kind !== "svg" && payload.kind !== "file") return;
          e.preventDefault();
          e.stopPropagation();
          pasteEventSeq += 1;
          pasteIconPayloadToSelected(payload);
          return;
        }

        if (!isInlineTextActive) {
          var fallbackCopied = readCopiedPayload();
          var recentUnsynced = Boolean(
            fallbackCopied &&
            fallbackCopied.syncedToSystemClipboard === false &&
            fallbackCopied.copiedAt &&
            Date.now() - fallbackCopied.copiedAt < 5 * 60 * 1000
          );
          if (
            fallbackCopied &&
            (!plainStr || plainStr.trim() === String(fallbackCopied.plainText || "").trim() || recentUnsynced)
          ) {
            e.preventDefault();
            e.stopPropagation();
            pasteEventSeq += 1;
            pasteCopiedElementPayload(fallbackCopied);
          }
        }
      },
      true
    );
  }

  async function bindIframeElement(iframe) {
    if (!iframe || iframe.__veHooked) return;
    iframe.__veHooked = true;

    async function attachLoadedDoc() {
      var childDoc = null;
      try {
        childDoc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
        if (childDoc && childDoc.body) void childDoc.body.tagName;
      } catch (e) {
        state.hasCrossOriginIframe = true;
        var bridgeWrap = document.getElementById("ve-iframe-bridge-wrap");
        if (bridgeWrap && state.projectHttpUrl) bridgeWrap.classList.remove("ve-hidden");
        return; // cross-origin iframe
      }
      if (!childDoc || !childDoc.body) {
        if (isFileMode()) {
          state.hasCrossOriginIframe = true;
          var bw = document.getElementById("ve-iframe-bridge-wrap");
          if (bw && state.projectHttpUrl) bw.classList.remove("ve-hidden");
        }
        return;
      }
      await initDocState(childDoc);
      attachDocumentListeners(childDoc);
      if (state.visualEdits) {
        pushApplyDataToDoc(childDoc, state.visualEdits);
      }
      updateHiddenCountUI();
    }

    iframe.addEventListener("load", attachLoadedDoc);
    try {
      if (iframe.contentDocument && (iframe.contentDocument.readyState === "complete" || iframe.contentDocument.readyState === "interactive")) {
        attachLoadedDoc();
      }
    } catch (e) {
      // ignore
    }
  }

  function scanAndBindIframes() {
    document.querySelectorAll("iframe").forEach(function (iframe) {
      bindIframeElement(iframe);
    });
  }

  async function initDocState(doc) {
    if (!doc) return null;
    if (docStates.has(doc)) return docStates.get(doc);
    var docWin = doc.defaultView || window;
    var pathname = normalizePathname(docWin.location.pathname);
    var fallbackClone = doc.cloneNode(true);
    cleanDocumentTree(fallbackClone);
    var ds = {
      doc: doc,
      pathname: pathname,
      rawSourceDoc: fallbackClone,
      rawDoctype: "<!DOCTYPE html>",
      initialDeploy: null,
    };
    docStates.set(doc, ds);

    if (docWin.location.protocol === "http:" || docWin.location.protocol === "https:" || docWin.location.protocol === "file:") {
      try {
        var res = await apiFetch(CONFIG.sourceUrl + "?path=" + encodeURIComponent(pathname), { cache: "no-store" });
        if (res.ok) {
          var data = await res.json();
          if (data && data.ok && typeof data.html === "string") {
            if (data.docRelativePath) ds.pathname = normalizePathname(data.docRelativePath);
            if (doc === document) {
              state.serverAvailable = true;
              if (data.deploy) ds.initialDeploy = data.deploy;
              if (data.projectHttpUrl) state.projectHttpUrl = data.projectHttpUrl;
            }
            var doctypeMatch = data.html.match(/^<!DOCTYPE[^>]*>/i);
            if (doctypeMatch) ds.rawDoctype = doctypeMatch[0];
            var parser = new DOMParser();
            ds.rawSourceDoc = parser.parseFromString(data.html, "text/html");
          }
        }
      } catch (e) {
        // fallback clone stays
      }
    }
    return ds;
  }

  async function initEditor() {
    var topDs = await initDocState(document);

    if (state.serverAvailable) {
      try {
        var editsRes = await apiFetch(CONFIG.editsUrl + "?t=" + Date.now(), { cache: "no-store" });
        if (editsRes.ok) {
          var editsJson = await editsRes.json();
          if (editsJson && typeof editsJson === "object" && editsJson.scopes) {
            state.visualEdits = editsJson;
            pushApplyDataToDoc(document, state.visualEdits);
          }
        }
      } catch (e) {
        // ignore
      }
    }

    mountEditorUI();
    attachDocumentListeners(document);
    scanAndBindIframes();
    if (state.hasCrossOriginIframe && state.projectHttpUrl) {
      var bw = document.getElementById("ve-iframe-bridge-wrap");
      if (bw) bw.classList.remove("ve-hidden");
    }

    // Watch for dynamically rendered iframes (e.g. from js/gallery.js)
    if (document.body) {
      new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var node = added[j];
            if (node.nodeType !== 1) continue;
            if (node.tagName === "IFRAME") bindIframeElement(node);
            else if (node.querySelectorAll) node.querySelectorAll("iframe").forEach(bindIframeElement);
          }
        }
      }).observe(document.body, { childList: true, subtree: true });
    }

    pushHistorySnapshot();

    function flushPendingOnUnload() {
      if (state.selectedEl && state.selectedEl.hasAttribute("contenteditable")) {
        var curVal = getDirectText(state.selectedEl);
        if (state.isComposing || (editedTextMap.has(state.selectedEl) && editedTextMap.get(state.selectedEl).value !== curVal)) {
          recordEditedText(state.selectedEl, curVal, null);
          state.dirtySelected = true;
        }
        if (state.selectedEl.getAttribute("data-ve-draft") === "1") {
          commitDraftTextElement(state.selectedEl);
        }
      }
      if (state.selectedEl && state.dirtySelected) {
        syncElementChange(state.selectedEl);
        state.dirtySelected = false;
      }
      var hasUnsaved = Boolean(state.saveTimer || state.saveInFlight || state.saveQueued || pendingStaticDocs.size > 0 || state.dirtyDynamic);
      if (hasUnsaved) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            updatedAt: new Date().toISOString(),
            pathname: window.location.pathname,
            html: serializeCleanHTML(document),
            edits: state.visualEdits,
          }));
        } catch (eUD) {}
      }
      if (hasUnsaved && state.serverAvailable && !window.__VE_EXTENSION_BRIDGE__) {
        if (state.dirtyDynamic) {
          var patchBody = JSON.stringify({
            edits: state.visualEdits,
            htmlPaths: Array.from(touchedDynamicPaths),
            pagePath: currentPagePathParam(),
            reason: "beforeunload",
          });
          try {
            fetch(buildApiUrl(CONFIG.savePatchUrl), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: patchBody,
              keepalive: patchBody.length < 58000,
            });
          } catch (eU1) {}
        }
        pendingStaticDocs.forEach(function (targetDoc) {
          var ds = docStates.get(targetDoc);
          var docPath = ds ? ds.pathname : normalizePathname(window.location.pathname);
          var saveBody = JSON.stringify({
            path: docPath,
            pagePath: currentPagePathParam(),
            html: serializeCleanHTML(targetDoc),
            reason: "beforeunload",
          });
          try {
            fetch(buildApiUrl(CONFIG.saveUrl), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: saveBody,
              keepalive: saveBody.length < 58000,
            });
          } catch (eU2) {}
        });
      }
      return hasUnsaved;
    }

    window.addEventListener("beforeunload", function (e) {
      if (flushPendingOnUnload()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    if (state.serverAvailable) {
      setSaveStatus("saved", "已连接本地自动保存服务 ✓");
      if (topDs && topDs.initialDeploy) applyDeployStateToUI(topDs.initialDeploy);
    } else {
      setSaveStatus("warn", "⚠️ 离线模式（未连保存服务，点「绑定本地文件」或启动编辑服务）");
      var deployBar = document.getElementById("ve-deploy-bar");
      if (deployBar) deployBar.style.display = "none";
    }

    try {
      var savedDraftRaw = localStorage.getItem(STORAGE_KEY);
      if (savedDraftRaw) {
        var savedDraft = JSON.parse(savedDraftRaw);
        if (savedDraft && typeof savedDraft.html === "string" && savedDraft.html.trim()) {
          var draftWrap = document.getElementById("ve-draft-restore-wrap");
          var draftText = document.getElementById("ve-draft-restore-text");
          if (draftText && savedDraft.updatedAt) {
            draftText.textContent = "检测到未落盘草稿 (" + formatTime(savedDraft.updatedAt) + ")";
          }
          if (draftWrap) draftWrap.classList.remove("ve-hidden");
        }
      }
    } catch (eDraftRead) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEditor);
  } else {
    initEditor();
  }
})();
