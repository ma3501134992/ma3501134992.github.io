/**
 * 用 Chrome DevTools Protocol 做真实设备模拟截图。
 *
 * 为什么不用 --screenshot：headless 窗口宽度有 500px 下限，
 * 414/390 的移动端截图会被裁切，量出来的断点也是错的。
 *
 * 用法（先本地起服务）：
 *   python -m http.server 8765
 *   node tools/shot.js
 */
'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, '.preview');
const PORT = 9333;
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
    try { const v = await fn(); if (v) return v; } catch (e) { /* 还没起来 */ }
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

const SCENARIOS = [
  { name: 'desktop-light', width: 1440, height: 900, mobile: false, scheme: 'light' },
  { name: 'desktop-dark', width: 1440, height: 900, mobile: false, scheme: 'dark' },
  { name: 'mobile-light', width: 390, height: 844, mobile: true, scheme: 'light' },
  { name: 'mobile-dark', width: 390, height: 844, mobile: true, scheme: 'dark' },
  {
    name: 'desktop-bib',
    width: 1440,
    height: 900,
    mobile: false,
    scheme: 'light',
    setup: "document.querySelectorAll('details.bib').forEach(function (d) { d.open = true; });"
  }
];

const MEASURE = `(() => {
  const pick = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return sel + ' :: MISSING';
    const r = e.getBoundingClientRect();
    return sel + ' :: x=' + Math.round(r.x) + ' w=' + Math.round(r.width);
  };
  const sels = ['.layout', '.sidebar', '.avatar', '.profile', 'main', '.toc',
                '.news', '.pub', '.cards', '.card', '.bib'];
  const overflow = [];
  document.querySelectorAll('body *').forEach((e) => {
    if (e.closest('details:not([open])')) return; // 折叠内容不计入溢出
    const r = e.getBoundingClientRect();
    if (r.right > window.innerWidth + 1 && r.width > 0) {
      overflow.push((e.className || e.tagName) + ' right=' + Math.round(r.right));
    }
  });
  return JSON.stringify({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
    boxes: sels.map(pick),
    overflow: overflow.slice(0, 6)
  }, null, 2);
})()`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });

  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + path.join(ROOT, '.chrome-profile'),
    'about:blank'
  ], { stdio: 'ignore' });

  let client;
  const report = {};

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
        width: sc.width,
        height: sc.height,
        deviceScaleFactor: 1,
        mobile: sc.mobile
      });
      await client.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-color-scheme', value: sc.scheme }]
      });

      const loaded = client.once('Page.loadEventFired');
      await client.send('Page.navigate', { url: URL_ });
      await loaded;
      await sleep(400); // 等字体与首帧

      if (sc.setup) {
        await client.send('Runtime.evaluate', { expression: sc.setup });
        await sleep(150);
      }

      const raw = await client.send('Runtime.evaluate', {
        expression: MEASURE,
        returnByValue: true
      });
      const m = JSON.parse(raw.result.value);
      report[sc.name] = m;

      const shot = await client.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: sc.width, height: m.height, scale: 1 }
      });
      fs.writeFileSync(path.join(OUT, sc.name + '.png'), Buffer.from(shot.data, 'base64'));

      const flag = m.scrollWidth > m.innerWidth ? '  ⚠ 横向溢出' : '';
      console.log(`${sc.name.padEnd(14)} ${sc.width}px  高 ${m.height}px${flag}`);
    }

    fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(report, null, 2));
    console.log('\n测量结果写入 .preview/metrics.json');
    for (const [name, m] of Object.entries(report)) {
      if (m.overflow.length) {
        console.log(`\n${name} 超出视口的元素：`);
        m.overflow.forEach((o) => console.log('  · ' + o));
      }
    }
  } finally {
    if (client) client.close();
    chrome.kill();
  }
})().catch((e) => {
  console.error('失败:', e.message);
  process.exit(1);
});
