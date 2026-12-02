// Verifies the game runs from a plain static file server — exactly like VS Code "Live Server" —
// with no Vite and no build step. Also checks it works when served from a parent folder.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve(root, port) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, p);
      fs.readFile(file, (err, data) => {
        if (err) {
          res.writeHead(404);
          return res.end('not found');
        }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(port, () => resolve(srv));
  });
}

const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome']
  .filter(Boolean).find((p) => fs.existsSync(p));
const projectRoot = path.resolve('.');
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], defaultViewport: { width: 1280, height: 720 } });
let failed = 0;

async function run(label, root, urlPath) {
  const srv = await serve(root, 5599);
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('requestfailed', (r) => errors.push('request failed ' + r.url()));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.goto('http://localhost:5599' + urlPath, { waitUntil: 'load' });
  let ok = true;
  try {
    await page.waitForFunction(() => window.__gameBooted && document.querySelector('.menu-screen'), { timeout: 30000 });
    await page.evaluate(() => localStorage.clear());
    await page.click('[data-m="new"]');
    await new Promise((r) => setTimeout(r, 400));
    await page.evaluate(() => document.querySelector('[data-act="yes"]')?.click());
    await new Promise((r) => setTimeout(r, 1500));
    const st = await page.evaluate(() => ({ started: window.__game.started, money: window.__game.state.money }));
    ok = st.started;
  } catch (e) {
    ok = false;
    errors.push(String(e.message));
  }
  const loadingText = await page.evaluate(() => document.getElementById('loading-text')?.textContent || '(loading screen gone)');
  await page.screenshot({ path: `tests/screenshots/static-${label}.png` });
  ok = ok && errors.length === 0;
  console.log(ok ? '✔' : '✘', label, ok ? '' : `\n   loading text: ${loadingText}\n   ${errors.join('\n   ')}`);
  if (!ok) failed++;
  await page.close();
  await new Promise((r) => srv.close(r));
}

fs.mkdirSync('tests/screenshots', { recursive: true });
await run('project-root', projectRoot, '/index.html');
await run('parent-folder', path.dirname(projectRoot), '/' + encodeURIComponent(path.basename(projectRoot)) + '/index.html');
await browser.close();
console.log(failed ? 'FAILED' : 'STATIC SERVER TEST PASSED');
process.exit(failed ? 1 : 0);
