import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import './ui/styles.css';
import { App } from './app/app';

// The splash is removed by the app the moment the first screen is up, so nothing flashes in between.
const splash = document.getElementById('splash')!;

App.start().then((app) => {
  if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') Object.assign(window, { __lr: app.debugHandle() });
}).catch((error: unknown) => {
  console.error(error);
  // The loading line, not the game name: the splash carries both.
  const status = splash.querySelector('.note');
  if (status) status.textContent = 'The game could not start. Your device or browser needs WebGL 2 support.';
  splash.classList.add('failed');
});
