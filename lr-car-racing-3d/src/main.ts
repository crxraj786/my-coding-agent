import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import './ui/styles.css';
import { App } from './app/app';

const splash = document.getElementById('splash')!;

App.start().then((app) => {
  splash.classList.add('done');
  window.setTimeout(() => splash.remove(), 450);
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') Object.assign(window, { __lr: app.debugHandle() });
}).catch((error: unknown) => {
  console.error(error);
  const status = splash.querySelector('p')!;
  status.textContent = 'The game could not start. Your device or browser needs WebGL 2 support.';
  splash.classList.add('failed');
});
