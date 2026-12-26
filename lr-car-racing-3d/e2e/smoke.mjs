// End-to-end checks of the built game in headless Chrome: `npm run e2e`.
// `node e2e/smoke.mjs race,tutorial` runs only the named sections.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'e2e', 'output');
fs.mkdirSync(output, { recursive: true });

const server = await preview({ root, build: { outDir: 'dist-e2e' }, preview: { port: 4173, host: '127.0.0.1' }, logLevel: 'warn' });
const url = server.resolvedUrls.local[0];
const browser = await launchBrowser();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.setDefaultTimeout(90_000);

const only = process.argv[2]?.split(',');
const runs = (section) => !only || only.includes(section);
const results = [];
const performanceRows = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => page.screenshot({ path: path.join(output, `${name}.png`) });
const screen = (id) => page.waitForSelector(`[data-screen="${id}"]`);
const tap = async (id) => {
  const element = await page.waitForSelector(`[data-id="${id}"]:not(:disabled)`);
  await element.click();
  await sleep(60);
};
const evaluate = (fn, ...args) => page.evaluate(fn, ...args);
const saveData = () => evaluate(() => structuredClone(window.__lr.save.data));
const race = () => evaluate(() => {
  const s = window.__lr.session();
  if (!s) return null;
  const car = s.sim.player;
  const racer = s.sim.director.racers[s.sim.playerIndex];
  return {
    phase: s.sim.director.phase, time: s.sim.director.time, speed: car.speed, laps: racer.tracker.laps, paused: s.paused,
    input: window.__lr.app.input.read(), position: racer.position, racers: s.sim.vehicles.length, x: car.x, z: car.z,
  };
});
const waitPhase = (phase) => page.waitForFunction((p) => window.__lr.session()?.sim.director.phase === p, {}, phase);
const center = async (selector) => {
  const box = await (await page.waitForSelector(selector)).boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};

/** Runs the simulation ahead with the AI at the wheel, stopping short of the line. */
const fastForward = () => evaluate(() => {
  const s = window.__lr.session();
  const sim = s.sim;
  const tracker = sim.director.racers[sim.playerIndex].tracker;
  const goal = s.config.laps * sim.track.length - 30;
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  sim.autopilot = true;
  for (let i = 0; i < 120 * 900 && tracker.total < goal; i++) sim.step(input);
});

const recordPerformance = async (label) => {
  const row = await evaluate(() => {
    const info = window.__lr.renderer.gl.info;
    return { calls: info.render.calls, triangles: info.render.triangles, textures: info.memory.textures, geometries: info.memory.geometries };
  });
  performanceRows.push({ label, ...row });
};

try {
  // ---- boot and first run ----
  await page.goto(url);
  await screen('menu');
  await page.waitForSelector('#splash', { hidden: true });
  check('boots to the main menu', true);
  await sleep(1500);
  await shot('01-menu');

  if (runs('race')) {
  await tap('play');
  check('first run offers the tutorial', !!(await page.$('.dialog')));
  await page.keyboard.press('Escape');
  await sleep(200);
  check('back closes the dialog and stays on the menu', !(await page.$('.dialog')) && !!(await page.$('[data-screen="menu"]')));
  await sleep(350);
  await tap('play');
  await tap('cancel');
  await screen('play');
  await shot('02-quick-play');

  // ---- quick race ----
  await (await page.$('[aria-label="Fewer laps"]')).click();
  await sleep(350);
  await (await page.$('[aria-label="Fewer laps"]')).click();
  // Count frames that would be shown with a cleared (black) canvas.
  await evaluate(() => {
    const gl = window.__lr.renderer.gl;
    let cleared = false;
    window.__canvas = { blank: 0, resizes: 0 };
    const setSize = gl.setSize.bind(gl);
    gl.setSize = (...args) => {
      cleared = true;
      window.__canvas.resizes++;
      setSize(...args);
    };
    const render = gl.render.bind(gl);
    gl.render = (...args) => {
      cleared = false;
      render(...args);
    };
    const watch = () => {
      if (cleared) window.__canvas.blank++;
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await tap('start');
  await screen('race');
  await sleep(700);
  await shot('03-countdown');
  const grid = await race();
  check('grid has the player and five rivals', grid.racers === 6, `${grid.racers}`);
  check('input does not move the car during the countdown', grid.phase !== 'countdown' || grid.speed === 0);
  await waitPhase('racing');

  // Touch: hold the accelerator, then lift.
  const [gx, gy] = await center('[data-control="gas"]');
  const finger = await page.touchscreen.touchStart(gx, gy);
  await page.waitForFunction(() => window.__lr.session().sim.player.speed > 6);
  const held = await race();
  check('touch accelerator drives the car', held.input.throttle === 1 && held.speed > 6, `${(held.speed * 3.6).toFixed(0)} km/h`);
  await shot('04-racing');
  await recordPerformance('harbor race');
  await finger.end();
  await sleep(200);
  check('lifting the finger releases the accelerator', (await race()).input.throttle === 0);

  // Touch: two fingers at once (steer and accelerate).
  const [lx, ly] = await center('[data-control="left"]');
  const one = await page.touchscreen.touchStart(gx, gy);
  const two = await page.touchscreen.touchStart(lx, ly);
  await sleep(150);
  const both = await race();
  check('steering and accelerator work together', both.input.throttle === 1 && both.input.steer === -1);
  await two.end();
  await one.end();
  await sleep(150);
  check('both controls release', (await race()).input.throttle === 0 && (await race()).input.steer === 0);

  // Touch: every other pedal and arrow presses and releases.
  for (const [control, key, value] of [['right', 'steer', 1], ['brake', 'brake', 1], ['drift', 'handbrake', true], ['nitro', 'nitro', true]]) {
    const [cx, cy] = await center(`[data-control="${control}"]`);
    const touch = await page.touchscreen.touchStart(cx, cy);
    await sleep(150);
    const down = (await race()).input[key];
    await touch.end();
    await sleep(150);
    const up = (await race()).input[key];
    check(`touch ${control} presses and releases`, down === value && !up, `${down} -> ${up}`);
  }
  await tap('reset');
  check('the reset button puts the car back on the road',
    await evaluate(() => window.__lr.session().sim.isGhost(window.__lr.session().sim.playerIndex)));

  await page.keyboard.down('ArrowRight');
  await sleep(120);
  check('keyboard steering works', (await race()).input.steer === 1);
  await page.keyboard.up('ArrowRight');

  // ---- pause ----
  await page.keyboard.down('ArrowUp');
  await tap('pause');
  await screen('pause');
  const paused = await race();
  await sleep(600);
  const later = await race();
  check('pause freezes the race', later.time === paused.time && later.x === paused.x && later.paused);
  check('pause releases held input', later.input.throttle === 0 && later.input.steer === 0);
  await page.keyboard.up('ArrowUp');
  await shot('05-pause');
  await page.keyboard.press('Escape');
  await screen('race');
  await page.waitForFunction((t) => window.__lr.session().sim.director.time > t, {}, later.time);
  check('back resumes the race', true);

  // ---- focus loss ----
  const setHidden = (hidden) => evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await setHidden(true);
  await setHidden(false);
  await screen('pause');
  check('losing focus pauses the race', (await race()).paused);
  await tap('resume');

  // ---- graphics context loss (Android reclaims it in the background) ----
  const skyline = async () => {
    const { data, info } = await sharp(await page.screenshot({ clip: { x: 250, y: 60, width: 340, height: 120 } }))
      .raw().toBuffer({ resolveWithObject: true });
    let sum = 0;
    for (let i = 0; i < data.length; i += info.channels) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / info.channels) / 3;
  };
  const before = await skyline();
  await evaluate(() => {
    window.__context = window.__lr.renderer.gl.getContext().getExtension('WEBGL_lose_context');
    window.__context.loseContext();
  });
  await screen('pause');
  await sleep(300);
  await evaluate(() => window.__context.restoreContext());
  await page.waitForFunction(() => !window.__lr.renderer.contextLost);
  await tap('resume');
  await sleep(1500);
  const after = await skyline();
  check('the race pauses and redraws after a lost graphics context', after > before * 0.5, `brightness ${before.toFixed(0)} -> ${after.toFixed(0)}`);
  await shot('05b-restored');

  // ---- restart ----
  await tap('pause');
  await tap('restart');
  await tap('confirm');
  await screen('race');
  const restarted = await race();
  check('restart returns to the countdown', restarted.phase === 'countdown' && restarted.time === 0 && !restarted.paused);
  await waitPhase('racing');

  const canvas = await evaluate(() => window.__canvas);
  check('resolution changes never leave a blank frame', canvas.resizes > 0 && canvas.blank === 0, `${canvas.resizes} resizes, ${canvas.blank} blank`);

  // ---- finish and rewards ----
  const coinsBefore = (await saveData()).coins;
  await fastForward();
  await screen('results');
  const paid = await saveData();
  check('finishing shows results', true);
  check('the finished race pays coins', paid.coins > coinsBefore, `+${paid.coins - coinsBefore}`);
  check('the best lap is saved', typeof paid.bestLaps.harbor === 'number', `${paid.bestLaps.harbor?.toFixed(2)} s`);
  await sleep(1200);
  await shot('06-results');
  await tap('retry');
  await screen('race');
  check('retry does not pay again', (await saveData()).coins === paid.coins);
  await tap('pause');
  await tap('quit');
  await tap('confirm');
  await screen('menu');
  check('quitting an unfinished race pays nothing', (await saveData()).coins === paid.coins);

  }

  // ---- persistence and corrupt saves ----
  if (runs('persistence')) {
  const before = (await saveData()).coins;
  await page.reload();
  await screen('menu');
  check('progress survives a restart', (await saveData()).coins === before, `${before} coins`);
  await evaluate(() => localStorage.setItem('lr.save', '{"damaged":'));
  await page.reload();
  await screen('menu');
  await page.waitForSelector('.dialog');
  const notice = await page.$eval('.dialog', (d) => d.textContent);
  check('a damaged save restores the backup with a notice', /backup/i.test(notice) && (await saveData()).coins > 0);
  await tap('confirm');

  }

  // ---- garage ----
  if (runs('garage')) {
  await evaluate(() => window.__lr.save.update((d) => (d.coins = 0)));
  await tap('garage');
  await screen('garage');
  await sleep(1200);
  await shot('07-garage');
  await recordPerformance('garage');
  await tap('tab-upgrades');
  await tap('upgrade-engine');
  await sleep(200);
  const toast = await page.$eval('#toast', (t) => t.textContent);
  check('an unaffordable upgrade shows the shortfall', /need 600 more/.test(toast) && (await saveData()).cars.ember.upgrades.engine === 0, toast);
  await evaluate(() => window.__lr.save.update((d) => (d.coins = 10000)));
  await tap('tab-stats');
  await tap('tab-upgrades');
  await tap('upgrade-engine');
  await shot('08-upgrade-confirm');
  await tap('confirm');
  await sleep(200);
  let data = await saveData();
  check('an upgrade is charged once and applied', data.cars.ember.upgrades.engine === 1 && data.coins === 9400, `${data.coins}`);
  await tap('tab-paint');
  await tap('paint-emerald');
  await sleep(500);
  data = await saveData();
  check('previewing paint costs nothing', data.coins === 9400 && data.cars.ember.paint === 'crimson');
  await shot('09-paint-preview');
  // Test-phase unlock: every cosmetic is already owned, so applying it is a plain fit with no charge.
  await tap('apply');
  await sleep(300);
  data = await saveData();
  check('an owned paint is fitted without a charge', data.cars.ember.paint === 'emerald' && data.coins === 9400, `${data.coins}`);
  await tap('car-shrike');
  check('every car is already owned, so none is offered for purchase', !(await page.$('[data-id="buy-car"]')) && data.selectedCar === 'ember');
  await tap('back');
  await screen('menu');

  }

  // ---- settings ----
  if (runs('settings')) {
  await tap('settings');
  await tap('set-mirrorControls');
  await tap('set-quality-low');
  await shot('10-settings');
  await page.reload();
  await screen('menu');
  const saved = await saveData();
  check('settings persist', saved.settings.mirrorControls === true && saved.settings.quality === 'low');

  }

  // ---- career ----
  if (runs('career')) {
  await tap('career');
  await screen('career');
  await shot('11-career');
  // Test-phase unlock: every event is open from the start. (The locked order is covered by tests/locks-and-saves.test.ts.)
  check('every career event is open (test-phase unlock)', !(await page.$('[data-id="event-r2"]:disabled')) && !(await page.$('[data-id="event-a3"]:disabled')));
  await tap('event-r1');
  await shot('12-event');
  await tap('start');
  await screen('race');
  const career = await race();
  check('career event uses its own grid', career.racers === 4, `${career.racers}`);
  check('mirrored controls apply', !!(await page.$('.controls.mirrored')));
  await waitPhase('racing');
  await sleep(600);
  await shot('13-career-race');
  await fastForward();
  await screen('results');
  const saved = await saveData();
  check('a career result records stars', saved.career.r1?.stars >= 1, `${saved.career.r1?.stars} stars`);
  await shot('14-career-results');
  await tap('menu');
  await screen('career');
  check('the next event unlocks', !(await page.$('[data-id="event-r2"]:disabled')));
  await tap('back');

  }

  // ---- every track, time trial and free drive ----
  if (runs('tracks')) {
  for (const [track, mode] of [['coast', 'timetrial'], ['dunes', 'free'], ['frost', 'circuit'], ['frontier', 'circuit'], ['airport', 'timetrial']]) {
    await evaluate((config) => window.__lr.app.startRace(config), {
      kind: 'quick', mode, trackId: track, laps: 1, difficulty: 'normal', opponents: mode === 'circuit' ? 5 : 0,
    });
    await screen('race');
    await waitPhase('racing');
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => window.__lr.session().sim.player.speed > 12);
    await shot(`15-${track}-${mode}`);
    await recordPerformance(`${track} ${mode}`);
    await page.keyboard.up('ArrowUp');
    if (mode === 'timetrial') {
      await fastForward();
      await screen('results');
      check('time trial finishes with medal targets', !!(await page.$('.standings')));
      await shot('16-timetrial-results');
      await tap('menu');
    } else {
      await tap('pause');
      await tap('quit');
      await tap('confirm');
    }
    await screen('menu');
  }
  check('all tracks load and drive', true);

  }

  // ---- tutorial ----
  if (runs('tutorial')) {
  await tap('howto');
  await shot('17-how-to-play');
  await tap('tutorial');
  await screen('race');
  await waitPhase('racing');
  // Every practical step, completed by doing it.
  const step = () => page.$eval('.tutorial h2', (e) => Number(e.textContent.split('/')[0]));
  const reached = (n) => page.waitForFunction((v) => Number(document.querySelector('.tutorial h2')?.textContent.split('/')[0]) >= v, {}, n);
  const faster = (kmh) => page.waitForFunction((v) => window.__lr.session().sim.player.speed * 3.6 > v, {}, kmh);
  const keys = async (held, until) => {
    for (const key of held) await page.keyboard.down(key);
    try {
      await until();
    } finally {
      for (const key of held) await page.keyboard.up(key);
    }
  };
  const recover = async () => {
    await page.keyboard.press('KeyR');
    await sleep(400);
  };

  await keys(['ArrowUp'], () => reached(2));
  check('tutorial: accelerating completes step 1', true);
  await recover();
  await keys(['ArrowUp'], async () => {
    await faster(25);
    await keys(['ArrowLeft'], () => page.waitForFunction(() => parseFloat(document.querySelector('.tutorial .progress span').style.width) >= 50));
    await keys(['ArrowRight'], () => reached(3));
  });
  check('tutorial: steering completes step 2', true);
  await recover();
  await keys(['ArrowUp'], () => faster(55));
  await keys(['ArrowDown'], () => reached(4));
  check('tutorial: braking completes step 3', true);
  await recover();
  await keys(['ArrowUp', 'ShiftLeft'], () => reached(5));
  check('tutorial: nitro completes step 4', true);
  let drifts = 0;
  for (; drifts < 12 && (await step()) < 6; drifts++) {
    await recover();
    await keys(['ArrowUp'], () => faster(60));
    await keys(['ArrowUp', 'Space', drifts % 2 ? 'ArrowRight' : 'ArrowLeft'], () => sleep(2600));
    await sleep(1500);
  }
  check('tutorial: drifting completes step 5', (await step()) >= 6, `${drifts} attempts`);
  await shot('18-tutorial');
  await sleep(350);
  await tap('tutorial-next');
  await tap('tutorial-finish');
  await screen('menu');
  check('finishing the tutorial returns to the menu', (await saveData()).tutorialDone);

  }

  // ---- settings during a race, a graphics change and turning the phone ----
  if (runs('extras')) {
  await evaluate(() => window.__lr.save.update((d) => { d.tutorialDone = true; d.settings.quality = 'medium'; d.settings.mirrorControls = false; }));
  await page.reload();
  await screen('menu');
  await evaluate((config) => window.__lr.app.startRace(config), { kind: 'quick', mode: 'circuit', trackId: 'harbor', laps: 1, difficulty: 'normal', opponents: 5 });
  await screen('race');
  await waitPhase('racing');
  await tap('pause');
  await tap('settings');
  await screen('settings');
  await tap('set-mirrorControls');
  await tap('set-quality-low');
  await tap('back');
  await screen('pause');
  await tap('resume');
  check('a setting changed during a race applies at once', !!(await page.$('.controls.mirrored')) && !(await race()).paused);
  await tap('pause');
  await tap('restart');
  await tap('confirm');
  await page.waitForFunction(() => window.__lr.renderer.profile.tier === 'low' && window.__lr.session()?.sim.director.phase === 'countdown' && !window.__lr.session().paused);
  check('a graphics change applies when the race restarts', true);
  await screen('race');
  await waitPhase('racing');
  const hintShown = () => page.$eval('#rotate', (e) => getComputedStyle(e).display !== 'none');
  const size = page.viewport();
  await page.setViewport({ ...size, width: size.height, height: size.width, isLandscape: false });
  await page.waitForFunction(() => window.__lr.session().paused);
  check('turning the phone upright pauses and asks to turn back', await hintShown());
  await page.setViewport(size);
  await sleep(300);
  check('turning it back removes the notice and keeps the race paused', !(await hintShown()) && (await race()).paused);
  await tap('quit');
  await tap('confirm');
  await screen('menu');

  }

  const log = await evaluate(() => window.__lr.diagnostics.report().log.filter((e) => e.type === 'error'));
  check('no errors were logged', errors.length === 0 && log.length === 0, [...errors, ...log.map((e) => e.detail)].slice(0, 3).join(' | '));
} catch (error) {
  console.error(error);
  check('the run completed', false, error.message.split('\n')[0]);
  await shot('failure').catch(() => {});
  console.log('page errors:', errors.slice(0, 5));
} finally {
  const timing = await evaluate(() => window.__lr.diagnostics.report()).catch(() => null);
  if (timing) console.log(`software-rendered frame times: p50 ${timing.p50} ms, p95 ${timing.p95} ms; heap ${timing.heapMB} MB`);
  console.table(performanceRows);
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ results, performance: performanceRows, errors }, null, 2));
  await browser.close();
  await server.close();
  console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
