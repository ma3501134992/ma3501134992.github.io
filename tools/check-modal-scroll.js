/**
 * 验证弹层内的滚轮能否真正滚动。
 * 用 CDP 的 Input.dispatchMouseEvent 发真实 wheel 事件，
 * 只有这样才会走浏览器的输入管线，也才会被 Lenis 拦截。
 *
 * 用法：python -m http.server 8765  然后  node tools/check-modal-scroll.js
 */
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT = path.resolve(__dirname, '..');
const PORT = 8500 + Math.floor(Math.random() * 90); // 避开 Windows 排除段 9734-9833
const URL_ = process.env.BASE_URL || 'http://127.0.0.1:8765/index.html';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getJSON(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let b = '';
      res.on('data', (c) => (b += c));
      res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

async function waitFor(fn, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const v = await fn(); if (v) return v; } catch (e) {}
    await sleep(200);
  }
  throw new Error('等待超时');
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map();
  const listeners = new Map();
  let seq = 0;
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const j = pending.get(m.id); pending.delete(m.id);
      m.error ? j.reject(new Error(JSON.stringify(m.error))) : j.resolve(m.result);
    } else if (m.method) {
      (listeners.get(m.method) || []).forEach((f) => f(m.params));
    }
  });
  return {
    ready: new Promise((res, rej) => {
      ws.addEventListener('open', res);
      ws.addEventListener('error', () => rej(new Error('ws 连接失败')));
    }),
    send(method, params = {}) {
      const id = ++seq;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method) {
      return new Promise((resolve) => {
        const fn = (p) => { listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn)); resolve(p); };
        listeners.set(method, [...(listeners.get(method) || []), fn]);
      });
    },
    close() { ws.close(); }
  };
}

const scrollTopExpr = "document.querySelector('.modal__body') ? document.querySelector('.modal__body').scrollTop : -1";

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + path.join(ROOT, '.chrome-profile'),
    'about:blank'
  ], { stdio: 'ignore' });

  let client;
  try {
    const target = await waitFor(async () => {
      const list = await getJSON(`http://127.0.0.1:${PORT}/json/list`);
      return list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    });
    client = connect(target.webSocketDebuggerUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
    });

    const loaded = client.once('Page.loadEventFired');
    await client.send('Page.navigate', { url: URL_ });
    await loaded;
    await sleep(1200);

    // 打开一个内容较长的详情
    await client.send('Runtime.evaluate', {
      expression: "document.querySelector('[data-detail=\"proj-4\"]').click();"
    });
    await sleep(600);

    const before = await client.send('Runtime.evaluate', { expression: scrollTopExpr, returnByValue: true });
    const open = await client.send('Runtime.evaluate', {
      expression: "!!(document.getElementById('detail')||{}).open", returnByValue: true
    });

    // 真实滚轮事件，落在弹层面板中央
    for (let i = 0; i < 3; i++) {
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel', x: 720, y: 500, deltaX: 0, deltaY: 320, pointerType: 'mouse'
      });
      await sleep(220);
    }
    await sleep(500);

    const after = await client.send('Runtime.evaluate', { expression: scrollTopExpr, returnByValue: true });

    const b = before.result.value;
    const a = after.result.value;
    console.log(`弹层已打开: ${open.result.value}`);
    console.log(`滚轮前 scrollTop = ${b}`);
    console.log(`滚轮后 scrollTop = ${a}`);
    console.log(a > b ? '✓ 弹层内可以滚动' : '✗ 弹层内无法滚动');

    // 顺便确认页面本身没有被带着滚
    const pageY = await client.send('Runtime.evaluate', { expression: 'Math.round(window.scrollY)', returnByValue: true });
    console.log(`页面 scrollY = ${pageY.result.value}（应为 0）`);
  } finally {
    if (client) client.close();
    if (chrome.pid) {
      try { spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {}
    }
  }
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
