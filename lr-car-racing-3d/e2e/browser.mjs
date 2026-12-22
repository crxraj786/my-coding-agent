// Launches headless Chrome with software WebGL. Set CHROME_PATH to use an
// installed browser; otherwise the Chromium shipped on npm is used.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const GL_FLAGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** The npm Chromium ships its shared libraries as compressed tarballs. */
function unpackLibraries() {
  let root = path.dirname(createRequire(import.meta.url).resolve('@sparticuz/chromium'));
  while (!fs.existsSync(path.join(root, 'bin', 'al2023.tar.br'))) {
    if (root === path.dirname(root)) throw new Error('Chromium libraries not found');
    root = path.dirname(root);
  }
  const bin = path.join(root, 'bin');
  const dir = path.join(os.tmpdir(), 'lr-chromium-libs');
  if (!fs.existsSync(path.join(dir, 'ready'))) {
    fs.mkdirSync(dir, { recursive: true });
    for (const name of ['al2023', 'swiftshader']) {
      const tar = path.join(dir, `${name}.tar`);
      fs.writeFileSync(tar, brotliDecompressSync(fs.readFileSync(path.join(bin, `${name}.tar.br`))));
      execFileSync('tar', ['-xf', tar, '-C', dir]);
    }
    fs.writeFileSync(path.join(dir, 'ready'), '');
  }
  for (const file of fs.readdirSync(dir)) {
    if (/^(lib.*\.so(\.\d+)?|vk_swiftshader_icd\.json)$/.test(file)) fs.copyFileSync(path.join(dir, file), path.join(os.tmpdir(), file));
  }
  return [path.join(dir, 'lib'), os.tmpdir(), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
}

export async function launchBrowser() {
  const viewport = { width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true };
  if (process.env.CHROME_PATH) {
    return puppeteer.launch({ executablePath: process.env.CHROME_PATH, args: [...GL_FLAGS, '--no-sandbox'], headless: true, defaultViewport: viewport });
  }
  const chromium = (await import('@sparticuz/chromium')).default;
  const executablePath = await chromium.executablePath();
  const libraries = unpackLibraries();
  return puppeteer.launch({
    executablePath, args: [...chromium.args, ...GL_FLAGS], headless: 'shell', defaultViewport: viewport,
    env: { ...process.env, LD_LIBRARY_PATH: libraries },
  });
}
