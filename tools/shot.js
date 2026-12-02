/**
 * 滚动序列截图：在指定滚动位置逐帧截取，验证滚动驱动动画。
 *
 * 为什么不用 chrome --screenshot：
 *   1) headless 窗口有 500px 宽度下限，移动端截图会被裁
 *   2) 无法定位到具体滚动位置，看不到滚动动画的真实状态
 *
 * 用法（先起本地服务）：
 *   python -m http.server 8765
 *   node tools/shot.js
 */
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, '.preview');
// 每次换端口，避免上一次实例占着调试端口
const PORT = 8500 + Math.floor(Math.random() * 90); // 避开 Windows 排除段 9734-9833
const HARD_TIMEOUT = 120000;
const URL_ = process.env.BASE_URL || 'http://127.0.0.1:8765/index.html';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function waitFor(fn, label, tries = 80, gap = 200) {
  for (let i = 0; i < tries; i++) {
    try { const v = await fn(); if (v) return v; } catch (e) { /* 继续等 */ }
    await sleep(gap);
  }
  throw new Error('等待超时: ' + label);
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map();
  const listeners = new Map();
  let seq = 0;

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const job = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) job.reject(new Error(JSON.stringify(msg.error)));
      else job.resolve(msg.result);
    } else if (msg.method) {
      (listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
    }
  });

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', () => reject(new Error('WebSocket 连接失败')));
  });

  return {
    ready,
    send(method, params = {}) {
      const id = ++seq;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method) {
      return new Promise((resolve) => {
        const fn = (p) => {
          listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn));
          resolve(p);
        };
        listeners.set(method, [...(listeners.get(method) || []), fn]);
      });
    },
    close() { ws.close(); }
  };
}

/* 每个场景：视口尺寸 + 滚动目标（页面内求值的表达式） */
const DESKTOP = { width: 1440, height: 900, mobile: false };
const PHONE = { width: 390, height: 844, mobile: true };

const SCENARIOS = [
  { name: '01-hero', ...DESKTOP, at: '0' },
  { name: '02-about', ...DESKTOP, at: "document.getElementById('about').getBoundingClientRect().top + scrollY - 40" },
  { name: '03-pubs', ...DESKTOP, at: "document.getElementById('publications').getBoundingClientRect().top + scrollY + 120" },
  { name: '03b-pubstack', ...DESKTOP, at: "document.getElementById('publications').getBoundingClientRect().top + scrollY + 1150" },
  { name: '05-projects', ...DESKTOP, at: "(function(){var s=document.getElementById('projects');var t=s.getBoundingClientRect().top+scrollY;return t+(s.offsetHeight-innerHeight)*0.5;})()" },
  { name: '06-patents', ...DESKTOP, at: "document.getElementById('patents').getBoundingClientRect().top + scrollY - 40" },
  { name: '07-software', ...DESKTOP, at: "document.getElementById('software').getBoundingClientRect().top + scrollY - 40" },
  { name: '08-honors', ...DESKTOP, at: "document.getElementById('honors').getBoundingClientRect().top + scrollY - 40" },
  { name: '09-service', ...DESKTOP, at: "document.getElementById('service').getBoundingClientRect().top + scrollY - 40" },
  { name: '09b-materials', ...DESKTOP, at: "document.getElementById('materials').getBoundingClientRect().top + scrollY - 40" },
  { name: '10-footer', ...DESKTOP, at: 'document.body.scrollHeight' },
  { name: '11-m-hero', ...PHONE, at: '0' },
  { name: '12-m-software', ...PHONE, at: "document.getElementById('software').getBoundingClientRect().top + scrollY - 20" },
  { name: '13-reduced', ...DESKTOP, at: '0', reduced: true },
  { name: '14-detail-pub', ...DESKTOP, at: '0', setup: "document.querySelector('[data-detail=\"pub-1\"]').click();" },
  {
    name: '15-detail-scrolled',
    ...DESKTOP,
    at: '0',
    setup: "document.querySelector('[data-detail=\"patent\"]') || document.querySelector('[data-detail=\"proj-1\"]'); (document.querySelector('[data-detail=\"proj-1\"]')).click(); setTimeout(function(){var b=document.querySelector('.modal__body'); if(b) b.scrollTop = b.scrollHeight * 0.55;}, 500);"
  }
];

const PROBE = `(() => {
  const q = (s) => { const e = document.querySelector(s); if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const overflow = [];
  document.querySelectorAll('body *').forEach((e) => {
    if (e.closest('details:not([open])')) return;
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.right > innerWidth + 1) overflow.push((e.className || e.tagName) + ' right=' + Math.round(r.right));
  });
  return JSON.stringify({
    scrollY: Math.round(scrollY),
    docH: document.body.scrollHeight,
    innerW: innerWidth,
    scrollW: document.documentElement.scrollWidth,
    lenis: !!window.__lenis,
    timeline: CSS.supports('animation-timeline: view()'),
    heroName: (function () {
      const h = document.querySelector('.hero__name');
      if (!h) return null;
      const sp = h.querySelector('.line-mask > span');
      return {
        fs: getComputedStyle(h).fontSize,
        w: h.clientWidth,
        lines: h.querySelectorAll('.line-mask').length,
        spanW: sp ? Math.round(sp.getBoundingClientRect().width) : 0,
        ih: innerHeight
      };
    })(),
    detailBtn: !!document.querySelector('[data-detail]'),
    dialogOpen: !!(document.getElementById('detail') && document.getElementById('detail').open),
    dialogTitle: (document.querySelector('.modal__title') || {}).textContent || '',
    trackTransform: getComputedStyle(document.querySelector('.pin__track') || document.body).transform,
    projectsH: (document.getElementById('projects') || {}).offsetHeight || 0,
    overflow: overflow.slice(0, 5)
  });
})()`;

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch (e) { /* 已经退出了 */ }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });

  // 兜底：无论卡在哪一步，都不让它无限挂着
  const watchdog = setTimeout(() => {
    console.error('超时退出（可能端口被占用或页面加载失败）');
    process.exit(2);
  }, HARD_TIMEOUT);
  watchdog.unref();

  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + path.join(ROOT, '.chrome-profile'),
    'about:blank'
  ], { stdio: 'ignore' });

  let client;
  const report = [];

  try {
    const target = await waitFor(async () => {
      const list = await getJSON(`http://127.0.0.1:${PORT}/json/list`);
      return list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    }, 'Chrome 调试端口');

    client = connect(target.webSocketDebuggerUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');

    for (const sc of SCENARIOS) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width: sc.width, height: sc.height, deviceScaleFactor: 1, mobile: sc.mobile
      });
      const media = [{ name: 'prefers-color-scheme', value: 'dark' }];
      if (sc.reduced) media.push({ name: 'prefers-reduced-motion', value: 'reduce' });
      await client.send('Emulation.setEmulatedMedia', { features: media });

      const loaded = client.once('Page.loadEventFired');
      await client.send('Page.navigate', { url: URL_ });
      await loaded;
      await sleep(900); // 等字体、进场动画、Lenis 初始化

      if (sc.setup) {
        const r = await client.send('Runtime.evaluate', {
          expression: sc.setup, returnByValue: true
        });
        if (r.exceptionDetails) {
          console.log('  setup 抛异常:', JSON.stringify(r.exceptionDetails).slice(0, 200));
        }
        await sleep(300);
      }

      // 跳到目标滚动位置：Lenis 与原生同时设，避免互相拉扯
      const moved = await client.send('Runtime.evaluate', {
        expression: `(() => { const y = Math.round(${sc.at});
          if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true });
          window.scrollTo(0, y);
          return y; })()`,
        returnByValue: true
      });
      await sleep(650); // 等滚动驱动动画与钉住位移结算

      const raw = await client.send('Runtime.evaluate', { expression: PROBE, returnByValue: true });
      const info = JSON.parse(raw.result.value);
      info.name = sc.name;
      info.wanted = moved.result.value;
      report.push(info);

      const shot = await client.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, sc.name + '.png'), Buffer.from(shot.data, 'base64'));

      const warn = info.scrollW > info.innerW ? ' ⚠横向溢出' : '';
      const drift = Math.abs(info.scrollY - info.wanted) > 3 ? ` ⚠滚动偏差 ${info.wanted}→${info.scrollY}` : '';
      console.log(`${sc.name.padEnd(14)} y=${String(info.scrollY).padStart(5)}${warn}${drift}`);
    }

    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));

    const first = report[0];
    console.log(`\nLenis: ${first.lenis ? '已接管' : '未加载'} · 原生 scroll timeline: ${first.timeline ? '支持' : '不支持'}`);
    const bad = report.filter((r) => r.overflow.length);
    for (const r of bad) {
      console.log(`\n${r.name} 溢出：`);
      r.overflow.forEach((o) => console.log('  · ' + o));
    }
  } finally {
    if (client) client.close();
    killTree(chrome.pid);
  }
})().catch((e) => {
  console.error('失败:', e.message);
  process.exit(1);
});
