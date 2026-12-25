// Builds the delivery package the 15-car PRD asks for, from the game's own models:
//   * one GLB per car (shaded) and one GLB per hologram, both from the same geometry
//   * the seven required reference views plus a detail close-up, for every car
//   * a hologram preview image per car
//   * a screen recording of car selection, the 360 degree preview and the hologram toggle
//   * an asset inventory with measured sizes, triangle counts and timings
//
// Usage: node e2e/showroom-assets.mjs            (writes docs/15-car-upgrade/)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';
import { launchBrowser } from './browser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs', '15-car-upgrade');
const modelsDir = path.join(outDir, 'models');
const hologramDir = path.join(outDir, 'holograms');
const referenceDir = path.join(outDir, 'reference');
const framesDir = path.join(root, 'e2e', 'output', 'recording-frames');
for (const dir of [outDir, modelsDir, hologramDir, referenceDir, framesDir]) fs.mkdirSync(dir, { recursive: true });

const VIEWS = [
  ['front', 'front'],
  ['rear', 'rear'],
  ['left', 'left'],
  ['right', 'right'],
  ['top', 'top'],
  ['front34', 'front-three-quarter'],
  ['rear34', 'rear-three-quarter'],
  ['detail', 'detail'],
];

// The GLB phase needs Vite's module resolution so the page can import three's own
// GLTFExporter (its bare `three` imports are resolved by the dev server). The other
// phases use the built e2e bundle, which is what the tests run against.
const PHASE = process.env.PHASE ?? 'all';
const wantReferences = PHASE === 'all' || PHASE === 'reference';
const wantInventory = PHASE === 'all' || PHASE === 'inventory';
/**
 * Optional comma-separated asset ids, so a corrected car can be re-shot on its own.
 * Accepts either form, `car_gr_supra` or `gr_supra`.
 */
const plain = (id) => id.trim().replace(/^car[-_]/, '');
const ONLY = (process.env.CARS ?? '').split(',').map(plain).filter(Boolean);
const wanted = (id) => ONLY.length === 0 || ONLY.includes(plain(id));
const wantGlb = PHASE === 'all' || PHASE === 'glb';
const wantRecording = PHASE === 'all' || PHASE === 'recording';
const useDevServer = PHASE === 'glb';
const server = useDevServer
  ? await createServer({ root, server: { port: 4211, host: '127.0.0.1' }, logLevel: 'warn' })
  : await preview({ root, build: { outDir: 'dist-e2e' }, preview: { port: 4210, host: '127.0.0.1' }, logLevel: 'warn' });
if (useDevServer) await server.listen();
const browser = await launchBrowser();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = useDevServer ? server.resolvedUrls.local[0] : server.resolvedUrls.local[0];

/** Opens the game, goes to the showroom and hides the interface, so shots show only the car. */
async function openShowroom(width, height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, isMobile: true, hasTouch: true, isLandscape: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-screen="menu"]', { timeout: 60000 });
  await page.evaluate(() => window.__lr.app.openShowroom());
  await page.waitForSelector('[data-screen="collection"]', { timeout: 30000 });
  await sleep(1200);
  return { context, page, errors };
}

const inventoryPath = path.join(outDir, 'asset-inventory.json');
const inventory = fs.existsSync(inventoryPath)
  ? JSON.parse(fs.readFileSync(inventoryPath, 'utf8'))
  : { generated: new Date().toISOString(), viewSize: '800x450', cars: [] };
inventory.generated = new Date().toISOString();

// ---------------------------------------------------------------- reference views
if (wantReferences) {
  const { context, page, errors } = await openShowroom(800, 450);
  // Hide every panel: the reference images must show the same complete vehicle, unobstructed.
  await page.evaluate(() => {
    document.getElementById('ui').style.display = 'none';
    window.__lr.app.carShowroom.setFraming(0.5, 0.5, 1);
  });
  await sleep(400);
  const ids = await page.evaluate(() => [...document.querySelectorAll('.collection-item')].map((b) => b.dataset.id.replace('car-', '')));
  console.log(`reference views for ${ids.length} cars`);
  for (const id of ids.filter(wanted)) {
    const carDir = path.join(referenceDir, id);
    fs.mkdirSync(carDir, { recursive: true });
    const started = Date.now();
    await page.evaluate((carId) => {
      const app = window.__lr.app;
      app.carShowroom.setCar(carId, 0, false, true);
    }, id);
    await sleep(500);
    for (const [view, file] of VIEWS) {
      await page.evaluate((v) => window.__lr.app.carShowroom.setAngle(v), view);
      // Let the eased camera reach the requested angle before the shot is taken.
      await sleep(900);
      await page.screenshot({ path: path.join(carDir, `${file}.png`) });
    }
    // The hologram of the same car, from the same front three-quarter view.
    await page.evaluate(() => {
      const room = window.__lr.app.carShowroom;
      room.setAngle('front34');
      room.showHologram(true);
    });
    await sleep(1200);
    await page.screenshot({ path: path.join(hologramDir, `${id}.png`) });
    await page.evaluate(() => window.__lr.app.carShowroom.showHologram(false));
    await sleep(200);
    const stats = await page.evaluate(() => {
      const model = window.__lr.app.carShowroom.model;
      let meshes = 0, tris = 0;
      model.root.traverse((o) => {
        if (!o.isMesh) return;
        meshes++;
        const g = o.geometry;
        tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
      });
      return { meshes, tris: Math.round(tris), length: +model.length.toFixed(3), wheels: model.wheels.length };
    });
    const views = fs.readdirSync(carDir).filter((f) => f.endsWith('.png'));
    const bytes = views.reduce((sum, f) => sum + fs.statSync(path.join(carDir, f)).size, 0);
    inventory.cars.push({
      id, ...stats, referenceViews: views.length, referenceBytes: bytes,
      hologramPng: fs.statSync(path.join(hologramDir, `${id}.png`)).size,
      buildAndCaptureMs: Date.now() - started,
    });
    console.log(`  ${id}: ${views.length} views, ${stats.tris} triangles, ${Date.now() - started} ms`);
    if (ONLY.length) {
      const existing = inventory.cars.findIndex((c) => c.id === id);
      if (existing >= 0) inventory.cars.splice(existing, 1);
    }
  }
  if (errors.length) console.log('PAGE ERRORS during reference capture:', errors.slice(0, 4));
  await context.close();
}

// ---------------------------------------------------------------- measured inventory
if (wantInventory) {
  const { context, page, errors } = await openShowroom(800, 450);
  const ids = await page.evaluate(() => [...document.querySelectorAll('.collection-item')].map((b) => b.dataset.id.replace('car-', '')));
  console.log(`measuring ${ids.length} cars`);
  for (const id of ids.filter(wanted)) {
    const stats = await page.evaluate(async (carId) => {
      const room = window.__lr.app.carShowroom;
      // Select the car the way a player does, so the details panel follows too.
      document.querySelector(`.collection-item[data-id="car-${carId}"]`).click();
      for (let i = 0; i < 60 && (room.currentId !== carId || room.pending); i++) await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setTimeout(r, 400));
      const model = room.model;
      let meshes = 0, tris = 0; const materials = new Set(), roles = new Map();
      model.root.traverse((o) => {
        if (!o.isMesh) return;
        meshes++;
        const g = o.geometry;
        tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          materials.add(m.type);
          const key = [m.color?.getHexString?.() ?? '', m.roughness, m.metalness, m.emissiveIntensity ?? 0].join('/');
          if (!roles.has(key)) roles.set(key, { type: m.type, colour: '#' + (m.color?.getHexString?.() ?? ''), roughness: m.roughness, metalness: m.metalness, emissive: (m.emissive?.getHex?.() ?? 0) !== 0, emissiveIntensity: m.emissiveIntensity ?? 0, meshes: 0 });
          roles.get(key).meshes++;
        }
      });
      const d = model.dimensions;
      return {
        meshes, tris: Math.round(tris), materialTypes: [...materials], materialRoles: [...roles.values()],
        emissiveMaterials: [...roles.values()].filter((r) => r.emissive).length, wheels: model.wheels.length,
        length: d.length, width: d.width, height: d.height, wheelbase: d.wheelbase,
        generation: document.querySelector('.collection-generation')?.textContent ?? '',
        name: document.querySelector('.collection-title')?.textContent ?? '',
        maker: document.querySelector('.collection-maker')?.textContent ?? '',
        panelId: room.currentId,
      };
    }, id);
    let entry = inventory.cars.find((c) => c.id === id);
    if (!entry) { entry = { id }; inventory.cars.push(entry); }
    const carDir = path.join(referenceDir, id);
    const views = fs.existsSync(carDir) ? fs.readdirSync(carDir).filter((f) => f.endsWith('.png')) : [];
    Object.assign(entry, stats, {
      referenceViews: views.length,
      referenceBytes: views.reduce((sum, f) => sum + fs.statSync(path.join(carDir, f)).size, 0),
      referenceFiles: views.sort(),
      hologramPng: fs.existsSync(path.join(hologramDir, `${id}.png`)) ? fs.statSync(path.join(hologramDir, `${id}.png`)).size : null,
      modelGlbBytes: fs.existsSync(path.join(modelsDir, `${id}.glb`)) ? fs.statSync(path.join(modelsDir, `${id}.glb`)).size : entry.modelGlbBytes ?? null,
      hologramGlbBytes: fs.existsSync(path.join(hologramDir, `${id}_hologram.glb`)) ? fs.statSync(path.join(hologramDir, `${id}_hologram.glb`)).size : entry.hologramGlbBytes ?? null,
      modelFile: `models/${id}.glb`,
      hologramFile: `holograms/${id}_hologram.glb`,
    });
    console.log(`  ${id}: ${stats.name} — ${stats.tris} tris, ${views.length} views, ${entry.modelGlbBytes} B glb, ${stats.materialRoles.length} materials (${stats.emissiveMaterials} emissive)`);
    if (stats.panelId !== id) console.log(`  !! ${id}: panel shows ${stats.panelId}`);
  }
  if (errors.length) console.log('PAGE ERRORS during measurement:', errors.slice(0, 3));
  await context.close();
}

// ---------------------------------------------------------------- GLB export
if (wantGlb) {
  const { context, page, errors } = await openShowroom(640, 360);
  await page.evaluate(() => { document.getElementById('ui').style.display = 'none'; });
  // Import three's own GLTF exporter in the page. The dev server resolves its imports.
  const hasExporter = await page.evaluate(async () => {
    try {
      const module = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
      window.__GLTFExporter = module.GLTFExporter;
      return typeof window.__GLTFExporter === 'function';
    } catch (error) {
      window.__exportError = String(error);
      return false;
    }
  });
  if (!hasExporter) console.log('  import error:', await page.evaluate(() => window.__exportError ?? 'unknown'));
  console.log('GLTFExporter available in page:', hasExporter);
  if (hasExporter) {
    // The car list comes from the screen itself, so this phase can run on its own.
    const ids = await page.evaluate(() => [...document.querySelectorAll('.collection-item')].map((b) => b.dataset.id.replace('car-', '')));
    for (const id of ids) {
      if (!inventory.cars.some((c) => c.id === id)) inventory.cars.push({ id });
    }
    for (const car of inventory.cars.filter((c) => wanted(c.id))) {
      for (const hologram of [false, true]) {
        const result = await page.evaluate(async ({ id, holo }) => {
          const app = window.__lr.app;
          const room = app.carShowroom;
          room.setCar(id, 0, holo, true);
          await new Promise((r) => setTimeout(r, 400));
          const object = holo ? room.hologram?.group : room.model?.root;
          if (!object) return { error: 'no object' };
          const exporter = new window.__GLTFExporter();
          const data = await new Promise((resolve, reject) => {
            exporter.parse(object, resolve, reject, { binary: true, onlyVisible: false });
          });
          const bytes = new Uint8Array(data);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
          return { base64: btoa(binary), bytes: bytes.length };
        }, { id: car.id, holo: hologram });
        if (result.error) { console.log('  export failed', car.id, result.error); continue; }
        const file = path.join(hologram ? hologramDir : modelsDir, hologram ? `${car.id}_hologram.glb` : `${car.id}.glb`);
        fs.writeFileSync(file, Buffer.from(result.base64, 'base64'));
        if (hologram) car.hologramGlbBytes = result.bytes;
        else car.modelGlbBytes = result.bytes;
        car.modelFile = `models/${car.id}.glb`;
        car.hologramFile = `holograms/${car.id}_hologram.glb`;
      }
      console.log(`  ${car.id}: model ${car.modelGlbBytes} B, hologram ${car.hologramGlbBytes} B`);
    }
  } else {
    console.log('  GLTFExporter could not be loaded; GLB export skipped and recorded as missing.');
    inventory.glbExport = 'unavailable';
  }
  if (errors.length) console.log('PAGE ERRORS during GLB export:', errors.slice(0, 4));
  await context.close();
}

// ---------------------------------------------------------------- screen recording
if (wantRecording) {
  const { context, page, errors } = await openShowroom(844, 390);
  let frame = 0;
  const shot = async () => { await page.screenshot({ path: path.join(framesDir, `f${String(frame++).padStart(5, '0')}.png`) }); };
  console.log('recording the showroom…');
  // 1) the collection with its interface: select several cars (cross-fade and light sweep)
  for (const index of [0, 1, 13, 14]) {
    await page.evaluate((i) => document.querySelectorAll('.collection-item')[i].click(), index);
    for (let i = 0; i < 8; i++) { await sleep(70); await shot(); }
  }
  // 2) the slow continuous 360 degree preview with the interface hidden
  await page.evaluate(() => {
    document.getElementById('ui').style.display = 'none';
    const room = window.__lr.app.carShowroom;
    room.setAngle(null);
    room.setAutoRotate(true);
    room.setCar('car_revuelto', 0, false, true);
  });
  await sleep(300);
  for (let i = 0; i < 40; i++) { await sleep(60); await shot(); }
  // 3) the required angles, in turn
  for (const view of ['front', 'left', 'rear', 'right', 'top']) {
    await page.evaluate((v) => window.__lr.app.carShowroom.setAngle(v), view);
    for (let i = 0; i < 4; i++) { await sleep(70); await shot(); }
  }
  // 4) the hologram toggle, off and on again
  await page.evaluate(() => window.__lr.app.carShowroom.setAngle(null));
  for (const on of [true, false, true]) {
    await page.evaluate((v) => window.__lr.app.carShowroom.showHologram(v), on);
    for (let i = 0; i < 8; i++) { await sleep(70); await shot(); }
  }
  console.log(`  ${frame} frames captured`);
  if (errors.length) console.log('PAGE ERRORS during recording:', errors.slice(0, 4));
  await context.close();
}

await browser.close();
await server.close();


// Assemble the recording with the ffmpeg binary that ships inside imageio-ffmpeg.
let ffmpeg = null;
if (wantRecording) {
try {
  ffmpeg = execFileSync('python3', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
} catch { ffmpeg = null; }
if (ffmpeg) {
  const target = path.join(outDir, 'showroom-recording.mp4');
  try {
    execFileSync(ffmpeg, ['-y', '-framerate', '15', '-i', path.join(framesDir, 'f%05d.png'),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', '-vf', 'scale=844:390', target], { stdio: 'pipe' });
    inventory.recording = { file: 'showroom-recording.mp4', bytes: fs.statSync(target).size, frames: fs.readdirSync(framesDir).length };
    console.log('recording written:', target, fs.statSync(target).size, 'bytes');
  } catch (error) {
    console.log('ffmpeg failed:', String(error).slice(0, 200));
    inventory.recording = { error: String(error).slice(0, 200), frames: fs.readdirSync(framesDir).length };
  }
} else {
  console.log('no ffmpeg available; the recording frames are kept in e2e/output/recording-frames');
  inventory.recording = { error: 'ffmpeg unavailable', frames: fs.readdirSync(framesDir).length };
}
}

// Summarise the inventory.
const totalGlb = inventory.cars.reduce((s, c) => s + (c.modelGlbBytes ?? 0), 0);
const totalTris = inventory.cars.reduce((s, c) => s + c.tris, 0);
inventory.totals = {
  cars: inventory.cars.length,
  referenceImages: inventory.cars.reduce((s, c) => s + c.referenceViews, 0),
  hologramImages: inventory.cars.length,
  modelGlbBytes: totalGlb,
  averageTriangles: Math.round(totalTris / Math.max(1, inventory.cars.length)),
  maxTriangles: Math.max(...inventory.cars.map((c) => c.tris)),
};
fs.writeFileSync(path.join(outDir, 'asset-inventory.json'), JSON.stringify(inventory, null, 2));
console.log('\ntotals:', JSON.stringify(inventory.totals));
process.exit(0);
