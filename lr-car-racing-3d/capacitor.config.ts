import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // The package ID cannot change once the game is published.
  appId: 'com.lrgames.carracing3d',
  appName: 'LR Car Racing 3D',
  webDir: 'dist',
  backgroundColor: '#05070c',
  // The web build targets Chrome 111; older WebViews get an explanation instead of a blank screen.
  android: { minWebViewVersion: 111 },
  server: { errorPath: 'unsupported.html' },
  plugins: {
    // Full screen. Newer WebViews give the page env(safe-area-inset-*) and older ones are
    // padded natively; Capacitor's extra CSS injection fails noisily during start-up.
    SystemBars: { hidden: true, style: 'DARK', insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
