/* 主题切换、导航高亮、页脚年份 —— 约 80 行，无任何依赖 */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ── 深浅色 ─────────────────────────────────────────── */

  var toggle = document.querySelector('.theme-toggle');
  var label = toggle ? toggle.querySelector('.theme-label') : null;

  function isDark() {
    return root.dataset.theme === 'dark';
  }

  function syncLabel() {
    if (!label) return;
    label.textContent = isDark() ? '浅色' : '深色';
    if (toggle) {
      toggle.setAttribute('aria-label', isDark() ? '切换到浅色主题' : '切换到深色主题');
    }
  }

  syncLabel();

  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      root.dataset.theme = next;
      try {
        localStorage.setItem('theme', next);
      } catch (e) { /* 隐私模式下写不进去，忽略 */ }
      syncLabel();
    });
  }

  // 用户从未手动切换过时，跟随系统设置变化
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) {
      var saved = null;
      try {
        saved = localStorage.getItem('theme');
      } catch (err) {}
      if (saved) return;
      root.dataset.theme = e.matches ? 'dark' : 'light';
      syncLabel();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  /* ── 导航随滚动高亮 ─────────────────────────────────── */

  var nav = document.querySelector('.toc');
  var links = nav ? Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]')) : [];
  var sections = links
    .map(function (a) {
      return document.getElementById(a.getAttribute('href').slice(1));
    })
    .filter(Boolean);

  function setActive(id) {
    links.forEach(function (a) {
      var on = a.getAttribute('href') === '#' + id;
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }

  function onScroll() {
    if (nav) {
      if (window.scrollY > 4) nav.classList.add('is-stuck');
      else nav.classList.remove('is-stuck');
    }
    if (!sections.length) return;

    var line = 96; // 判定线：元素顶端越过这条线就算「当前小节」
    var active = sections[0].id;

    for (var i = 0; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top <= line) active = sections[i].id;
    }

    // 页面可滚动且已到底时，强制高亮最后一节
    var scrollable = document.body.scrollHeight - window.innerHeight > 80;
    if (scrollable && window.innerHeight + window.scrollY >= document.body.scrollHeight - 40) {
      active = sections[sections.length - 1].id;
    }

    setActive(active);
  }

  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      onScroll();
      ticking = false;
    });
  }, { passive: true });

  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();

  /* ── 页脚年份 ───────────────────────────────────────── */

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
