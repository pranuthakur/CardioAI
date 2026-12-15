import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cardioai.app',
  appName: 'CardioAI',
  webDir: 'android-shell',
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#062f2b',
      showSpinner: false,
    },
    StatusBar: {
      backgroundColor: '#f2f7f6',
    },
    SystemBars: {
      insetsHandling: 'native',
    },
  },
};

export default config;
