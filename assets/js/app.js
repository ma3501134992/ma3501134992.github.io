/* ═══════════════════════════════════════════════════════════
   交互层：Lenis 惯性滚动 · 横向钉住 · 自定义光标 · 磁吸
   约 220 行，无框架。所有动效只改 transform / opacity。
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hoverable = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  /* ─────────── 1. Lenis 惯性滚动 ─────────── */

  var lenis = null;
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({
      lerp: 0.09,
      wheelMultiplier: 1,
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1.5
    });
    // 截图与调试时用得到
    window.__lenis = lenis;

    // 锚点交给 Lenis，避免和惯性互相打架
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        if (id === '#' || id.length < 2) return;
        var target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: 0, duration: 1.4 });
      });
    });
  } else {
    // 没有 Lenis（或用户要求减少动效）时退化为原生滚动
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var target = document.querySelector(a.getAttribute('href'));
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      });
    });
  }

  /* ─────────── 2. 横向钉住的项目长廊 ─────────── */

  var projects = document.querySelector('.projects');
  var track = document.querySelector('.pin__track');
  var pinBox = null;
  var narrow = window.matchMedia('(max-width: 900px)');

  function measurePin() {
    if (!projects || !track) return;

    if (narrow.matches || reduced) {
      pinBox = null;
      projects.style.height = '';
      track.style.transform = '';
      return;
    }

    var distance = Math.max(0, track.scrollWidth - window.innerWidth);
    projects.style.height = (window.innerHeight + distance) + 'px';
    pinBox = {
      top: projects.getBoundingClientRect().top + window.scrollY,
      distance: distance
    };
  }

  function updatePin(y) {
    if (!pinBox || !pinBox.distance) {
      if (track) track.style.transform = '';
      return;
    }
    var p = clamp((y - pinBox.top) / pinBox.distance, 0, 1);
    track.style.transform = 'translate3d(' + (-p * pinBox.distance).toFixed(2) + 'px,0,0)';
  }

  /* ─────────── 3. 姓名铺满整栏 ─────────── */

  var nameEl = document.querySelector('.hero__name');
  var nameLines = nameEl ? nameEl.querySelectorAll('.line-mask > span') : [];

  function fitName() {
    if (!nameEl || !nameLines.length) return;

    nameEl.style.setProperty('--name-size', '100px'); // 先归一化，再按比例换算
    var range = document.createRange();
    var widest = 1;

    for (var i = 0; i < nameLines.length; i++) {
      range.selectNodeContents(nameLines[i]);
      var w = range.getBoundingClientRect().width;
      if (w > widest) widest = w;
    }

    var avail = nameEl.clientWidth || window.innerWidth;
    var byWidth = (100 * avail) / widest * 0.99;

    // 扣掉上下留白、副标题和底部信息，剩下的高度才给姓名
    var lines = Math.max(1, nameLines.length);
    var roomForName = Math.max(120, window.innerHeight - 400);
    var byHeight = (100 * roomForName) / (lines * 90); // 行高 .9

    var size = Math.max(26, Math.min(byWidth, byHeight, 480));

    nameEl.style.setProperty('--name-size', size.toFixed(1) + 'px');
  }

  /* ─────────── 4. 自定义光标 + 磁吸 ─────────── */

  var cursor = document.querySelector('.cursor');
  var dot = cursor ? cursor.querySelector('.cursor__dot') : null;
  var ring = cursor ? cursor.querySelector('.cursor__ring') : null;
  var pointer = { x: 0, y: 0, rx: 0, ry: 0, moved: false };
  var useCursor = !!(cursor && dot && ring && hoverable && !reduced);

  if (useCursor) {
    root.classList.add('has-cursor');
    window.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (!pointer.moved) {
        pointer.moved = true;
        pointer.rx = e.clientX;
        pointer.ry = e.clientY;
      }
    }, { passive: true });

    document.addEventListener('pointerover', function (e) {
      var hot = e.target.closest('a, button, .pcard, .chip, .tags span, summary, .magnet');
      cursor.classList.toggle('is-hover', !!hot);
    });
  }

  var magnets = Array.prototype.slice
    .call(document.querySelectorAll('.magnet'))
    .map(function (el) {
      return { el: el, tx: 0, ty: 0, cx: 0, cy: 0 };
    });

  magnets.forEach(function (m) {
    if (!hoverable) return;
    m.el.addEventListener('pointermove', function (e) {
      var r = m.el.getBoundingClientRect();
      m.tx = (e.clientX - (r.left + r.width / 2)) * 0.3;
      m.ty = (e.clientY - (r.top + r.height / 2)) * 0.3;
    });
    m.el.addEventListener('pointerleave', function () {
      m.tx = 0;
      m.ty = 0;
    });
  });

  function updateCursor() {
    if (!useCursor || !pointer.moved) return;
    dot.style.transform = 'translate3d(' + pointer.x + 'px,' + pointer.y + 'px,0) translate(-50%,-50%)';
    pointer.rx = lerp(pointer.rx, pointer.x, 0.16);
    pointer.ry = lerp(pointer.ry, pointer.y, 0.16);
    ring.style.transform = 'translate3d(' + pointer.rx.toFixed(1) + 'px,' + pointer.ry.toFixed(1) + 'px,0) translate(-50%,-50%)';
  }

  function updateMagnets() {
    for (var i = 0; i < magnets.length; i++) {
      var m = magnets[i];
      m.cx = lerp(m.cx, m.tx, 0.14);
      m.cy = lerp(m.cy, m.ty, 0.14);
      if (Math.abs(m.cx) < 0.05 && Math.abs(m.cy) < 0.05 && !m.tx && !m.ty) continue;
      m.el.style.transform = 'translate3d(' + m.cx.toFixed(2) + 'px,' + m.cy.toFixed(2) + 'px,0)';
    }
  }

  /* ─────────── 5. 侧边进度 + 区块编号 ─────────── */

  var fill = document.querySelector('.rail__fill');
  var railNum = document.querySelector('.rail__num');
  var head = document.querySelector('.site-head');

  function updateRail(y) {
    var max = document.body.scrollHeight - window.innerHeight;
    if (fill) fill.style.transform = 'scaleY(' + clamp(max > 0 ? y / max : 0, 0, 1).toFixed(4) + ')';
  }

  // 编号与小节标题里的 sec-num 保持一致：首屏 00，其余 01–06
  var sections = [
    { el: document.getElementById('top'), n: '00' },
    { el: document.getElementById('about'), n: '01' },
    { el: document.getElementById('news'), n: '02' },
    { el: document.getElementById('publications'), n: '03' },
    { el: document.getElementById('projects'), n: '04' },
    { el: document.getElementById('patents'), n: '05' },
    { el: document.getElementById('software'), n: '06' },
    { el: document.getElementById('honors'), n: '07' },
    { el: document.getElementById('service'), n: '08' },
    { el: document.getElementById('materials'), n: '09' },
    { el: document.getElementById('contact'), n: '10' }
  ].filter(function (s) { return s.el; });

  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var hit = sections.find(function (s) { return s.el === en.target; });
        if (hit && railNum) railNum.textContent = hit.n;
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    sections.forEach(function (s) { spy.observe(s.el); });
  }

  // 横向长廊占满屏时，右侧进度条会压在卡片上，暂时收起
  if ('IntersectionObserver' in window && projects) {
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        document.body.classList.toggle('is-pinned', en.isIntersecting && !narrow.matches);
      });
    }, { rootMargin: '-20% 0px -20% 0px' }).observe(projects);
  }

  /* ─────────── 6. 顶栏：下滚隐藏，上滚出现 ─────────── */

  var lastY = 0;
  function updateHead(y) {
    if (!head) return;
    if (y > 160 && y > lastY + 4) head.classList.add('is-hidden');
    else if (y < lastY - 4 || y < 80) head.classList.remove('is-hidden');
    lastY = y;
  }

  /* ─────────── 7. 无原生滚动时间线时的兜底 ─────────── */

  var nativeTimeline = window.CSS && CSS.supports && CSS.supports('animation-timeline: view()');

  if (!nativeTimeline && 'IntersectionObserver' in window) {
    root.classList.add('no-timeline');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });

    document.querySelectorAll('[data-reveal], .stagger > *').forEach(function (el) {
      io.observe(el);
    });
  }

  /* ─────────── 8. 主循环 ─────────── */

  var lastYForRail = -1;

  function tick(time) {
    var y = window.scrollY;

    if (lenis) lenis.raf(time);

    updatePin(y);
    updateCursor();
    updateMagnets();

    if (y !== lastYForRail) {
      updateRail(y);
      updateHead(y);
      lastYForRail = y;
    }

    requestAnimationFrame(tick);
  }

  /* ─────────── 9. 详情弹层 ─────────── */

  var dialog = document.getElementById('detail');
  var dialogBody = dialog ? dialog.querySelector('.modal__body') : null;

  if (dialog && dialogBody && typeof dialog.showModal === 'function') {
    var closeDialog = function () {
      if (dialog.open) dialog.close();
    };

    document.addEventListener('click', function (e) {
      var trigger = e.target.closest ? e.target.closest('[data-detail]') : null;
      if (!trigger) return;

      var tpl = document.getElementById('detail-' + trigger.getAttribute('data-detail'));
      if (!tpl) return;

      dialogBody.replaceChildren(tpl.content.cloneNode(true));
      dialog.showModal();
      dialogBody.scrollTop = 0;
      if (lenis) lenis.stop(); // 弹层打开时冻结页面滚动

      // 证书类图片点一下看原图，方便核对文字
      dialogBody.querySelectorAll('.shot img').forEach(function (img) {
        img.style.cursor = 'zoom-in';
        img.title = '点击查看原图';
        img.addEventListener('click', function () {
          window.open(img.currentSrc || img.src, '_blank', 'noopener');
        });
      });
    });

    dialog.querySelector('.modal__close').addEventListener('click', closeDialog);

    // 点在遮罩上（即 dialog 自身，而非面板内容）也关闭
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeDialog();
    });

    // 关闭后释放节点，图片随之卸载
    dialog.addEventListener('close', function () {
      dialogBody.replaceChildren();
      if (lenis) lenis.start();
    });
  }


  /* ─────────── 10. 证明材料大图 ─────────── */

  var lightbox = document.getElementById('lightbox');

  if (lightbox && typeof lightbox.showModal === 'function') {
    var lbImg = lightbox.querySelector('img');

    document.addEventListener('click', function (e) {
      var thumb = e.target.closest ? e.target.closest('.thumb') : null;
      if (!thumb) return;
      var src = thumb.getAttribute('data-img');
      if (!src) return;
      lbImg.src = src;
      lbImg.alt = thumb.getAttribute('aria-label') || '';
      lightbox.showModal();
      if (lenis) lenis.stop();
    });

    lightbox.querySelector('.lightbox__close').addEventListener('click', function () {
      lightbox.close();
    });
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener('close', function () {
      lbImg.removeAttribute('src');
      if (lenis) lenis.start();
    });
  }
  /* ─────────── 11. 启动 ─────────── */

  function boot() {
    fitName();
    measurePin();
    requestAnimationFrame(tick);
  }

  window.addEventListener('load', function () {
    measurePin();
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { fitName(); measurePin(); }, 160);
  });

  if ('ResizeObserver' in window && track) {
    new ResizeObserver(function () { measurePin(); }).observe(track);
  }

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });
})();
