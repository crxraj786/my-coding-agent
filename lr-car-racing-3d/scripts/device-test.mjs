// Smoke test of the Android APK on a connected device or emulator.
//
//   node scripts/device-test.mjs <debug.apk> [upgrade.apk] [release.apk]
//
// It installs the APK, drives the game with real taps and key presses (adb), and
// reads the page through the WebView debugger, which only debug builds expose.
// A release APK has no debugger, so it is only launched and photographed.
// It uninstalls any existing copy of the game first, so its save data is lost.
// Progress and screenshots small enough to publish through the GitHub API go to publish/.
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const PACKAGE = 'com.lrgames.carracing3d';
const ACTIVITY = `${PACKAGE}/.MainActivity`;
const PORT = 9333;
const MINUTE = 60_000;
/** Sections starting after this are skipped; the watchdog ends the run a little later. */
const DEADLINE = 20 * MINUTE;
const WATCHDOG = 25 * MINUTE;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output', 'device');
const [apk, upgradeApk, releaseApk] = process.argv.slice(2);
if (!apk) {
  console.error('Usage: node scripts/device-test.mjs <debug.apk> [upgrade.apk] [release.apk]');
  process.exit(2);
}
const publish = path.join(output, 'publish');
fs.rmSync(publish, { recursive: true, force: true });
fs.mkdirSync(publish, { recursive: true });

const began = Date.now();
const results = [];
const info = [];
const shots = [];
const pageLog = [];

/** Written as the run goes, so that a hung or cancelled run still shows how far it got. */
function log(line) {
  const stamped = `[${Math.round((Date.now() - began) / 1000)}s] ${line}`;
  console.log(stamped);
  fs.appendFileSync(path.join(publish, 'progress.txt'), `${stamped}\n`);
}

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail });
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

function note(line) {
  info.push(line);
  log(line);
}

/** Every adb call has a time limit: a stuck emulator must not stall the run. */
function adbWithin(timeout, args, encoding = 'utf8') {
  try {
    return execFileSync('adb', args, { encoding, maxBuffer: 64 * 1024 * 1024, timeout, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    reportHost();
    const said = String(error.stderr || error.stdout || '').trim().split('\n').pop();
    throw new Error(`adb ${args.join(' ').slice(0, 90)}: ${error.code ?? said}`);
  }
}

/** Records once, at the first failing adb call, whether the emulator is still there. */
let hostReported = false;
function reportHost() {
  if (hostReported) return;
  hostReported = true;
  const run = (command, args) => {
    try {
      return execFileSync(command, args, { encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    } catch (error) {
      return String(error.stdout || error.message).trim();
    }
  };
  log(`adb failed. devices: ${run('adb', ['devices']).replace(/\s+/g, ' ')}; emulator processes: ${run('pgrep', ['-fc', 'qemu-system'])}`);
  log(`host memory: ${run('free', ['-m']).replace(/\n/g, ' | ').replace(/ +/g, ' ')}`);
  const kernel = run('sudo', ['-n', 'dmesg']).split('\n').filter((l) => /oom|killed process|segfault|general protection/i.test(l));
  if (kernel.length) log(`host kernel: ${kernel.slice(-4).join(' | ')}`);
}

/** Streams logcat to a file from the start, so that it outlives a crashed emulator. */
const logcatFile = path.join(output, 'logcat.txt');
let logcat;
function followLogcat() {
  const file = fs.openSync(logcatFile, 'w');
  logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', file, file] });
}
const adb = (...args) => adbWithin(MINUTE, args).trim();
const install = (...args) => adbWithin(4 * MINUTE, ['install', ...args]).trim();
const shell = (command) => adb('shell', command);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A minimal Chrome DevTools Protocol client for the app's WebView. */
class Page {
  static async attach(timeout = 2 * MINUTE) {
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
      const entry = message.method === 'Log.entryAdded' ? message.params.entry : null;
      if (entry?.level === 'error' || entry?.level === 'warning') pageLog.push(`${entry.level}: ${entry.text}`);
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
    await this.send('Log.enable');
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

/** Records which input events reach the page, to tell a lost tap from a broken button. */
const WATCH_INPUT = `(() => {
  window.__events = [];
  if (window.__watching) return;
  window.__watching = true;
  for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click'])
    addEventListener(type, (e) => window.__events.push(type + '@' + (e.target.closest?.('[data-id]')?.dataset.id ?? e.target.tagName)), true);
})()`;

/** What the page and the window manager think is going on, for a failure report. */
async function describe(reason) {
  const started = Date.now();
  const state = await page?.eval(`JSON.stringify({
    screen: document.querySelector('[data-screen]')?.dataset.screen, dialog: document.querySelector('#modal h2')?.textContent ?? null,
    hidden: document.hidden, focus: document.hasFocus(), events: window.__events })`).catch((error) => error.message);
  let windows;
  try {
    windows = shell('dumpsys window | grep -E "mCurrentFocus|mFocusedApp"');
  } catch (error) {
    windows = error.message;
  }
  log(`${reason}: page ${state ?? 'not attached'} (answered in ${Date.now() - started} ms); ${windows.replace(/\s+/g, ' ')}`);
}

/** Taps an element. A tap that never reaches it is reported and tried once more. */
async function tap(id, { closes = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    const [x, y] = await locate(`[data-id="${id}"]`);
    await page.eval(WATCH_INPUT);
    log(`tap ${id} at ${x},${y}`);
    shell(`input tap ${x} ${y}`);
    await sleep(1200);
    // The page is gone after a tap that closes the app.
    if (closes) return;
    if (await page.waitFor(`window.__events.includes('click@${id}')`, 20_000).then(() => true, () => false)) return;
    await describe(`tap on ${id} did not arrive`);
    if (attempt === 2) throw new Error(`tap on ${id} did not arrive`);
  }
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
  log(`screen ${Math.max(a, b)}x${Math.min(a, b)}, page offset ${offset.map(Math.round).join(',')}`);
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

/** Share of the right half of an image that is pure black, as an unpainted surface is. */
async function blackShare(image) {
  const { width, height } = await sharp(image).metadata();
  const half = Math.floor(width / 2);
  const { data, info: raw } = await sharp(image).extract({ left: width - half, top: 0, width: half, height }).raw().toBuffer({ resolveWithObject: true });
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
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext('2d');
      context.drawImage(canvas, 0, 0);
      // The menu does not draw on every frame: look again if this one is empty.
      const middle = context.getImageData(copy.width * 0.75, copy.height * 0.8, 1, 1).data;
      if (middle[0] + middle[1] + middle[2] === 0 && ++tries < 10) return requestAnimationFrame(read);
      const gl = canvas.getContext('webgl2');
      resolve({
        error: gl.getError(), lost: gl.isContextLost(), size: canvas.width + 'x' + canvas.height,
        corner: context.getImageData(copy.width - 2, 1, 1, 1).data.join('/'),
        image: copy.toDataURL('image/png'),
      });
    };
    requestAnimationFrame(read);
  })`);
  return { ...result, image: Buffer.from(result.image.split(',')[1], 'base64') };
}

/** Checks the 3D picture both as drawn and as shown on the screen. */
async function checkScene(name) {
  const screen = screenshot(name);
  await publishImage(`${name}-screen`, screen);
  const canvas = await readCanvas();
  await publishImage(`${name}-canvas`, canvas.image);
  const [drawn, shown] = [await blackShare(canvas.image), await blackShare(screen)];
  const percent = (share) => `${(share * 100).toFixed(0)}% of the right half black`;
  check(`${name}: 3D scene is drawn`, drawn < 0.5 && !canvas.lost, `canvas ${canvas.size}, ${percent(drawn)}, top right ${canvas.corner}, GL error ${canvas.error}`);
  check(`${name}: 3D scene reaches the screen`, shown < 0.5, percent(shown));
}

/** The state of the game's own WebGL context. */
const GAME_CONTEXT = `(() => {
  const gl = document.getElementById('gl').getContext('webgl2');
  return 'buffer ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight + ', samples ' + gl.getParameter(gl.SAMPLES)
    + ', viewport ' + gl.getParameter(gl.VIEWPORT) + ', scissor test ' + (gl.isEnabled(gl.SCISSOR_TEST) ? 'on' : 'off')
    + ', scissor box ' + gl.getParameter(gl.SCISSOR_BOX);
})()`;

/**
 * Paints a full-screen triangle on fresh canvases, a few composited frames each,
 * to find which set-up this WebView draws in full.
 */
const GL_PROBE = `(async () => {
  const width = innerWidth, height = innerHeight;
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const sources = [
    '#version 300 es\\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }',
    '#version 300 es\\nprecision mediump float; out vec4 c; void main() { c = vec4(1.0, 0.0, 0.0, 1.0); }',
  ];
  const probe = async (name, antialias, presize, smallScissorBox) => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:60;pointer-events:none';
    if (presize) Object.assign(canvas, { width, height });
    const gl = canvas.getContext('webgl2', { antialias });
    if (!gl) return name + ': no context';
    if (!presize) Object.assign(canvas, { width, height });
    const program = gl.createProgram();
    [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, sources[i]);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    gl.useProgram(program);
    if (smallScissorBox) gl.scissor(0, 0, 300, 150);
    document.body.append(canvas);
    const pixel = new Uint8Array(4);
    for (let i = 0; i < 4; i++) {
      await nextFrame();
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(width - 2, height - 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
    const state = pixel[0] === 255 ? 'full' : 'CLIPPED (pixel ' + pixel.join('/') + ', scissor test ' + gl.isEnabled(gl.SCISSOR_TEST) + ')';
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name + ': ' + state;
  };
  const lines = [];
  lines.push(await probe('resized after creation', true, false, false));
  lines.push(await probe('sized before creation', true, true, false));
  lines.push(await probe('resized, no antialias', false, false, false));
  lines.push(await probe('sized before, 300x150 scissor box with test off', true, true, true));
  lines.push(await probe('resized, 300x150 scissor box with test off', true, false, true));
  return lines.join('; ');
})()`;

const frameRate = () => page.eval(`new Promise((resolve) => {
  let frames = 0;
  const start = performance.now();
  const count = () => {
    frames += 1;
    const time = performance.now() - start;
    if (time < 5000) requestAnimationFrame(count);
    else resolve((frames * 1000) / time);
  };
  requestAnimationFrame(count);
})`);

async function launch() {
  const started = adbWithin(2 * MINUTE, ['shell', `am start -W -n ${ACTIVITY}`]);
  const total = started.match(/TotalTime: (\d+)/)?.[1];
  page = await Page.attach();
  await page.waitFor(`${screenSelector('menu')} && !document.getElementById('splash')`, 3 * MINUTE);
  await calibrate();
  return total;
}

async function relaunch() {
  page?.close();
  page = null;
  shell(`am force-stop ${PACKAGE}`);
  await sleep(2000);
  return launch();
}

const settingValue = (id) => `document.querySelector('[data-id="${id}"]')?.textContent`;
const speed = () => page.eval(`Number(document.querySelector('.speed b.speed, b.speed')?.textContent ?? 0)`);
const foreground = () => shell('dumpsys activity activities').split('\n').some((line) => /mResumedActivity|topResumedActivity/.test(line) && line.includes(PACKAGE));
const memory = (when) => `memory ${when}: ${shell(`dumpsys meminfo ${PACKAGE}`).match(/TOTAL PSS:\s+(\d+)/)?.[1] ?? '?'} kB PSS`;
const versionCode = () => shell(`dumpsys package ${PACKAGE}`).match(/versionCode=(\d+)/)?.[1];
const debuggable = () => /flags=\[[^\]]*\bDEBUGGABLE\b/i.test(shell(`dumpsys package ${PACKAGE}`));

/** Runs one part of the test; a failure in it must not hide the results of the others. */
async function section(name, body, { recover = true } = {}) {
  if (Date.now() - began > DEADLINE) return check(`${name}: completed`, false, 'skipped, out of time');
  log(`--- ${name}`);
  try {
    await body();
  } catch (error) {
    check(`${name}: completed`, false, error.message.slice(0, 300));
    await describe(`after ${name} failed`);
    try { screenshot(`failed-${name}`); } catch (shotError) { log(shotError.message); }
    if (recover) await relaunch().catch((launchError) => log(`relaunch failed: ${launchError.message}`));
  }
}

async function testInstall() {
  // A clean device state: no old install, no full-screen tooltip, no network.
  try { adb('uninstall', PACKAGE); } catch { /* not installed */ }
  shell('settings put secure immersive_mode_confirmations confirmed');
  try { shell('cmd connectivity airplane-mode enable'); } catch { note('airplane mode not available'); }
  adb('logcat', '-c');
  followLogcat();

  check('APK installs', install(apk).includes('Success'));
  const dump = shell(`dumpsys package ${PACKAGE}`);
  const requested = dump.split('requested permissions:')[1]?.split(/install permissions:|runtime permissions:/)[0]
    .split('\n').map((l) => l.trim().split(':')[0]).filter((l) => l.startsWith('android.permission')) ?? [];
  check('no INTERNET permission', !requested.includes('android.permission.INTERNET'), requested.join(' ') || 'none requested');
  note(`versionName ${dump.match(/versionName=(\S+)/)?.[1]}, versionCode ${versionCode()}, debuggable ${debuggable()}`);
}

async function testBoot() {
  const started = Date.now();
  const total = await launch();
  check('boots to the main menu offline', true, `activity ${total} ms, menu after ${((Date.now() - started) / 1000).toFixed(1)} s`);
  note(await page.eval(`navigator.userAgent.match(/Chrome\\/[\\d.]+/)?.[0] + ', viewport ' + innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio`));
  // Asked of the game's own context: a second one may disturb the emulator's GPU.
  note(await page.eval(`(() => { const gl = document.getElementById('gl').getContext('webgl2');
    const d = gl.getExtension('WEBGL_debug_renderer_info'); return 'GPU ' + gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER); })()`));
  check('landscape', await page.eval('innerWidth > innerHeight'));
  await sleep(5000);
  note(`menu: ${(await frameRate()).toFixed(1)} frames/s`);
  note(`game context: ${await page.eval(GAME_CONTEXT)}`);
  await checkScene('menu');
  note(memory('on the menu'));
}

/**
 * Not a check: shows how this device copes with another WebGL context beside the
 * game's own. The game never creates one.
 */
async function testSecondContext() {
  if (await page.eval(screenSelector('settings'))) await tap('back');
  await page.waitFor(screenSelector('menu'), MINUTE);
  await sleep(3000);
  const before = await blackShare((await readCanvas()).image);
  await page.eval(`(window.__extra = document.createElement('canvas').getContext('webgl2'), true)`);
  await sleep(3000);
  const { image } = await readCanvas();
  await publishImage('second-context-canvas', image);
  const after = await blackShare(image);
  note(`with a second WebGL context the black part of the right half goes from ${(before * 100).toFixed(0)}% to ${(after * 100).toFixed(0)}%`);
  note(`GL probe: ${await page.eval(GL_PROBE)}`);
}

async function testRace() {
  // A quick race: drive with a held touch on the accelerator.
  await tap('play');
  await page.waitFor(`!!document.querySelector('#modal .dialog')`, 30_000);
  check('first Play offers the tutorial', await page.eval(`document.querySelector('#modal .dialog h2')?.textContent.length > 0`));
  await tap('cancel');
  await page.waitFor(screenSelector('play'), 30_000);
  check('Skip goes on to the race setup', !(await page.eval(`!!document.querySelector('#modal .dialog')`)));
  screenshot('quick-play');
  await tap('start');
  await page.waitFor(screenSelector('race'), 3 * MINUTE);
  log('race screen open');
  await page.eval(`(() => { window.__frames = 0; const count = () => { window.__frames += 1; requestAnimationFrame(count); }; requestAnimationFrame(count); })()`);
  const end = Date.now() + 4 * MINUTE;
  for (let running = false; !running; ) {
    const state = await page.eval(`({ frames: window.__frames, time: document.querySelector('.hud-clock .time')?.textContent ?? '' })`);
    log(`race: ${state.frames} frames, clock ${state.time || '-'}`);
    running = /[1-9]/.test(state.time);
    if (!running && Date.now() > end) throw new Error('the race clock did not start');
    if (!running) await sleep(5000);
  }
  const [gx, gy] = await locate('[data-control="gas"]');
  const hold = new Promise((resolve) => execFile('adb', ['shell', `input swipe ${gx} ${gy} ${gx} ${gy} 8000`], { timeout: MINUTE, killSignal: 'SIGKILL' }, resolve));
  await sleep(6000);
  const driving = await speed();
  check('holding the accelerator drives the car', driving > 5, `${driving} km/h`);
  await checkScene('race');
  await hold;
  note(`race: ${(await frameRate()).toFixed(1)} frames/s`);
  note(memory('in a race'));

  shell('input keyevent KEYCODE_BACK');
  await page.waitFor(screenSelector('pause'), 30_000).catch(() => {});
  check('Back pauses the race', await page.eval(screenSelector('pause')));
  screenshot('pause');
  await tap('resume');
  check('Resume returns to the race', !(await page.eval(screenSelector('pause'))));
  // A slow emulator may take a while to leave and to come back: wait for both.
  const left = Date.now();
  shell('input keyevent KEYCODE_HOME');
  const hidden = await page.waitFor('document.hidden', MINUTE).then(() => true, () => false);
  log(`${hidden ? 'app hidden' : 'app still visible'} ${((Date.now() - left) / 1000).toFixed(1)} s after Home`);
  await sleep(2000);
  shell(`am start -n ${ACTIVITY}`);
  await page.waitFor('!document.hidden', MINUTE).catch(() => {});
  await sleep(3000);
  check('leaving the app pauses the race', hidden && await page.eval(screenSelector('pause')));
  screenshot('returned');
  await tap('quit');
  await tap('confirm');
  await page.waitFor(screenSelector('menu'), MINUTE);
  check('quitting returns to the menu', true);
}

/** The changed value of the setting that the upgrade test looks for. */
let changed;

async function testSettings() {
  // A changed setting must survive the app being killed.
  await tap('settings');
  await page.waitFor(screenSelector('settings'));
  const before = await page.eval(settingValue('set-mirrorControls'));
  await tap('set-mirrorControls');
  changed = await page.eval(settingValue('set-mirrorControls'));
  screenshot('settings');
  await sleep(1500);
  await relaunch();
  await tap('settings');
  await page.waitFor(screenSelector('settings'));
  const restored = await page.eval(settingValue('set-mirrorControls'));
  check('settings survive a restart', before !== changed && restored === changed, `${before} -> ${changed}, after restart ${restored}`);
}

async function testUpgrade() {
  page?.close();
  page = null;
  check('upgrade installs over the old version', install('-r', upgradeApk).includes('Success'));
  const version = versionCode();
  await launch();
  await tap('settings');
  await page.waitFor(screenSelector('settings'));
  const kept = await page.eval(settingValue('set-mirrorControls'));
  check('save data survives the upgrade', changed !== undefined && kept === changed, `versionCode ${version}, setting ${kept}`);
}

async function testExit() {
  if (await page.eval(screenSelector('settings'))) await tap('back');
  await page.waitFor(screenSelector('menu'), MINUTE);
  shell('input keyevent KEYCODE_BACK');
  await page.waitFor(`!!document.querySelector('#modal [data-id="confirm"]')`, 30_000);
  check('Back on the menu asks before exiting', foreground());
  await tap('confirm', { closes: true });
  await sleep(3000);
  check('Exit closes the game', !foreground());
}

async function testRelease() {
  page?.close();
  page = null;
  adb('uninstall', PACKAGE);
  check('release APK installs', install(releaseApk).includes('Success'));
  check('release build is not debuggable', !debuggable());
  adbWithin(2 * MINUTE, ['shell', `am start -W -n ${ACTIVITY}`]);
  // There is no debugger to ask, so allow ample time and look at the screen.
  await sleep(40_000);
  const image = screenshot('release-menu');
  await publishImage('release-menu', image);
  check('release build stays open', foreground());
  const share = await blackShare(image);
  check('release build draws the 3D scene', share < 0.5, `${(share * 100).toFixed(0)}% of the right half black`);
}

let finished = false;
async function finish() {
  if (finished) return;
  finished = true;
  try { page?.close(); } catch { /* the device may be gone */ }
  logcat?.kill();
  const lines = fs.existsSync(logcatFile) ? fs.readFileSync(logcatFile, 'utf8').split('\n') : [];
  const crashes = lines.filter((l) => l.includes('FATAL EXCEPTION') || (l.includes('Fatal signal') && l.includes(PACKAGE)) || l.includes(`ANR in ${PACKAGE}`));
  const errors = lines.filter((l) => / E\/Capacitor/.test(l) || /Uncaught \(in promise\)|Uncaught [A-Z]\w*Error/.test(l));
  check('no crashes or ANRs', lines.length > 1 && crashes.length === 0, crashes.slice(0, 3).join(' | ') || `${lines.length} log lines`);
  check('no errors logged by the game', lines.length > 1 && errors.length === 0, errors.slice(0, 3).join(' | '));
  const telling = /FATAL|AndroidRuntime|F\/|SIGSEGV|SIGABRT|ANR in|lowmemorykiller|chromium|cr_|EGL|GLES|gralloc|emugl|Capacitor|carracing|has died|crash|InputDispatcher|Focus/i;
  const noise = /AppsFilter|app_time_stats|To native \(Capacitor|V\/Capacitor\(|Line 3[35]\d - Msg|Bugle|Heterodyne|cronet|bwfc/i;
  // A check run holds 65,535 characters: publish in parts and keep the most recent.
  const parts = [''];
  for (const line of lines.filter((l) => telling.test(l) && !noise.test(l))) {
    if (parts.at(-1).length > 58_000) parts.push('');
    parts[parts.length - 1] += `${line.slice(0, 220)}\n`;
  }
  parts.slice(-6).forEach((text, i) => fs.writeFileSync(path.join(publish, `logcat-${i + 1}.txt`), text));

  // One small contact sheet, so that results can be reviewed without the artifacts.
  if (shots.length) {
    const tiles = await Promise.all(shots.map((file) => sharp(file).resize({ width: 420, height: 236, fit: 'contain', background: '#ff00ff' }).toBuffer()));
    const sheet = await sharp({ create: { width: 2 * 424, height: Math.ceil(tiles.length / 2) * 240, channels: 3, background: '#ff00ff' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % 2) * 424, top: Math.floor(i / 2) * 240 })))
      .png().toBuffer();
    await publishImage('sheet', sheet);
  }

  const failed = results.filter((r) => !r.ok);
  const report = [
    ...results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`),
    ...info,
    ...[...new Set(pageLog)].slice(0, 12).map((line) => `page ${line.slice(0, 300)}`),
    `${results.length - failed.length}/${results.length} checks passed`,
  ];
  fs.writeFileSync(path.join(output, 'report.txt'), `${report.join('\n')}\n`);
  log(report.at(-1));
  if (process.env.GITHUB_ACTIONS) {
    const escape = (text) => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.log(`::${failed.length ? 'error' : 'notice'} title=Device test::${escape(report.join('\n'))}`);
  }
  process.exit(failed.length ? 1 : 0);
}

setTimeout(() => {
  check('test run finished in time', false, `stopped after ${WATCHDOG / MINUTE} minutes`);
  void finish();
}, WATCHDOG);

await section('install', testInstall, { recover: false });
await section('boot', testBoot);
await section('race', testRace);
await section('settings', testSettings);
if (upgradeApk) await section('upgrade', testUpgrade);
await section('second context', testSecondContext);
await section('exit', testExit);
if (releaseApk) await section('release', testRelease, { recover: false });
await finish();
