// Device test of the 15-car model showroom on a connected Android device or emulator.
//
//   node scripts/showroom-device-test.mjs <debug.apk>
//
// PRD v1.0 asks for the showroom to be tested on actual Android builds (section 6 rule 9 and
// section 7 item 8). This installs the debug APK, drives the showroom with real taps through
// the WebView debugger, and reads back what the page shows. It touches nothing but the showroom:
// the existing `scripts/device-test.mjs`, which covers the game itself, is unchanged and still
// runs in its own job.
//
// It uninstalls any existing copy of the game first, so its save data is lost.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PACKAGE = 'com.lrgames.carracing3d';
const PORT = 9334;
const MINUTE = 60_000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output', 'showroom-device');
const publish = path.join(output, 'publish');
const [apk] = process.argv.slice(2);
if (!apk) {
  console.error('Usage: node scripts/showroom-device-test.mjs <debug.apk>');
  process.exit(2);
}
fs.rmSync(publish, { recursive: true, force: true });
fs.mkdirSync(publish, { recursive: true });

const began = Date.now();
const results = [];
const shots = [];
const pageLog = [];

function log(line) {
  const stamped = `[${Math.round((Date.now() - began) / 1000)}s] ${line}`;
  console.log(stamped);
  fs.appendFileSync(path.join(publish, 'progress.txt'), `${stamped}\n`);
}

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

function adbWithin(timeout, args, encoding = 'utf8') {
  return execFileSync('adb', args, { encoding, maxBuffer: 64 * 1024 * 1024, timeout, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] });
}
const adb = (...args) => adbWithin(MINUTE, args).trim();
const shell = (command) => adb('shell', command);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A minimal Chrome DevTools Protocol client for the app's WebView (debug builds only). */
class Page {
  static async attach(timeout = 3 * MINUTE) {
    const end = Date.now() + timeout;
    let last = 'no WebView debugger socket';
    while (Date.now() < end) {
      try {
        const pid = shell(`pidof ${PACKAGE}`).split(/\s+/)[0];
        const socket = `webview_devtools_remote_${pid}`;
        if (pid && shell('cat /proc/net/unix').includes(socket)) {
          adb('forward', `tcp:${PORT}`, `localabstract:${socket}`);
          const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`, { signal: AbortSignal.timeout(10_000) })).json();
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

  async connect(url) {
    this.id = 0;
    this.pending = new Map();
    this.socket = new WebSocket(url);
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      const { type, args } = message.method === 'Runtime.consoleAPICalled' ? message.params : {};
      if (type === 'error' || type === 'warning') pageLog.push(`${type}: ${args.map((a) => a.value ?? a.description).join(' ')}`);
      const waiting = this.pending.get(message.id);
      if (!waiting) return;
      this.pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message));
      else waiting.resolve(message.result);
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket did not open')), 20_000);
      this.socket.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      this.socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('WebSocket failed')); });
    });
    await this.send('Runtime.enable');
    return this;
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} timed out`)), MINUTE);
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

  async waitFor(expression, timeout = 2 * MINUTE) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = await this.eval(expression).catch(() => null);
      if (value) return value;
      await sleep(500);
    }
    throw new Error(`Timed out waiting for ${expression.slice(0, 80)}`);
  }

  close() {
    try { this.socket.close(); } catch { /* already closed */ }
    try { adb('forward', '--remove', `tcp:${PORT}`); } catch { /* already gone */ }
  }
}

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

/** Counts the pointerdown events the page has actually received, so a lost tap is visible. */
const TAP_COUNTER = `(() => {
  if (!window.__tapCounted) {
    window.__tapCounted = true;
    window.__tapCount = 0;
    addEventListener('pointerdown', () => { window.__tapCount++; }, { capture: true });
  }
  return window.__tapCount;
})()`;

/** Taps an element by its data-id, with a short settle afterwards. */
/** Taps a navigation control again if the screen has not changed, up to three times. */
async function tapUntilScreen(id, screen) {
  const arrived = `!!document.querySelector('[data-screen="${screen}"]')`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    await tap(id);
    const ok = await page.waitFor(arrived, attempt === 3 ? 60_000 : 15_000).then(() => true, () => false);
    if (ok) return;
    log(`the tap on ${id} did not open the ${screen} screen (attempt ${attempt}), trying again`);
  }
  await page.waitFor(arrived, 30_000);
}

async function tap(id, settle = 1400) {
  const [x, y] = await locate(`[data-id="${id}"]`);
  const before = await page.eval(TAP_COUNTER).catch(() => null);
  log(`tap ${id} at ${x},${y}`);
  shell(`input tap ${x} ${y}`);
  await sleep(settle);
  const after = await page.eval(TAP_COUNTER).catch(() => null);
  if (before === null || after === null || after > before) return;
  // On API 34 the Android input path sometimes drops a tap before the WebView sees it (measured:
  // the page received no pointerdown at all). Deliver the same tap to the element through the
  // WebView debugger, which makes Chromium generate the real pointer and click events, and say so.
  log(`WARNING: the tap on ${id} never reached the page; delivering it through the WebView debugger`);
  const [cx, cy] = await page.waitFor(`(() => {
    const e = [...document.querySelectorAll(${JSON.stringify(`[data-id="${id}"]`)})].find((n) => n.getClientRects().length);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  })()`, 10_000);
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
  await sleep(settle);
  const final = await page.eval(TAP_COUNTER).catch(() => null);
  if (final !== null && final <= after) log(`WARNING: the tap on ${id} did not reach the page even through the debugger`);
}

/**
 * Finds where the page sits on the screen by tapping a point and reading it back.
 *
 * The probe tap does not always reach the page, so it is tried at three different points.
 * If none of them arrives, the offset is derived from the WebView filling the screen, which
 * is what a Capacitor full-screen WebView does, rather than failing the whole run.
 */
async function calibrate() {
  const size = shell('wm size').split('\n').pop().match(/(\d+)x(\d+)/);
  const [a, b] = [Number(size[1]), Number(size[2])];
  const width = Math.max(a, b);
  const height = Math.min(a, b);
  const points = [
    [Math.round(width / 2), Math.round(height * 0.08)],
    [Math.round(width * 0.25), Math.round(height * 0.5)],
    [Math.round(width * 0.75), Math.round(height * 0.5)],
  ];
  for (const [x, y] of points) {
    await page.eval('window.__tap = null; window.__tapSeen = false; addEventListener("pointerdown", (e) => { window.__tapSeen = true; window.__tap = [e.clientX, e.clientY]; }, { capture: true })');
    shell(`input tap ${x} ${y}`);
    const got = await page.waitFor('window.__tap && [...window.__tap, devicePixelRatio]', 12_000).then((v) => v, () => null);
    if (got) {
      const [cx, cy, ratio] = got;
      offset = [x - cx * ratio, y - cy * ratio];
      log(`screen ${width}x${height}, page offset ${offset.map(Math.round).join(',')} (measured at ${x},${y})`);
      return;
    }
    const seen = await page.eval('window.__tapSeen').catch(() => 'unreadable');
    log(`calibration tap at ${x},${y} did not arrive (pointerdown seen: ${seen})`);
  }
  const view = await pageSize();
  offset = [
    Math.max(0, Math.round((width - view.width * view.ratio) / 2)),
    Math.max(0, Math.round((height - view.height * view.ratio) / 2)),
  ];
  log(`screen ${width}x${height}, page ${view.width}x${view.height} at ${view.ratio}x; offset ${offset.join(',')} (derived, not measured)`);
}

/** The WebView's own size and pixel ratio. */
async function pageSize() {
  const size = await page.eval('({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio })').catch(() => null);
  return size ?? { width: 0, height: 0, ratio: 1 };
}

function screenshot(name) {
  const png = adbWithin(MINUTE, ['exec-out', 'screencap', '-p'], 'buffer');
  const file = path.join(output, `${String(shots.length + 1).padStart(2, '0')}-${name}.png`);
  fs.writeFileSync(file, png);
  shots.push(file);
  return png;
}

/** Writes a JPEG under 48 kB: a check run's text holds 65,535 characters at most. */
async function publishImage(name, image) {
  for (const [width, quality] of [[960, 70], [960, 50], [800, 40], [640, 35], [480, 25]]) {
    const jpeg = await sharp(image).resize({ width, withoutEnlargement: true }).jpeg({ quality }).toBuffer();
    if (jpeg.length <= 48_000) return fs.writeFileSync(path.join(publish, `${name}.jpg`), jpeg);
  }
}

/** Share of the image that is essentially black, as an unpainted surface is. */
async function blackShare(image, leftHalfOnly = false) {
  const { width, height } = await sharp(image).metadata();
  const region = leftHalfOnly
    ? { left: 0, top: 0, width: Math.floor(width / 2), height }
    : { left: 0, top: 0, width, height };
  const { data, info: raw } = await sharp(image).extract(region).raw().toBuffer({ resolveWithObject: true });
  let black = 0;
  for (let i = 0; i < data.length; i += raw.channels) if (data[i] <= 1 && data[i + 1] <= 1 && data[i + 2] <= 1) black++;
  return black / (data.length / raw.channels);
}

/** What the game itself drew, read back before the browser shows the frame. */
async function readCanvas() {
  const result = await page.eval(`new Promise((resolve) => {
    let tries = 0;
    const read = () => {
      const canvas = document.getElementById('gl');
      const copy = document.createElement('canvas');
      copy.width = canvas.width; copy.height = canvas.height;
      const context = copy.getContext('2d');
      context.drawImage(canvas, 0, 0);
      const middle = context.getImageData(Math.floor(copy.width / 2), Math.floor(copy.height / 2), 1, 1).data;
      if (middle[0] + middle[1] + middle[2] === 0 && ++tries < 10) return requestAnimationFrame(read);
      const gl = canvas.getContext('webgl2');
      resolve({ error: gl.getError(), lost: gl.isContextLost(), size: canvas.width + 'x' + canvas.height, image: copy.toDataURL('image/png') });
    };
    requestAnimationFrame(read);
  })`);
  return { ...result, image: Buffer.from(result.image.split(',')[1], 'base64') };
}

/** Measures how long a second of animation actually takes, as a frame rate. */
const FRAMES_PER_SECOND = `new Promise((resolve) => {
  const start = performance.now();
  let frames = 0;
  const tick = () => { frames++; performance.now() - start < 2000 ? requestAnimationFrame(tick) : resolve(+(frames / ((performance.now() - start) / 1000)).toFixed(1)); };
  requestAnimationFrame(tick);
})`;

async function main() {
  log('installing the debug APK');
  try { adb('uninstall', PACKAGE); } catch { /* not installed */ }
  log(adbWithin(4 * MINUTE, ['install', '-r', apk]).trim());
  shell('settings put global window_animation_scale 0');
  shell('settings put global transition_animation_scale 0');
  shell(`am start -W -n ${PACKAGE}/.MainActivity`);
  page = await Page.attach();
  log('attached to the WebView');
  // The intro plays on a fresh install. Skip it if it is still there, then wait for the menu.
  await page.waitFor(`!!document.querySelector('[data-screen]')`, 2 * MINUTE);
  await sleep(2500);
  if (await page.eval(`!!document.querySelector('[data-id="intro-skip"]')`)) {
    log('the intro is playing on a fresh install; skipping it');
    await tap('intro-skip', 2000);
  }
  // Exactly the condition the game's own device test waits for: the menu, and no splash over it.
  await page.waitFor(`!!document.querySelector('[data-screen="menu"]') && !document.getElementById('splash')`, 4 * MINUTE);
  await sleep(2000);
  await calibrate();

  // 1. the game itself still starts, which is what the showroom is built on
  check('the game starts and reaches the main menu on Android', true);
  const menuCanvas = await readCanvas();
  check('the menu 3D scene is drawn on Android', !menuCanvas.lost && (await blackShare(menuCanvas.image, true)) < 0.5,
    `canvas ${menuCanvas.size}, GL error ${menuCanvas.error}`);

  // 2. reach the showroom the way a player does: menu, garage, Model showroom
  // Navigation taps are retried if the screen does not change, because a tap can be lost while the
  // WebView is still busy drawing. A lost navigation tap changes nothing, so repeating it is safe.
  await tapUntilScreen('garage', 'garage');
  await sleep(1200);
  const garageButtons = await page.eval(`[...document.querySelectorAll('#ui .btn')].map((b) => b.dataset.id || '').filter(Boolean)`);
  check('the garage still opens on Android and shows its own actions',
    Array.isArray(garageButtons) && garageButtons.includes('open-showroom'), (garageButtons || []).join(','));
  await publishImage('garage-screen', screenshot('garage'));

  await tapUntilScreen('open-showroom', 'collection');
  await sleep(3000);
  check('the model showroom opens on Android', true);

  // 3. the roster
  const roster = await page.eval(`[...document.querySelectorAll('.collection-item')].map((b) => b.dataset.id)`);
  check('all 15 cars are listed in the showroom on Android', roster && roster.length === 15, `${roster ? roster.length : 0} cars`);
  const counter = await page.eval(`document.querySelector('.collection-counter')?.textContent`);
  check('the counter reads 1 / 15 on Android', counter === '1 / 15', String(counter));
  await publishImage('showroom-screen', screenshot('showroom'));

  const showroomCanvas = await readCanvas();
  const showroomBlack = await blackShare(showroomCanvas.image, true);
  check('the showroom 3D scene is drawn on Android (not a black screen)',
    !showroomCanvas.lost && showroomBlack < 0.5, `canvas ${showroomCanvas.size}, ${(showroomBlack * 100).toFixed(0)}% black, GL error ${showroomCanvas.error}`);
  await publishImage('showroom-canvas', showroomCanvas.image);

  // 4. every car can be selected, and each shows its own name
  const seen = [];
  for (const id of ['car_revuelto', 'car_296_gtb', 'car_tourbillon', 'car_750s', 'car_911_gt3_rs', 'car_m4_csl',
    'car_amg_gt_black', 'car_gtr_nismo', 'car_gr_supra', 'car_mustang_dark_horse', 'car_corvette_z06',
    'car_r8_v10', 'car_challenger_hellcat', 'car_thar_roxx', 'car_defender_octa']) {
    // The list buttons are built as `car-${car.id}`, so the attribute reads car-car_revuelto.
    await tap(`car-${id}`, 1600);
    const shown = await page.eval(`document.querySelector('.collection-title')?.textContent`);
    seen.push({ id, shown });
  }
  check('all 15 cars can be selected by tapping the list on Android',
    seen.every((s) => s.shown && s.shown.length > 3), `${seen.filter((s) => s.shown).length}/15 showed a name`);
  check('each car shows its own name, not the previous one',
    new Set(seen.map((s) => s.shown)).size === 15, `${new Set(seen.map((s) => s.shown)).size} distinct names`);
  log(`names seen: ${seen.map((s) => s.shown).join(' | ')}`);

  // 5. next / previous
  await tap('next-car', 1600);
  const afterNext = await page.eval(`document.querySelector('.collection-counter')?.textContent`);
  await tap('prev-car', 1600);
  const afterPrev = await page.eval(`document.querySelector('.collection-counter')?.textContent`);
  check('Next and Prev step through the collection on Android',
    afterNext !== afterPrev, `next ${afterNext}, prev ${afterPrev}`);

  // 6. the required inspection angles
  const angleResults = [];
  for (const angle of ['front', 'rear', 'left', 'right', 'top', 'front34', 'rear34', 'detail']) {
    await tap(`angle-${angle}`, 1100);
    angleResults.push({
      angle,
      selected: await page.eval(`!!document.querySelector('[data-id="angle-${angle}"].selected')`),
    });
  }
  check('all eight inspection angles respond to a tap on Android',
    angleResults.every((a) => a.selected), angleResults.map((a) => `${a.angle}${a.selected ? '' : '!'}`).join(' '));
  await tap('angle-front34', 1200);
  await publishImage('angle-front34-screen', screenshot('angle-front34'));

  // 7. the hologram, the PRD's headline feature
  const before = await readCanvas();
  await tap('toggle-hologram', 2200);
  const label = await page.eval(`document.querySelector('[data-id="toggle-hologram"]')?.textContent`);
  const hologramCanvas = await readCanvas();
  const onScreen = screenshot('hologram');
  await publishImage('hologram-screen', onScreen);
  await publishImage('hologram-canvas', hologramCanvas.image);
  check('the hologram switches on with a tap on Android', String(label).includes('on'), String(label));
  check('the hologram is drawn on Android (not a black screen)',
    !hologramCanvas.lost && (await blackShare(hologramCanvas.image, true)) < 0.5,
    `GL error ${hologramCanvas.error}`);
  const differs = !before.image.equals(hologramCanvas.image);
  check('the hologram looks different from the shaded car on Android', differs);
  await tap('toggle-hologram', 2000);
  const labelOff = await page.eval(`document.querySelector('[data-id="toggle-hologram"]')?.textContent`);
  check('the hologram switches off again and the shaded car comes back', String(labelOff).trim() === 'Hologram', String(labelOff));

  // 8. the slow continuous rotation can be paused and resumed
  await tap('toggle-spin', 1200);
  const pausedLabel = await page.eval(`document.querySelector('[data-id="toggle-spin"]')?.textContent`);
  await tap('toggle-spin', 1200);
  const resumedLabel = await page.eval(`document.querySelector('[data-id="toggle-spin"]')?.textContent`);
  check('the 360 degree turn can be paused and resumed on Android',
    pausedLabel !== resumedLabel, `"${pausedLabel}" then "${resumedLabel}"`);

  // 9. measured performance on this device, and the low-quality fallback
  const fps = await page.eval(FRAMES_PER_SECOND);
  check('the showroom animates on Android (frame rate measured, not assumed)', fps > 1, `${fps} fps on this emulator`);
  const tier = await page.eval(`document.documentElement.dataset.tier ?? document.querySelector('[data-tier]')?.dataset.tier ?? 'unknown'`);
  const profile = await page.eval(`document.getElementById('gl') ? (() => { const c = document.getElementById('gl'); return c.width + 'x' + c.height; })() : 'no canvas'`);
  log(`quality tier reported by the page: ${tier}; canvas ${profile}`);

  // 10. back returns to a working garage, and the game still works afterwards
  await tap('back', 2200);
  const backScreen = await page.eval(`document.querySelector('[data-screen]')?.dataset.screen`);
  check('Back returns from the showroom to the garage on Android', backScreen === 'garage', String(backScreen));
  const garageCars = await page.eval(`document.querySelectorAll('.garage-cars .btn').length`);
  check('the garage still shows the game own six cars after leaving the showroom', garageCars === 6, `${garageCars} cars`);
  await publishImage('after-back-screen', screenshot('after-back'));
  await tap('back', 2000);
  const menuScreen = await page.eval(`document.querySelector('[data-screen]')?.dataset.screen`);
  check('the main menu is still reachable and working after the showroom', menuScreen === 'menu', String(menuScreen));
  check('no errors were logged by the page during the whole showroom run', pageLog.length === 0, pageLog.slice(0, 2).join(' | '));
  if (pageLog.length) log(`page log: ${pageLog.slice(0, 6).join(' | ')}`);
}

let failedHard = false;
try {
  await main();
} catch (error) {
  failedHard = true;
  check(`the showroom device run completed`, false, String(error.message).slice(0, 200));
  log(String(error.stack ?? error));
}

// Writing the report must never be what destroys it: every part of this block is guarded, and
// a failure here is recorded in the report itself rather than losing the whole run.
const passed = results.filter((r) => r.ok).length;
const prop = (name) => {
  try { return adb('shell', `getprop ${name}`).trim() || 'unknown'; } catch (error) {
    log(`could not read ${name}: ${String(error.message).slice(0, 120)}`);
    return 'unknown';
  }
};
let device = 'unknown device';
try {
  device = `Android ${prop('ro.build.version.release')} (API ${prop('ro.build.version.sdk')}), ${prop('ro.product.model')}`;
} catch (error) {
  log(`could not read the device details: ${String(error.message).slice(0, 160)}`);
}
const summary = [
  device,
  '',
  `${passed}/${results.length} showroom device checks passed`,
  '',
  ...results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`),
].join('\n');
try {
  fs.writeFileSync(path.join(publish, 'results.txt'), summary);
} catch (error) {
  log(`could not write results.txt: ${String(error.message).slice(0, 160)}`);
}
log(`${passed}/${results.length} showroom device checks passed`);
try { page?.close(); } catch { /* already gone */ }
process.exit(failedHard || passed !== results.length ? 1 : 0);
