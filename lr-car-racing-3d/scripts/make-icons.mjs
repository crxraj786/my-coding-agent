// Builds the Android launcher icons and launch images from assets/logo-source.jpg.
// Run `npm run icons` after changing the logo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets', 'logo-source.jpg');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
// Matches app_background in android/app/src/main/res/values/colors.xml.
const BACKGROUND = '#05070c';

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// Landscape launch image sizes used by the Capacitor template; portrait swaps them.
const SPLASH = { mdpi: [480, 320], hdpi: [800, 480], xhdpi: [1280, 720], xxhdpi: [1600, 960], xxxhdpi: [1920, 1280] };

const svg = (size, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`);

/** The logo at `size`, cut out with an SVG shape used as its alpha mask. */
function masked(size, shape) {
  return sharp(source).resize(size, size).ensureAlpha()
    .composite([{ input: svg(size, shape), blend: 'dest-in' }]).png().toBuffer();
}

/** The logo with a soft outer edge, so it sits on the dark background without a hard frame. */
function feathered(size) {
  const inset = size * 0.04;
  return masked(size, `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${inset / 2}"/></filter>`
    + `<rect x="${inset}" y="${inset}" width="${size - inset * 2}" height="${size - inset * 2}" rx="${size * 0.12}" fill="#fff" filter="url(#b)"/>`);
}

/** Android reads WebP drawables, at a fraction of the size of PNG. */
async function write(image, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A PNG of the same name (from the Capacitor template) would be a duplicate resource.
  fs.rmSync(file.replace(/webp$/, 'png'), { force: true });
  await image.webp({ quality: 90, alphaQuality: 100 }).toFile(file);
}

async function centred(width, height, logoSize, background, file) {
  await write(sharp({ create: { width, height, channels: 4, background } })
    .composite([{ input: await feathered(logoSize), gravity: 'centre' }]), file);
}

for (const [density, scale] of Object.entries(DENSITIES)) {
  const folder = path.join(res, `mipmap-${density}`);
  // Icons for Android 7: a rounded square and a circle.
  const legacy = Math.round(48 * scale);
  await write(sharp(await masked(legacy, `<rect width="${legacy}" height="${legacy}" rx="${legacy * 0.18}"/>`)), path.join(folder, 'ic_launcher.webp'));
  await write(sharp(await masked(legacy, `<circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}"/>`)), path.join(folder, 'ic_launcher_round.webp'));
  // Adaptive icon layer: 108dp canvas whose central 72dp is visible.
  const canvas = Math.round(108 * scale);
  await centred(canvas, canvas, Math.round(72 * scale), { r: 0, g: 0, b: 0, alpha: 0 }, path.join(folder, 'ic_launcher_foreground.webp'));

  const [long, short] = SPLASH[density];
  await centred(long, short, Math.round(short * 0.62), BACKGROUND, path.join(res, `drawable-land-${density}`, 'splash.webp'));
  await centred(short, long, Math.round(short * 0.62), BACKGROUND, path.join(res, `drawable-port-${density}`, 'splash.webp'));
}
await centred(480, 320, 200, BACKGROUND, path.join(res, 'drawable', 'splash.webp'));

fs.writeFileSync(path.join(res, 'values', 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BACKGROUND.toUpperCase()}</color>\n</resources>\n`);
// The template's vector placeholders are not referenced by the adaptive icon.
for (const unused of ['drawable/ic_launcher_background.xml', 'drawable-v24/ic_launcher_foreground.xml']) {
  fs.rmSync(path.join(res, unused), { force: true });
}

// Store listing icon.
await sharp(source).resize(512, 512).png().toFile(path.join(root, 'assets', 'store-icon-512.png'));
console.log('Icons and launch images written.');
