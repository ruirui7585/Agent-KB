(function () {
  'use strict';

  function initDirectory() {
    const navList = document.getElementById('board-nav-list');
    const sidebar = document.getElementById('board-sidebar');
    const toggleBtn = document.getElementById('sidebar-toggle-btn');
    const sections = Array.from(document.querySelectorAll('.board-section[id]'));

    if (navList && sections.length) {
      navList.innerHTML = '';
      sections.forEach((sec) => {
        const code = sec.getAttribute('data-board-code') || sec.id.toUpperCase();
        const name = sec.getAttribute('data-board-name') || sec.id;
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#' + sec.id;
        a.className = 'nav-link';
        a.dataset.targetId = sec.id;
        a.innerHTML = '<span class="nav-code">' + code + '</span><span>' + name + '</span>';
        a.addEventListener('click', (e) => {
          e.preventDefault();
          sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveNav(sec.id);
        });
        li.appendChild(a);
        navList.appendChild(li);
      });
      setActiveNav(sections[0].id);
    }

    if (toggleBtn && sidebar) {
      toggleBtn.addEventListener('click', () => {
        sidebar.classList.toggle('is-collapsed');
      });
    }

    window.addEventListener(
      'scroll',
      () => {
        let currentId = sections[0] ? sections[0].id : '';
        const threshold = window.scrollY + 140;
        for (const sec of sections) {
          if (sec.offsetTop <= threshold) {
            currentId = sec.id;
          }
        }
        if (currentId) setActiveNav(currentId);
      },
      { passive: true }
    );
  }

  function setActiveNav(targetId) {
    document.querySelectorAll('.nav-link').forEach((link) => {
      link.classList.toggle('is-active', link.dataset.targetId === targetId);
    });
  }

  document.addEventListener('DOMContentLoaded', initDirectory);
})();
