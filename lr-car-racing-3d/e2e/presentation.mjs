// Presentation checks against the real production build: `npm run test:presentation`.
// Covers the launch intro (production-only), the fades between screens, and the
// "reduced motion" setting. The game itself is exercised by e2e/smoke.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output', 'presentation');
fs.mkdirSync(output, { recursive: true });

// A plain production build (no debug handle, unlike the e2e build).
await build({ root, logLevel: 'error', build: { outDir: 'dist-presentation', emptyOutDir: true } });
const server = await preview({ root, build: { outDir: 'dist-presentation' }, preview: { port: 4175, host: '127.0.0.1' }, logLevel: 'warn' });
const url = server.resolvedUrls.local[0];
const browser = await launchBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

/** The visible screen, as the DOM has it. */
const screenState = (page) => page.evaluate(() => {
  const ui = document.getElementById('ui');
  const screens = [...ui.children].map((e) => ({
    id: e.dataset.screen ?? '', classes: e.className,
    opacity: Number(getComputedStyle(e).opacity), pointer: getComputedStyle(e).pointerEvents,
  }));
  const top = ui.lastElementChild;
  return {
    screens,
    top: top?.dataset.screen ?? null,
    topClasses: top?.className ?? '',
    opacity: top ? Number(getComputedStyle(top).opacity) : 0,
    modal: document.querySelector('#modal .dialog')?.textContent ?? null,
    saved: localStorage.getItem('lr.intro.v1'),
    debug: typeof window.__lr,
  };
});
/**
 * Writes a saved game in the app's own file format (an envelope with a checksum). Anything else
 * is rejected as a damaged save, which is how the first version of this test got a warning dialog.
 */
const seedSave = (page, data) => page.evaluate((d) => {
  const checksum = (text) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return h >>> 0; };
  const payload = JSON.stringify({ version: 1, ...d });
  localStorage.setItem('lr.save', JSON.stringify({ format: 'lr-save', checksum: checksum(payload), payload }));
}, data);
const visible = (page, id) => page.waitForFunction((i) => {
  const ui = document.getElementById('ui');
  return ui.childElementCount === 1 && ui.firstElementChild.dataset.screen === i && Number(getComputedStyle(ui.firstElementChild).opacity) === 1;
}, { timeout: 30_000 }, id);

const open = async ({ fresh = true, reduced = false, seen = false } = {}) => {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (seen) {
    await page.goto(url);
    await page.evaluate(() => localStorage.setItem('lr.intro.v1', '1'));
  }
  return { context, page, errors, fresh };
};

try {
  // ---- first launch: the intro plays ----
  {
    const { context, page, errors } = await open();
    const started = Date.now();
    await page.goto(url);
    await page.waitForSelector('[data-screen="intro"]');
    const appeared = Date.now() - started;
    check('first cold launch shows the intro in the production build', true, `after ${appeared} ms`);
    await sleep(1500);
    const mid = await screenState(page);
    check('the intro is fully visible while it plays', mid.top === 'intro' && mid.opacity === 1, `${mid.topClasses} opacity ${mid.opacity}`);
    check('the intro shows the official logo unstretched', await page.evaluate(() => {
      const img = document.querySelector('.intro-logo');
      const box = img.getBoundingClientRect();
      return img.complete && img.naturalWidth === img.naturalHeight && Math.abs(box.width - box.height) < 1.5;
    }));
    // The logo must actually be drawn, not just laid out: on a slow device an animation that never
    // starts would otherwise leave it invisible for the whole intro.
    check('the intro logo is fully visible while the intro plays', await page.waitForFunction(() => {
      const logo = document.querySelector('.intro-logo');
      return !!logo && Number(getComputedStyle(logo).opacity) === 1;
    }, { timeout: 6000 }).then(() => true).catch(() => false));
    check('the Skip button is on screen after about 1.5 s', await page.evaluate(() => {
      const b = document.querySelector('[data-id="intro-skip"]');
      const r = b.getBoundingClientRect();
      return Number(getComputedStyle(b).opacity) === 1 && r.width >= 36 && r.right <= innerWidth && r.top >= 0;
    }));
    await page.screenshot({ path: path.join(output, 'intro.png') });

    // Back during the intro dismisses it and never exits.
    await page.keyboard.press('Escape');
    await visible(page, 'menu');
    const afterSkip = await screenState(page);
    check('skipping lands on the menu, fully visible, with nothing left behind',
      afterSkip.top === 'menu' && afterSkip.screens.length === 1 && afterSkip.opacity === 1 && !/leaving|entering/.test(afterSkip.topClasses),
      afterSkip.topClasses);
    check('skipping records that the intro has been seen', afterSkip.saved === '1');
    check('no debug handle exists in the production build', afterSkip.debug === 'undefined', afterSkip.debug);
    await sleep(500);
    await page.screenshot({ path: path.join(output, 'menu-after-intro.png') });
    check('no errors during intro and skip', errors.length === 0, errors.slice(0, 2).join(' | '));

    // Tapping a menu button right away works (the fade never swallows the first tap).
    await (await page.waitForSelector('[data-id="howto"]')).click();
    await visible(page, 'howto');
    check('the first tap after the intro opens a screen', true);
    await page.keyboard.press('Escape');
    await visible(page, 'menu');
    check('going back leaves the menu fully visible with no stale classes', !(await screenState(page)).topClasses.match(/leaving|entering/), (await screenState(page)).topClasses);
    await sleep(500);
    check('the menu stays visible after the fade finished', (await screenState(page)).opacity === 1);
    check('no errors on menu navigation', errors.length === 0, errors.slice(0, 2).join(' | '));

    // Warm launch in the same browser profile: straight to the menu.
    await page.reload();
    await visible(page, 'menu');
    await sleep(300);
    const warm = await screenState(page);
    check('a second launch goes straight to the menu without the intro', warm.top === 'menu' && warm.screens.length === 1 && !warm.screens.some((s) => s.id === 'intro'));
    await context.close();
  }

  // ---- intro ends by itself, and a tap anywhere skips it ----
  {
    const { context, page, errors } = await open();
    await page.goto(url);
    await page.waitForSelector('[data-screen="intro"]');
    const t0 = Date.now();
    await visible(page, 'menu');
    const lasted = Date.now() - t0;
    check('the intro ends by itself within its time limit', lasted > 3000 && lasted < 8000, `${lasted} ms after it appeared`);
    check('the intro is marked as seen after it plays', (await screenState(page)).saved === '1');
    check('no errors while the intro played to the end', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }
  {
    const { context, page, errors } = await open();
    await page.goto(url);
    await page.waitForSelector('[data-screen="intro"]');
    await sleep(400);
    await page.touchscreen.tap(120, 300);
    await visible(page, 'menu');
    await sleep(600);
    check('a tap anywhere skips the intro', (await screenState(page)).top === 'menu');
    // The same tap must not also press the menu button that has just appeared under the finger.
    check('one tap during the intro does exactly one thing: no menu screen opens behind it',
      (await screenState(page)).top === 'menu' && (await screenState(page)).screens.length === 1,
      (await screenState(page)).top);
    check('a tap-skip records that the intro has been seen', (await screenState(page)).saved === '1');
    check('no errors on tap-skip', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---- repeated taps, fast navigation and interrupted fades ----
  {
    const { context, page, errors } = await open({ seen: true });
    await page.goto(url);
    await visible(page, 'menu');
    // A saved game from before, so Play goes straight to the race setup without the tutorial offer.
    await seedSave(page, { tutorialDone: true, coins: 1500 });
    await page.reload();
    await visible(page, 'menu');
    check('a valid saved game loads without a warning', (await screenState(page)).modal === null, (await screenState(page)).modal ?? '');
    const tapAt = (id) => page.evaluate((i) => {
      const b = document.querySelector(`[data-id="${i}"]:not(:disabled)`);
      if (!b) return false;
      const r = b.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const t = document.elementFromPoint(x, y);
      b.click();
      return b.contains(t);
    }, id);
    const covered = [];
    covered.push(await tapAt('career'));
    await sleep(60);
    covered.push(await tapAt('career'));
    await visible(page, 'career');
    await sleep(400);
    let state = await screenState(page);
    check('a double tap opens the next screen once, fully visible', state.top === 'career' && state.screens.length === 1 && state.opacity === 1, JSON.stringify(covered));
    // Back twice in a row: career -> menu, and the second Back has nothing to leave (browser: does nothing).
    await page.keyboard.press('Escape');
    await sleep(40);
    await page.keyboard.press('Escape');
    await visible(page, 'menu');
    await sleep(400);
    state = await screenState(page);
    check('two quick Back presses leave one visible menu with no stale fade', state.top === 'menu' && state.screens.length === 1 && state.opacity === 1 && !/leaving|entering/.test(state.topClasses), state.topClasses);
    // Every menu entry in turn, each one checked for full visibility after its fade.
    let allVisible = true;
    let detail = '';
    for (const [id, screen] of [['howto', 'howto'], ['settings', 'settings'], ['career', 'career'], ['garage', 'garage']]) {
      await tapAt(id);
      await visible(page, screen);
      await sleep(450);
      state = await screenState(page);
      if (state.top !== screen || state.screens.length !== 1 || state.opacity !== 1 || /leaving|entering/.test(state.topClasses)) {
        allVisible = false;
        detail += `${id}: ${JSON.stringify(state.screens)}; `;
      }
      await page.keyboard.press('Escape');
      await visible(page, 'menu');
      await sleep(300);
    }
    check('every menu screen opens and closes fully visible', allVisible, detail);
    await page.screenshot({ path: path.join(output, 'menu-seen.png') });
    check('no errors during rapid navigation', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---- the race start: the countdown must be readable on a slow device ----
  {
    const { context, page, errors } = await open({ seen: true });
    await page.goto(url);
    await visible(page, 'menu');
    await seedSave(page, { tutorialDone: true, coins: 1500, settings: { quality: 'low' }, quickRace: { trackId: 'harbor', difficulty: 'easy', laps: 1 } });
    await page.reload();
    await visible(page, 'menu');
    const tap = (id) => page.evaluate((i) => document.querySelector(`[data-id="${i}"]`)?.click(), id);
    await tap('play');
    await visible(page, 'play');
    await sleep(500);
    await tap('start');
    // The loading screen shows real progress, then the race screen appears.
    await page.waitForSelector('[data-screen="loading"]', { timeout: 60_000 });
    const loading = await page.evaluate(() => {
      const status = document.querySelector('.loading-status');
      const percent = document.querySelector('.loading-percent');
      return { screen: 'loading', statusOpacity: status ? Number(getComputedStyle(status).opacity) : 0, percent: percent?.textContent ?? '', logo: !!document.querySelector('.loading-logo') };
    });
    check('the loading screen shows the logo, a status line and a percentage',
      loading.logo && loading.statusOpacity === 1 && /\d+%/.test(loading.percent), JSON.stringify(loading));
    await page.screenshot({ path: path.join(output, 'loading.png') });
    await page.waitForSelector('[data-screen="race"]', { timeout: 120_000 });
    // Every countdown sample must show a fully visible number, and the start lights must be drawn.
    const samples = [];
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const sample = await page.evaluate(() => {
        const count = document.querySelector('.count');
        const lamps = document.querySelector('.start-lamps');
        const text = count?.textContent ?? '';
        const lampsBox = lamps ? lamps.getBoundingClientRect() : { width: 0, height: 0 };
        return {
          text,
          opacity: count ? Number(getComputedStyle(count).opacity) : 0,
          font: count ? parseFloat(getComputedStyle(count).fontSize) : 0,
          lampsShown: !!lamps && getComputedStyle(lamps).display !== 'none',
          lampsWidth: Math.round(lampsBox.width),
          banner: document.querySelector('.start-banner') ? Number(getComputedStyle(document.querySelector('.start-banner')).opacity) : -1,
        };
      });
      if (sample.text) samples.push(sample);
      if (samples.some((s) => s.text === 'GO')) break;
      await sleep(120);
    }
    const numbers = samples.filter((s) => /^[123]$|^GO$/.test(s.text));
    check('the countdown is shown', numbers.length > 0, numbers.map((s) => s.text).join(','));
    check('every countdown number is fully visible and large enough to read',
      numbers.length > 0 && numbers.every((s) => s.opacity === 1 && s.font >= 40),
      JSON.stringify(numbers.map((s) => `${s.text}:${s.opacity}:${Math.round(s.font)}px`)));
    const lights = numbers.filter((s) => s.lampsShown);
    check('the start lights are drawn beside the countdown',
      lights.length > 0 && lights.every((s) => s.lampsWidth >= 20), JSON.stringify(lights.map((s) => `${s.text}:${s.lampsWidth}px`)));
    check('the branded start banner appears with the countdown', numbers.some((s) => s.banner > 0.5), JSON.stringify(numbers.map((s) => s.banner)));
    await page.screenshot({ path: path.join(output, 'race-start.png') });
    check('no errors during loading and the race start', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }

  // ---- reduced motion ----
  {
    const { context, page, errors } = await open({ reduced: true });
    await page.goto(url);
    await page.waitForSelector('[data-screen="intro"]');
    const still = await screenState(page);
    check('reduced motion: the intro is shown without a moving scrim, logo visible at once', still.top === 'intro' && await page.evaluate(() => {
      const logo = document.querySelector('.intro-logo');
      return Number(getComputedStyle(logo).opacity) === 1 && logo.getAnimations().every((a) => a.effect.getTiming().duration <= 1);
    }));
    await page.screenshot({ path: path.join(output, 'intro-reduced.png') });
    await (await page.waitForSelector('[data-id="intro-skip"]')).click();
    await visible(page, 'menu');
    let state = await screenState(page);
    check('reduced motion: skipping shows the menu at once, fully visible', state.top === 'menu' && state.opacity === 1 && !/leaving|entering/.test(state.topClasses), state.topClasses);
    await (await page.waitForSelector('[data-id="howto"]')).click();
    state = await screenState(page);
    check('reduced motion: screen changes have no fade', state.top === 'howto' && state.opacity === 1 && !/leaving|entering/.test(state.topClasses), state.topClasses);
    await page.keyboard.press('Escape');
    state = await screenState(page);
    check('reduced motion: going back is immediate and visible', state.top === 'menu' && state.opacity === 1 && !/leaving|entering/.test(state.topClasses), state.topClasses);
    await page.screenshot({ path: path.join(output, 'menu-reduced.png') });
    check('reduced motion: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await context.close();
  }
} catch (error) {
  console.error(error);
  check('the run completed', false, error.message.split('\n')[0]);
} finally {
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ results }, null, 2));
  await browser.close();
  await server.close();
  console.log(`${results.filter((r) => r.ok).length}/${results.length} presentation checks passed`);
  process.exit(failed ? 1 : 0);
}
