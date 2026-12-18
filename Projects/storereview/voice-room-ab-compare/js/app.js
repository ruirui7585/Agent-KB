(function () {
  "use strict";

  function buildTocFromDom() {
    var tocNav = document.getElementById("toc-nav");
    if (!tocNav) return;

    var nodes = document.querySelectorAll("[data-toc-id]");
    var lastGroup = "";
    tocNav.innerHTML = "";

    nodes.forEach(function (el) {
      var group = el.getAttribute("data-toc-group") || "";
      if (group && group !== lastGroup) {
        var groupLabel = document.createElement("div");
        groupLabel.className = "toc-group-label";
        groupLabel.textContent = group;
        tocNav.appendChild(groupLabel);
        lastGroup = group;
      }

      var id = el.getAttribute("data-toc-id");
      var badge = el.getAttribute("data-toc-badge") || "";
      var label = el.getAttribute("data-toc-title") || id;

      var link = document.createElement("a");
      link.className = "toc-link";
      link.href = "#" + id;
      link.setAttribute("data-target", id);

      if (badge) {
        var badgeEl = document.createElement("span");
        badgeEl.className = "toc-badge";
        badgeEl.textContent = badge;
        link.appendChild(badgeEl);
      }

      var textEl = document.createElement("span");
      textEl.textContent = label;
      link.appendChild(textEl);

      tocNav.appendChild(link);
    });
  }

  function setupSidebarToggle() {
    var sidebar = document.getElementById("sidebar");
    var collapseBtn = document.getElementById("sidebar-collapse-btn");
    var reopenBtn = document.getElementById("sidebar-reopen-btn");
    if (!sidebar || !collapseBtn || !reopenBtn) return;

    function setCollapsed(collapsed) {
      sidebar.classList.toggle("collapsed", collapsed);
      document.body.classList.toggle("sidebar-is-collapsed", collapsed);
    }

    collapseBtn.addEventListener("click", function () {
      setCollapsed(true);
    });
    reopenBtn.addEventListener("click", function () {
      setCollapsed(false);
    });
  }

  function setupScrollSpy() {
    var links = Array.prototype.slice.call(document.querySelectorAll(".toc-link"));
    if (!links.length) return;

    var targets = links
      .map(function (link) {
        var id = link.getAttribute("data-target");
        return { id: id, link: link, el: document.getElementById(id) };
      })
      .filter(function (item) {
        return Boolean(item.el);
      });

    function updateActive() {
      var scrollY = window.scrollY + 120;
      var current = targets[0];
      for (var i = 0; i < targets.length; i++) {
        if (targets[i].el.offsetTop <= scrollY) {
          current = targets[i];
        }
      }
      targets.forEach(function (item) {
        item.link.classList.toggle("active", item === current);
      });
    }

    window.addEventListener("scroll", updateActive, { passive: true });
    updateActive();
  }

  document.addEventListener("DOMContentLoaded", function () {
    buildTocFromDom();
    setupSidebarToggle();
    setupScrollSpy();
  });
})();
