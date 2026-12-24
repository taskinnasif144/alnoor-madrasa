#!/usr/bin/env node
/**
 * behavior-test.mjs — Eng/বাং language-toggle behavior test.
 * Headless Edge + Chrome DevTools Protocol. Zero npm dependencies (Node >= 22: global fetch + WebSocket).
 *
 * Usage:
 *   1. serve the site:   python -m http.server 8080
 *   2. run the test:     node scripts/behavior-test.mjs [baseUrl]
 *                        (default baseUrl: http://localhost:8080)
 *
 * Covers what scripts/verify.ps1 cannot: the engine actually swaps text, round-trips
 * byte-identically, persists across reload without re-saving swapped text, restores
 * divergent button back-faces, and swaps form placeholders. Exits 0 = all pass.
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const EN_H1 = 'A Divine Call to Peace, Unity & Knowledge.';
const EN_TITLE = 'Khagatua Kendriyo Jame Masjid - Home';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' -- ' + detail : ''}`);
}

const profile = mkdtempSync(join(tmpdir(), 'bt-profile-'));
const edge = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' });

let exitCode = 1;
try {
  // --- CDP plumbing -------------------------------------------------------
  let wsUrl = null;
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const t = tabs.find((x) => x.type === 'page');
      if (t && t.webSocketDebuggerUrl) wsUrl = t.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) throw new Error('CDP endpoint never became reachable');

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('WS connect failed')); });

  let msgId = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push('console.error: ' + JSON.stringify(m.params.args.map((a) => a.value ?? a.description ?? '')));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('exception: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '?'));
    }
    if (m.method === 'Log.entryAdded' && m.params.entry?.level === 'error') {
      consoleErrors.push('log error: ' + m.params.entry.text + ' @ ' + (m.params.entry.url || ''));
    }
  };
  const send = (method, params = {}) => new Promise((res) => { const id = ++msgId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('evaluate exception: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result?.result?.value;
  };
  const waitFor = async (expression, timeoutMs = 5000, label = expression) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try { if (await evaluate(expression)) return true; } catch { /* keep polling */ }
      await sleep(150);
    }
    check(`waitFor: ${label}`, false, `timeout after ${timeoutMs}ms`);
    return false;
  };
  const goto = async (url) => {
    await send('Page.navigate', { url });
    await waitFor('document.readyState === "complete"', 10000, 'readyState complete');
  };
  const clickLang = (idx) => evaluate(`document.querySelectorAll('.lang-toggle a')[${idx}].click(); true`);

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');

  // --- 1. English state ----------------------------------------------------
  await goto(`${BASE}/index.html`);
  await waitFor(`document.querySelector('.preloader')?.classList.contains('loaded') || true`, 4000, 'preloader');
  check('EN: hero h1 exact', (await evaluate(`document.querySelector('.hero-slide.active .hero-title').textContent.trim()`)) === EN_H1);
  check('EN: html lang=en', (await evaluate(`document.documentElement.lang`)) === 'en');
  check('EN: title exact', (await evaluate(`document.title`)) === EN_TITLE);
  check('EN: no saved language', (await evaluate(`localStorage.getItem('site-lang')`)) === null);

  // --- 2. Divergent front/back button (regression guard) --------------------
  // All shipped buttons have front==back; this makes one diverge so a broken
  // restore path is detectable. Must run BEFORE the first toggle (backup save).
  await evaluate(`(() => { const b = document.querySelector('.hero-slide.active .btn-text'); b.setAttribute('data-front','FRONT-X'); b.setAttribute('data-back','BACK-Y'); return true; })()`);
  check('setup: divergent back face installed', (await evaluate(`document.querySelector('.hero-slide.active .btn-text').getAttribute('data-back')`)) === 'BACK-Y');

  // --- 3. Click বাং -----------------------------------------------------------
  await clickLang(1);
  await sleep(300);
  check('BN: h1 equals its data-bn', await evaluate(`(() => { const h = document.querySelector('.hero-slide.active .hero-title'); return h.textContent.trim() === h.getAttribute('data-bn'); })()`));
  check('BN: html lang=bn', (await evaluate(`document.documentElement.lang`)) === 'bn');
  check('BN: title equals title[data-bn]', await evaluate(`document.title === document.querySelector('title').getAttribute('data-bn')`));
  check('BN: persisted site-lang=bn', (await evaluate(`localStorage.getItem('site-lang')`)) === 'bn');
  check('BN: বাং pill active, Eng pill not', await evaluate(`(() => { const a = document.querySelectorAll('.lang-toggle a'); return a[1].classList.contains('active') && !a[0].classList.contains('active'); })()`));
  check('BN: first nav link swapped', await evaluate(`(() => { const n = document.querySelector('.main-menu a'); return n.textContent.trim() === n.getAttribute('data-bn'); })()`));
  check('BN: hero button label = data-bn (front and back)', await evaluate(`(() => { const b = document.querySelector('.hero-slide.active .btn-text'); return b.getAttribute('data-front') === b.getAttribute('data-bn') && b.getAttribute('data-back') === b.getAttribute('data-bn'); })()`));

  // --- 4. Click Eng (round trip) -------------------------------------------
  await clickLang(0);
  await sleep(300);
  check('ENG: h1 byte-identical restore', (await evaluate(`document.querySelector('.hero-slide.active .hero-title').textContent.trim()`)) === EN_H1);
  check('ENG: title byte-identical restore', (await evaluate(`document.title`)) === EN_TITLE);
  check('ENG: html lang=en', (await evaluate(`document.documentElement.lang`)) === 'en');
  check('ENG: persisted site-lang=en', (await evaluate(`localStorage.getItem('site-lang')`)) === 'en');
  check('ENG: first nav link restored', (await evaluate(`document.querySelector('.main-menu a').textContent.trim()`)) === 'Home');
  const back = await evaluate(`document.querySelector('.hero-slide.active .btn-text').getAttribute('data-back')`);
  check('ENG: divergent back face restored from backup', back === 'BACK-Y', `got "${back}"`);

  // --- 5. Reload persistence (fresh document, saved choice applied) --------
  await clickLang(1); // save "bn" so the fresh document must come up Bangla
  await sleep(200);
  await goto(`${BASE}/index.html`);
  await waitFor(`document.readyState !== 'loading'`, 10000, 'dom ready');
  check('RELOAD: already Bangla (no English flash)', await evaluate(`(() => { const h = document.querySelector('.hero-slide.active .hero-title'); return document.documentElement.lang === 'bn' && h.textContent.trim() === h.getAttribute('data-bn'); })()`));
  check('RELOAD: title Bangla', await evaluate(`document.title === document.querySelector('title').getAttribute('data-bn')`));

  // --- 6. Contact form: labels + placeholders -------------------------------
  await goto(`${BASE}/contact-us.html`);
  await waitFor(`document.readyState !== 'loading'`, 10000, 'contact dom ready');
  await clickLang(1);
  await sleep(300);
  check('CONTACT BN: name label swapped', await evaluate(`(() => { const l = document.querySelector('label[for=name]'); return l.textContent.trim() === l.getAttribute('data-bn'); })()`));
  check('CONTACT BN: placeholder swapped (data-bn-ph)', await evaluate(`(() => { const i = document.querySelector('#name'); return i.placeholder === i.getAttribute('data-bn-ph'); })()`));
  check('CONTACT BN: submit button label swapped', await evaluate(`(() => { const b = document.querySelector('.contact-form .btn-text'); return b.getAttribute('data-front') === b.getAttribute('data-bn') && b.getAttribute('data-back') === b.getAttribute('data-bn'); })()`));
  check('CONTACT BN: no elements lost', (await evaluate(`document.querySelectorAll('[data-bn]').length`)) > 30);

  // --- 7. Hero slider: autoplay + tab click (2-slide config) ---------------
  await goto(`${BASE}/index.html`);
  await waitFor(`document.querySelector('.preloader')?.classList.contains('loaded')`, 6000, 'preloader');
  const h1a = await evaluate(`document.querySelector('.hero-slide.active .hero-title').textContent.trim()`);
  const slide2H1 = await evaluate(`document.querySelectorAll('.hero-slide')[1].querySelector('.hero-title').textContent.trim()`);
  await sleep(7300); // autoplay fires at 6s, fade takes 0.8s
  const h1b = await evaluate(`document.querySelector('.hero-slide.active .hero-title').textContent.trim()`);
  check('SLIDER: autoplay advanced to slide 2', h1b === slide2H1 && h1b !== h1a, `${h1a} -> ${h1b}`);
  await evaluate(`document.querySelectorAll('.hero-tabs .tab-btn')[0].click(); true`);
  await sleep(400);
  const backTo1 = await evaluate(`document.querySelector('.hero-slide.active .hero-title').textContent.trim()`);
  check('SLIDER: tab 01 click returns to slide 1', backTo1 === h1a, backTo1);

  // --- 8. Console clean -----------------------------------------------------
  await sleep(500);
  check('console: zero errors across whole run', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | ') || 'clean');

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  exitCode = failed.length === 0 ? 0 : 1;
} catch (err) {
  console.error('HARNESS ERROR:', err.message);
  exitCode = 1;
} finally {
  try { edge.kill(); } catch { /* already gone */ }
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* best effort */ }
}
process.exit(exitCode);
