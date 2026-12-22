// Smoke test of the Android APK on a connected device or emulator.
//
//   node scripts/device-test.mjs app-debug.apk [app-debug-upgrade.apk]
//
// It installs the APK, drives the game with real taps and key presses (adb), and
// reads the page through the WebView debugger, which only debug builds expose.
// It uninstalls any existing copy of the game first, so its save data is lost.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PACKAGE = 'com.lrgames.carracing3d';
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const PORT = 9333;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output', 'device');
const [apk, upgradeApk] = process.argv.slice(2);
if (!apk) {
  console.error('Usage: node scripts/device-test.mjs <debug.apk> [upgrade.apk]');
  process.exit(2);
}
fs.mkdirSync(output, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const shell = (command) => adb('shell', command);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const info = [];
const shots = [];

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

/** A minimal Chrome DevTools Protocol client for the app's WebView. */
class Page {
  static async attach(timeout = 120_000) {
    const end = Date.now() + timeout;
    let last = 'no WebView debugger socket';
    while (Date.now() < end) {
      try {
        const pid = shell(`pidof ${PACKAGE}`).split(/\s+/)[0];
        const socket = `webview_devtools_remote_${pid}`;
        if (pid && shell('cat /proc/net/unix').includes(socket)) {
          adb('forward', `tcp:${PORT}`, `localabstract:${socket}`);
          const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
          const target = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
          if (target) return await new Page().connect(target.webSocketDebuggerUrl);
        }
      } catch (error) {
        last = error.message;
      }
      await sleep(1000);
    }
    throw new Error(`Could not attach to the WebView: ${last}`);
  }

  connect(url) {
    this.id = 0;
    this.pending = new Map();
    this.socket = new WebSocket(url);
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      const waiting = this.pending.get(message.id);
      if (!waiting) return;
      this.pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message));
      else waiting.resolve(message.result);
    });
    return new Promise((resolve, reject) => {
      this.socket.addEventListener('open', () => resolve(this));
      this.socket.addEventListener('error', () => reject(new Error('WebSocket failed')));
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 60_000);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  async waitFor(expression, timeout = 120_000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = await this.eval(expression).catch(() => null);
      if (value) return value;
      await sleep(500);
    }
    throw new Error(`Timed out waiting for ${expression}`);
  }

  close() {
    this.socket.close();
    try { adb('forward', '--remove', `tcp:${PORT}`); } catch { /* already gone */ }
  }
}

const screenSelector = (id) => `!!document.querySelector('[data-screen="${id}"]')`;
let page;
let offset = [0, 0];

/** Screen pixel position of an element's centre. */
async function locate(selector) {
  const [x, y, ratio] = await page.waitFor(`(() => {
    const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.getClientRects().length);
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2, devicePixelRatio];
  })()`);
  return [Math.round(offset[0] + x * ratio), Math.round(offset[1] + y * ratio)];
}

async function tap(id) {
  const [x, y] = await locate(`[data-id="${id}"]`);
  shell(`input tap ${x} ${y}`);
  await sleep(1200);
}

/** Finds where the page sits on the screen by tapping a point and reading it back. */
async function calibrate() {
  const size = shell('wm size').split('\n').pop().match(/(\d+)x(\d+)/);
  const [a, b] = [Number(size[1]), Number(size[2])];
  const x = Math.round(Math.max(a, b) / 2);
  const y = Math.round(Math.min(a, b) * 0.08);
  await page.eval(`window.__tap = null; addEventListener('pointerdown', (e) => (window.__tap = [e.clientX, e.clientY]), { capture: true, once: true })`);
  shell(`input tap ${x} ${y}`);
  const [cx, cy, ratio] = await page.waitFor('window.__tap && [...window.__tap, devicePixelRatio]', 30_000);
  offset = [x - cx * ratio, y - cy * ratio];
  info.push(`screen ${Math.max(a, b)}x${Math.min(a, b)}, page offset ${offset.map(Math.round).join(',')}`);
}

function screenshot(name) {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  const file = path.join(output, `${String(shots.length + 1).padStart(2, '0')}-${name}.png`);
  fs.writeFileSync(file, png);
  shots.push(file);
}

async function launch() {
  const started = shell(`am start -W -n ${ACTIVITY}`);
  const total = started.match(/TotalTime: (\d+)/)?.[1];
  page = await Page.attach();
  await page.waitFor(`${screenSelector('menu')} && !document.querySelector('#splash')?.offsetParent`, 180_000);
  return total;
}

async function relaunch() {
  page.close();
  shell(`am force-stop ${PACKAGE}`);
  await sleep(2000);
  return launch();
}

const settingValue = (id) => `document.querySelector('[data-id="${id}"]')?.textContent`;
const speed = () => page.eval(`Number(document.querySelector('.speed b.speed, b.speed')?.textContent ?? 0)`);
const foreground = () => shell('dumpsys activity activities').split('\n').some((line) => /mResumedActivity|topResumedActivity/.test(line) && line.includes(PACKAGE));

async function run() {
  // A clean device state: no old install, no full-screen tooltip, no network.
  try { adb('uninstall', PACKAGE); } catch { /* not installed */ }
  shell('settings put secure immersive_mode_confirmations confirmed');
  try { shell('cmd connectivity airplane-mode enable'); } catch { info.push('airplane mode not available'); }
  adb('logcat', '-c');

  check('APK installs', adb('install', apk).includes('Success'));
  const dump = shell(`dumpsys package ${PACKAGE}`);
  const requested = dump.split('requested permissions:')[1]?.split(/install permissions:|runtime permissions:/)[0]
    .split('\n').map((l) => l.trim().split(':')[0]).filter((l) => l.startsWith('android.permission')) ?? [];
  check('no INTERNET permission', !requested.includes('android.permission.INTERNET'), requested.join(' ') || 'none requested');
  info.push(`versionName ${dump.match(/versionName=(\S+)/)?.[1]}, versionCode ${dump.match(/versionCode=(\d+)/)?.[1]}`);

  const started = Date.now();
  const total = await launch();
  check('boots to the main menu offline', true, `activity ${total} ms, menu after ${((Date.now() - started) / 1000).toFixed(1)} s`);
  info.push(await page.eval(`navigator.userAgent.match(/Chrome\\/[\\d.]+/)?.[0] + ', viewport ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio`));
  info.push(await page.eval(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'no WebGL2';
    const d = gl.getExtension('WEBGL_debug_renderer_info'); return 'GPU ' + gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER); })()`));
  check('landscape', await page.eval('innerWidth > innerHeight'));

  await page.waitFor(`!!document.querySelector('#modal .dialog')`, 30_000);
  check('first run offers the tutorial', await page.eval(`document.querySelector('#modal .dialog h2')?.textContent.length > 0`));
  await calibrate();
  await tap('cancel');
  check('tapping Skip closes the dialog', !(await page.eval(`!!document.querySelector('#modal .dialog')`)));
  await sleep(3000);
  screenshot('menu');

  // A quick race: drive with a held touch on the accelerator.
  await tap('play');
  await page.waitFor(screenSelector('play'));
  screenshot('quick-play');
  await tap('start');
  await page.waitFor(screenSelector('race'), 180_000);
  await page.waitFor(`/[1-9]/.test(document.querySelector('.hud-clock .time')?.textContent ?? '')`, 180_000);
  const [gx, gy] = await locate('[data-control="gas"]');
  const hold = new Promise((resolve) => execFile('adb', ['shell', `input swipe ${gx} ${gy} ${gx} ${gy} 8000`], resolve));
  await sleep(6000);
  const driving = await speed();
  screenshot('race');
  await hold;
  check('holding the accelerator drives the car', driving > 5, `${driving} km/h`);

  shell('input keyevent KEYCODE_BACK');
  await page.waitFor(screenSelector('pause'), 30_000).catch(() => {});
  check('Back pauses the race', await page.eval(screenSelector('pause')));
  screenshot('pause');
  await tap('resume');
  check('Resume returns to the race', !(await page.eval(screenSelector('pause'))));
  shell('input keyevent KEYCODE_HOME');
  await sleep(3000);
  shell(`am start -n ${ACTIVITY}`);
  await sleep(3000);
  check('leaving the app pauses the race', await page.eval(screenSelector('pause')));
  await tap('quit');
  await tap('confirm');
  await page.waitFor(screenSelector('menu'), 60_000);
  check('quitting returns to the menu', true);

  // A changed setting must survive the app being killed.
  await tap('settings');
  await page.waitFor(screenSelector('settings'));
  const before = await page.eval(settingValue('set-mirrorControls'));
  await tap('set-mirrorControls');
  const after = await page.eval(settingValue('set-mirrorControls'));
  screenshot('settings');
  await sleep(1500);
  await relaunch();
  await tap('settings');
  await page.waitFor(screenSelector('settings'));
  const restored = await page.eval(settingValue('set-mirrorControls'));
  check('settings survive a restart', before !== after && restored === after, `${before} -> ${after}, after restart ${restored}`);

  if (upgradeApk) {
    page.close();
    check('upgrade installs over the old version', adb('install', '-r', upgradeApk).includes('Success'));
    const version = shell(`dumpsys package ${PACKAGE}`).match(/versionCode=(\d+)/)?.[1];
    await launch();
    await tap('settings');
    await page.waitFor(screenSelector('settings'));
    const kept = await page.eval(settingValue('set-mirrorControls'));
    check('save data survives the upgrade', kept === after, `versionCode ${version}, setting ${kept}`);
  }

  await tap('back');
  await page.waitFor(screenSelector('menu'));
  shell('input keyevent KEYCODE_BACK');
  await page.waitFor(`!!document.querySelector('#modal [data-id="confirm"]')`, 30_000);
  check('Back on the menu asks before exiting', foreground());
  await tap('confirm');
  await sleep(3000);
  check('Exit closes the game', !foreground());
}

try {
  await run();
} catch (error) {
  check('test run completed', false, error.message);
  try { screenshot('failure'); } catch { /* device gone */ }
} finally {
  page?.close();
}

const log = adb('logcat', '-d', '-v', 'brief');
fs.writeFileSync(path.join(output, 'logcat.txt'), log);
const crashes = log.split('\n').filter((l) => l.includes('FATAL EXCEPTION') || (l.includes('Fatal signal') && l.includes(PACKAGE)));
const errors = log.split('\n').filter((l) => /^E\/Capacitor/.test(l) || /Uncaught \(in promise\)|Uncaught [A-Z]\w*Error/.test(l));
check('no crashes', crashes.length === 0, crashes.slice(0, 3).join(' | '));
check('no errors logged by the game', errors.length === 0, errors.slice(0, 3).join(' | '));

// One small contact sheet, so that results can be reviewed without the artifacts.
if (shots.length) {
  const tiles = await Promise.all(shots.map((file) => sharp(file).resize({ width: 420, height: 236, fit: 'contain', background: '#ff00ff' }).toBuffer()));
  await sharp({ create: { width: 2 * 424, height: Math.ceil(tiles.length / 2) * 240, channels: 3, background: '#ff00ff' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 2) * 424, top: Math.floor(i / 2) * 240 })))
    .jpeg({ quality: 50 }).toFile(path.join(output, 'sheet.jpg'));
}

const failed = results.filter((r) => !r.ok);
const report = [
  ...results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
  ...info,
  `${results.length - failed.length}/${results.length} checks passed`,
];
fs.writeFileSync(path.join(output, 'report.txt'), `${report.join('\n')}\n`);
console.log(report.join('\n'));
if (process.env.GITHUB_ACTIONS) {
  const escape = (text) => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(`::${failed.length ? 'error' : 'notice'} title=Device test::${escape(report.join('\n'))}`);
}
process.exit(failed.length ? 1 : 0);
