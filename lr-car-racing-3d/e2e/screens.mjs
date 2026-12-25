// Layout check: visits every screen at several phone and tablet sizes, reports
// buttons that cannot be reached and HUD parts that overlap, and saves
// screenshots plus one contact sheet per size under e2e/output/layout/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output', 'layout');
fs.mkdirSync(output, { recursive: true });

const SIZES = [
  { name: 'small-640x360', width: 640, height: 360 },
  { name: 'phone-915x412', width: 915, height: 412 },
  // A camera notch on the left and a gesture bar, as Capacitor would report them.
  { name: 'notch-800x360', width: 800, height: 360, insets: { left: 44, right: 24, top: 0, bottom: 16 } },
  { name: 'tablet-1280x800', width: 1280, height: 800 },
];
const only = process.argv[2]?.split(',');

const server = await preview({ root, build: { outDir: 'dist-e2e' }, preview: { port: 4174, host: '127.0.0.1' }, logLevel: 'warn' });
const url = server.resolvedUrls.local[0];
const browser = await launchBrowser();
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Buttons must be on screen (or scrollable into view) and large enough to hit. */
function inspect(page, insets) {
  return page.evaluate((safe) => {
    const found = [];
    const view = { left: safe.left, top: safe.top, right: innerWidth - safe.right, bottom: innerHeight - safe.bottom };
    const scrolls = (element) => {
      for (let e = element.parentElement; e; e = e.parentElement) {
        const style = getComputedStyle(e);
        if (/auto|scroll/.test(style.overflowY) && e.scrollHeight > e.clientHeight + 1) return true;
        if (/auto|scroll/.test(style.overflowX) && e.scrollWidth > e.clientWidth + 1) return true;
      }
      return false;
    };
    const scope = document.querySelector('#modal .dialog') ?? document.querySelector('#ui');
    const name = (e) => e.dataset.id ?? e.dataset.control ?? e.textContent.trim().slice(0, 24);
    for (const element of scope.querySelectorAll('button, [data-control], input')) {
      if (element.offsetParent === null && getComputedStyle(element).position !== 'fixed') continue;
      const r = element.getBoundingClientRect();
      const outside = r.left < view.left - 0.5 || r.top < view.top - 0.5 || r.right > view.right + 0.5 || r.bottom > view.bottom + 0.5;
      if (outside && !scrolls(element)) found.push(`${name(element)} is outside the safe area`);
      // The main action of a screen should not need scrolling.
      if (outside && element.classList.contains('primary') && !element.closest('.panel-body')) found.push(`${name(element)} needs scrolling`);
      if (element.tagName !== 'INPUT' && (r.height < 36 || r.width < 36)) found.push(`${name(element)} is small (${Math.round(r.width)}x${Math.round(r.height)})`);
    }
    // The garage Buy/Fit button stays in view while the items scroll.
    const apply = document.querySelector('.panel-body > .btn');
    if (apply) {
      const a = apply.getBoundingClientRect();
      const body = apply.parentElement.getBoundingClientRect();
      if (a.top < body.top - 0.5 || a.bottom > body.bottom + 0.5) found.push('the fit button is hidden in the panel');
    }
    // HUD parts that must never cover each other.
    const parts = [...document.querySelectorAll('.hud .ctl, .hud .hud-standing, .hud .hud-clock, .hud .hud-buttons, .hud .speedo, .hud .minimap, .hud .tutorial')]
      .filter((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden')
      .map((e) => ({ label: e.dataset.control ?? e.classList[0], r: e.getBoundingClientRect() }))
      .filter((p) => p.r.width > 0);
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const a = parts[i].r;
        const b = parts[j].r;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) found.push(`${parts[i].label} overlaps ${parts[j].label} by ${Math.round(w)}x${Math.round(h)}`);
      }
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) found.push('page scrolls sideways');
    return found;
  }, insets);
}

async function contactSheet(files, width, height, file) {
  const scale = Math.min(1, 640 / width);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const columns = 3;
  const rows = Math.ceil(files.length / columns);
  const tiles = await Promise.all(files.map(async (f, i) => ({
    input: await sharp(f).resize(w, h).toBuffer(), left: (i % columns) * (w + 6), top: Math.floor(i / columns) * (h + 6),
  })));
  await sharp({ create: { width: columns * (w + 6), height: rows * (h + 6), channels: 3, background: '#ff00ff' } })
    .composite(tiles).png().toFile(file);
}

for (const size of SIZES.filter((s) => !only || only.some((o) => s.name.startsWith(o)))) {
  const insets = size.insets ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const page = await browser.newPage();
  page.setDefaultTimeout(90_000);
  await page.setViewport({ width: size.width, height: size.height, isMobile: true, hasTouch: true, isLandscape: true });
  page.on('pageerror', (e) => problems.push(`${size.name}: ${e.message}`));
  const files = [];

  const screen = (id) => page.waitForSelector(`[data-screen="${id}"]`);
  const tap = async (id) => {
    const element = await page.waitForSelector(`[data-id="${id}"]:not(:disabled)`);
    await element.click();
    await sleep(350);
  };
  const capture = async (name) => {
    await sleep(500);
    const file = path.join(output, `${size.name}-${name}.png`);
    await page.screenshot({ path: file });
    files.push(file);
    for (const problem of await inspect(page, insets)) problems.push(`${size.name} ${name}: ${problem}`);
  };
  const applyInsets = () => page.evaluate((safe) => {
    for (const [side, value] of Object.entries(safe)) document.documentElement.style.setProperty(`--safe-area-inset-${side}`, `${value}px`);
  }, insets);

  await page.goto(url);
  await screen('menu');
  // A profile with progress shows more than the empty first run.
  await page.evaluate(async () => {
    await window.__lr.save.update((d) => {
      d.coins = 12_345;
      d.tutorialDone = true;
      d.career.r1 = { stars: 3, bestTime: 80 };
      d.career.r2 = { stars: 2, bestTime: 85 };
      Object.assign(d.settings, { quality: 'low', buttonSize: 'medium', mirrorControls: false });
    });
  });
  await page.reload();
  await screen('menu');
  await page.waitForSelector('#splash', { hidden: true });
  await applyInsets();
  await sleep(1500);
  await capture('menu');
  await tap('play');
  await capture('play');
  await tap('back');
  await tap('career');
  await capture('career');
  await tap('event-r3');
  await capture('event');
  await tap('back');
  await tap('back');
  await tap('garage');
  await sleep(1500);
  await capture('garage');
  await tap('tab-upgrades');
  await capture('upgrades');
  await tap('upgrade-engine');
  await capture('dialog');
  await tap('cancel');
  await tap('car-shrike');
  await capture('locked-car');
  await tap('car-ember');
  await tap('tab-paint');
  await tap('paint-violet');
  await capture('paint');
  // The 15-car model showroom, added by the 15-car PRD. Checked at every size.
  await tap('open-showroom');
  await sleep(1500);
  await capture('showroom');
  await tap('car-car_defender_octa');
  await sleep(800);
  await tap('toggle-hologram');
  await sleep(900);
  await capture('showroom-hologram');
  await tap('back');
  await tap('back');
  await tap('settings');
  await capture('settings');
  await tap('back');
  await tap('howto');
  await capture('howto');
  await tap('tutorial');
  await screen('race');
  await page.waitForFunction(() => window.__lr.session()?.sim.director.phase === 'racing');
  await capture('tutorial');
  await page.evaluate(() => window.__lr.app.changeSettings((s) => (s.buttonSize = 'large')));
  await capture('tutorial-large');
  await page.evaluate(() => window.__lr.app.changeSettings((s) => (s.buttonSize = 'medium')));
  await tap('pause');
  await capture('pause');
  await tap('quit');
  await capture('quit-confirm');
  await tap('confirm');
  await screen('menu');
  await page.evaluate(() => window.__lr.app.startRace({ kind: 'quick', mode: 'circuit', trackId: 'harbor', laps: 1, difficulty: 'normal', opponents: 5 }));
  await screen('race');
  await page.waitForFunction(() => window.__lr.session()?.sim.director.phase === 'racing');
  await capture('race');
  await page.evaluate(() => window.__lr.app.changeSettings((s) => {
    s.buttonSize = 'large';
    s.mirrorControls = true;
  }));
  await capture('race-large-mirrored');
  await page.evaluate(() => {
    const sim = window.__lr.session().sim;
    const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    sim.autopilot = true;
    const tracker = sim.director.racers[sim.playerIndex].tracker;
    for (let i = 0; i < 120 * 900 && tracker.total < sim.track.length - 30; i++) sim.step(input);
  });
  await screen('results');
  await capture('results');
  await contactSheet(files, size.width, size.height, path.join(output, `sheet-${size.name}.png`));
  await page.close();
  console.log(`${size.name}: ${files.length} screens`);
}

await browser.close();
await server.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'No layout problems found.');
process.exit(problems.length ? 1 : 0);
