// Collects the licence texts of the third-party software shipped inside the app
// into src/assets/third-party-notices.txt, which the Credits screen shows.
// Run `npm run notices` after changing runtime dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const licence = (name) => fs.readFileSync(path.join(root, 'node_modules', name, 'LICENSE'), 'utf8').trim();

const sections = [
  ['three.js', licence('three')],
  ['Capacitor core and Android bridge', licence('@capacitor/core')],
  ['Capacitor App and Preferences plugins', licence('@capacitor/app')],
  ['Barlow typeface', licence('@fontsource/barlow')],
  ['Rajdhani typeface', licence('@fontsource/rajdhani')],
  // The Android build also packages these, all under Apache 2.0. The text is
  // taken from sharp, a build tool that ships the standard licence file.
  ['AndroidX libraries (The Android Open Source Project), Kotlin libraries (JetBrains), Guava ListenableFuture (Google) and Apache Cordova (The Apache Software Foundation)', licence('sharp')],
];

const text = sections.map(([name, body]) => `=== ${name} ===\n\n${body}`).join('\n\n\n');
fs.writeFileSync(path.join(root, 'src', 'assets', 'third-party-notices.txt'), `${text.replace(/[ \t]+$/gm, '')}\n`);
console.log(`${sections.length} notices, ${text.length} characters`);
