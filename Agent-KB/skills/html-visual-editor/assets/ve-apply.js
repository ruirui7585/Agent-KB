/**
 * Read-only Visual Edits Applier (ve-apply.js)
 * Applies saved patches from visual-edits.json onto JS-rendered or multi-iframe HTML prototypes.
 * Safe for public Vercel deployments: zero editor UI, zero write APIs, zero event interception.
 */
(function () {
  "use strict";

  if (window.__VE_APPLY_LOADED__) return;
  window.__VE_APPLY_LOADED__ = true;

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[src*="ve-apply.js"]');
  var scriptHref = scriptEl
    ? new URL(scriptEl.getAttribute("src"), window.location.href).href
    : new URL("./.visual-editor/ve-apply.js", window.location.href).href;
  var scriptUrl = new URL(scriptHref);

  var isVirtualServerAsset = scriptUrl.pathname.indexOf("/__visual_editor/") !== -1;
  var projectRootUrl = isVirtualServerAsset
    ? new URL("/", scriptHref)
    : new URL("../", scriptHref);
  var editsUrl = isVirtualServerAsset
    ? ("/__visual_editor/edits" + (window.location.pathname.indexOf("/__project/") === 0 ? "?pagePath=" + encodeURIComponent(window.location.pathname) : ""))
    : new URL("visual-edits.json", projectRootUrl.href).href;

  var editsData = null;
  var scopePathHint = "";
  var isApplying = false;
  var observer = null;
  var applyScheduled = false;
  var appliedRemoveByKey = new Map();

  function getScopePath() {
    if (scopePathHint) {
      return "/" + String(scopePathHint).replace(/^\/+/, "");
    }
    var curPath = decodeURIComponent(window.location.pathname || "/");
    if (curPath.indexOf("/__project/") === 0) {
      var rest = curPath.slice("/__project/".length);
      var slashIdx = rest.indexOf("/");
      curPath = slashIdx === -1 ? "/index.html" : rest.slice(slashIdx);
      return curPath === "/" ? "/index.html" : curPath;
    }
    var rootPath = decodeURIComponent(projectRootUrl.pathname || "/");
    if (!rootPath.endsWith("/")) rootPath += "/";
    var rel = curPath.indexOf(rootPath) === 0
      ? curPath.slice(rootPath.length)
      : curPath.replace(/^\/+/, "");
    if (!rel || rel === "/") rel = "index.html";
    return "/" + rel.replace(/^\/+/, "");
  }

  function getCurrentScope() {
    var base = getScopePath();
    var activeTab = document.querySelector("#states button.active[data-go]");
    var scene = activeTab
      ? activeTab.getAttribute("data-go")
      : new URLSearchParams(window.location.search).get("scene");
    if (scene) return base + "?scene=" + scene;
    return base;
  }

  function setDirectTextNodes(el, values) {
    if (!el || !Array.isArray(values)) return;
    var textNodes = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3) {
        textNodes.push(el.childNodes[i]);
      }
    }
    var targetJoined = values.join("");
    var currentJoined = textNodes.map(function (n) { return n.nodeValue || ""; }).join("");
    if (currentJoined === targetJoined) return;
    if (textNodes.length > 0) {
      for (var j = 0; j < textNodes.length; j++) {
        var nextVal = j < values.length ? values[j] : "";
        if (textNodes[j].nodeValue !== nextVal) {
          textNodes[j].nodeValue = nextVal;
        }
      }
    } else if (values.length > 0) {
      el.insertBefore(document.createTextNode(values[0]), el.firstChild);
    }
  }

  function applyPatchToElement(el, patch) {
    if (!el || !patch) return;
    // Never overwrite an element currently selected/actively edited in Visual Edit Mode
    if (
      el.hasAttribute("data-ve-selected") &&
      ((el.hasAttribute("contenteditable") && document.activeElement === el) ||
        (document.documentElement && document.documentElement.getAttribute("data-ve-mode") === "on"))
    ) {
      return;
    }

    if (!el.__veBaseOrig) {
      var baseTag = el.tagName ? el.tagName.toLowerCase() : "";
      var directNodes = null;
      if (el.children.length > 0) {
        directNodes = [];
        for (var bi = 0; bi < el.childNodes.length; bi++) {
          if (el.childNodes[bi].nodeType === 3) directNodes.push(el.childNodes[bi].nodeValue);
        }
      }
      el.__veBaseOrig = {
        text: el.children.length === 0 ? el.textContent : null,
        textNodes: directNodes,
        styleAttr: el.getAttribute("style"),
        hidden: el.getAttribute("data-ve-hidden") === "true",
        tx: el.getAttribute("data-ve-tx"),
        ty: el.getAttribute("data-ve-ty"),
        scale: el.getAttribute("data-ve-scale"),
        src: baseTag === "img" ? el.getAttribute("src") : null,
        svgHtml: baseTag === "svg" ? el.innerHTML : null,
        svgAttrs: baseTag === "svg" ? {
          viewBox: el.getAttribute("viewBox"),
          fill: el.getAttribute("fill"),
          stroke: el.getAttribute("stroke"),
          "stroke-width": el.getAttribute("stroke-width"),
          "stroke-linecap": el.getAttribute("stroke-linecap"),
          "stroke-linejoin": el.getAttribute("stroke-linejoin"),
        } : null,
      };
    }

    if (typeof patch.text === "string" && el.children.length === 0) {
      if (el.textContent !== patch.text) {
        el.textContent = patch.text;
      }
    } else if (Array.isArray(patch.textNodes)) {
      setDirectTextNodes(el, patch.textNodes);
    }

    if (patch.style && typeof patch.style === "object") {
      Object.keys(patch.style).forEach(function (prop) {
        var val = patch.style[prop];
        if (val != null && el.style[prop] !== val) {
          el.style[prop] = val;
        }
      });
    }

    if (patch.hidden === true) {
      el.setAttribute("data-ve-hidden", "true");
      if (el.style.display !== "none") el.style.display = "none";
    } else if (patch.hidden === false && el.hasAttribute("data-ve-hidden")) {
      el.removeAttribute("data-ve-hidden");
      if (el.style.display === "none") el.style.display = "";
    }

    if (typeof patch.tx === "string" || typeof patch.ty === "string" || typeof patch.scale === "string") {
      if (patch.tx != null) el.setAttribute("data-ve-tx", patch.tx);
      if (patch.ty != null) el.setAttribute("data-ve-ty", patch.ty);
      if (patch.scale != null) el.setAttribute("data-ve-scale", patch.scale);
      var tx = parseFloat(el.getAttribute("data-ve-tx") || "0") || 0;
      var ty = parseFloat(el.getAttribute("data-ve-ty") || "0") || 0;
      var sc = parseFloat(el.getAttribute("data-ve-scale") || "1");
      if (isNaN(sc) || sc <= 0) sc = 1;
      var parts = [];
      if (tx !== 0 || ty !== 0) parts.push("translate(" + tx + "px, " + ty + "px)");
      if (sc !== 1) parts.push("scale(" + sc + ")");
      var transformVal = parts.join(" ");
      if (transformVal && el.style.transform !== transformVal) {
        el.style.transform = transformVal;
      }
    }

    if (typeof patch.svgHtml === "string" && el.tagName.toLowerCase() === "svg") {
      if (patch.svgAttrs && typeof patch.svgAttrs === "object") {
        Object.keys(patch.svgAttrs).forEach(function (attr) {
          var v = patch.svgAttrs[attr];
          if (v == null || v === "") {
            if (el.hasAttribute(attr)) el.removeAttribute(attr);
          } else if (el.getAttribute(attr) !== String(v)) {
            el.setAttribute(attr, String(v));
          }
        });
      }
      var cleanSvgInner = patch.svgHtml.replace(/<script[\s\S]*?<\/script>/gi, "");
      if (el.innerHTML !== cleanSvgInner) {
        el.innerHTML = cleanSvgInner;
      }
    }

    if (typeof patch.imageSrc === "string" && patch.imageSrc) {
      if (el.tagName.toLowerCase() === "img") {
        if (el.getAttribute("src") !== patch.imageSrc) {
          el.setAttribute("src", patch.imageSrc);
        }
      } else {
        var bgVal = 'url("' + patch.imageSrc + '")';
        if (el.style.backgroundImage !== bgVal) {
          el.style.backgroundImage = bgVal;
          if (!el.style.backgroundSize) el.style.backgroundSize = el.tagName.toLowerCase() === "svg" ? "contain" : "cover";
          if (!el.style.backgroundRepeat) el.style.backgroundRepeat = "no-repeat";
          if (!el.style.backgroundPosition) el.style.backgroundPosition = "center";
        }
        if (el.tagName.toLowerCase() === "svg") {
          for (var s = 0; s < el.children.length; s++) {
            el.children[s].style.display = "none";
          }
        } else if (el.children.length === 1 && el.children[0].tagName.toLowerCase() === "svg") {
          el.children[0].style.display = "none";
        }
      }
    }
  }

  function assignUniqueCloneIds(node, suffix) {
    if (!node || node.nodeType !== 1) return;
    if (node.id && document.getElementById(node.id)) {
      node.id = node.id + suffix;
    }
    var withId = node.querySelectorAll ? node.querySelectorAll("[id]") : [];
    for (var i = 0; i < withId.length; i++) {
      if (document.getElementById(withId[i].id)) {
        withId[i].id = withId[i].id + suffix;
      }
    }
  }

  function applyScopeData(scopeData, scopeKey) {
    if (!scopeData) return;

    // 1. Apply chronological structural operations (duplicate / reorder)
    if (Array.isArray(scopeData.ops)) {
      scopeData.ops.forEach(function (op, idx) {
        if (!op || !op.selector) return;
        var marker = "data-ve-op-" + idx;
        if (document.querySelector("[" + marker + '="1"]')) return;
        var removeKey = (scopeKey || "") + "::" + idx + "::" + op.selector;
        if (op.type === "remove" && appliedRemoveByKey.has(removeKey)) {
          var rec = appliedRemoveByKey.get(removeKey);
          var stillSameTree = rec && rec.parent && rec.parent.isConnected && (
            rec.hadNoSiblings
              ? rec.parent.children.length === 0
              : rec.survivingSiblings.some(function (s) { return s && s.isConnected && s.parentElement === rec.parent; })
          );
          if (stillSameTree) return;
          appliedRemoveByKey.delete(removeKey);
        }
        var el = null;
        try { el = document.querySelector(op.selector); } catch (e) { el = null; }
        if (!el || !el.parentElement) return;

        if (op.type === "duplicate") {
          var clone = el.cloneNode(true);
          clone.removeAttribute("data-ve-selected");
          clone.removeAttribute("data-ve-hover");
          clone.removeAttribute("contenteditable");
          clone.removeAttribute("spellcheck");
          assignUniqueCloneIds(clone, op.suffix || ("-copy-" + (idx + 1)));
          el.parentElement.insertBefore(clone, el.nextSibling);
          clone.setAttribute(marker, "1");
          clone.setAttribute("data-ve-created-op", String(idx));
        } else if (op.type === "reorder") {
          if (op.direction === "up" && el.previousElementSibling) {
            el.parentElement.insertBefore(el, el.previousElementSibling);
            el.setAttribute(marker, "1");
          } else if (op.direction === "down" && el.nextElementSibling) {
            el.parentElement.insertBefore(el.nextElementSibling, el);
            el.setAttribute(marker, "1");
          }
        } else if ((op.type === "insertIcon" || op.type === "insertHtml") && typeof op.html === "string" && op.html) {
          var tpl = document.createElement("template");
          tpl.innerHTML = op.html.replace(/<script[\s\S]*?<\/script>/gi, "").trim();
          var iconNode = tpl.content ? tpl.content.firstElementChild : null;
          if (iconNode) {
            iconNode.setAttribute(marker, "1");
            iconNode.setAttribute("data-ve-created-op", String(idx));
            if (op.position === "replace") {
              el.textContent = "";
              el.appendChild(iconNode);
            } else if (op.position === "append") {
              el.appendChild(iconNode);
            } else {
              el.insertBefore(iconNode, el.firstChild);
            }
          }
        } else if (op.type === "promoteTop" && op.rootSelector) {
          var rootTarget = null;
          try { rootTarget = document.querySelector(op.rootSelector); } catch (e2) { rootTarget = null; }
          if (rootTarget) {
            if (window.getComputedStyle(rootTarget).position === "static") {
              rootTarget.style.position = "relative";
            }
            el.style.position = "absolute";
            if (op.left) el.style.left = op.left;
            if (op.top) el.style.top = op.top;
            el.style.right = "auto";
            el.style.bottom = "auto";
            el.style.margin = "0";
            if (op.zIndex) el.style.zIndex = op.zIndex;
            rootTarget.appendChild(el);
            el.setAttribute(marker, "1");
          }
        } else if (op.type === "remove") {
          var remParent = el.parentElement;
          var siblings = remParent ? Array.from(remParent.children).filter(function (c) { return c !== el; }) : [];
          el.remove();
          if (remParent) {
            appliedRemoveByKey.set(removeKey, {
              parent: remParent,
              hadNoSiblings: siblings.length === 0,
              survivingSiblings: siblings,
            });
          }
        }
      });
    }

    // Backward compatibility for legacy reorders array (skip if ops already holds reorder entries)
    var hasOpsReorder = Array.isArray(scopeData.ops) && scopeData.ops.some(function (o) {
      return o && o.type === "reorder";
    });
    if (!hasOpsReorder && Array.isArray(scopeData.reorders)) {
      scopeData.reorders.forEach(function (op, idx) {
        if (!op || !op.selector) return;
        var el = null;
        try { el = document.querySelector(op.selector); } catch (e) { el = null; }
        if (!el || !el.parentElement) return;
        var marker = "data-ve-reordered-" + idx;
        if (el.hasAttribute(marker)) return;
        if (op.direction === "up" && el.previousElementSibling) {
          el.parentElement.insertBefore(el, el.previousElementSibling);
          el.setAttribute(marker, "1");
        } else if (op.direction === "down" && el.nextElementSibling) {
          el.parentElement.insertBefore(el.nextElementSibling, el);
          el.setAttribute(marker, "1");
        }
      });
    }

    // 2. Apply property/text/style/image patches
    if (scopeData.patches && typeof scopeData.patches === "object") {
      Object.keys(scopeData.patches).forEach(function (selector) {
        var patch = scopeData.patches[selector];
        var el = null;
        try {
          el = document.querySelector(selector);
        } catch (e) {
          el = null;
        }
        if (el) applyPatchToElement(el, patch);
      });
    }
  }

  function applyCurrentScope() {
    if (!editsData || !editsData.scopes || isApplying) return;
    var scope = getCurrentScope();
    var scopeData = editsData.scopes[scope];
    if (!scopeData) return;

    isApplying = true;
    try {
      applyScopeData(scopeData, scope);
    } finally {
      isApplying = false;
    }
  }

  function scheduleApply() {
    if (applyScheduled || isApplying) return;
    applyScheduled = true;
    Promise.resolve().then(function () {
      applyScheduled = false;
      applyCurrentScope();
    });
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(function () {
      if (!isApplying) scheduleApply();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.__VE_MARK_REMOVED__ = function (scopeKey, idx, selector, parent, survivingSiblings) {
    if (!parent) return;
    var removeKey = (scopeKey || "") + "::" + idx + "::" + selector;
    var sibs = Array.isArray(survivingSiblings) ? survivingSiblings : [];
    appliedRemoveByKey.set(removeKey, {
      parent: parent,
      hadNoSiblings: sibs.length === 0,
      survivingSiblings: sibs,
    });
  };

  window.__VE_APPLY_DATA__ = function (newData, scopeHint, options) {
    if (typeof scopeHint === "string" && scopeHint) {
      scopePathHint = scopeHint;
    }
    if (options && options.resetRemoved) {
      appliedRemoveByKey.clear();
    }
    if (newData && typeof newData === "object") {
      editsData = newData;
      applyCurrentScope();
    }
  };

  async function init() {
    if (window.location.protocol === "file:") {
      startObserver();
      return;
    }
    try {
      var res = await fetch(editsUrl + (editsUrl.indexOf("?") === -1 ? "?t=" : "&t=") + Date.now(), {
        cache: "no-store",
      });
      if (!res.ok) return;
      var parsed = await res.json();
      if (!parsed || typeof parsed !== "object" || !parsed.scopes) return;
      editsData = parsed;
      applyCurrentScope();
      startObserver();
    } catch (e) {
      // No visual-edits.json or failed silently -> leave original prototype intact
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
